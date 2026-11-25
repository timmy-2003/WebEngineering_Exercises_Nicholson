import { z } from 'zod';
import type { User } from '../repositories/types.js';

const MAX_EMAIL_LENGTH = 254;
const MIN_PASSWORD_LENGTH = 12;
const MAX_PASSWORD_LENGTH = 128;

// Canonical form first (trim, lower-case), then validate.
const Email = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email().max(MAX_EMAIL_LENGTH));

// NIST SP 800-63B-4: length only, no composition rules. `.strict()`: a `role`
// in the body is a 400 (mass assignment).
export const RegisterBody = z
  .object({
    email: Email,
    password: z
      .string()
      .min(
        MIN_PASSWORD_LENGTH,
        `password must be at least ${MIN_PASSWORD_LENGTH} characters`
      )
      .max(MAX_PASSWORD_LENGTH),
  })
  .strict();

export const LoginBody = z
  .object({
    email: Email,
    password: z.string().min(1).max(MAX_PASSWORD_LENGTH),
  })
  .strict();

export const PublicUser = z.object({
  id: z.uuid(),
  email: z.email(),
  role: z.enum(['user', 'moderator']),
});
export type PublicUser = z.infer<typeof PublicUser>;

export function toPublic({ id, email, role }: User): PublicUser {
  return { id, email, role };
}
