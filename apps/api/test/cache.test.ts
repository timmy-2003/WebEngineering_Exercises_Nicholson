import { describe, expect, it, vi } from 'vitest';
import { createCache } from '../src/cache/cache.js';

const COLD_REQUESTS = 50;

describe('createCache', () => {
  it('coalesces 50 concurrent cold calls into one load', async () => {
    const cache = createCache<string[]>({ max: 10, ttl: 60_000 });
    const { promise, resolve } = Promise.withResolvers<string[]>();
    const load = vi.fn(async () => await promise);

    const calls = Array.from(
      { length: COLD_REQUESTS },
      async () => await cache.getOrLoad('k', load)
    );
    resolve(['a']);

    expect(await Promise.all(calls)).toEqual(
      Array.from({ length: COLD_REQUESTS }, () => ['a'])
    );
    expect(load).toHaveBeenCalledTimes(1);
    expect(cache.stats).toEqual({ hits: 0, misses: COLD_REQUESTS, loads: 1 });
  });

  it('serves a hit without loading', async () => {
    const cache = createCache<string>({ max: 10, ttl: 60_000 });
    const load = vi.fn(async () => await Promise.resolve('v'));

    await cache.getOrLoad('k', load);
    expect(await cache.getOrLoad('k', load)).toBe('v');

    expect(cache.stats).toEqual({ hits: 1, misses: 1, loads: 1 });
  });

  it('does not cache a failed load', async () => {
    const cache = createCache<string>({ max: 10, ttl: 60_000 });
    const failing = async (): Promise<string> =>
      await Promise.reject(new Error('upstream down'));

    const results = await Promise.allSettled([
      cache.getOrLoad('k', failing),
      cache.getOrLoad('k', failing),
    ]);
    expect(results.map((r) => r.status)).toEqual(['rejected', 'rejected']);

    expect(
      await cache.getOrLoad('k', async () => await Promise.resolve('ok'))
    ).toBe('ok');
    expect(cache.stats.loads).toBe(2);
  });

  it('clear() forces a reload', async () => {
    const cache = createCache<string>({ max: 10, ttl: 60_000 });
    const load = vi.fn(async () => await Promise.resolve('v'));

    await cache.getOrLoad('k', load);
    cache.clear();
    await cache.getOrLoad('k', load);

    expect(load).toHaveBeenCalledTimes(2);
  });

  it('does not store a load that was running during clear()', async () => {
    const cache = createCache<string>({ max: 10, ttl: 60_000 });
    const { promise, resolve } = Promise.withResolvers<string>();

    const old = cache.getOrLoad('k', async () => await promise);
    cache.clear();
    resolve('old');
    await old;

    expect(
      await cache.getOrLoad('k', async () => await Promise.resolve('new'))
    ).toBe('new');
  });
});
