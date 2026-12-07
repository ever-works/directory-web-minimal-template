import { describe, it, expect } from 'vitest';
import { ALTERNATIVES_INDEX_PATH, MAX_TARGET_SLUG_LENGTH, alternativesPath, itemPath, relationTargetSlug } from '../paths';

describe('relationTargetSlug', () => {
    it('lowercases and turns every run of other characters into one hyphen', () => {
        expect(relationTargetSlug('Acme Teams')).toBe('acme-teams');
        expect(relationTargetSlug('Relaybox.app')).toBe('relaybox-app');
        expect(relationTargetSlug('Flow  &  Pilot')).toBe('flow-pilot');
        expect(relationTargetSlug('Quarkline 2')).toBe('quarkline-2');
    });

    it('strips accents', () => {
        expect(relationTargetSlug('Café Señor')).toBe('cafe-senor');
        expect(relationTargetSlug('Ångström Über')).toBe('angstrom-uber');
    });

    it('trims hyphens at both ends', () => {
        expect(relationTargetSlug('  --Relaybox!--  ')).toBe('relaybox');
        expect(relationTargetSlug('(Acme Chat)')).toBe('acme-chat');
    });

    it('gives an empty slug for a name with no a-z or 0-9 character', () => {
        expect(relationTargetSlug('***')).toBe('');
        expect(relationTargetSlug('漢字')).toBe('');
        expect(relationTargetSlug('')).toBe('');
    });

    it('gives an empty slug (no page) past 251 characters, so the page folder name stays under 255 bytes', () => {
        expect(MAX_TARGET_SLUG_LENGTH).toBe(251);
        expect(relationTargetSlug('a'.repeat(251))).toBe('a'.repeat(251));
        expect(relationTargetSlug('a'.repeat(252))).toBe('');
        // NFKD lengthens ligatures: 100 characters of "ﬃ" give a 300-letter slug.
        expect(relationTargetSlug('ﬃ'.repeat(100))).toBe('');
        expect(relationTargetSlug('ﬃ'.repeat(83))).toBe('ffi'.repeat(83));
    });
});

describe('paths', () => {
    it('builds the item, alternatives and index paths both templates use', () => {
        expect(itemPath('flowpilot')).toBe('/item/flowpilot');
        expect(alternativesPath('relaybox-cloud')).toBe('/alternatives/relaybox-cloud');
        expect(ALTERNATIVES_INDEX_PATH).toBe('/alternatives');
    });
});
