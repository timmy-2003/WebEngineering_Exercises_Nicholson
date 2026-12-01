import { describe, expect, it } from 'vitest';
import { InvalidCursorError, NotFoundError } from '../src/errors.js';
import type { CommentPage, Repos } from '../src/repositories/types.js';
import { Comment } from '../src/schemas/comment.js';
import { testBears } from './helpers.js';

const UNKNOWN_ID = '01900000-0000-7000-8000-000000000000';
const SAME_INSTANT = new Date('2026-01-01T00:00:00.000Z');
const PAGE = { limit: 20 };

export type MakeRepos = (options?: { now?: () => Date }) => Promise<Repos>;

function nextCursor(page: CommentPage): string {
  if (page.nextCursor === null) {
    throw new Error('expected another page');
  }
  return page.nextCursor;
}

// Runs the same cases against every Repos implementation, so the in-memory
// version used by the route tests behaves like the database one.
export function describeRepos(name: string, make: MakeRepos): void {
  describe(`${name}: bears`, () => {
    it('lists bears without intro and gets one with intro', async () => {
      const { bears } = await make();

      expect((await bears.list()).map((bear) => bear.id)).toEqual(
        testBears.map((bear) => bear.id)
      );
      expect((await bears.list())[0]).not.toHaveProperty('intro');
      expect(await bears.get('ursus-arctos')).toEqual(testBears[1]);
      expect(await bears.get('no-such-bear')).toBeNull();
    });

    it('upserts on id', async () => {
      const { bears } = await make();
      const [panda] = testBears;
      if (panda === undefined) {
        throw new Error('missing fixture');
      }

      await bears.upsertMany([{ ...panda, intro: 'Updated.' }]);

      expect((await bears.list()).length).toBe(testBears.length);
      expect((await bears.get(panda.id))?.intro).toBe('Updated.');
    });

    it('filters by name, case-insensitive, with LIKE wildcards as text', async () => {
      const { bears } = await make();

      expect((await bears.list('BEAR')).map((bear) => bear.id)).toEqual([
        'ursus-arctos',
      ]);
      expect(await bears.list('%')).toEqual([]);
      expect(await bears.list('_')).toEqual([]);
    });
  });

  describe(`${name}: comments`, () => {
    it('creates a comment and finds it by id', async () => {
      const { comments } = await make();

      const created = await comments.create({
        bearId: 'ursus-arctos',
        authorId: null,
        author: 'Ada',
        text: 'Hi',
      });

      expect(Comment.parse(created)).toMatchObject({
        bearId: 'ursus-arctos',
        authorId: null,
        author: 'Ada',
        text: 'Hi',
      });
      expect(await comments.findById(created.id)).toEqual(created);
    });

    it('returns null for an unknown id', async () => {
      const { comments } = await make();

      expect(await comments.findById(UNKNOWN_ID)).toBeNull();
    });

    it('refuses a comment for an unknown bear', async () => {
      const { comments } = await make();

      await expect(
        comments.create({
          bearId: 'no-such-bear',
          authorId: null,
          author: 'Ada',
          text: 'x',
        })
      ).rejects.toBeInstanceOf(NotFoundError);
    });

    it('lists only the comments of one bear, newest first', async () => {
      const { comments } = await make();
      await comments.create({
        bearId: 'ursus-arctos',
        authorId: null,
        author: 'Ada',
        text: 'first',
      });
      await comments.create({
        bearId: 'ailuropoda-melanoleuca',
        authorId: null,
        author: 'Bob',
        text: 'panda',
      });
      await comments.create({
        bearId: 'ursus-arctos',
        authorId: null,
        author: 'Cy',
        text: 'second',
      });

      const page = await comments.listByBear('ursus-arctos', PAGE);

      expect(page.items.map((comment) => comment.text)).toEqual([
        'second',
        'first',
      ]);
      expect(page.nextCursor).toBeNull();
    });

    it('pages through comments with the same createdAt without gaps or repeats', async () => {
      const { comments } = await make({ now: () => SAME_INSTANT });
      const created = await Promise.all(
        Array.from(
          { length: 45 },
          async (_unused, n) =>
            await comments.create({
              bearId: 'ursus-arctos',
              authorId: null,
              author: 'Ada',
              text: `comment ${n}`,
            })
        )
      );

      const first = await comments.listByBear('ursus-arctos', PAGE);
      const second = await comments.listByBear('ursus-arctos', {
        ...PAGE,
        cursor: nextCursor(first),
      });
      const third = await comments.listByBear('ursus-arctos', {
        ...PAGE,
        cursor: nextCursor(second),
      });

      expect([first, second, third].map((page) => page.items.length)).toEqual([
        20, 20, 5,
      ]);
      expect(third.nextCursor).toBeNull();
      const seen = [...first.items, ...second.items, ...third.items].map(
        (comment) => comment.id
      );
      expect(new Set(seen).size).toBe(45);
      expect(new Set(seen)).toEqual(new Set(created.map((c) => c.id)));
    });

    it('updates the report count and hides a comment from lists', async () => {
      const repos = await make();
      const { id } = await repos.comments.create({
        bearId: 'ursus-arctos',
        authorId: null,
        author: 'Ada',
        text: 'Hi',
      });
      const hiddenAt = '2026-01-01T00:00:00.000Z';

      const updated = await repos.comments.update(id, {
        reportCount: 3,
        hiddenAt,
      });

      expect(updated).toMatchObject({ id, reportCount: 3, hiddenAt });
      expect(await repos.comments.findById(id)).toEqual(updated);
      expect(
        (await repos.comments.listByBear('ursus-arctos', PAGE)).items
      ).toEqual([]);
      expect(
        await repos.comments.update(UNKNOWN_ID, {
          reportCount: 1,
          hiddenAt: null,
        })
      ).toBeNull();
    });

    it('runs work in a transaction and locks a row inside it', async () => {
      const repos = await make();
      const { id } = await repos.comments.create({
        bearId: 'ursus-arctos',
        authorId: null,
        author: 'Ada',
        text: 'Hi',
      });

      const result = await repos.transaction(async (tx) => {
        const locked = await tx.comments.findById(id, { lock: true });
        return await tx.comments.update(id, {
          reportCount: (locked?.reportCount ?? 0) + 1,
          hiddenAt: null,
        });
      });

      expect(result?.reportCount).toBe(1);
      expect((await repos.comments.findById(id))?.reportCount).toBe(1);
    });

    it('rejects a cursor with a date PostgreSQL cannot store', async () => {
      const { comments } = await make();
      const yearZero = Buffer.from(
        JSON.stringify({ createdAt: '0000-01-01T00:00:00Z', id: UNKNOWN_ID })
      ).toString('base64url');

      await expect(
        comments.listByBear('ursus-arctos', { ...PAGE, cursor: yearZero })
      ).rejects.toBeInstanceOf(InvalidCursorError);
    });

    it('deletes only own rows; a moderator deletes any row once', async () => {
      const { comments, users } = await make();
      const ada = await users.create({ email: 'ada@x.org', passwordHash: 'h' });
      const bob = await users.create({ email: 'bob@x.org', passwordHash: 'h' });
      const own = await comments.create({
        bearId: 'ursus-arctos',
        authorId: ada.id,
        author: 'ada',
        text: 'Hi',
      });
      const legacy = await comments.create({
        bearId: 'ursus-arctos',
        authorId: null,
        author: 'Old',
        text: 'Hi',
      });
      const moderator = { id: UNKNOWN_ID, role: 'moderator' as const };

      expect(await comments.delete(own.id, bob)).toBe(false);
      expect(await comments.delete(legacy.id, ada)).toBe(false);
      expect(await comments.delete(own.id, ada)).toBe(true);
      expect(await comments.delete(legacy.id, moderator)).toBe(true);
      expect(await comments.delete(legacy.id, moderator)).toBe(false);
      expect(await comments.findById(own.id)).toBeNull();
    });
  });

  describe(`${name}: comment events`, () => {
    it('appends with a per-bear seq starting at 1', async () => {
      const repos = await make();

      const seqs = await repos.transaction(async (tx) => [
        (await tx.events.append('ursus-arctos', 'comment.created', { n: 1 }))
          .seq,
        (await tx.events.append('ursus-arctos', 'comment.deleted', { n: 2 }))
          .seq,
        (
          await tx.events.append('ailuropoda-melanoleuca', 'comment.created', {
            n: 3,
          })
        ).seq,
      ]);

      expect(seqs).toEqual([1, 2, 1]);
    });

    it('returns events after a seq, in order', async () => {
      const repos = await make();
      await repos.transaction(async (tx) => {
        await tx.events.append('ursus-arctos', 'comment.created', { n: 1 });
        await tx.events.append('ursus-arctos', 'comment.deleted', { n: 2 });
      });

      expect(await repos.events.since('ursus-arctos', 1)).toEqual([
        {
          bearId: 'ursus-arctos',
          seq: 2,
          type: 'comment.deleted',
          data: { n: 2 },
        },
      ]);
      expect(await repos.events.latestSeq('ursus-arctos')).toBe(2);
      expect(await repos.events.latestSeq('ailuropoda-melanoleuca')).toBe(0);
    });
  });

  describe(`${name}: jobs`, () => {
    it('claims a queued job once and completes it', async () => {
      const { jobs } = await make();
      const id = await jobs.enqueue('test', { n: 1 });

      const job = await jobs.claim();

      expect(job).toEqual({ id, type: 'test', payload: { n: 1 }, attempts: 1 });
      expect((await jobs.find(id))?.status).toBe('running');
      expect(await jobs.claim()).toBeNull();
      await jobs.complete(id);
      expect((await jobs.find(id))?.status).toBe('done');
    });

    it('requeues a failure and gives up after three attempts', async () => {
      const { jobs } = await make();
      const id = await jobs.enqueue('test', {});

      const statuses = [];
      for (const attempt of [1, 2, 3]) {
        // eslint-disable-next-line no-await-in-loop -- attempts are sequential
        expect((await jobs.claim())?.attempts).toBe(attempt);
        // eslint-disable-next-line no-await-in-loop -- attempts are sequential
        statuses.push(await jobs.fail(id, `boom ${attempt}`, 0));
      }

      expect(statuses).toEqual(['queued', 'queued', 'dead']);
      expect(await jobs.find(id)).toMatchObject({
        status: 'dead',
        attempts: 3,
        lastError: 'boom 3',
        lockedAt: null,
      });
      expect(await jobs.claim()).toBeNull();
    });

    it('does not claim a job before its run_at', async () => {
      const { jobs } = await make();
      const id = await jobs.enqueue('test', {});
      await jobs.claim();
      await jobs.fail(id, 'later', 60_000);

      expect(await jobs.claim()).toBeNull();
    });

    it('releases a running job whose lease expired', async () => {
      const { jobs } = await make();
      const id = await jobs.enqueue('test', {});
      await jobs.claim();

      expect(await jobs.releaseExpired(60_000)).toBe(0);
      expect(await jobs.releaseExpired(0)).toBe(1);
      expect((await jobs.claim())?.id).toBe(id);
    });

    it('gives concurrent claims different jobs', async () => {
      const { jobs } = await make();
      await jobs.enqueue('test', { n: 1 });
      await jobs.enqueue('test', { n: 2 });

      const claimed = await Promise.all([jobs.claim(), jobs.claim()]);

      expect(new Set(claimed.map((job) => job?.id)).size).toBe(2);
    });
  });
}
