import { EventEmitter } from 'node:events';
import type { CommentEvent } from '../repositories/types.js';

export type CommentBus = EventEmitter<{ comment: [CommentEvent] }>;

declare module 'fastify' {
  interface FastifyInstance {
    commentBus: CommentBus;
  }
}

// In-process only: subscribers on another API instance never hear these events.
export function createCommentBus(): CommentBus {
  const bus: CommentBus = new EventEmitter();
  // One listener per open stream; the default limit of 10 would warn.
  bus.setMaxListeners(0);
  return bus;
}
