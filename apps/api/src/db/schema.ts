import { sql } from 'drizzle-orm';
import type { Session } from 'fastify';
import {
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';

export const bears = pgTable('bears', {
  id: text().primaryKey(),
  name: text().notNull(),
  binomial: text().notNull().unique(),
  imageUrl: text('image_url'),
  range: text().notNull().default(''),
  intro: text().notNull().default(''),
  fetchedAt: timestamp('fetched_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const comments = pgTable(
  'comments',
  {
    id: uuid()
      .primaryKey()
      .default(sql`uuidv7()`),
    bearId: text('bear_id')
      .notNull()
      .references(() => bears.id, { onDelete: 'cascade' }),
    // Null for comments written before login existed; only moderators delete those.
    authorId: uuid('author_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    author: text().notNull(),
    text: text().notNull(),
    // Precision 3 matches JS Date, so a createdAt cursor round-trips exactly.
    createdAt: timestamp('created_at', { withTimezone: true, precision: 3 })
      .notNull()
      .defaultNow(),
    reportCount: integer('report_count').notNull().default(0),
    hiddenAt: timestamp('hidden_at', { withTimezone: true, precision: 3 }),
  },
  (table) => [
    // Serves the keyset query: WHERE bear_id = ? ORDER BY created_at, id.
    index('comments_bear_created_idx').on(
      table.bearId,
      table.createdAt,
      table.id
    ),
    check('comments_report_count_nonnegative', sql`${table.reportCount} >= 0`),
    check(
      'comments_author_length',
      sql`char_length(${table.author}) BETWEEN 1 AND 80`
    ),
    check(
      'comments_text_length',
      sql`char_length(${table.text}) BETWEEN 1 AND 2000`
    ),
  ]
);

export const users = pgTable(
  'users',
  {
    id: uuid()
      .primaryKey()
      .default(sql`uuidv7()`),
    email: text().notNull().unique(),
    passwordHash: text('password_hash').notNull(),
    role: text({ enum: ['user', 'moderator'] })
      .notNull()
      .default('user'),
    createdAt: timestamp('created_at', { withTimezone: true, precision: 3 })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check('users_role_valid', sql`${table.role} IN ('user', 'moderator')`),
  ]
);

// Server-side sessions for @fastify/session (see auth/session-store.ts).
export const sessions = pgTable(
  'sessions',
  {
    sid: text().primaryKey(),
    sess: jsonb().$type<Session>().notNull(),
    expire: timestamp({ withTimezone: true, precision: 3 }).notNull(),
  },
  (table) => [index('sessions_expire_idx').on(table.expire)]
);
