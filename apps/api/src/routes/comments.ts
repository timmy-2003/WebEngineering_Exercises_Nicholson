import type { FastifyPluginCallbackZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { authorize } from '../auth/authorize.js';
import { currentUser, requireAuth } from '../auth/require-auth.js';
import { BearIdParams } from '../schemas/bear.js';
import {
  Comment,
  CommentIdParams,
  CommentList,
  CommentListQuery,
  NewComment,
} from '../schemas/comment.js';
import { CACHE_PRIVATE } from '../plugins/http-cache.js';
import { problemResponses } from '../schemas/problem.js';

const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;

export const commentRoutes: FastifyPluginCallbackZod = (app, _opts, done) => {
  app.get(
    '/api/bears/:id/comments',
    {
      config: { httpCache: CACHE_PRIVATE },
      schema: {
        tags: ['comments'],
        summary: 'List the comments of a bear, newest first',
        params: BearIdParams,
        querystring: CommentListQuery,
        response: {
          200: CommentList,
          ...problemResponses('validation', 'not-found', 'internal'),
        },
      },
    },
    async (req) => await app.commentService.list(req.params.id, req.query)
  );

  app.post(
    '/api/bears/:id/comments',
    {
      schema: {
        tags: ['comments'],
        summary: 'Add a comment to a bear (login required)',
        params: BearIdParams,
        body: NewComment,
        response: {
          [HTTP_CREATED]: Comment,
          ...problemResponses(
            'validation',
            'unauthenticated',
            'not-found',
            'unsupported-media-type',
            'internal'
          ),
        },
      },
      // Order matters: authenticate first, then the policy decides.
      preHandler: [requireAuth, authorize('comment:create')],
    },
    async (req, reply) => {
      const comment = await app.commentService.create(
        req.params.id,
        req.body,
        currentUser(req)
      );
      return await reply
        .code(HTTP_CREATED)
        .header('location', `/api/comments/${comment.id}`)
        .send(comment);
    }
  );

  app.get(
    '/api/comments/:commentId',
    {
      config: { httpCache: CACHE_PRIVATE },
      schema: {
        tags: ['comments'],
        summary: 'Get one comment',
        params: CommentIdParams,
        response: {
          200: Comment,
          ...problemResponses('validation', 'not-found', 'internal'),
        },
      },
    },
    async (req) => await app.commentService.get(req.params.commentId)
  );

  app.post(
    '/api/comments/:commentId/report',
    {
      schema: {
        tags: ['comments'],
        summary: 'Report a comment; it is hidden after three reports',
        params: CommentIdParams,
        response: {
          200: Comment,
          ...problemResponses('validation', 'not-found', 'internal'),
        },
      },
    },
    async (req) => await app.commentService.report(req.params.commentId)
  );

  app.delete(
    '/api/comments/:commentId',
    {
      schema: {
        tags: ['comments'],
        summary: 'Delete a comment (its author or a moderator)',
        params: CommentIdParams,
        response: {
          [HTTP_NO_CONTENT]: z.null().describe('No content'),
          ...problemResponses(
            'validation',
            'unauthenticated',
            'forbidden',
            'not-found',
            'internal'
          ),
        },
      },
      preHandler: [
        requireAuth,
        authorize(
          'comment:delete',
          async (r) =>
            await app.commentService.get(
              CommentIdParams.parse(r.params).commentId
            )
        ),
      ],
    },
    async (req, reply) => {
      await app.commentService.remove(req.params.commentId, currentUser(req));
      return await reply.code(HTTP_NO_CONTENT).send(null);
    }
  );

  done();
};
