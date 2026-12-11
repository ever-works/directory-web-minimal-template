import { availableParallelism } from 'node:os';

/** Most pages `astro build` renders at once when `BUILD_CONCURRENCY` is not set. */
export const DEFAULT_BUILD_CONCURRENCY_CAP = 4;

/**
 * Number of pages `astro build` renders at once (Astro `build.concurrency`).
 *
 * A positive whole `BUILD_CONCURRENCY` wins (`1` renders one page at a time, as Astro does by default). Without it,
 * the build uses the machine's CPU count, capped at {@link DEFAULT_BUILD_CONCURRENCY_CAP}: deploy workflows cannot
 * pass a new variable, and a directory with several thousand items otherwise renders for most of the deploy job's
 * time limit. Any other value is ignored with a warning.
 */
export function resolveBuildConcurrency(value: string | undefined, cpuCount: number = availableParallelism()): number {
    const fallback = Math.max(1, Math.min(DEFAULT_BUILD_CONCURRENCY_CAP, cpuCount));
    const raw = value?.trim() ?? '';
    if (raw === '') return fallback;

    const requested = Number(raw);
    const isWholeNumber = Number.isInteger(requested);
    const isPositive = requested >= 1;
    if (isWholeNumber && isPositive) return requested;

    console.warn(
        `[build] BUILD_CONCURRENCY="${raw}" is not a positive whole number; rendering ${fallback} page(s) at a time.`
    );
    return fallback;
}
