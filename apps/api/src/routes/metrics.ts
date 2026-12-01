import type { FastifyPluginCallbackZod } from 'fastify-type-provider-zod';

export const metricsRoutes: FastifyPluginCallbackZod = (app, _opts, done) => {
  app.get('/metrics', { schema: { hide: true } }, () => ({
    cache: app.bearService.cacheStats(),
  }));
  done();
};
