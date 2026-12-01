import { setTimeout as sleep } from 'node:timers/promises';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FastifyInstance, LightMyRequestResponse } from 'fastify';
import { createMemoryRepos } from '../src/repositories/memory.js';
import { BearDetail, BearList } from '../src/schemas/bear.js';
import { createWikipediaClient } from '../src/upstream/wikipedia.js';
import { fakeWikipedia } from './fake-wikipedia.js';
import { createUser, login, testApp, testBears, testEnv } from './helpers.js';

let app: FastifyInstance;

beforeEach(async () => {
  app = await testApp();
});

afterEach(async () => {
  await app.close();
  vi.unstubAllGlobals();
});

async function get(url: string): Promise<LightMyRequestResponse> {
  return await app.inject({ method: 'GET', url });
}

describe('GET /api/bears', () => {
  it('returns the stored bears in an envelope', async () => {
    const res = await get('/api/bears');

    expect(res.statusCode).toBe(200);
    const body = BearList.parse(res.json());
    expect(body.nextCursor).toBeNull();
    expect(body.items.map((bear) => bear.id)).toEqual(
      testBears.map((bear) => bear.id)
    );
    expect(body.items[0]).not.toHaveProperty('intro');
  });

  it('filters by name with ?q=', async () => {
    const res = await get('/api/bears?q=panda');

    expect(BearList.parse(res.json()).items.map((bear) => bear.id)).toEqual([
      'ailuropoda-melanoleuca',
    ]);
  });
});

describe('GET /api/bears/:id', () => {
  it('returns the bear with its stored intro', async () => {
    const res = await get('/api/bears/ursus-arctos');

    expect(res.statusCode).toBe(200);
    expect(BearDetail.parse(res.json())).toEqual(testBears[1]);
  });

  it('is 404 for an unknown bear', async () => {
    expect((await get('/api/bears/no-such-bear')).statusCode).toBe(404);
  });

  it('is 400 for an id that is not a slug', async () => {
    expect((await get('/api/bears/Ursus_arctos')).statusCode).toBe(400);
  });
});

describe('read path', () => {
  it('never calls Wikipedia', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);

    await get('/api/bears');
    await get('/api/bears/ursus-arctos');

    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe('server-side cache', () => {
  const COLD_REQUESTS = 50;
  const SLOW_QUERY_MS = 50;

  it('50 parallel cold GET /api/bears hit the repository once', async () => {
    const repos = createMemoryRepos({ bears: testBears });
    const list = repos.bears.list.bind(repos.bears);
    const spy = vi.fn(async (q?: string) => {
      await sleep(SLOW_QUERY_MS);
      return await list(q);
    });
    repos.bears.list = spy;
    const cached = await testApp({ repos });

    const responses = await Promise.all(
      Array.from(
        { length: COLD_REQUESTS },
        async () => await cached.inject({ method: 'GET', url: '/api/bears' })
      )
    );

    expect(responses.every((res) => res.statusCode === 200)).toBe(true);
    expect(spy).toHaveBeenCalledTimes(1);
    await cached.close();
  });

  it('/metrics shows hits and misses', async () => {
    await get('/api/bears');
    await get('/api/bears');

    const res = await get('/metrics');

    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      cache: { bears: { hits: 1, misses: 1, loads: 1 } },
    });
  });

  it('POST /api/bears/refresh is for moderators and invalidates the list', async () => {
    const repos = createMemoryRepos({ bears: testBears });
    await createUser(repos, 'user@x.org');
    await createUser(repos, 'mod@x.org', 'moderator');
    const fake = fakeWikipedia();
    const withWiki = await testApp({
      repos,
      wiki: createWikipediaClient(testEnv, fake.fetch),
    });
    const refresh = async (cookie?: string): Promise<LightMyRequestResponse> =>
      await withWiki.inject({
        method: 'POST',
        url: '/api/bears/refresh',
        headers: cookie === undefined ? {} : { cookie },
      });

    await withWiki.inject({ method: 'GET', url: '/api/bears' });
    expect((await refresh()).statusCode).toBe(401);
    expect(
      (await refresh(await login(withWiki, 'user@x.org'))).statusCode
    ).toBe(403);
    const res = await refresh(await login(withWiki, 'mod@x.org'));
    const list = await withWiki.inject({ method: 'GET', url: '/api/bears' });
    const metrics = await withWiki.inject({ method: 'GET', url: '/metrics' });

    expect(res.statusCode).toBe(200);
    expect(res.json<{ count: number }>().count).toBeGreaterThan(0);
    expect(BearList.parse(list.json()).items.length).toBeGreaterThan(
      testBears.length
    );
    expect(metrics.json()).toMatchObject({
      cache: { bears: { loads: 2 }, wikipedia: { loads: 1 } },
    });
    await withWiki.close();
  });
});
