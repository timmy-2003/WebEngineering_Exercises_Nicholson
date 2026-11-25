import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { userMessage } from '../api/api-client';
import type { CommentDraft } from './comment';

@Component({
  selector: 'app-comment-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule],
  template: `
    <form class="comment-form" (ngSubmit)="submit()">
      <div class="flex-pair">
        <label for="comment">Your comment:</label>
        <input
          type="text"
          name="comment"
          id="comment"
          placeholder="Enter your comment"
          maxlength="2000"
          required
          [(ngModel)]="text"
        />
      </div>
      @if (error(); as message) {
        <p class="error-message" role="alert">{{ message }}</p>
      }
      <div>
        <input
          type="submit"
          [value]="saving() ? 'Saving...' : 'Submit comment'"
          [disabled]="!canSubmit()"
        />
      </div>
    </form>
  `,
})
export class CommentForm {
  readonly save = input.required<(draft: CommentDraft) => Promise<void>>();

  protected readonly text = signal('');
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly canSubmit = computed(
    () => !this.saving() && this.text().trim() !== ''
  );

  protected async submit(): Promise<void> {
    if (!this.canSubmit()) {
      return;
    }
    this.saving.set(true);
    this.error.set(null);
    try {
      await this.save()({ text: this.text().trim() });
      this.text.set('');
    } catch (err) {
      this.error.set(
        userMessage(err, 'Your comment could not be saved. Please try again.')
      );
    } finally {
      this.saving.set(false);
    }
  }
}
