import { askDirectory, readReply, type ChatReply } from '@ever-works/plugin-directory-chat/protocol';
import {
    askHosted,
    fetchManifest,
    readHostedReply,
    releaseSettings,
    type PublicManifest
} from '@ever-works/plugin-directory-chat/release';
import { createCanvas } from './canvas';

interface Turn {
    question: string;
    reply: ChatReply;
}

function readHistory(key: string, manifest?: PublicManifest): Turn[] {
    try {
        const value: unknown = JSON.parse(sessionStorage.getItem(key) ?? '[]');
        if (!Array.isArray(value)) return [];
        return value.slice(-10).map((turn: Turn) => {
            if (typeof turn?.question !== 'string' || turn.question.length > 2000) throw new Error('Invalid question');
            return {
                question: turn.question,
                reply: manifest ? readHostedReply(turn.reply, manifest) : readReply(turn.reply)
            };
        });
    } catch {
        return [];
    }
}

function saveHistory(key: string, turns: Turn[]): void {
    try {
        if (turns.length) sessionStorage.setItem(key, JSON.stringify(turns.slice(-10)));
        else sessionStorage.removeItem(key);
    } catch {
        // The current page still works in browsers that block tab storage.
    }
}

/** Move the same conversation into a native modal on compact screens and for corner launchers. */
function bindPlacement(root: HTMLElement, field: HTMLTextAreaElement, onChange: (open: boolean) => void): void {
    const dock = root.dataset['position']?.startsWith('sidebar-');
    const launcher = root.querySelector<HTMLButtonElement>('[data-open-chat]');
    const dialog = root.querySelector('dialog');
    const panel = root.querySelector<HTMLElement>('.dw-conversation')!;
    let returnFocus: HTMLElement | null = null;
    const media = matchMedia('(min-width: 72rem)');
    const docked = () => dock && media.matches;
    const setOpen = (open: boolean, initial = false) => {
        if (!dialog || !launcher) return;
        if (!initial && root.hasAttribute('data-open') !== open) onChange(open);
        root.toggleAttribute('data-open', open);
        launcher.setAttribute('aria-expanded', String(open));
        if (docked()) {
            if (dialog.open) dialog.close();
            root.append(panel);
            panel.hidden = !open;
        } else {
            panel.hidden = false;
            dialog.append(panel);
            if (open && !dialog.open) dialog.showModal();
            if (!open && dialog.open) dialog.close();
        }
    };
    function openChat(event: Event) {
        event.preventDefault();
        returnFocus = event.currentTarget as HTMLElement;
        delete root.dataset['preview'];
        setOpen(true);
        field.focus();
    }
    const header = document.querySelector<HTMLAnchorElement>('[data-chat-trigger]');
    header?.addEventListener('click', openChat);
    launcher?.addEventListener('click', openChat);
    root.querySelector('[data-chat-close]')?.addEventListener('click', () => {
        setOpen(false);
        if (docked()) launcher?.focus();
    });
    dialog?.addEventListener('click', (event) => {
        if (event.target === dialog) setOpen(false);
    });
    dialog?.addEventListener('close', () => {
        if (!docked() && !dialog.open) {
            setOpen(false);
            returnFocus?.focus();
            returnFocus = null;
        }
    });
    if (dock) media.addEventListener('change', () => setOpen(media.matches));
    setOpen(!!docked(), true);
}

/** Wire one chat surface to the site endpoint. Only an explicit form submission sends a question. */
export async function initChat(root: HTMLElement): Promise<void> {
    const endpoint = root.dataset['endpoint']!;
    const pins = releaseSettings(root.dataset['service'], root.dataset['origin']);
    const key = JSON.stringify([pins ? 'directory-chat:release' : 'directory-chat:1', root.dataset['site'], endpoint]);
    const form = root.querySelector('form')!;
    const field = form.querySelector('textarea')!;
    const send = form.querySelector('button')!;
    const scroll = root.querySelector<HTMLElement>('.dw-chat-scroll')!;
    const welcome = root.querySelector<HTMLElement>('.dw-chat-welcome')!;
    const log = root.querySelector<HTMLElement>('[data-chat-log]')!;
    const status = root.querySelector<HTMLElement>('[data-chat-status]')!;
    const canvas = createCanvas(root, openPreview);
    let turns: Turn[] = [];
    if (!pins) turns = readHistory(key);
    else {
        try {
            if (sessionStorage.getItem(key)) turns = readHistory(key, await fetchManifest(pins));
        } catch {
            // Failed validation leaves the chat empty. The next explicit question may still succeed.
        }
        saveHistory(key, turns);
    }
    let request: AbortController | null = null;
    let previewCheck: AbortController | null = null;
    bindPlacement(root, field, (open) => {
        if (open) void openPreview();
        else cancelPreview();
    });

    function cancelPreview() {
        previewCheck?.abort();
        finishPreview();
    }

    function finishPreview() {
        previewCheck = null;
        log.hidden = false;
        send.disabled = !!request;
    }

    // Reopening either a preview or the conversation can reveal a retired answer without a new question.
    async function openPreview(show?: () => void) {
        const previous = turns.at(-1);
        if (!pins || !previous) {
            show?.();
            return;
        }
        if (request && show) return;
        cancelPreview();
        if (!show) {
            log.hidden = true;
            send.disabled = true;
        }
        // A pending question may append a turn. Every retained answer still needs validation.
        const check = new AbortController();
        previewCheck = check;
        try {
            const manifest = await fetchManifest(pins, check.signal);
            if (check.signal.aborted || !turns.includes(previous)) return;
            for (const turn of turns) readHostedReply(turn.reply, manifest);
        } catch {
            if (check.signal.aborted || !turns.includes(previous)) return;
            request?.abort();
            turns.length = 0;
            saveHistory(key, turns);
            log.replaceChildren();
            canvas?.reset();
            welcome.hidden = false;
            status.textContent = show
                ? 'Preview unavailable. Ask again for the latest directory.'
                : 'Chat history unavailable. Ask again for the latest directory.';
            if (show) field.focus();
            return;
        } finally {
            if (previewCheck === check) finishPreview();
        }
        show?.();
    }

    function message(role: 'visitor' | 'assistant', text: string) {
        const element = document.createElement('p');
        element.dataset['message'] = role;
        element.textContent = text;
        log.append(element);
        return element;
    }
    function answer(reply: ChatReply) {
        message('assistant', reply.answer);
        if (reply.sources?.length) {
            const citations = document.createElement('ol');
            for (const source of reply.sources) {
                const row = document.createElement('li');
                const link = document.createElement('a');
                link.href = '/item/' + source.slug;
                link.textContent = source.title;
                row.append(link);
                citations.append(row);
            }
            log.append(citations);
        }
        const action = reply.canvas;
        if (!action) return;
        const preview = document.createElement('a');
        preview.textContent = action.type === 'list' ? action.title : 'Preview directory page';
        preview.href = '/chat/canvas#preview';
        if (canvas) {
            preview.addEventListener('click', (event) => {
                event.preventDefault();
                void openPreview(() => {
                    canvas.render(action);
                    canvas.show();
                });
            });
        } else {
            preview.addEventListener('click', () => {
                // Identify a turn within the bounded tab history without copying question text to the URL.
                const index = turns.slice(-10).findIndex((turn) => turn.reply === reply);
                if (index >= 0) preview.hash = `preview-${index}`;
            });
        }
        log.append(preview);
    }
    let previous;
    for (const turn of turns) {
        message('visitor', turn.question);
        answer(turn.reply);
        if (pins || turn.reply.canvas) previous = turn.reply.canvas;
    }
    const selection = /^#preview(?:-(\d))?$/.exec(location.hash);
    const action = selection?.[1] ? turns[Number(selection[1])]?.reply.canvas : previous;
    if (canvas && action) {
        canvas.render(action);
        if (selection) canvas.show();
    }
    welcome.hidden = !!turns.length;
    scroll.scrollTop = scroll.scrollHeight;

    root.querySelectorAll<HTMLButtonElement>('[data-chat-prompt]').forEach((prompt) => {
        prompt.addEventListener('click', () => {
            field.value = prompt.textContent?.trim() ?? '';
            field.focus();
        });
    });
    root.querySelector('[data-show-chat]')?.addEventListener('click', cancelPreview);
    root.querySelector('[data-chat-reset]')?.addEventListener('click', () => {
        cancelPreview();
        request?.abort();
        request = null;
        send.disabled = false;
        turns.length = 0;
        saveHistory(key, turns);
        field.value = '';
        status.textContent = '';
        log.replaceChildren();
        welcome.hidden = false;
        canvas?.reset();
        field.focus();
    });
    field.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
            event.preventDefault();
            form.requestSubmit();
        }
    });
    form.addEventListener('submit', async (event) => {
        event.preventDefault();
        const question = field.value.trim();
        if (!question || request || log.hidden) return;
        cancelPreview();
        const active = new AbortController();
        request = active;
        const timeout = window.setTimeout(() => active.abort(), 45000);
        send.disabled = true;
        welcome.hidden = true;
        field.value = '';
        const pending = message('visitor', question);
        status.textContent = 'Waiting for an answer…';
        scroll.scrollTop = scroll.scrollHeight;
        try {
            const previousReply = turns.at(-1)?.reply;
            const clearHistory = () => {
                if (request !== active) return;
                turns.length = 0;
                saveHistory(key, turns);
                log.replaceChildren(pending);
                canvas?.reset();
            };
            const locale = document.documentElement.lang;
            const reply = pins
                ? await askHosted(pins, question, locale, previousReply, clearHistory, active.signal)
                : await askDirectory(endpoint, question, locale, previousReply?.cursor, active.signal);
            if (request !== active) return;
            turns.push({ question, reply });
            saveHistory(key, turns);
            answer(reply);
            if (reply.canvas) canvas?.render(reply.canvas);
            else if (pins) canvas?.reset();
            status.textContent = '';
        } catch {
            if (request !== active) return;
            pending.remove();
            if (!field.value) field.value = question;
            status.textContent = 'Chat is unavailable. Try sending your question again.';
        } finally {
            window.clearTimeout(timeout);
            if (request === active) {
                request = null;
                send.disabled = log.hidden;
                scroll.scrollTop = scroll.scrollHeight;
            }
        }
    });
    root.inert = false;
    root.dataset['ready'] = 'true';
}
