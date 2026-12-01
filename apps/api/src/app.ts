import { randomUUID } from 'node:crypto';
import cookie from '@fastify/cookie';
import session, { type SessionStore } from '@fastify/session';
import { SESSION_MAX_AGE_MS } from './auth/session-store.js';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import Fastify, {
  type FastifyInstance,
  type FastifyReply,
  type FastifyServerOptions,
} from 'fastify';
import {
  jsonSchemaTransform,
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
} from 'fastify-type-provider-zod';
import { AppError, RouteNotFoundError, toProblem } from './errors.js';
import { transformObject } from './openapi.js';
import { configPlugin } from './plugins/config.js';
import { registerHttpCache } from './plugins/http-cache.js';
import { registerSecurity } from './plugins/security.js';
import {
  describeError,
  RequestLogController,
} from './plugins/request-logging.js';
import { authRoutes } from './routes/auth.js';
import { bearRoutes } from './routes/bears.js';
import { commentRoutes } from './routes/comments.js';
import { commentStreamRoutes } from './routes/comment-stream.js';
import { createCommentBus } from './realtime/comment-bus.js';
import { debugRoutes } from './routes/debug.js';
import { healthRoutes } from './routes/health.js';
import { metricsRoutes } from './routes/metrics.js';
import type { Repos } from './repositories/types.js';
import type { Env } from './schemas/env.js';
import type { Problem } from './schemas/problem.js';
import { createAuthService } from './services/auth-service.js';
import { createBearService } from './services/bear-service.js';
import { createCommentService } from './services/comment-service.js';
import {
  createWikipediaClient,
  type WikipediaClient,
} from './upstream/wikipedia.js';

const HTTP_INTERNAL_SERVER_ERROR = 500;
const REQUEST_ID_HEADER = 'x-request-id';
const BODY_LIMIT_BYTES = 16_384; // 16 KiB
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iv;

export interface BuildAppOptions {
  env: Env;
  repos: Repos;
  ping: () => Promise<void>;
  logger?: FastifyServerOptions['logger'];
  /** PostgreSQL in server.ts; tests use the built-in memory store. */
  sessionStore?: SessionStore;
  /** Used by POST /api/bears/refresh; tests pass a fake. */
  wiki?: WikipediaClient;
}

async function sendProblem(
  reply: FastifyReply,
  problem: Problem
): Promise<FastifyReply> {
  return await reply
    .code(problem.status)
    .type('application/problem+json; charset=utf-8')
    .send(problem);
}

export async function buildApp(
  options: BuildAppOptions
): Promise<FastifyInstance> {
  const {
    env: { SESSION_SECRET: sessionSecret },
  } = options;
  if (sessionSecret === undefined) {
    throw new Error('SESSION_SECRET must be set (at least 32 characters)');
  }
  const app = Fastify({
    // The parser rejects bigger bodies (413) before any schema runs.
    bodyLimit: BODY_LIMIT_BYTES,
    // Open SSE streams never go idle; without this, close() waits for them.
    forceCloseConnections: true,
    logger: options.logger ?? false,
    logController: new RequestLogController(),
    requestIdHeader: false,
    genReqId: (req) => {
      const {
        headers: { 'x-request-id': incoming },
      } = req;
      return typeof incoming === 'string' && UUID.test(incoming)
        ? incoming
        : randomUUID();
    },
  }).withTypeProvider<ZodTypeProvider>();

  app.addHook('onRequest', (req, reply, done) => {
    void reply.header(REQUEST_ID_HEADER, req.id);
    done();
  });

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  app.removeContentTypeParser('text/plain');

  app.setErrorHandler(async (err, req, reply) => {
    const problem = toProblem(err, req.id);
    if (problem.status >= HTTP_INTERNAL_SERVER_ERROR) {
      if (err instanceof AppError) {
        req.log.error({ errType: err.name }, describeError(err));
      } else {
        req.log.error({ err }, 'request failed');
      }
    }
    return await sendProblem(reply, problem);
  });

  app.setNotFoundHandler(
    async (req, reply) =>
      await sendProblem(
        reply,
        toProblem(new RouteNotFoundError(req.method, req.url), req.id)
      )
  );

  await app.register(configPlugin, { env: options.env });

  await registerSecurity(app, options.env);
  registerHttpCache(app);

  // API docs only outside production (A02: no public Swagger UI).
  const docs = options.env.NODE_ENV !== 'production';
  // Registered before the routes so that it sees every route schema.
  await app.register(swagger, {
    openapi: {
      openapi: '3.1.0',
      info: {
        title: 'Bear API',
        version: options.env.APP_VERSION ?? 'dev',
      },
      tags: [
        { name: 'auth', description: 'Register, log in, log out' },
        { name: 'bears', description: 'Bear species (seeded from Wikipedia)' },
        { name: 'comments', description: 'Comments on a bear' },
        { name: 'health', description: 'Operations' },
      ],
    },
    transform: jsonSchemaTransform,
    transformObject,
  });
  // req.user, set by requireAuth.
  app.decorateRequest('user', null);
  await app.register(cookie);
  await app.register(session, {
    secret: sessionSecret,
    cookieName: 'sid',
    ...(options.sessionStore === undefined
      ? {}
      : { store: options.sessionStore }),
    saveUninitialized: false, // no cookie before login
    cookie: {
      httpOnly: true,
      path: '/',
      sameSite: 'lax',
      secure: options.env.NODE_ENV === 'production',
      maxAge: SESSION_MAX_AGE_MS,
    },
  });

  if (docs) {
    // staticCSP: the UI sends its own CSP that allows its scripts and styles.
    await app.register(swaggerUi, {
      routePrefix: '/api/docs',
      staticCSP: true,
    });
  }
  app.decorate('authService', createAuthService(options.repos.users));
  app.decorate(
    'bearService',
    createBearService(
      options.repos.bears,
      options.wiki ?? createWikipediaClient(options.env, globalThis.fetch),
      app.log
    )
  );
  const commentBus = createCommentBus();
  app.decorate('commentBus', commentBus);
  app.decorate(
    'commentService',
    createCommentService(options.repos, options.env.REPORT_MODE, commentBus)
  );

  await app.register(healthRoutes, { ping: options.ping });
  await app.register(metricsRoutes);
  await app.register(authRoutes);
  await app.register(bearRoutes);
  await app.register(commentRoutes);
  await app.register(commentStreamRoutes);
  if (options.env.ENABLE_DEBUG_ROUTES) {
    await app.register(debugRoutes);
  }

  return app;
}
