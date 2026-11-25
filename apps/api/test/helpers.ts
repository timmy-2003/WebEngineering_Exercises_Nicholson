import type { FastifyInstance } from 'fastify';
import { buildApp, type BuildAppOptions } from '../src/app.js';
import { hashPassword } from '../src/auth/password.js';
import { createMemoryRepos } from '../src/repositories/memory.js';
import type { Repos, Role, User } from '../src/repositories/types.js';
import type { BearDetail } from '../src/schemas/bear.js';
import { loadEnv } from '../src/schemas/env.js';

export const TEST_SESSION_SECRET = 'test-session-secret-change-me-0123456789';

export const testEnv = loadEnv({
  USER_AGENT: 'BearApp/0.1 (test)',
  SESSION_SECRET: TEST_SESSION_SECRET,
});

export const testBears: BearDetail[] = [
  {
    id: 'ailuropoda-melanoleuca',
    name: 'Giant panda',
    binomial: 'Ailuropoda melanoleuca',
    imageUrl: 'https://upload.wikimedia.org/panda.jpg',
    range: 'Central China',
    intro: 'The giant panda is a bear species endemic to China.',
  },
  {
    id: 'ursus-arctos',
    name: 'Brown bear',
    binomial: 'Ursus arctos',
    imageUrl: null,
    range: 'Eurasia and North America',
    intro: 'The brown bear is big.',
  },
];

export async function testApp(
  options: Partial<BuildAppOptions> & { bears?: BearDetail[] } = {}
): Promise<FastifyInstance> {
  const { bears = testBears, env = testEnv, ...rest } = options;
  return await buildApp({
    env: { ...env, SESSION_SECRET: env.SESSION_SECRET ?? TEST_SESSION_SECRET },
    repos: createMemoryRepos({ bears }),
    ping: async () => {
      await Promise.resolve();
    },
    ...rest,
  });
}

export const TEST_PASSWORD = 'correct horse battery staple';

export async function createUser(
  repos: Repos,
  email: string,
  role: Role = 'user'
): Promise<User> {
  return await repos.users.create({
    email,
    passwordHash: await hashPassword(TEST_PASSWORD),
    role,
  });
}

/** Logs in and returns the `sid=…` pair for a `cookie` header. */
export async function login(
  app: FastifyInstance,
  email: string,
  password = TEST_PASSWORD
): Promise<string> {
  const res = await app.inject({
    method: 'POST',
    url: '/api/auth/login',
    payload: { email, password },
  });
  const [setCookie] = [res.headers['set-cookie']].flat();
  if (res.statusCode !== 200 || setCookie === undefined) {
    throw new Error(`login failed: ${res.statusCode} ${res.body}`);
  }
  return setCookie.split(';')[0] ?? '';
}
