import { setTimeout as sleep } from 'node:timers/promises';
import { pino } from 'pino';
import { createDatabase } from './db/database.js';
import { createHandlers } from './jobs/handlers.js';
import { runNext } from './jobs/run.js';
import { createDrizzleRepos } from './repositories/drizzle.js';
import { loadEnv } from './schemas/env.js';

// Visibility timeout: a job still running after this was left by a dead worker.
const LEASE_MS = 30_000;
const POLL_MS = 1000;
const MAINTENANCE_MS = 10_000;

const env = loadEnv();
const log = pino(
  env.LOG_FORMAT === 'pretty' ? { transport: { target: 'pino-pretty' } } : {}
);
const database = createDatabase(env);
const repos = createDrizzleRepos(database.db);
const handlers = createHandlers();

const stop = new AbortController();
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    log.info({ signal }, 'finishing the current job, then stopping');
    stop.abort();
  });
}

async function maintain(): Promise<void> {
  const released = await repos.jobs.releaseExpired(LEASE_MS);
  if (released > 0) {
    log.warn({ released }, 'released jobs of a dead worker');
  }
}

log.info('worker started');
let nextMaintenance = 0;
/* eslint-disable no-await-in-loop -- one job at a time, by design */
while (!stop.signal.aborted) {
  try {
    if (Date.now() >= nextMaintenance) {
      await maintain();
      nextMaintenance = Date.now() + MAINTENANCE_MS;
    }
    if (!(await runNext(repos, handlers, log))) {
      await sleep(POLL_MS);
    }
  } catch (err) {
    log.error({ err }, 'worker loop failed');
    await sleep(POLL_MS);
  }
}
/* eslint-enable no-await-in-loop */
await database.close();
