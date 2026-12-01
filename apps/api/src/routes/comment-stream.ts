import type { FastifyPluginCallbackZod } from 'fastify-type-provider-zod';
import type { CommentEvent } from '../repositories/types.js';
import { BearIdParams } from '../schemas/bear.js';
import { problemResponses } from '../schemas/problem.js';

const HTTP_OK = 200;
const HEARTBEAT_MS = 15_000;
const RETRY_MS = 3000;
const MAX_BUFFERED_BYTES = 1_048_576;

function lastEventId(header: string | string[] | undefined): number | null {
  const seq = Number(header);
  return typeof header === 'string' && Number.isInteger(seq) && seq >= 0
    ? seq
    : null;
}

export const commentStreamRoutes: FastifyPluginCallbackZod = (
  app,
  _opts,
  done
) => {
  app.get(
    '/api/bears/:id/comments/stream',
    {
      schema: {
        tags: ['comments'],
        summary: 'Server-Sent Events: comment.created and comment.deleted',
        params: BearIdParams,
        response: problemResponses('validation', 'not-found', 'internal'),
      },
    },
    async (req, reply) => {
      const {
        params: { id: bearId },
      } = req;
      await app.bearService.get(bearId);

      reply.hijack();
      const { raw: res } = reply;
      // Headers set by hooks so far (helmet, CORS, request id).
      for (const [name, value] of Object.entries(reply.getHeaders())) {
        if (value !== undefined) {
          res.setHeader(name, value);
        }
      }
      res.writeHead(HTTP_OK, {
        'content-type': 'text/event-stream; charset=utf-8',
        'cache-control': 'no-cache, no-transform',
        'x-accel-buffering': 'no',
      });
      res.write(`retry: ${RETRY_MS}\n\n`);

      let sent = 0;
      let live = false;
      const early: CommentEvent[] = [];
      const send = (event: CommentEvent): void => {
        if (event.seq <= sent) {
          return;
        }
        ({ seq: sent } = event);
        const ok = res.write(
          `id: ${event.seq}\nevent: ${event.type}\ndata: ${JSON.stringify(event.data)}\n\n`
        );
        // A slow client is cut off; EventSource reconnects and catches up.
        if (!ok && res.writableLength > MAX_BUFFERED_BYTES) {
          res.destroy();
        }
      };
      const onEvent = (event: CommentEvent): void => {
        if (event.bearId !== bearId) {
          return;
        }
        if (live) {
          send(event);
        } else {
          early.push(event);
        }
      };

      // Subscribe before reading the backlog, so nothing falls in between.
      app.commentBus.on('comment', onEvent);
      const beat = setInterval(() => {
        res.write(': ping\n\n');
      }, HEARTBEAT_MS);
      req.raw.on('close', () => {
        clearInterval(beat);
        app.commentBus.off('comment', onEvent);
      });

      const seen = lastEventId(req.headers['last-event-id']);
      try {
        if (seen === null) {
          // An id without data sets the browser's Last-Event-ID without an
          // event, so a reconnect before the first comment still catches up.
          sent = await app.commentService.latestEventSeq(bearId);
          res.write(`id: ${sent}\n\n`);
        } else {
          sent = seen;
          (await app.commentService.eventsSince(bearId, seen)).forEach(send);
        }
      } catch (err) {
        // The reply is hijacked, so no error response: drop the connection and
        // let EventSource reconnect.
        req.log.error({ err }, 'comment stream catch-up failed');
        res.destroy();
        return;
      }
      early.forEach(send);
      live = true;
    }
  );

  done();
};
