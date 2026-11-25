import { hashPassword, verifyPassword } from '../auth/password.js';
import { UnauthorizedError } from '../errors.js';
import type { User, UserRepository } from '../repositories/types.js';
import { toPublic, type PublicUser } from '../schemas/auth.js';

export interface AuthService {
  register: (email: string, password: string) => Promise<PublicUser>;
  /** Same error for an unknown e-mail and a wrong password. */
  verify: (email: string, password: string) => Promise<User>;
  findUser: (id: string) => Promise<User | null>;
}

declare module 'fastify' {
  interface FastifyInstance {
    authService: AuthService;
  }
}

export function createAuthService(users: UserRepository): AuthService {
  return {
    async register(email, password) {
      const passwordHash = await hashPassword(password);
      return toPublic(await users.create({ email, passwordHash }));
    },

    async verify(email, password) {
      const user = await users.findByEmail(email);
      // Verify first, also for an unknown e-mail, so both take the same time.
      const ok = await verifyPassword(user?.passwordHash, password);
      if (user === null || !ok) {
        throw new UnauthorizedError('Invalid credentials');
      }
      return user;
    },

    async findUser(id) {
      return await users.findById(id);
    },
  };
}
