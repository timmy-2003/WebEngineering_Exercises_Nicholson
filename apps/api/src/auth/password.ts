import { randomBytes } from 'node:crypto';
import argon2 from 'argon2';

// RFC 9106, second recommended option (also the node-argon2 defaults).
const OPTIONS = {
  type: argon2.argon2id,
  memoryCost: 65_536, // KiB = 64 MiB
  timeCost: 3,
  parallelism: 4,
} as const;

const DUMMY_SECRET_BYTES = 32;

export async function hashPassword(password: string): Promise<string> {
  return await argon2.hash(password, OPTIONS);
}

// Hashed once on first use: an unknown e-mail costs the same as a wrong password.
let dummyHash: Promise<string> | undefined = undefined;

export async function verifyPassword(
  hash: string | undefined,
  password: string
): Promise<boolean> {
  dummyHash ??= hashPassword(randomBytes(DUMMY_SECRET_BYTES).toString('hex'));
  const ok = await argon2.verify(hash ?? (await dummyHash), password);
  return hash !== undefined && ok;
}
