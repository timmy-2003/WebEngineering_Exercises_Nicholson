import { pino } from 'pino';
import { z } from 'zod';
import { hashPassword } from '../auth/password.js';
import { createDatabase } from '../db/database.js';
import { ConflictError } from '../errors.js';
import { createDrizzleRepos } from '../repositories/drizzle.js';
import { loadEnv } from '../schemas/env.js';
import { fetchBearsFromWikipedia } from '../services/fetch-bears.js';
import { createWikipediaClient } from '../upstream/wikipedia.js';

const env = loadEnv();
const log = pino(
  env.LOG_FORMAT === 'pretty' ? { transport: { target: 'pino-pretty' } } : {}
);
const database = createDatabase(env);
const repos = createDrizzleRepos(database.db);

const MODERATOR_EMAIL = 'moderator@bears.example';
const MIN_PASSWORD_LENGTH = 12;
const moderatorPassword = z
  .string({ error: 'SEED_MODERATOR_PASSWORD must be set' })
  .min(MIN_PASSWORD_LENGTH)
  .parse(process.env.SEED_MODERATOR_PASSWORD);

// One moderator for Task 3; already there after the first seed.
async function seedModerator(): Promise<void> {
  try {
    await repos.users.create({
      email: MODERATOR_EMAIL,
      passwordHash: await hashPassword(moderatorPassword),
      role: 'moderator',
    });
    log.info(`seeded moderator ${MODERATOR_EMAIL}`);
  } catch (err) {
    if (!(err instanceof ConflictError)) {
      throw err;
    }
    log.info(`moderator ${MODERATOR_EMAIL} already exists`);
  }
}

try {
  await seedModerator();
  const bears = await fetchBearsFromWikipedia(
    createWikipediaClient(env, globalThis.fetch),
    log
  );
  await repos.bears.upsertMany(bears);
  log.info(`seeded ${bears.length} bears`);
} catch (err) {
  log.error({ err }, 'seed failed');
  process.exitCode = 1;
} finally {
  await database.close();
}
