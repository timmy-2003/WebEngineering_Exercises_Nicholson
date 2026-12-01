import type { Repos } from '../repositories/types.js';
import type { JobHandlers } from './handlers.js';

const BASE_BACKOFF_MS = 10_000;
const GROWTH = 2;
const MIN_FACTOR = 0.9;
const MAX_FACTOR = 1.1;

interface Log {
  info: (obj: object, msg: string) => void;
  error: (obj: object, msg: string) => void;
}

/** 10 s × 2^attempts, ±10 %, so failed jobs do not retry in lockstep. */
export function backoffMs(attempts: number, random = Math.random): number {
  const jitter = MIN_FACTOR + random() * (MAX_FACTOR - MIN_FACTOR);
  return Math.round(BASE_BACKOFF_MS * GROWTH ** attempts * jitter);
}

/** Claims and runs one job; false if none was due. */
export async function runNext(
  repos: Repos,
  handlers: JobHandlers,
  log: Log,
  backoff = backoffMs
): Promise<boolean> {
  const job = await repos.jobs.claim();
  if (job === null) {
    return false;
  }
  try {
    const { [job.type]: handler } = handlers;
    if (handler === undefined) {
      throw new Error(`no handler for job type "${job.type}"`);
    }
    await handler(job.payload, repos);
    // At-least-once: a crash before this line runs the job again.
    await repos.jobs.complete(job.id);
    log.info({ job: job.id, type: job.type }, 'job done');
  } catch (err) {
    const status = await repos.jobs.fail(
      job.id,
      String(err),
      backoff(job.attempts)
    );
    log.error({ job: job.id, type: job.type, status, err }, 'job failed');
  }
  return true;
}
