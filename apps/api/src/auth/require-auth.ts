import type { FastifyRequest } from 'fastify';
import { UnauthorizedError } from '../errors.js';
import type { User } from '../repositories/types.js';

declare module 'fastify' {
  interface Session {
    userId?: string;
  }
  interface FastifyRequest {
    user: User | null;
  }
}

// The one place that turns the session cookie into a user (authentication).
// Runs as a preHandler: after validation, before the handler.
export async function requireAuth(req: FastifyRequest): Promise<void> {
  const {
    session: { userId },
  } = req;
  const user =
    userId === undefined ? null : await req.server.authService.findUser(userId);
  if (user === null) {
    throw new UnauthorizedError();
  }
  req.setDecorator('user', user);
}

/** For handlers behind requireAuth. */
export function currentUser(req: FastifyRequest): User {
  const { user } = req;
  if (user === null) {
    throw new UnauthorizedError();
  }
  return user;
}
