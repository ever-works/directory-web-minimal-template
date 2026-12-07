import { describe, it, expect } from 'vitest';
import { renderDirectoryCard } from '../lib/directory-format';
import type { DirectoryCardData } from '../lib/directory-format';

const card: DirectoryCardData = {
    slug: 'flowpilot',
    name: 'Flowpilot',
    description: 'Workflow automation you can host yourself.',
    logo: null,
    website: 'https://www.flowpilot.example.org',
    featured: false,
    categories: [{ id: 'workflow-automation', name: 'Workflow Automation' }],
    tags: [],
    updated: '2026-12-05 09:30'
};

describe('renderDirectoryCard host line', () => {
    it('shows the website host alone when there is no note', () => {
        const html = renderDirectoryCard(card);
        expect(html).toContain('<p data-part="host" class="dw-card-host">flowpilot.example.org</p>');
        expect(html).not.toContain('data-part="note"');
    });

    it('renders the same markup for a null or empty note', () => {
        const plain = renderDirectoryCard(card);
        expect(renderDirectoryCard({ ...card, note: null })).toBe(plain);
        expect(renderDirectoryCard({ ...card, note: '' })).toBe(plain);
    });

    it('adds the note after the host', () => {
        const html = renderDirectoryCard({ ...card, note: 'Open source' });
        expect(html).toContain(
            '<p data-part="host" class="dw-card-host dw-card-host-noted"><span class="dw-card-host-name">flowpilot.example.org</span><span aria-hidden="true">·</span><span data-part="note" class="dw-card-note">Open source</span></p>'
        );
    });

    it('shows the note alone when the item has no website', () => {
        const html = renderDirectoryCard({ ...card, website: null, note: 'Open source' });
        expect(html).toContain(
            '<p data-part="host" class="dw-card-host"><span data-part="note" class="dw-card-note">Open source</span></p>'
        );
    });

    it('has no host line without website and note', () => {
        expect(renderDirectoryCard({ ...card, website: null })).not.toContain('data-part="host"');
    });

    it('escapes the note', () => {
        expect(renderDirectoryCard({ ...card, note: '<b>x</b>' })).toContain('&lt;b&gt;x&lt;/b&gt;');
    });
});
