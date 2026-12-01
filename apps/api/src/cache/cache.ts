import { LRUCache } from 'lru-cache';

export interface CacheStats {
  hits: number;
  misses: number;
  loads: number;
}

export interface Cache<T> {
  getOrLoad: (key: string, load: () => Promise<T>) => Promise<T>;
  clear: () => void;
  readonly stats: CacheStats;
}

// Cache-aside with request coalescing: concurrent misses share one load.
export function createCache<T extends object | string>(options: {
  max: number;
  ttl: number;
}): Cache<T> {
  const cache = new LRUCache<string, T>(options);
  const inflight = new Map<string, Promise<T>>();
  const stats: CacheStats = { hits: 0, misses: 0, loads: 0 };
  let generation = 0;

  return {
    stats,
    async getOrLoad(key, load) {
      const hit = cache.get(key);
      if (hit !== undefined) {
        stats.hits += 1;
        return hit;
      }
      stats.misses += 1;
      const running = inflight.get(key);
      if (running !== undefined) {
        return await running;
      }
      stats.loads += 1;
      const started = generation;
      const loading = load()
        .then((value) => {
          // A clear() during the load means the value may predate the change.
          if (started === generation) {
            cache.set(key, value);
          }
          return value;
        })
        .finally(() => {
          if (inflight.get(key) === loading) {
            inflight.delete(key);
          }
        });
      inflight.set(key, loading);
      return await loading;
    },
    clear() {
      generation += 1;
      cache.clear();
      inflight.clear();
    },
  };
}
