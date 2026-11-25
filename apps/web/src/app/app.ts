import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { AuthPanel } from './auth/auth-panel';
import { AuthStore } from './auth/auth-store';
import { SearchForm } from './search/search-form';

@Component({
  selector: 'app-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AuthPanel, RouterLink, RouterOutlet, SearchForm],
  templateUrl: './app.html',
})
export class App {
  constructor() {
    void inject(AuthStore).load();
  }

  protected readonly relatedArticles = [
    'The trouble with Bees',
    'The trouble with Otters',
    'The trouble with Penguins',
    'The trouble with Octopi',
    'The trouble with Lemurs',
  ] as const;
}
