import { NotFoundError } from '../errors.js';
import type { Actor } from '../auth/policy.js';
import type { CommentBus } from '../realtime/comment-bus.js';
import type {
  CommentEvent,
  CommentPage,
  Page,
  Repos,
  User,
} from '../repositories/types.js';
import type { Env } from '../schemas/env.js';
import type { Comment, NewComment } from '../schemas/comment.js';

export interface CommentService {
  list: (bearId: string, page: Page) => Promise<CommentPage>;
  get: (commentId: string) => Promise<Comment>;
  create: (bearId: string, input: NewComment, author: User) => Promise<Comment>;
  remove: (commentId: string, actor: Actor) => Promise<void>;
  report: (commentId: string) => Promise<Comment>;
  eventsSince: (bearId: string, seq: number) => Promise<CommentEvent[]>;
  latestEventSeq: (bearId: string) => Promise<number>;
}

const HIDE_AFTER_REPORTS = 3;
const MAX_AUTHOR_LENGTH = 80;

function displayName(email: string): string {
  return (email.split('@')[0] ?? email).slice(0, MAX_AUTHOR_LENGTH);
}

declare module 'fastify' {
  interface FastifyInstance {
    commentService: CommentService;
  }
}

// Read, increment in TypeScript, write. Safe only when the read locked the row.
async function addReport(
  { comments }: Repos,
  commentId: string,
  lock: boolean
): Promise<Comment> {
  const comment = await comments.findById(commentId, { lock });
  if (comment === null) {
    throw new NotFoundError('comment', commentId);
  }
  const reportCount = comment.reportCount + 1;
  const hiddenAt =
    comment.hiddenAt ??
    (reportCount >= HIDE_AFTER_REPORTS ? new Date().toISOString() : null);
  const updated = await comments.update(commentId, { reportCount, hiddenAt });
  if (updated === null) {
    throw new NotFoundError('comment', commentId);
  }
  return updated;
}

export function createCommentService(
  repos: Repos,
  reportMode: Env['REPORT_MODE'],
  bus: CommentBus
): CommentService {
  const { bears, comments, events } = repos;
  return {
    async list(bearId, page) {
      if ((await bears.get(bearId)) === null) {
        throw new NotFoundError('bear', bearId);
      }
      return await comments.listByBear(bearId, page);
    },

    async get(commentId) {
      const comment = await comments.findById(commentId);
      if (comment === null) {
        throw new NotFoundError('comment', commentId);
      }
      return comment;
    },

    async create(bearId, input, author) {
      const [comment, event] = await repos.transaction(async (tx) => {
        const created = await tx.comments.create({
          bearId,
          authorId: author.id,
          // Display name: the part before the @, so no e-mail address is public.
          author: displayName(author.email),
          ...input,
        });
        // Same transaction: no lost job, no job for a rolled-back comment.
        await tx.jobs.enqueue('moderate-comment', { commentId: created.id });
        return [
          created,
          await tx.events.append(bearId, 'comment.created', created),
        ] as const;
      });
      // After the commit, so a listener never announces a rolled-back row.
      bus.emit('comment', event);
      return comment;
    },

    async remove(commentId, actor) {
      const event = await repos.transaction(async (tx) => {
        const comment = await tx.comments.findById(commentId, { lock: true });
        if (comment === null || !(await tx.comments.delete(commentId, actor))) {
          throw new NotFoundError('comment', commentId);
        }
        return await tx.events.append(comment.bearId, 'comment.deleted', {
          id: commentId,
        });
      });
      bus.emit('comment', event);
    },

    eventsSince: async (bearId, seq) => await events.since(bearId, seq),
    latestEventSeq: async (bearId) => await events.latestSeq(bearId),

    async report(commentId) {
      if (reportMode === 'naive') {
        // Lost update: concurrent requests read the same count and each
        // writes count + 1.
        return await addReport(repos, commentId, false);
      }
      // The transaction boundary lives here, in the service: the row lock
      // from SELECT … FOR UPDATE is held until the UPDATE commits.
      return await repos.transaction(
        async (tx) => await addReport(tx, commentId, true)
      );
    },
  };
}
