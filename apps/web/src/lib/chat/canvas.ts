import type { CanvasAction } from '@ever-works/plugin-directory-chat/protocol';

/** Render only validated actions. The service never supplies executable markup or an arbitrary frame URL. */
export function createCanvas(root: HTMLElement) {
    const content = root.querySelector<HTMLElement>('[data-canvas-content]');
    const link = root.querySelector<HTMLAnchorElement>('[data-canvas-link]');
    if (!content || !link) return null;
    const intro = content.firstElementChild!;
    const show = () => {
        root.dataset['preview'] = '';
        root.querySelector<HTMLButtonElement>('[data-show-chat]')?.focus();
    };
    const hide = () => {
        delete root.dataset['preview'];
        root.querySelector('textarea')?.focus();
    };
    const page = (path: string) => {
        const frame = document.createElement('iframe');
        frame.title = 'Directory page preview';
        frame.sandbox.add('allow-same-origin');
        frame.referrerPolicy = 'no-referrer';
        frame.addEventListener('load', () => {
            // Isolate the page content from the surrounding header and conversation.
            const doc = frame.contentDocument;
            const main = doc?.getElementById('main-content');
            if (!main || !doc) return;
            doc.body.replaceChildren(main);
            doc.body.removeAttribute('data-placement');
            doc.documentElement.classList.toggle('dark', document.documentElement.classList.contains('dark'));
            // Preview navigation is deliberate. Do not follow links inside the embedded document.
            main.querySelectorAll('a').forEach((anchor) => anchor.removeAttribute('href'));
            main.querySelectorAll('input,button,select').forEach((control) => control.setAttribute('disabled', ''));
        });
        frame.src = path;
        content.replaceChildren(frame);
        link.href = path;
        link.hidden = false;
    };
    const render = (action: CanvasAction) => {
        if (action.type === 'page') {
            page(action.path);
            return;
        }
        link.hidden = true;
        const list = document.createElement('article');
        const title = document.createElement('h2');
        title.textContent = action.title;
        list.append(title);
        for (const item of action.items) {
            const row = document.createElement('div');
            const name = document.createElement('strong');
            name.textContent = item.title;
            row.append(name);
            if (item.description) {
                const description = document.createElement('p');
                description.textContent = item.description;
                row.append(description);
            }
            const path = item.path;
            if (path) {
                const open = document.createElement('button');
                open.type = 'button';
                open.textContent = 'Preview page';
                open.addEventListener('click', () => page(path));
                row.append(open);
            }
            list.append(row);
        }
        content.replaceChildren(list);
    };
    root.querySelector('[data-show-chat]')?.addEventListener('click', hide);
    root.querySelector('[data-show-canvas]')?.addEventListener('click', show);
    root.querySelector('[data-browse-categories]')?.addEventListener('click', () => page('/categories'));
    return {
        show,
        render,
        reset() {
            content.replaceChildren(intro);
            link.hidden = true;
            delete root.dataset['preview'];
        }
    };
}
