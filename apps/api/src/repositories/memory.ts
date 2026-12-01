import { randomUUID } from 'node:crypto';
import { ConflictError, NotFoundError } from '../errors.js';
import type { BearDetail } from '../schemas/bear.js';
import type { Comment } from '../schemas/comment.js';
import { decodeCursor, toPage, type CommentKey } from './cursor.js';
import {
  MAX_JOB_ATTEMPTS,
  type CommentEvent,
  type JobRow,
  type Repos,
  type User,
} from './types.js';

// (createdAt, id) compared like the database's row comparison.
function isBefore(row: CommentKey, key: CommentKey): boolean {
  return (
    row.createdAt < key.createdAt ||
    (row.createdAt === key.createdAt && row.id < key.id)
  );
}

function newestFirst(a: CommentKey, b: CommentKey): number {
  return Number(isBefore(a, b)) - Number(isBefore(b, a));
}

export function createMemoryRepos(
  options: { bears?: readonly BearDetail[]; now?: () => Date } = {}
): Repos {
  const bears = new Map((options.bears ?? []).map((bear) => [bear.id, bear]));
  const comments = new Map<string, Comment>();
  const users = new Map<string, User>();
  const events = new Map<string, CommentEvent[]>();
  const jobs = new Map<number, JobRow>();

  // Real clocks repeat milliseconds; keep creation order visible in createdAt.
  let lastMs = 0;
  const now =
    options.now ??
    ((): Date => {
      lastMs = Math.max(Date.now(), lastMs + 1);
      return new Date(lastMs);
    });

  const repos: Repos = {
    bears: {
      async list(q) {
        const needle = q?.toLowerCase();
        return await Promise.resolve(
          [...bears.values()]
            .filter(
              (bear) =>
                needle === undefined || bear.name.toLowerCase().includes(needle)
            )
            .sort((a, b) => a.binomial.localeCompare(b.binomial))
            .map(({ intro: _intro, ...bear }) => bear)
        );
      },
      async get(id) {
        return await Promise.resolve(bears.get(id) ?? null);
      },
      async upsertMany(records) {
        for (const record of records) {
          bears.set(record.id, record);
        }
        await Promise.resolve();
      },
    },

    comments: {
      async listByBear(bearId, { limit, cursor }) {
        const after = cursor === undefined ? undefined : decodeCursor(cursor);
        const rows = [...comments.values()]
          .filter(
            (comment) =>
              comment.bearId === bearId &&
              comment.hiddenAt === null &&
              (after === undefined || isBefore(comment, after))
          )
          .sort(newestFirst);
        return await Promise.resolve(toPage(rows, limit));
      },
      async findById(id) {
        return await Promise.resolve(comments.get(id) ?? null);
      },
      async create(input) {
        if (!bears.has(input.bearId)) {
          throw new NotFoundError('bear', input.bearId);
        }
        const comment: Comment = {
          id: randomUUID(),
          ...input,
          createdAt: now().toISOString(),
          reportCount: 0,
          hiddenAt: null,
        };
        comments.set(comment.id, comment);
        return await Promise.resolve(comment);
      },
      async delete(id, actor) {
        const comment = comments.get(id);
        const allowed =
          actor.role === 'moderator' || comment?.authorId === actor.id;
        return await Promise.resolve(allowed && comments.delete(id));
      },
      async update(id, patch) {
        const comment = comments.get(id);
        if (comment === undefined) {
          return null;
        }
        const updated = { ...comment, ...patch };
        comments.set(id, updated);
        return await Promise.resolve(updated);
      },
    },

    events: {
      async append(bearId, type, data) {
        const list = events.get(bearId) ?? [];
        const event = { bearId, seq: list.length + 1, type, data };
        events.set(bearId, [...list, event]);
        return await Promise.resolve(event);
      },
      async since(bearId, seq) {
        return await Promise.resolve(
          (events.get(bearId) ?? []).filter((event) => event.seq > seq)
        );
      },
      async latestSeq(bearId) {
        return await Promise.resolve(events.get(bearId)?.length ?? 0);
      },
    },

    jobs: {
      async enqueue(type, payload) {
        const id = jobs.size + 1;
        jobs.set(id, {
          id,
          type,
          payload,
          status: 'queued',
          attempts: 0,
          runAt: new Date().toISOString(),
          lockedAt: null,
          lastError: null,
        });
        return await Promise.resolve(id);
      },
      async claim() {
        const due = new Date().toISOString();
        const job = [...jobs.values()]
          .filter((row) => row.status === 'queued' && row.runAt <= due)
          .sort((a, b) => {
            const byRunAt = a.runAt.localeCompare(b.runAt);
            return byRunAt === 0 ? a.id - b.id : byRunAt;
          })
          .at(0);
        if (job === undefined) {
          return await Promise.resolve(null);
        }
        Object.assign(job, {
          status: 'running',
          lockedAt: new Date().toISOString(),
          attempts: job.attempts + 1,
        });
        const { id, type, payload, attempts } = job;
        return await Promise.resolve({ id, type, payload, attempts });
      },
      async complete(id) {
        const job = jobs.get(id);
        if (job !== undefined) {
          Object.assign(job, { status: 'done', lockedAt: null });
        }
        await Promise.resolve();
      },
      async fail(id, error, retryInMs) {
        const job = jobs.get(id);
        if (job === undefined) {
          throw new NotFoundError('job', String(id));
        }
        Object.assign(job, {
          status: job.attempts >= MAX_JOB_ATTEMPTS ? 'dead' : 'queued',
          runAt: new Date(Date.now() + retryInMs).toISOString(),
          lockedAt: null,
          lastError: error,
        });
        return await Promise.resolve(job.status);
      },
      async releaseExpired(leaseMs) {
        const cutoff = new Date(Date.now() - leaseMs).toISOString();
        const expired = [...jobs.values()].filter(
          (job) =>
            job.status === 'running' &&
            job.lockedAt !== null &&
            job.lockedAt <= cutoff
        );
        for (const job of expired) {
          Object.assign(job, { status: 'queued', lockedAt: null });
        }
        return await Promise.resolve(expired.length);
      },
      async find(id) {
        const job = jobs.get(id);
        return await Promise.resolve(job === undefined ? null : { ...job });
      },
    },

    users: {
      async create({ email, passwordHash, role = 'user' }) {
        if ([...users.values()].some((user) => user.email === email)) {
          throw new ConflictError('This e-mail address is already registered.');
        }
        const user: User = {
          id: randomUUID(),
          email,
          passwordHash,
          role,
          createdAt: now().toISOString(),
        };
        users.set(user.id, user);
        return await Promise.resolve(user);
      },
      async findByEmail(email) {
        return await Promise.resolve(
          [...users.values()].find((user) => user.email === email) ?? null
        );
      },
      async findById(id) {
        return await Promise.resolve(users.get(id) ?? null);
      },
    },

    // Single-threaded and without rollback: enough for tests, which never
    // depend on a rollback.
    transaction: async (work) => await work(repos),
  };
  return repos;
}
