import { createHash } from 'node:crypto';
import type { FastifyInstance } from 'fastify';

export const CACHE_PUBLIC = 'public, max-age=60, stale-while-revalidate=300';
export const CACHE_PRIVATE = 'private, no-cache';
export const CACHE_NONE = 'private, no-store';

declare module 'fastify' {
  interface FastifyContextConfig {
    httpCache?: typeof CACHE_PUBLIC | typeof CACHE_PRIVATE;
  }
}

const HTTP_OK = 200;
const HTTP_NOT_MODIFIED = 304;

export function etagFor(payload: string): string {
  return `"${createHash('sha1').update(payload).digest('base64url')}"`;
}

function matches(ifNoneMatch: string | undefined, etag: string): boolean {
  return (ifNoneMatch ?? '')
    .split(',')
    .some((tag) => tag.trim().replace(/^W\//v, '') === etag);
}

export function registerHttpCache(app: FastifyInstance): void {
  // Safe default: anything that does not opt in is never stored.
  app.addHook('onRequest', (_req, reply, done) => {
    void reply.header('cache-control', CACHE_NONE);
    done();
  });

  app.addHook('onSend', (req, reply, payload, done) => {
    const {
      routeOptions: {
        config: { httpCache: policy },
      },
    } = req;
    if (
      policy === undefined ||
      req.method !== 'GET' ||
      reply.statusCode !== HTTP_OK ||
      typeof payload !== 'string'
    ) {
      done(null, payload);
      return;
    }
    const etag = etagFor(payload);
    // The session plugin re-sends the cookie on every response of a logged-in
    // user; a shared cache must never store that.
    const loggedIn = req.session.userId !== undefined;
    void reply
      .header('cache-control', loggedIn ? CACHE_PRIVATE : policy)
      .header('etag', etag);
    if (matches(req.headers['if-none-match'], etag)) {
      void reply.code(HTTP_NOT_MODIFIED);
      done(null, '');
      return;
    }
    done(null, payload);
  });
}
