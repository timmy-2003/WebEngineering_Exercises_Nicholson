// Attack test (Task 5): IDOR on DELETE /api/comments/:id (OWASP A01).
// The attack request is completely valid: a logged-in user, a well-formed
// UUID, no body. Validation lets it through; only authorisation stops it.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { createMemoryRepos } from '../../src/repositories/memory.js';
import type { Repos, User } from '../../src/repositories/types.js';
import { Comment } from '../../src/schemas/comment.js';
import { createUser, login, testApp, testBears } from '../helpers.js';

let app: FastifyInstance;
let repos: Repos;
let bob: User;
const cookies: Record<string, string> = {};

beforeEach(async () => {
  repos = createMemoryRepos({ bears: testBears });
  await createUser(repos, 'ada@x.org');
  bob = await createUser(repos, 'bob@x.org');
  await createUser(repos, 'mod@x.org', 'moderator');
  app = await testApp({ repos });
  cookies.ada = await login(app, 'ada@x.org');
  cookies.bob = await login(app, 'bob@x.org');
  cookies.mod = await login(app, 'mod@x.org');
});

afterEach(async () => {
  await app.close();
});

async function adaComment(): Promise<string> {
  const res = await app.inject({
    method: 'POST',
    url: '/api/bears/ursus-arctos/comments',
    headers: { cookie: cookies.ada },
    payload: { text: 'mine' },
  });
  return Comment.parse(res.json()).id;
}

async function remove(id: string, cookie?: string): Promise<number> {
  const res = await app.inject({
    method: 'DELETE',
    url: `/api/comments/${id}`,
    headers: cookie === undefined ? {} : { cookie },
  });
  return res.statusCode;
}

describe('IDOR: deleting someone else’s comment by its id', () => {
  it('Bob gets 403 and Ada’s comment survives', async () => {
    const id = await adaComment();

    expect(await remove(id, cookies.bob)).toBe(403);
    const after = await app.inject({
      method: 'GET',
      url: `/api/comments/${id}`,
    });
    expect(after.statusCode).toBe(200);
  });

  it('the row-level check holds even if the policy were skipped', async () => {
    const id = await adaComment();

    expect(await repos.comments.delete(id, bob)).toBe(false);
    expect(await repos.comments.findById(id)).not.toBeNull();
  });

  it('matrix: anonymous 401, author 204, other user 403, moderator 204', async () => {
    const ids = await Promise.all(
      [1, 2, 3, 4].map(async () => await adaComment())
    );
    const [anonymous, own, other, moderated] = ids.map((id) => id);

    expect([
      await remove(anonymous ?? ''),
      await remove(own ?? '', cookies.ada),
      await remove(other ?? '', cookies.bob),
      await remove(moderated ?? '', cookies.mod),
    ]).toEqual([401, 204, 403, 204]);
  });
});
