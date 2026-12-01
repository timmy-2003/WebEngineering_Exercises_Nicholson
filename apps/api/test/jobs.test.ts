import { describe, expect, it } from 'vitest';
import { createHandlers } from '../src/jobs/handlers.js';
import { backoffMs, runNext } from '../src/jobs/run.js';
import { createMemoryRepos } from '../src/repositories/memory.js';
import type { Repos } from '../src/repositories/types.js';
import { testBears } from './helpers.js';

const silent = { info: () => undefined, error: () => undefined };
const handlers = createHandlers({ delayMs: 0 });

async function commentWith(repos: Repos, text: string): Promise<string> {
  const { id } = await repos.comments.create({
    bearId: 'ursus-arctos',
    authorId: null,
    author: 'ada',
    text,
  });
  return id;
}

describe('backoffMs', () => {
  it('doubles per attempt with ±10 % jitter', () => {
    expect(backoffMs(1, () => 0.5)).toBe(20_000);
    expect(backoffMs(2, () => 0.5)).toBe(40_000);
    expect(backoffMs(1, () => 0)).toBe(18_000);
    expect(backoffMs(1, () => 1)).toBe(22_000);
  });
});

describe('runNext', () => {
  it('returns false when the queue is empty', async () => {
    const repos = createMemoryRepos({ bears: testBears });

    expect(await runNext(repos, handlers, silent)).toBe(false);
  });

  it('marks a successful job done', async () => {
    const repos = createMemoryRepos({ bears: testBears });
    const commentId = await commentWith(repos, 'Nice bear');
    const id = await repos.jobs.enqueue('moderate-comment', { commentId });

    expect(await runNext(repos, handlers, silent)).toBe(true);

    expect((await repos.jobs.find(id))?.status).toBe('done');
  });

  it('ends a job without handler dead after three attempts', async () => {
    const repos = createMemoryRepos({ bears: testBears });
    const id = await repos.jobs.enqueue('no-such-type', {});

    for (let run = 0; run < 3; run += 1) {
      // eslint-disable-next-line no-await-in-loop -- runs are sequential
      await runNext(repos, handlers, silent, () => 0);
    }

    expect(await repos.jobs.find(id)).toMatchObject({
      status: 'dead',
      attempts: 3,
      lastError: 'Error: no handler for job type "no-such-type"',
    });
  });
});

describe('moderate-comment', () => {
  it('hides a comment with a blocked word', async () => {
    const repos = createMemoryRepos({ bears: testBears });
    const spam = await commentWith(repos, 'Cheap SPAM here');
    const fine = await commentWith(repos, 'Saw one in Slovenia');

    await handlers['moderate-comment']?.({ commentId: spam }, repos);
    await handlers['moderate-comment']?.({ commentId: fine }, repos);

    expect((await repos.comments.findById(spam))?.hiddenAt).not.toBeNull();
    expect((await repos.comments.findById(fine))?.hiddenAt).toBeNull();
  });

  it('is a no-op for a deleted comment', async () => {
    const repos = createMemoryRepos({ bears: testBears });

    await expect(
      handlers['moderate-comment']?.(
        { commentId: '01900000-0000-7000-8000-000000000000' },
        repos
      )
    ).resolves.toBeUndefined();
  });
});
