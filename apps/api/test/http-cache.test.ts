import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance, LightMyRequestResponse } from 'fastify';
import {
  CACHE_NONE,
  CACHE_PRIVATE,
  CACHE_PUBLIC,
} from '../src/plugins/http-cache.js';
import { createMemoryRepos } from '../src/repositories/memory.js';
import { createUser, login, testApp, testBears } from './helpers.js';

let app: FastifyInstance;
let cookie: string;

beforeEach(async () => {
  const repos = createMemoryRepos({ bears: testBears });
  await createUser(repos, 'ada@x.org');
  app = await testApp({ repos });
  cookie = await login(app, 'ada@x.org');
});

afterEach(async () => {
  await app.close();
});

async function get(
  url: string,
  headers: Record<string, string> = {}
): Promise<LightMyRequestResponse> {
  return await app.inject({ method: 'GET', url, headers });
}

async function postComment(): Promise<LightMyRequestResponse> {
  return await app.inject({
    method: 'POST',
    url: '/api/bears/ursus-arctos/comments',
    headers: { cookie },
    payload: { text: 'Saw one' },
  });
}

describe('public bear routes', () => {
  it('GET /api/bears is public with an ETag', async () => {
    const res = await get('/api/bears');

    expect(res.statusCode).toBe(200);
    expect(res.headers['cache-control']).toBe(CACHE_PUBLIC);
    expect(res.headers.etag).toMatch(/^"[\w\-]+"$/v);
  });

  it('answers a matching If-None-Match with 304 and an empty body', async () => {
    const etag = String((await get('/api/bears')).headers.etag);

    const res = await get('/api/bears', { 'if-none-match': etag });

    expect(res.statusCode).toBe(304);
    expect(res.body).toBe('');
    expect(res.headers.etag).toBe(etag);
  });

  it('matches inside a list and ignores W/', async () => {
    const etag = String((await get('/api/bears/ursus-arctos')).headers.etag);

    const res = await get('/api/bears/ursus-arctos', {
      'if-none-match': `"nope", W/${etag}`,
    });

    expect(res.statusCode).toBe(304);
  });

  it('a 404 on a public route is not cacheable', async () => {
    const res = await get('/api/bears/no-such-bear');

    expect(res.statusCode).toBe(404);
    expect(res.headers['cache-control']).toBe(CACHE_NONE);
    expect(res.headers.etag).toBeUndefined();
  });
});

describe('logged-in requests', () => {
  it('are never public, so a shared cache cannot store the session cookie', async () => {
    const res = await get('/api/bears', { cookie });

    expect(res.headers['cache-control']).toBe(CACHE_PRIVATE);
  });
});

describe('comments', () => {
  it('are private, no-cache', async () => {
    const res = await get('/api/bears/ursus-arctos/comments');

    expect(res.headers['cache-control']).toBe(CACHE_PRIVATE);
    expect(res.headers.etag).toBeDefined();
  });

  it('get a new ETag when the data changes', async () => {
    const before = String(
      (await get('/api/bears/ursus-arctos/comments')).headers.etag
    );
    await postComment();

    const res = await get('/api/bears/ursus-arctos/comments', {
      'if-none-match': before,
    });

    expect(res.statusCode).toBe(200);
    expect(res.headers.etag).not.toBe(before);
  });
});

describe('auth and writes', () => {
  it('are private, no-store', async () => {
    const me = await get('/api/auth/me', { cookie });
    const created = await postComment();
    const deleted = await app.inject({
      method: 'DELETE',
      url: `/api/comments/${created.json<{ id: string }>().id}`,
      headers: { cookie },
    });

    expect(me.headers['cache-control']).toBe(CACHE_NONE);
    expect(created.headers['cache-control']).toBe(CACHE_NONE);
    expect(deleted.headers['cache-control']).toBe(CACHE_NONE);
  });
});
