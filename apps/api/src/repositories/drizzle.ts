import { and, asc, desc, eq, gt, ilike, isNull, sql } from 'drizzle-orm';
import type { NodePgQueryResultHKT } from 'drizzle-orm/node-postgres';
import type { PgDatabase } from 'drizzle-orm/pg-core';
import { bears, commentEvents, comments, jobs, users } from '../db/schema.js';
import { ConflictError, NotFoundError } from '../errors.js';
import type { Comment } from '../schemas/comment.js';
import { decodeCursor, toPage } from './cursor.js';
import {
  MAX_JOB_ATTEMPTS,
  type Job,
  type JobStatus,
  type Repos,
  type User,
} from './types.js';

const FOREIGN_KEY_VIOLATION = '23503';
const UNIQUE_VIOLATION = '23505';
const MS_PER_SECOND = 1000;

// User input inside LIKE: % and _ are text, not wildcards.
function escapeLike(text: string): string {
  return text.replace(/[\\%_]/gv, '\\$&');
}

const bearColumns = {
  id: bears.id,
  name: bears.name,
  binomial: bears.binomial,
  imageUrl: bears.imageUrl,
  range: bears.range,
};

type CommentRow = typeof comments.$inferSelect;

function toComment(row: CommentRow): Comment {
  return {
    ...row,
    createdAt: row.createdAt.toISOString(),
    hiddenAt: row.hiddenAt?.toISOString() ?? null,
  };
}

// Both the pool-backed database and a transaction handle.
type Executor = PgDatabase<NodePgQueryResultHKT>;

// Drizzle wraps driver errors, so the Postgres error code sits on the cause.
function hasPgCode(err: unknown, code: string): boolean {
  const cause = err instanceof Error ? err.cause : undefined;
  return (
    typeof cause === 'object' &&
    cause !== null &&
    'code' in cause &&
    cause.code === code
  );
}

type UserRow = typeof users.$inferSelect;

function toUser(row: UserRow): User {
  return { ...row, createdAt: row.createdAt.toISOString() };
}

export function createDrizzleRepos(db: Executor): Repos {
  return {
    bears: {
      async list(q) {
        return await db
          .select(bearColumns)
          .from(bears)
          .where(
            q === undefined
              ? undefined
              : ilike(bears.name, `%${escapeLike(q)}%`)
          )
          .orderBy(bears.binomial);
      },
      async get(id) {
        const [bear] = await db
          .select({ ...bearColumns, intro: bears.intro })
          .from(bears)
          .where(eq(bears.id, id));
        return bear ?? null;
      },
      async upsertMany(records) {
        if (records.length === 0) {
          return;
        }
        await db
          .insert(bears)
          .values([...records])
          .onConflictDoUpdate({
            target: bears.id,
            set: {
              name: sql`excluded.name`,
              binomial: sql`excluded.binomial`,
              imageUrl: sql`excluded.image_url`,
              range: sql`excluded.range`,
              intro: sql`excluded.intro`,
              fetchedAt: sql`now()`,
            },
          });
      },
    },

    comments: {
      async listByBear(bearId, { limit, cursor }) {
        const after = cursor === undefined ? undefined : decodeCursor(cursor);
        const rows = await db
          .select()
          .from(comments)
          .where(
            and(
              eq(comments.bearId, bearId),
              isNull(comments.hiddenAt),
              after === undefined
                ? undefined
                : sql`(${comments.createdAt}, ${comments.id}) < (${after.createdAt}::timestamptz, ${after.id}::uuid)`
            )
          )
          .orderBy(desc(comments.createdAt), desc(comments.id))
          .limit(limit + 1);
        return toPage(rows.map(toComment), limit);
      },
      async findById(id, { lock = false } = {}) {
        const query = db.select().from(comments).where(eq(comments.id, id));
        const [row] = lock ? await query.for('update') : await query;
        return row === undefined ? null : toComment(row);
      },
      async create(input) {
        try {
          const [row] = await db.insert(comments).values(input).returning();
          if (row === undefined) {
            throw new Error('INSERT … RETURNING returned no row');
          }
          return toComment(row);
        } catch (err) {
          if (hasPgCode(err, FOREIGN_KEY_VIOLATION)) {
            throw new NotFoundError('bear', input.bearId);
          }
          throw err;
        }
      },
      async delete(id, actor) {
        // DELETE … WHERE id = $1 [AND author_id = $2]: "not found or not yours"
        // in one statement, no gap between check and act.
        const deleted = await db
          .delete(comments)
          .where(
            and(
              eq(comments.id, id),
              actor.role === 'moderator'
                ? undefined
                : eq(comments.authorId, actor.id)
            )
          )
          .returning({ id: comments.id });
        return deleted.length > 0;
      },
      async update(id, { reportCount, hiddenAt }) {
        const [row] = await db
          .update(comments)
          .set({
            reportCount,
            hiddenAt: hiddenAt === null ? null : new Date(hiddenAt),
          })
          .where(eq(comments.id, id))
          .returning();
        return row === undefined ? null : toComment(row);
      },
    },

    users: {
      async create(input) {
        try {
          const [row] = await db.insert(users).values(input).returning();
          if (row === undefined) {
            throw new Error('INSERT … RETURNING returned no row');
          }
          return toUser(row);
        } catch (err) {
          // The UNIQUE constraint decides, not a SELECT before the INSERT (no race).
          if (hasPgCode(err, UNIQUE_VIOLATION)) {
            throw new ConflictError(
              'This e-mail address is already registered.'
            );
          }
          throw err;
        }
      },
      async findByEmail(email) {
        const [row] = await db
          .select()
          .from(users)
          .where(eq(users.email, email));
        return row === undefined ? null : toUser(row);
      },
      async findById(id) {
        const [row] = await db.select().from(users).where(eq(users.id, id));
        return row === undefined ? null : toUser(row);
      },
    },

    events: {
      async append(bearId, type, data) {
        // Row lock on the bear until commit: seqs of one bear commit in order.
        const [bumped] = await db
          .update(bears)
          .set({ eventSeq: sql`${bears.eventSeq} + 1` })
          .where(eq(bears.id, bearId))
          .returning({ seq: bears.eventSeq });
        if (bumped === undefined) {
          throw new NotFoundError('bear', bearId);
        }
        await db
          .insert(commentEvents)
          .values({ bearId, seq: bumped.seq, type, payload: data });
        return { bearId, seq: bumped.seq, type, data };
      },
      async since(bearId, seq) {
        const rows = await db
          .select()
          .from(commentEvents)
          .where(
            and(eq(commentEvents.bearId, bearId), gt(commentEvents.seq, seq))
          )
          .orderBy(asc(commentEvents.seq));
        return rows.map((row) => ({
          bearId: row.bearId,
          seq: row.seq,
          type: row.type,
          data: row.payload,
        }));
      },
      async latestSeq(bearId) {
        const [row] = await db
          .select({ seq: bears.eventSeq })
          .from(bears)
          .where(eq(bears.id, bearId));
        return row?.seq ?? 0;
      },
    },

    jobs: {
      async enqueue(type, payload) {
        const [row] = await db
          .insert(jobs)
          .values({ type, payload })
          .returning({ id: jobs.id });
        if (row === undefined) {
          throw new Error('INSERT … RETURNING returned no row');
        }
        return row.id;
      },
      async claim() {
        // SKIP LOCKED: a second worker skips the row the first one holds
        // instead of waiting for it, so both claim different jobs.
        const { rows } = await db.execute<{
          id: string;
          type: string;
          payload: unknown;
          attempts: number;
        }>(sql`
          UPDATE jobs
             SET status = 'running', locked_at = now(), attempts = attempts + 1
           WHERE id = (SELECT id FROM jobs
                        WHERE status = 'queued' AND run_at <= now()
                        ORDER BY run_at, id
                        LIMIT 1
                          FOR UPDATE SKIP LOCKED)
          RETURNING id, type, payload, attempts`);
        const [row] = rows;
        return row === undefined
          ? null
          : ({ ...row, id: Number(row.id) } satisfies Job);
      },
      async complete(id) {
        await db
          .update(jobs)
          .set({ status: 'done', lockedAt: null })
          .where(eq(jobs.id, id));
      },
      async fail(id, error, retryInMs) {
        const [row] = await db
          .update(jobs)
          .set({
            status: sql`CASE WHEN ${jobs.attempts} >= ${MAX_JOB_ATTEMPTS} THEN 'dead' ELSE 'queued' END`,
            runAt: sql`now() + make_interval(secs => ${retryInMs / MS_PER_SECOND})`,
            lockedAt: null,
            lastError: error,
          })
          .where(eq(jobs.id, id))
          .returning({ status: jobs.status });
        if (row === undefined) {
          throw new NotFoundError('job', String(id));
        }
        return row.status satisfies JobStatus;
      },
      async releaseExpired(leaseMs) {
        const released = await db
          .update(jobs)
          .set({ status: 'queued', lockedAt: null })
          .where(
            and(
              eq(jobs.status, 'running'),
              sql`${jobs.lockedAt} <= now() - make_interval(secs => ${leaseMs / MS_PER_SECOND})`
            )
          )
          .returning({ id: jobs.id });
        return released.length;
      },
      async find(id) {
        const [row] = await db.select().from(jobs).where(eq(jobs.id, id));
        return row === undefined
          ? null
          : {
              ...row,
              runAt: row.runAt.toISOString(),
              lockedAt: row.lockedAt?.toISOString() ?? null,
            };
      },
    },

    transaction: async (work) =>
      await db.transaction(async (tx) => await work(createDrizzleRepos(tx))),
  };
}
