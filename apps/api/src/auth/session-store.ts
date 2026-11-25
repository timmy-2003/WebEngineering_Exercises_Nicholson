import type { SessionStore } from '@fastify/session';
import { and, eq, gt, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { Session } from 'fastify';
import { sessions } from '../db/schema.js';

/** 8 hours: cookie Max-Age and the fallback expiry of a stored session. */
export const SESSION_MAX_AGE_MS = 28_800_000;

type Callback = (err?: unknown) => void;

function expiryOf(session: Session): Date {
  const {
    cookie: { expires },
  } = session;
  return expires instanceof Date || typeof expires === 'string'
    ? new Date(expires)
    : new Date(Date.now() + SESSION_MAX_AGE_MS);
}

// Stores sessions in the `sessions` table: sid, the session as jsonb, expiry.
// Logout (destroy) is a DELETE, so a copied cookie stops working at once.
export class PgSessionStore implements SessionStore {
  constructor(private readonly db: NodePgDatabase) {}

  set(sid: string, session: Session, callback: Callback): void {
    const row = { sid, sess: session, expire: expiryOf(session) };
    this.db
      .insert(sessions)
      .values(row)
      .onConflictDoUpdate({
        target: sessions.sid,
        set: { sess: row.sess, expire: row.expire },
      })
      .then(() => {
        callback();
      })
      .catch(callback);
  }

  get(
    sid: string,
    callback: (err: unknown, result?: Session | null) => void
  ): void {
    this.db
      .select({ sess: sessions.sess })
      .from(sessions)
      .where(and(eq(sessions.sid, sid), gt(sessions.expire, new Date())))
      .then(([row]) => {
        callback(null, row?.sess ?? null);
      })
      .catch(callback);
  }

  // Optimistic update used by @fastify/session: only overwrite the row if it
  // still holds the generation this request loaded.
  compareAndSet(
    sid: string,
    expectedGeneration: string,
    session: Session,
    callback: Callback
  ): void {
    this.db
      .update(sessions)
      .set({ sess: session, expire: expiryOf(session) })
      .where(
        and(
          eq(sessions.sid, sid),
          sql`coalesce(${sessions.sess}->'__fastifySessionMetadata'->>'generation', ${sessions.sid}) = ${expectedGeneration}`
        )
      )
      .returning({ sid: sessions.sid })
      .then((rows) => {
        if (rows.length === 0) {
          callback(
            Object.assign(
              new Error('The session does not exist or has changed'),
              {
                code: 'ENOENT',
              }
            )
          );
          return;
        }
        callback();
      })
      .catch(callback);
  }

  destroy(sid: string, callback: Callback): void {
    this.db
      .delete(sessions)
      .where(eq(sessions.sid, sid))
      .then(() => {
        callback();
      })
      .catch(callback);
  }
}
