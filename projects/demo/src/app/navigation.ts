import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, Injectable, Type, inject, signal } from '@angular/core';

export interface DemoPage {
  /** Also the URL fragment that opens the page. */
  readonly id: string;
  readonly label: string;
  /** On demand, to keep the page and its component of the library out of the initial bundle. */
  readonly load: () => Promise<Type<unknown>>;
}

/** To add a page, write its component and add it here. The first one is shown when the URL names none. */
const PAGES: readonly DemoPage[] = [
  {
    id: 'window',
    label: 'Window',
    load: () => import('./window-page.component').then((m) => m.WindowPageComponent),
  },
  {
    id: 'tree',
    label: 'Tree',
    load: () => import('./tree-page.component').then((m) => m.TreePageComponent),
  },
  {
    id: 'overflow-tab',
    label: 'Overflow tab',
    load: () => import('./overflow-tab-page.component').then((m) => m.OverflowTabPageComponent),
  },
  {
    id: 'link-mapper',
    label: 'Link mapper',
    load: () => import('./link-mapper-page.component').then((m) => m.LinkMapperPageComponent),
  },
  {
    id: 'facet-filter',
    label: 'Facet filter',
    load: () => import('./facet-filter-page.component').then((m) => m.FacetFilterPageComponent),
  },
];

/** Which acceptance page is shown. Kept in the URL fragment, so a page can be linked to. */
@Injectable({ providedIn: 'root' })
export class DemoNavigation {
  private readonly view = inject(DOCUMENT).defaultView;

  /** The chosen page. */
  readonly page = signal(PAGES.find((page) => `#${page.id}` === this.view?.location.hash) ?? PAGES[0]);
  /** What is on screen: the previous page until the chosen one is loaded, `null` before the first. */
  readonly component = signal<Type<unknown> | null>(null);

  constructor() {
    void this.load();
  }

  show(page: DemoPage): void {
    this.page.set(page);
    this.view?.history.replaceState(null, '', page === PAGES[0] ? this.view.location.pathname : `#${page.id}`);
    void this.load();
  }

  private async load(): Promise<void> {
    const page = this.page();
    const component = await page.load();
    // Another page may have been chosen in the meantime, and may even be on screen already.
    if (page === this.page()) {
      this.component.set(component);
    }
  }
}

/** Switches between the acceptance pages. Every page places it at the top of its panel. */
@Component({
  selector: 'demo-page-switch',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: flex;
      flex-wrap: wrap;
      gap: 2px;
      margin-bottom: 0.9rem;
      padding: 2px;
      background: var(--mki-color-surface-muted);
      border: 1px solid var(--mki-color-border);
      border-radius: 8px;
    }
    button {
      flex: auto;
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
        [attr.aria-current]="navigation.page() === page ? 'page' : null"
        (click)="navigation.show(page)"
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
