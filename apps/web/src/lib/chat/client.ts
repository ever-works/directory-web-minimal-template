import { askDirectory, readReply, type ChatReply } from '@ever-works/plugin-directory-chat/protocol';
import { createCanvas } from './canvas';

interface Turn {
    question: string;
    reply: ChatReply;
}

function readHistory(key: string): Turn[] {
    try {
        const value: unknown = JSON.parse(sessionStorage.getItem(key) ?? '[]');
        if (!Array.isArray(value)) return [];
        return value.slice(-10).map((turn: Turn) => {
            if (typeof turn?.question !== 'string' || turn.question.length > 2000) throw new Error('Invalid question');
            return { question: turn.question, reply: readReply(turn.reply) };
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
function bindPlacement(root: HTMLElement, field: HTMLTextAreaElement): void {
    const dock = root.dataset['position']?.startsWith('sidebar-');
    const launcher = root.querySelector<HTMLButtonElement>('[data-open-chat]');
    const dialog = root.querySelector('dialog');
    const panel = root.querySelector<HTMLElement>('.dw-conversation')!;
    let returnFocus: HTMLElement | null = null;
    const media = matchMedia('(min-width: 72rem)');
    const docked = () => dock && media.matches;
    const setOpen = (open: boolean) => {
        if (!dialog || !launcher) return;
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
    setOpen(!!docked());
}

/** Wire one chat surface to the site endpoint. Only an explicit form submission sends a question. */
export function initChat(root: HTMLElement): void {
    const endpoint = root.dataset['endpoint']!;
    const key = JSON.stringify(['directory-chat:1', root.dataset['site'], endpoint]);
    const form = root.querySelector('form')!;
    const field = form.querySelector('textarea')!;
    const send = form.querySelector('button')!;
    const scroll = root.querySelector<HTMLElement>('.dw-chat-scroll')!;
    const welcome = root.querySelector<HTMLElement>('.dw-chat-welcome')!;
    const log = root.querySelector<HTMLElement>('[data-chat-log]')!;
    const status = root.querySelector<HTMLElement>('[data-chat-status]')!;
    const canvas = createCanvas(root);
    const turns = readHistory(key);
    let request: AbortController | null = null;
    bindPlacement(root, field);

    function message(role: 'visitor' | 'assistant', text: string) {
        const element = document.createElement('p');
        element.dataset['message'] = role;
        element.textContent = text;
        log.append(element);
        return element;
    }
    function answer(reply: ChatReply) {
        message('assistant', reply.answer);
        const action = reply.canvas;
        if (!action) return;
        const preview = document.createElement('a');
        preview.textContent = action.type === 'list' ? action.title : 'Preview directory page';
        preview.href = '/chat/canvas#preview';
        if (canvas) {
            preview.addEventListener('click', (event) => {
                event.preventDefault();
                canvas.render(action);
                canvas.show();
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
        if (turn.reply.canvas) previous = turn.reply.canvas;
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
    root.querySelector('[data-chat-reset]')?.addEventListener('click', () => {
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
        if (!question || request) return;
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
            const reply = await askDirectory(endpoint, question, document.documentElement.lang, turns.at(-1)?.reply.cursor, active.signal);
            if (request !== active) return;
            turns.push({ question, reply });
            saveHistory(key, turns);
            answer(reply);
            if (reply.canvas) canvas?.render(reply.canvas);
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
                send.disabled = false;
                scroll.scrollTop = scroll.scrollHeight;
            }
        }
    });
    root.inert = false;
    root.dataset['ready'] = 'true';
}
