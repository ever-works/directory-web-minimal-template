import { describe, expect, it } from 'vitest';
import { directoryCommands } from '../client/directory-commands';

describe('directory commands', () => {
    it('never offers an assistant without an enabled control', () => {
        expect(directoryCommands('>chat')).toEqual([]);
        expect(directoryCommands('>').map(({ href }) => href)).toEqual(['/', '/categories', '/tags']);
    });

    it('ranks the local conversation first and supports dedicated views', () => {
        expect(directoryCommands('>chat', '#directory-chat').map(({ href }) => href))
            .toEqual(['#directory-chat', '/chat', '/chat/canvas']);
        expect(directoryCommands('canvas', '#directory-chat').map(({ href }) => href)).toEqual(['/chat/canvas']);
    });

    it('never treats an arbitrary trigger URL as a command destination', () => {
        expect(directoryCommands('chat', 'https://other.invalid').map(({ href }) => href))
            .toEqual(['/chat', '/chat/canvas']);
    });

    it('keeps ordinary queries free of unrelated commands', () => {
        expect(directoryCommands('radix', '/chat')).toEqual([]);
        expect(directoryCommands('> categories')[0]?.href).toBe('/categories');
    });
});
