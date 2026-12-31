import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';

import { COMPONENT_REGISTRY, GUIDE_PAGES } from './registry/components.registry';
import { SiteStyleMode, SiteThemeService } from './services/site-theme.service';
import { TocScrubberComponent } from './shared/toc-scrubber.component';

@Component({
  selector: 'site-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, TocScrubberComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'onEscape()',
  },
  template: `
    <header class="topbar">
      <div class="topbar-inner">
        <div class="topbar-left">
          @if (isDocRoute()) {
            <button
              type="button"
              class="px-btn px-btn-sm menu-btn"
              aria-label="Toggle navigation menu"
              [attr.aria-expanded]="drawerOpen()"
              (click)="drawerOpen.set(!drawerOpen())"
            >
              MENU
            </button>
          }
          <a class="brand" routerLink="/" (click)="drawerOpen.set(false)">
            <span class="brand-mark" aria-hidden="true"></span>
            <span class="brand-name">MKI-NG</span>
          </a>
          <nav class="top-links" aria-label="Primary">
            <a routerLink="/docs/installation" routerLinkActive="is-active">Docs</a>
            <a routerLink="/components/window" routerLinkActive="is-active">Components</a>
          </nav>
        </div>

        <div class="topbar-right">
          <button
            type="button"
            class="px-btn px-btn-sm"
            [attr.aria-label]="theme.theme() === 'light' ? 'Switch to dark theme' : 'Switch to light theme'"
            (click)="theme.toggleTheme()"
          >
            {{ theme.theme() === 'light' ? 'DARK' : 'LIGHT' }}
          </button>

          <a
            class="px-btn px-btn-sm gh-link"
            href="https://www.npmjs.com/package/@mki-ng/components"
            target="_blank"
            rel="noopener noreferrer"
          >
            NPM
          </a>
          <a
            class="px-btn px-btn-sm gh-link"
            href="https://github.com/doristien1208/mki-ng-tools-components"
            target="_blank"
            rel="noopener noreferrer"
          >
            GITHUB
          </a>
        </div>
      </div>
    </header>

    @if (isDocRoute()) {
      @if (drawerOpen()) {
        <div class="drawer-backdrop" (click)="drawerOpen.set(false)"></div>
      }
      <div class="doc-shell">
        <aside class="sidebar" [attr.data-open]="drawerOpen() ? '' : null" aria-label="Documentation navigation">
          <div class="nav-group">
            <div class="nav-heading">GETTING STARTED</div>
            <ul class="nav-list">
              @for (page of guides; track page.id) {
                <li>
                  <a
                    [routerLink]="page.path"
                    routerLinkActive="is-active"
                    (click)="drawerOpen.set(false)"
                  >
                    <span class="nav-bullet" aria-hidden="true"></span>
                    <span>{{ page.title }}</span>
                  </a>
                </li>
              }
            </ul>
          </div>

          <div class="nav-group">
            <div class="nav-heading">COMPONENTS ({{ components.length }})</div>
            <ul class="nav-list">
              @for (comp of components; track comp.id) {
                <li>
                  <a
                    [routerLink]="comp.path"
                    routerLinkActive="is-active"
                    (click)="drawerOpen.set(false)"
                  >
                    <span class="nav-bullet" aria-hidden="true"></span>
                    <span>{{ comp.title }}</span>
                  </a>
                </li>
              }
            </ul>
          </div>

          <div class="sidebar-foot">
            <span class="px-badge">Angular 19 to 22</span>
            <span class="px-badge">MIT</span>
            <a
              class="px-btn px-btn-sm sidebar-gh"
              href="https://www.npmjs.com/package/@mki-ng/components"
              target="_blank"
              rel="noopener noreferrer"
              (click)="drawerOpen.set(false)"
            >
              NPM
            </a>
            <a
              class="px-btn px-btn-sm sidebar-gh"
              href="https://github.com/doristien1208/mki-ng-tools-components"
              target="_blank"
              rel="noopener noreferrer"
              (click)="drawerOpen.set(false)"
            >
              GITHUB
            </a>
          </div>
        </aside>

        <main class="doc-main">
          @if (isComponentRoute()) {
            <div class="style-dock">
              <div class="style-switch" role="group" aria-label="Component stylesheet mode">
                @for (mode of styleModes; track mode.id) {
                  <button
                    type="button"
                    class="seg-btn"
                    [attr.aria-pressed]="theme.styleMode() === mode.id"
                    [attr.title]="mode.title"
                    (click)="theme.setStyleMode(mode.id)"
                  >
                    {{ mode.label }}
                  </button>
                }
              </div>
            </div>
          }
          <router-outlet />
        </main>

        <site-toc-scrubber />
      </div>
    } @else {
      <main class="landing-main">
        <router-outlet />
      </main>
    }
  `,
  styles: `
    .topbar {
      position: sticky;
      top: 0;
      z-index: 60;
      height: var(--site-header-h);
      background: var(--site-surface);
      border-bottom: 2px solid var(--site-border);
    }

    .topbar-inner {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
      height: 100%;
      max-width: 1400px;
      margin: 0 auto;
      padding: 0 1.25rem;
    }

    .topbar-left,
    .topbar-right {
      display: flex;
      align-items: center;
      gap: 0.75rem;
    }

    .menu-btn {
      display: none;
    }

    .brand {
      display: inline-flex;
      align-items: center;
      gap: 0.55rem;
      text-decoration: none;
    }

    .brand-mark {
      width: 16px;
      height: 16px;
      background: var(--site-accent);
      border: 2px solid var(--site-border);
      box-shadow: 2px 2px 0 var(--site-border);
    }

    .brand-name {
      font: 700 15px / 1 var(--site-font-pixel);
      letter-spacing: 0.04em;
    }

    .top-links {
      display: flex;
      align-items: center;
      gap: 0.25rem;
      margin-left: 0.5rem;
    }

    .top-links a {
      padding: 0.3rem 0.6rem;
      font: 600 13px / 1 var(--site-font-mono);
      text-decoration: none;
      color: var(--site-muted);
      border: 2px solid transparent;
    }

    .top-links a:hover,
    .top-links a.is-active {
      color: var(--site-ink);
      background: var(--site-surface-muted);
      border-color: var(--site-border);
    }

    .style-dock {
      position: fixed;
      top: calc(var(--site-header-h) + 14px);
      right: 16px;
      z-index: 45;
    }

    .style-switch {
      display: inline-flex;
      border: 2px solid var(--site-border);
      box-shadow: var(--site-shadow-sm);
      background: var(--site-surface);
    }

    @media (max-width: 1220px) {
      .style-dock {
        position: sticky;
        top: calc(var(--site-header-h) + 10px);
        right: auto;
        display: flex;
        justify-content: flex-end;
        margin-bottom: 0.75rem;
        pointer-events: none;
      }

      .style-switch {
        pointer-events: auto;
      }
    }

    .seg-btn {
      min-height: 26px;
      padding: 0.2rem 0.5rem;
      border: 0;
      border-right: 1.5px solid var(--site-border);
      background: transparent;
      color: var(--site-muted);
      font: 700 10px / 1 var(--site-font-pixel);
      cursor: pointer;
    }

    .seg-btn:last-child {
      border-right: 0;
    }

    .seg-btn:hover {
      color: var(--site-ink);
      background: var(--site-surface-muted);
    }

    .seg-btn[aria-pressed='true'] {
      color: var(--site-on-accent);
      background: var(--site-accent);
    }

    .doc-shell {
      display: grid;
      grid-template-columns: var(--site-sidebar-w) minmax(0, 1fr);
      max-width: 1400px;
      margin: 0 auto;
      min-height: calc(100dvh - var(--site-header-h));
    }

    .sidebar {
      position: sticky;
      top: var(--site-header-h);
      height: calc(100dvh - var(--site-header-h));
      display: flex;
      flex-direction: column;
      gap: 1.5rem;
      padding: 1.5rem 1rem;
      background: var(--site-bg);
      border-right: 2px solid var(--site-border);
      overflow-y: auto;
    }

    .nav-heading {
      margin-bottom: 0.5rem;
      padding: 0 0.5rem;
      font: 700 10px / 1.2 var(--site-font-pixel);
      color: var(--site-muted);
      letter-spacing: 0.05em;
    }

    .nav-list {
      margin: 0;
      padding: 0;
      list-style: none;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    .nav-list a {
      display: flex;
      align-items: center;
      gap: 0.55rem;
      padding: 0.45rem 0.6rem;
      text-decoration: none;
      font: 500 14px / 1.3 var(--site-font-sans);
      color: var(--site-muted);
      border: 2px solid transparent;
    }

    .nav-list a:hover {
      color: var(--site-ink);
      background: var(--site-surface);
      border-color: var(--site-border-soft);
    }

    .nav-list a.is-active {
      color: var(--site-ink);
      font-weight: 600;
      background: var(--site-surface);
      border-color: var(--site-border);
      box-shadow: var(--site-shadow-sm);
    }

    .nav-bullet {
      width: 6px;
      height: 6px;
      background: var(--site-border-soft);
      flex: none;
    }

    .nav-list a.is-active .nav-bullet {
      background: var(--site-accent);
    }

    .sidebar-foot {
      margin-top: auto;
      padding-top: 1rem;
      border-top: 1.5px dashed var(--site-border-soft);
      display: flex;
      gap: 0.4rem;
      flex-wrap: wrap;
    }

    .sidebar-gh {
      display: none;
      width: 100%;
      margin-top: 0.25rem;
    }

    .doc-main {
      min-width: 0;
      width: 100%;
      max-width: 960px;
      padding: 2rem 3.75rem 4rem 2.5rem;
    }

    .landing-main {
      min-height: calc(100dvh - var(--site-header-h));
    }

    .drawer-backdrop {
      display: none;
    }

    @media (max-width: 767px) {
      .menu-btn {
        display: inline-flex;
      }

      .top-links,
      .gh-link {
        display: none;
      }

      .sidebar-gh {
        display: inline-flex;
      }

      .doc-shell {
        grid-template-columns: 1fr;
      }

      .sidebar {
        position: fixed;
        left: 0;
        top: var(--site-header-h);
        z-index: 55;
        width: 248px;
        visibility: hidden;
        transform: translateX(-100%);
        transition: transform 120ms steps(4), visibility 0s 120ms;
      }

      .sidebar[data-open] {
        visibility: visible;
        transform: translateX(0);
        transition: transform 120ms steps(4), visibility 0s;
      }

      .drawer-backdrop {
        display: block;
        position: fixed;
        inset: var(--site-header-h) 0 0 0;
        z-index: 50;
        background: rgb(0 0 0 / 0.45);
      }

      .doc-main {
        padding: 1.5rem 1rem 3rem;
      }
    }
  `,
})
export class AppComponent {
  protected readonly theme = inject(SiteThemeService);
  protected readonly guides = GUIDE_PAGES;
  protected readonly components = COMPONENT_REGISTRY;
  protected readonly drawerOpen = signal(false);

  protected readonly styleModes: readonly {
    readonly id: SiteStyleMode;
    readonly label: string;
    readonly title: string;
  }[] = [
    { id: 'pixel', label: 'PIXEL', title: 'mki.css + minimalist pixel theme overrides' },
    { id: 'default', label: 'DEF', title: 'Stock mki.css without site overrides' },
    { id: 'raw', label: 'RAW', title: 'Disable mki.css completely (headless behavior only)' },
  ];

  readonly #router = inject(Router);
  readonly #url = signal(this.#router.url);
  protected readonly isDocRoute = computed(() => {
    const path = this.#url().split(/[?#]/)[0];
    return path !== '' && path !== '/';
  });
  protected readonly isComponentRoute = computed(() => {
    const path = this.#url().split(/[?#]/)[0];
    return path.startsWith('/components/');
  });

  constructor() {
    this.#router.events
      .pipe(filter((event): event is NavigationEnd => event instanceof NavigationEnd))
      .subscribe((event) => {
        this.#url.set(event.urlAfterRedirects);
        this.drawerOpen.set(false);
        if (!this.isComponentRoute() && this.theme.styleMode() !== 'pixel') {
          this.theme.setStyleMode('pixel');
        }
      });
  }

  protected onEscape(): void {
    if (this.drawerOpen()) {
      this.drawerOpen.set(false);
    }
  }
}
