import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, Injectable, inject, signal } from '@angular/core';

export type DemoPage = 'window' | 'tree' | 'overflow-tab' | 'link-mapper';

const PAGES: readonly { readonly id: DemoPage; readonly label: string }[] = [
  { id: 'window', label: 'Window' },
  { id: 'tree', label: 'Tree' },
  { id: 'overflow-tab', label: 'Overflow tab' },
  { id: 'link-mapper', label: 'Link mapper' },
];

/** Which acceptance page is shown. Kept in the URL fragment, so a page can be linked to. */
@Injectable({ providedIn: 'root' })
export class DemoNavigation {
  private readonly view = inject(DOCUMENT).defaultView;

  readonly page = signal<DemoPage>(
    PAGES.find((page) => `#${page.id}` === this.view?.location.hash)?.id ?? 'window',
  );

  show(page: DemoPage): void {
    this.page.set(page);
    this.view?.history.replaceState(null, '', page === 'window' ? this.view.location.pathname : `#${page}`);
  }
}

/** Switches between the acceptance pages. Every page places it at the top of its panel. */
@Component({
  selector: 'demo-page-switch',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: flex;
      gap: 2px;
      margin-bottom: 0.9rem;
      padding: 2px;
      background: var(--mki-color-surface-muted);
      border: 1px solid var(--mki-color-border);
      border-radius: 8px;
    }
    button {
      flex: 1;
      padding: 0.3rem 0.65rem;
      color: var(--mki-color-muted);
      background: transparent;
      border: 0;
      border-radius: 6px;
      cursor: pointer;
    }
    button:focus-visible {
      outline: 2px solid var(--mki-color-accent);
      outline-offset: 1px;
    }
    button[aria-current='page'] {
      font-weight: 600;
      color: var(--mki-color-on-surface);
      background: var(--mki-color-surface);
      box-shadow: 0 1px 2px rgb(0 0 0 / 0.12);
    }
  `,
  template: `
    @for (page of pages; track page.id) {
      <button
        type="button"
        [attr.data-test]="'page-' + page.id"
        [attr.aria-current]="navigation.page() === page.id ? 'page' : null"
        (click)="navigation.show(page.id)"
      >
        {{ page.label }}
      </button>
    }
  `,
  host: { role: 'navigation', 'aria-label': 'Acceptance pages' },
})
export class PageSwitchComponent {
  protected readonly navigation = inject(DemoNavigation);
  protected readonly pages = PAGES;
}
