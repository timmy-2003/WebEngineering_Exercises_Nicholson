import type { FastifyRequest } from 'fastify';
import { ForbiddenError, UnauthorizedError } from '../errors.js';
import { can, type Action } from './policy.js';

type LoadSubject = (
  req: FastifyRequest
) => Promise<{ authorId: string | null }>;

// One preHandler factory for every protected route. Runs after requireAuth,
// so a missing user is a 401 and not a 403.
export function authorize(action: Action, load?: LoadSubject) {
  return async (req: FastifyRequest): Promise<void> => {
    const subject = load === undefined ? undefined : await load(req);
    const verdict = can(req.user, action, subject);
    if (verdict === 'unauthenticated') {
      throw new UnauthorizedError();
    }
    if (verdict === 'forbidden') {
      throw new ForbiddenError();
    }
  };
}
