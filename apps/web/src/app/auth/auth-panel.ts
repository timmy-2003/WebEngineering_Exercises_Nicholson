import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { userMessage } from '../api/api-client';
import { AuthStore } from './auth-store';

@Component({
  selector: 'app-auth-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule],
  template: `
    <div class="auth-panel">
      @if (auth.me(); as me) {
        <p>
          Logged in as {{ me.email }}
          @if (me.role === 'moderator') {
            (moderator)
          }
        </p>
        <button type="button" [disabled]="busy()" (click)="logout()">
          Log out
        </button>
      } @else {
        <form (ngSubmit)="login()">
          <label for="auth-email">E-mail:</label>
          <input
            type="email"
            id="auth-email"
            name="email"
            autocomplete="username"
            required
            [(ngModel)]="email"
          />
          <label for="auth-password">Password:</label>
          <input
            type="password"
            id="auth-password"
            name="password"
            autocomplete="current-password"
            required
            [(ngModel)]="password"
          />
          <input type="submit" value="Log in" [disabled]="!canSubmit()" />
          <button type="button" [disabled]="!canSubmit()" (click)="register()">
            Register
          </button>
        </form>
      }
      @if (error(); as message) {
        <p class="error-message" role="alert">{{ message }}</p>
      }
    </div>
  `,
})
export class AuthPanel {
  protected readonly auth = inject(AuthStore);
  protected readonly email = signal('');
  protected readonly password = signal('');
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly canSubmit = computed(
    () => !this.busy() && this.email().trim() !== '' && this.password() !== ''
  );

  protected async login(): Promise<void> {
    await this.run(async () => {
      await this.auth.login(this.email(), this.password());
    }, 'Login failed. Please try again.');
  }

  protected async register(): Promise<void> {
    await this.run(async () => {
      await this.auth.register(this.email(), this.password());
    }, 'Registration failed. Please try again.');
  }

  protected async logout(): Promise<void> {
    await this.run(async () => {
      await this.auth.logout();
    }, 'Logout failed. Please try again.');
  }

  private async run(
    work: () => Promise<void>,
    fallback: string
  ): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      await work();
      this.password.set('');
    } catch (err) {
      this.error.set(userMessage(err, fallback));
    } finally {
      this.busy.set(false);
    }
  }
}
