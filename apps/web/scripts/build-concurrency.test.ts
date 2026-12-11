import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_BUILD_CONCURRENCY_CAP, resolveBuildConcurrency } from './build-concurrency';

describe('resolveBuildConcurrency', () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('uses BUILD_CONCURRENCY when it is a positive whole number', () => {
        expect(resolveBuildConcurrency('1', 8)).toBe(1);
        expect(resolveBuildConcurrency('6', 2)).toBe(6);
        expect(resolveBuildConcurrency(' 3 ', 8)).toBe(3);
    });

    it('defaults to the CPU count, capped', () => {
        expect(resolveBuildConcurrency(undefined, 1)).toBe(1);
        expect(resolveBuildConcurrency(undefined, 2)).toBe(2);
        expect(resolveBuildConcurrency(undefined, 64)).toBe(DEFAULT_BUILD_CONCURRENCY_CAP);
        expect(resolveBuildConcurrency('', 8)).toBe(DEFAULT_BUILD_CONCURRENCY_CAP);
    });

    it('never goes below one page at a time', () => {
        expect(resolveBuildConcurrency(undefined, 0)).toBe(1);
    });

    it('ignores an invalid value with a warning', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        for (const value of ['0', '-2', '2.5', 'four', 'NaN', 'Infinity']) {
            expect(resolveBuildConcurrency(value, 2)).toBe(2);
        }
        expect(warn).toHaveBeenCalledTimes(6);
        expect(warn.mock.calls[0]?.[0]).toContain('BUILD_CONCURRENCY="0"');
    });
});
