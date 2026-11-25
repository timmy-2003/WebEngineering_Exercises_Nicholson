import { Injectable, signal } from '@angular/core';
import { getMe, login, logout, register, type Me } from '../api/api-client';

// Who is logged in, for the UI only. The server decides what is allowed.
@Injectable({ providedIn: 'root' })
export class AuthStore {
  private readonly current = signal<Me | null>(null);
  readonly me = this.current.asReadonly();

  async load(): Promise<void> {
    this.current.set(await getMe().catch(() => null));
  }

  async login(email: string, password: string): Promise<void> {
    this.current.set(await login(email, password));
  }

  async register(email: string, password: string): Promise<void> {
    await register(email, password);
    await this.login(email, password);
  }

  async logout(): Promise<void> {
    await logout();
    this.current.set(null);
  }
}
