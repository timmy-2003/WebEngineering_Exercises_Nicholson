import { z } from 'zod';
import { BearId } from './bear.js';

const MAX_AUTHOR_LENGTH = 80;
const MAX_TEXT_LENGTH = 2000;
const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;

// The author comes from the session, never from the body (`.strict()`).
export const NewComment = z
  .object({
    text: z
      .string()
      .trim()
      .min(1, 'text must not be empty')
      .max(
        MAX_TEXT_LENGTH,
        `text must be at most ${MAX_TEXT_LENGTH} characters`
      ),
  })
  .strict();
export type NewComment = z.infer<typeof NewComment>;

export const Comment = z.object({
  id: z.uuid(),
  authorId: z.uuid().nullable(),
  author: z.string().min(1).max(MAX_AUTHOR_LENGTH),
  text: z.string(),
  bearId: BearId,
  createdAt: z.iso.datetime(),
  reportCount: z.number().int().nonnegative(),
  hiddenAt: z.iso.datetime().nullable(),
});
export type Comment = z.infer<typeof Comment>;

export const CommentList = z.object({
  items: z.array(Comment),
  nextCursor: z.string().nullable(),
});

export const CommentListQuery = z.object({
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(MAX_PAGE_SIZE)
    .default(DEFAULT_PAGE_SIZE),
  // Allow-list: a cursor is base64url.
  cursor: z
    .string()
    .regex(/^[A-Za-z0-9_\-]{1,200}$/v)
    .optional(),
});

export const CommentIdParams = z.object({
  commentId: z.uuid(),
});
