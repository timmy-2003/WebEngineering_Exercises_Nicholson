import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { RateLimitedError } from '../errors.js';
import type { Env } from '../schemas/env.js';

const CORS_MAX_AGE_SECONDS = 600;
const REQUEST_ID_HEADER = 'x-request-id';
const MS_PER_SECOND = 1000;

/** Login: 10 attempts per minute per IP and e-mail. Register: 10 per minute per IP. */
export const LOGIN_RATE_LIMIT = 10;
export const REGISTER_RATE_LIMIT = 10;
export const RATE_LIMIT_WINDOW = '1 minute';

// Key by IP and e-mail: one attacker cannot lock everyone out, and one IP
// cannot try every account at full speed. Needs the parsed body, so the
// login route runs the limit in preHandler, not onRequest.
export function loginRateLimitKey(req: FastifyRequest): string {
  const { body } = req;
  const email =
    typeof body === 'object' &&
    body !== null &&
    'email' in body &&
    typeof body.email === 'string'
      ? body.email.trim().toLowerCase()
      : '';
  return `${req.ip}:${email}`;
}

export async function registerSecurity(
  app: FastifyInstance,
  env: Env
): Promise<void> {
  // Security headers; the CSP is the second layer against XSS (slide 34).
  await app.register(helmet, {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        imgSrc: ["'self'", 'https://upload.wikimedia.org'],
        connectSrc: ["'self'"],
        objectSrc: ["'none'"],
        frameAncestors: ["'none'"],
      },
    },
  });

  // Allow-list from the environment, never "*"; credentials for the cookie.
  await app.register(cors, {
    origin: env.CORS_ORIGINS,
    methods: ['GET', 'POST', 'DELETE'],
    allowedHeaders: ['content-type', REQUEST_ID_HEADER],
    exposedHeaders: ['location', REQUEST_ID_HEADER],
    credentials: true,
    maxAge: CORS_MAX_AGE_SECONDS,
  });

  // Only routes with `config.rateLimit` are limited (login, register).
  await app.register(rateLimit, {
    global: false,
    errorResponseBuilder: (_req, context) =>
      new RateLimitedError(Math.ceil(context.ttl / MS_PER_SECOND)),
  });
}
