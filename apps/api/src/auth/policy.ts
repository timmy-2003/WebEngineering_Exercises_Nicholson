import type { Role } from '../repositories/types.js';

// Authorisation as one pure function: unit-testable without HTTP, and the
// only place that knows the rules. Handlers never check roles themselves.
export interface Actor {
  id: string;
  role: Role;
}

export type Action = 'comment:create' | 'comment:delete' | 'bears:refresh';

export type Verdict = 'allow' | 'unauthenticated' | 'forbidden';

export function can(
  actor: Actor | null,
  action: Action,
  subject?: { authorId: string | null }
): Verdict {
  if (actor === null) {
    return 'unauthenticated'; // 401
  }
  switch (action) {
    case 'comment:create':
      return 'allow';
    case 'comment:delete':
      if (actor.role === 'moderator') {
        return 'allow'; // RBAC
      }
      // Ownership; a missing subject or a comment without author is denied.
      return subject?.authorId === actor.id ? 'allow' : 'forbidden'; // 403
    case 'bears:refresh':
      return actor.role === 'moderator' ? 'allow' : 'forbidden';
  }
}
