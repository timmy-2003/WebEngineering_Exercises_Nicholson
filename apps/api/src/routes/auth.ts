import type { FastifyPluginCallbackZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { currentUser, requireAuth } from '../auth/require-auth.js';
import {
  LoginBody,
  PublicUser,
  RegisterBody,
  toPublic,
} from '../schemas/auth.js';
import {
  LOGIN_RATE_LIMIT,
  loginRateLimitKey,
  RATE_LIMIT_WINDOW,
  REGISTER_RATE_LIMIT,
} from '../plugins/security.js';
import { problemResponses } from '../schemas/problem.js';

const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;

export const authRoutes: FastifyPluginCallbackZod = (app, _opts, done) => {
  app.post(
    '/api/auth/register',
    {
      config: {
        rateLimit: { max: REGISTER_RATE_LIMIT, timeWindow: RATE_LIMIT_WINDOW },
      },
      schema: {
        tags: ['auth'],
        summary: 'Register a user (role is always "user")',
        body: RegisterBody,
        response: {
          [HTTP_CREATED]: PublicUser,
          ...problemResponses(
            'validation',
            'conflict',
            'unsupported-media-type',
            'rate-limited',
            'internal'
          ),
        },
      },
    },
    async (req, reply) => {
      const user = await app.authService.register(
        req.body.email,
        req.body.password
      );
      return await reply.code(HTTP_CREATED).send(user);
    }
  );

  app.post(
    '/api/auth/login',
    {
      config: {
        rateLimit: {
          max: LOGIN_RATE_LIMIT,
          timeWindow: RATE_LIMIT_WINDOW,
          hook: 'preHandler', // after body parsing: the key needs the e-mail
          keyGenerator: loginRateLimitKey,
        },
      },
      schema: {
        tags: ['auth'],
        summary: 'Log in; sets the session cookie "sid"',
        body: LoginBody,
        response: {
          200: PublicUser,
          ...problemResponses(
            'validation',
            'unauthenticated',
            'unsupported-media-type',
            'rate-limited',
            'internal'
          ),
        },
      },
    },
    async (req) => {
      const user = await app.authService.verify(
        req.body.email,
        req.body.password
      );
      // New session id after login: defence against session fixation.
      await req.session.regenerate();
      req.session.set('userId', user.id);
      return toPublic(user);
    }
  );

  app.post(
    '/api/auth/logout',
    {
      schema: {
        tags: ['auth'],
        summary: 'Log out; deletes the session on the server',
        response: {
          [HTTP_NO_CONTENT]: z.null().describe('No content'),
          ...problemResponses('internal'),
        },
      },
    },
    async (req, reply) => {
      await req.session.destroy();
      return await reply
        .clearCookie('sid', { path: '/' })
        .code(HTTP_NO_CONTENT)
        .send(null);
    }
  );

  app.get(
    '/api/auth/me',
    {
      preHandler: requireAuth,
      schema: {
        tags: ['auth'],
        summary: 'The logged-in user',
        response: {
          200: PublicUser,
          ...problemResponses('unauthenticated', 'internal'),
        },
      },
    },
    (req) => toPublic(currentUser(req))
  );

  done();
};
