import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance, LightMyRequestResponse } from 'fastify';
import { loadEnv } from '../src/schemas/env.js';
import { testApp } from './helpers.js';

let app: FastifyInstance;

beforeEach(async () => {
  app = await testApp();
});

afterEach(async () => {
  await app.close();
});

async function badLogin(email: string): Promise<LightMyRequestResponse> {
  return await app.inject({
    method: 'POST',
    url: '/api/auth/login',
    payload: { email, password: 'wrong password!!' },
  });
}

describe('hardening', () => {
  it('11th login for one e-mail is a 429 Problem; other e-mails still get 401', async () => {
    const attempts = await Promise.all(
      Array.from({ length: 10 }, async () => await badLogin('ada@x.org'))
    );
    expect(attempts.map((res) => res.statusCode)).toEqual(
      Array.from({ length: 10 }, () => 401)
    );
    const blocked = await badLogin('ada@x.org');

    expect(blocked.statusCode).toBe(429);
    expect(blocked.headers['retry-after']).toBeDefined();
    expect(blocked.headers['content-type']).toMatch(
      /application\/problem\+json/v
    );
    expect((await badLogin('bob@x.org')).statusCode).toBe(401);
  });

  it('sends the security headers', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/bears' });

    expect(res.headers['content-security-policy']).toContain(
      "default-src 'self'"
    );
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('serves no API docs in production', async () => {
    const prod = await testApp({ env: loadEnv({ NODE_ENV: 'production' }) });
    const res = await prod.inject({ method: 'GET', url: '/api/docs' });
    await prod.close();

    expect(res.statusCode).toBe(404);
  });

  it('rejects a body over 16 KiB with 413', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: { email: 'a@x.org', password: 'x'.repeat(20_000) },
    });

    expect(res.statusCode).toBe(413);
  });
});
