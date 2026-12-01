import type { FastifyPluginCallbackZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { authorize } from '../auth/authorize.js';
import { requireAuth } from '../auth/require-auth.js';
import {
  BearDetail,
  BearIdParams,
  BearList,
  BearListQuery,
} from '../schemas/bear.js';
import { CACHE_PUBLIC } from '../plugins/http-cache.js';
import { problemResponses } from '../schemas/problem.js';

export const bearRoutes: FastifyPluginCallbackZod = (app, _opts, done) => {
  app.get(
    '/api/bears',
    {
      config: { httpCache: CACHE_PUBLIC },
      schema: {
        tags: ['bears'],
        summary: 'List bears, optionally filtered by name',
        querystring: BearListQuery,
        response: {
          200: BearList,
          ...problemResponses('validation', 'internal'),
        },
      },
    },
    async (req) => ({
      items: await app.bearService.list(req.query.q),
      nextCursor: null,
    })
  );

  app.get(
    '/api/bears/:id',
    {
      config: { httpCache: CACHE_PUBLIC },
      schema: {
        tags: ['bears'],
        summary: 'Get one bear with its stored Wikipedia introduction',
        params: BearIdParams,
        response: {
          200: BearDetail,
          ...problemResponses('validation', 'not-found', 'internal'),
        },
      },
    },
    async (req) => await app.bearService.get(req.params.id)
  );

  app.post(
    '/api/bears/refresh',
    {
      schema: {
        tags: ['bears'],
        summary: 'Reload the bears from Wikipedia (moderators)',
        response: {
          200: z.object({ count: z.number().int().nonnegative() }),
          ...problemResponses(
            'unauthenticated',
            'forbidden',
            'upstream',
            'internal'
          ),
        },
      },
      preHandler: [requireAuth, authorize('bears:refresh')],
    },
    async () => ({ count: await app.bearService.refresh() })
  );

  done();
};
