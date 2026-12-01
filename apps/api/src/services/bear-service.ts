import type { FastifyBaseLogger } from 'fastify';
import { createCache, type CacheStats } from '../cache/cache.js';
import { NotFoundError } from '../errors.js';
import type { BearRepository } from '../repositories/types.js';
import type { Bear, BearDetail } from '../schemas/bear.js';
import type { WikipediaClient } from '../upstream/wikipedia.js';
import { fetchBearsFromWikipedia } from './fetch-bears.js';

export interface BearService {
  list: (q?: string) => Promise<Bear[]>;
  get: (id: string) => Promise<BearDetail>;
  /** Reloads from Wikipedia, upserts, and returns the number of bears. */
  refresh: () => Promise<number>;
  cacheStats: () => { bears: CacheStats; wikipedia: CacheStats };
}

declare module 'fastify' {
  interface FastifyInstance {
    bearService: BearService;
  }
}

const LIST_CACHE = { max: 500, ttl: 60_000 };
const WIKIPEDIA_CACHE = { max: 1, ttl: 600_000 };

export function createBearService(
  bears: BearRepository,
  wiki: WikipediaClient,
  log: Pick<FastifyBaseLogger, 'warn'>
): BearService {
  const listCache = createCache<Bear[]>(LIST_CACHE);
  const wikiCache = createCache<BearDetail[]>(WIKIPEDIA_CACHE);

  return {
    async list(q) {
      // The search is case-insensitive, so "Panda" and "panda" share an entry.
      const key = `bears:list:q=${q?.toLowerCase() ?? ''}`;
      return await listCache.getOrLoad(key, async () => await bears.list(q));
    },
    async get(id) {
      const bear = await bears.get(id);
      if (bear === null) {
        throw new NotFoundError('bear', id);
      }
      return bear;
    },
    async refresh() {
      const fetched = await wikiCache.getOrLoad(
        'wikipedia:bears',
        async () => await fetchBearsFromWikipedia(wiki, log)
      );
      await bears.upsertMany(fetched);
      listCache.clear();
      return fetched.length;
    },
    cacheStats: () => ({ bears: listCache.stats, wikipedia: wikiCache.stats }),
  };
}
