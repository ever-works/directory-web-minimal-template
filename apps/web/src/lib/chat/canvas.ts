import type { CanvasAction } from '@ever-works/plugin-directory-chat/protocol';

/** Render only validated actions. The service never supplies executable markup or an arbitrary frame URL. */
export function createCanvas(root: HTMLElement, preview: (show: () => void) => Promise<void>) {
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
    const page = (path: string, title?: string, description?: string) => {
        if (root.dataset['service']) {
            if (!title) return;
            const article = document.createElement('article');
            const heading = document.createElement('h2');
            const summary = document.createElement('p');
            heading.textContent = title;
            summary.textContent = description ?? '';
            article.append(heading, summary);
            content.replaceChildren(article);
            link.href = path;
            link.hidden = false;
            return;
        }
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
            // These controls need scripts or navigation. Keep their actions on the full page only.
            main.querySelectorAll('.dw-item-actions, .dw-sticky-cta, [data-part="machine-readable"], form').forEach(
                (control) => control.remove()
            );
            for (const image of main.querySelectorAll<HTMLImageElement>('.dw-logo img')) {
                if (image.complete && !image.naturalWidth) image.remove();
                else image.addEventListener('error', () => image.remove(), { once: true });
            }
            // Preview navigation is deliberate. Do not follow links inside the embedded document.
            main.querySelectorAll('a').forEach((anchor) => {
                anchor.removeAttribute('href');
                anchor.style.textDecoration = 'none';
                anchor.style.cursor = 'default';
            });
            main.querySelectorAll('input,button,select').forEach((control) => control.setAttribute('disabled', ''));
        });
        frame.src = path;
        content.replaceChildren(frame);
        link.href = path;
        link.hidden = false;
    };
    const render = (action: CanvasAction) => {
        if (action.type === 'page') {
            page(action.path, action.title, action.description);
            return;
        }
        link.hidden = true;
        link.removeAttribute('href');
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
                open.addEventListener('click', () => void preview(() => page(path, item.title, item.description)));
                row.append(open);
            }
            list.append(row);
        }
        content.replaceChildren(list);
    };
    root.querySelector('[data-show-chat]')?.addEventListener('click', hide);
    root.querySelector('[data-show-canvas]')?.addEventListener('click', () => void preview(show));
    root.querySelector('[data-browse-categories]')?.addEventListener('click', () => page('/categories'));
    return {
        show,
        render,
        reset() {
            content.replaceChildren(intro);
            link.hidden = true;
            link.removeAttribute('href');
            delete root.dataset['preview'];
        }
    };
}
