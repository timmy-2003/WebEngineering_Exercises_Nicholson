import { setTimeout as sleep } from 'node:timers/promises';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { createMemoryRepos } from '../src/repositories/memory.js';
import { createUser, login, testApp, testBears } from './helpers.js';

let app: FastifyInstance;
let cookie: string;
let base: string;
let abort: AbortController;

beforeEach(async () => {
  const repos = createMemoryRepos({ bears: testBears });
  await createUser(repos, 'ada@x.org');
  app = await testApp({ repos });
  cookie = await login(app, 'ada@x.org');
  base = await app.listen({ host: '127.0.0.1', port: 0 });
  abort = new AbortController();
});

afterEach(async () => {
  abort.abort();
  await app.close();
});

interface Stream {
  res: Response;
  readUntil: (text: string) => Promise<string>;
}

async function connect(
  bearId: string,
  headers: Record<string, string> = {}
): Promise<Stream> {
  const res = await fetch(`${base}/api/bears/${bearId}/comments/stream`, {
    headers,
    signal: abort.signal,
  });
  const reader: ReadableStreamDefaultReader<Uint8Array> | undefined =
    res.body?.getReader();
  const decoder = new TextDecoder();
  let received = '';
  const readUntil = async (text: string): Promise<string> => {
    if (received.includes(text)) {
      return received;
    }
    const chunk = await reader?.read();
    if (chunk === undefined || chunk.done) {
      throw new Error(`stream ended before "${text}":\n${received}`);
    }
    received += decoder.decode(chunk.value, { stream: true });
    return await readUntil(text);
  };
  return { res, readUntil };
}

async function postComment(text: string): Promise<string> {
  const res = await app.inject({
    method: 'POST',
    url: '/api/bears/ursus-arctos/comments',
    headers: { cookie },
    payload: { text },
  });
  return res.json<{ id: string }>().id;
}

describe('GET /api/bears/:id/comments/stream', () => {
  it('sends SSE headers, retry and the current id on connect', async () => {
    const stream = await connect('ursus-arctos');

    expect(stream.res.status).toBe(200);
    expect(stream.res.headers.get('content-type')).toBe(
      'text/event-stream; charset=utf-8'
    );
    expect(stream.res.headers.get('cache-control')).toBe(
      'no-cache, no-transform'
    );
    expect(await stream.readUntil('id: 0\n\n')).toMatch(/^retry: 3000\n\n/v);
  });

  it('pushes comment.created live', async () => {
    const stream = await connect('ursus-arctos');
    await stream.readUntil('id: 0\n\n');

    const id = await postComment('Saw one');

    const received = await stream.readUntil(id);
    expect(received).toContain('id: 1\nevent: comment.created\ndata: {');
  });

  it('pushes comment.deleted', async () => {
    const id = await postComment('Saw one');
    const stream = await connect('ursus-arctos');
    await stream.readUntil('id: 1\n\n');

    await app.inject({
      method: 'DELETE',
      url: `/api/comments/${id}`,
      headers: { cookie },
    });

    expect(await stream.readUntil('event: comment.deleted')).toContain(
      `id: 2\nevent: comment.deleted\ndata: {"id":"${id}"}\n\n`
    );
  });

  it('catches up from Last-Event-ID', async () => {
    const first = await postComment('one');
    const second = await postComment('two');
    const third = await postComment('three');

    const stream = await connect('ursus-arctos', { 'last-event-id': '1' });

    const received = await stream.readUntil(third);
    expect(received).toContain('id: 2\nevent: comment.created');
    expect(received).toContain(second);
    expect(received).not.toContain(first);
  });

  it('closes the stream when the catch-up fails, so the client reconnects', async () => {
    app.commentService.latestEventSeq = async () =>
      await Promise.reject(new Error('database blip'));

    const read = async (): Promise<string> =>
      await (await connect('ursus-arctos')).readUntil('never');

    // Closed before or after the headers: either way EventSource reconnects.
    await expect(read()).rejects.toThrow(/stream ended|fetch failed/v);
  });

  it('does not block shutdown while a client is connected', async () => {
    const stream = await connect('ursus-arctos');
    await stream.readUntil('id: 0');

    const closed = await Promise.race([
      app.close().then(() => 'closed'),
      sleep(2000).then(() => 'hanging'),
    ]);

    expect(closed).toBe('closed');
  });

  it('is 404 for an unknown bear', async () => {
    const stream = await connect('no-such-bear');

    expect(stream.res.status).toBe(404);
  });
});
