import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance, LightMyRequestResponse } from 'fastify';
import { Problem } from '../src/schemas/problem.js';
import { PublicUser } from '../src/schemas/auth.js';
import { createMemoryRepos } from '../src/repositories/memory.js';
import type { Repos } from '../src/repositories/types.js';
import {
  createUser,
  login,
  TEST_PASSWORD,
  testApp,
  testBears,
} from './helpers.js';

let app: FastifyInstance;
let repos: Repos;

beforeEach(async () => {
  repos = createMemoryRepos({ bears: testBears });
  app = await testApp({ repos });
});

afterEach(async () => {
  await app.close();
});

async function register(
  payload: Record<string, unknown>
): Promise<LightMyRequestResponse> {
  return await app.inject({
    method: 'POST',
    url: '/api/auth/register',
    payload,
  });
}

describe('POST /api/auth/register', () => {
  it('201 with public fields; stores only an argon2id hash', async () => {
    const res = await register({
      email: ' Ada@X.org ',
      password: TEST_PASSWORD,
    });

    expect(res.statusCode).toBe(201);
    expect(PublicUser.strict().parse(res.json())).toMatchObject({
      email: 'ada@x.org',
      role: 'user',
    });
    const user = await repos.users.findByEmail('ada@x.org');
    expect(user?.passwordHash).toMatch(/^\$argon2id\$v=19\$m=65536,t=3,p=4\$/v);
  });

  it('a duplicate e-mail (any case) is a 409 Problem', async () => {
    await register({ email: 'ada@x.org', password: TEST_PASSWORD });
    const res = await register({ email: 'ADA@x.org', password: TEST_PASSWORD });

    expect(res.statusCode).toBe(409);
    expect(res.headers['content-type']).toMatch(/application\/problem\+json/v);
  });

  it('rejects role in the body (mass assignment) and short passwords', async () => {
    const withRole = await register({
      email: 'eve@x.org',
      password: TEST_PASSWORD,
      role: 'moderator',
    });
    const short = await register({ email: 'eve@x.org', password: 'short' });

    expect(withRole.statusCode).toBe(400);
    expect(short.statusCode).toBe(400);
    expect(await repos.users.findByEmail('eve@x.org')).toBeNull();
  });
});

describe('login, me, logout', () => {
  it('session cookie flags; /me; logout invalidates the old cookie', async () => {
    await createUser(repos, 'ada@x.org');
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: 'ADA@x.org', password: TEST_PASSWORD },
    });
    expect(res.statusCode).toBe(200);
    const setCookie = String(res.headers['set-cookie']);
    expect(setCookie).toMatch(/^sid=/v);
    expect(setCookie).toMatch(/HttpOnly/iv);
    expect(setCookie).toMatch(/SameSite=Lax/iv);

    const sid = setCookie.split(';')[0] ?? '';
    const me = await app.inject({
      method: 'GET',
      url: '/api/auth/me',
      headers: { cookie: sid },
    });
    expect(me.json()).toMatchObject({ email: 'ada@x.org', role: 'user' });

    const out = await app.inject({
      method: 'POST',
      url: '/api/auth/logout',
      headers: { cookie: sid },
    });
    expect(out.statusCode).toBe(204);
    const after = await app.inject({
      method: 'GET',
      url: '/api/auth/me',
      headers: { cookie: sid },
    });
    expect(after.statusCode).toBe(401);
  });

  it('unknown e-mail and wrong password get the same 401', async () => {
    await createUser(repos, 'ada@x.org');
    const wrong = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: 'ada@x.org', password: 'wrong password!!' },
    });
    const unknown = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: 'nobody@x.org', password: TEST_PASSWORD },
    });

    expect(wrong.statusCode).toBe(401);
    expect(unknown.statusCode).toBe(401);
    expect(Problem.parse(wrong.json()).detail).toBe('Invalid credentials');
    expect(Problem.parse(unknown.json()).detail).toBe('Invalid credentials');
  });

  it('login issues a new session id (no fixation)', async () => {
    await createUser(repos, 'ada@x.org');
    const first = await login(app, 'ada@x.org');
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      headers: { cookie: first },
      payload: { email: 'ada@x.org', password: TEST_PASSWORD },
    });

    expect(String(res.headers['set-cookie']).split(';')[0]).not.toBe(first);
  });
});
