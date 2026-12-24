import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';

import { SiteTocService } from '../services/site-toc.service';

/**
 * Floating right-edge chapter scrubber inspired by compact chat index rails:
 * - Collapsed: a slim 28px vertical pixel bar with one horizontal tick per heading.
 * - Expanded (hover / focus / click): opens a compact floating index popover to the left.
 */
@Component({
  selector: 'site-toc-scrubber',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (toc.headings().length) {
      <nav
        class="scrubber-root"
        aria-label="On this page"
        [attr.data-open]="open() ? '' : null"
        (mouseenter)="hovering.set(true)"
        (mouseleave)="hovering.set(false)"
        (focusin)="focused.set(true)"
        (focusout)="onFocusOut($event)"
        (keydown.escape)="close()"
      >
        @if (open()) {
          <div class="scrubber-panel" role="region" aria-label="Page sections">
            <div class="scrubber-title">ON THIS PAGE</div>
            <ul class="scrubber-list">
              @for (item of toc.headings(); track item.id) {
                <li>
                  <button
                    type="button"
                    class="scrubber-link"
                    [attr.aria-current]="toc.activeId() === item.id ? 'true' : null"
                    (click)="jump(item.id)"
                  >
                    <span class="scrubber-marker" aria-hidden="true">{{
                      toc.activeId() === item.id ? '▸' : '·'
                    }}</span>
                    <span class="scrubber-text">{{ item.label }}</span>
                  </button>
                </li>
              }
            </ul>
          </div>
        }
        <button
          type="button"
          class="scrubber-rail"
          aria-label="Toggle page sections"
          [attr.aria-expanded]="open()"
          (click)="pinnedOpen.set(!pinnedOpen())"
        >
          @for (item of toc.headings(); track item.id) {
            <span
              class="scrubber-tick"
              [attr.data-active]="toc.activeId() === item.id ? '' : null"
            ></span>
          }
        </button>
      </nav>
    }
  `,
  styles: `
    .scrubber-root {
      position: fixed;
      right: 16px;
      top: 50%;
      transform: translateY(-50%);
      z-index: 40;
      display: flex;
      align-items: center;
    }

    .scrubber-rail {
      position: relative;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 7px;
      width: 28px;
      padding: 12px 0;
      background: var(--site-surface);
      border: 2px solid var(--site-border);
      box-shadow: var(--site-shadow-sm);
      cursor: pointer;
    }

    .scrubber-rail:focus-visible {
      outline: 2px solid var(--site-accent);
      outline-offset: 2px;
    }

    .scrubber-tick {
      display: block;
      width: 10px;
      height: 2px;
      background: var(--site-border-soft);
      transition: width 90ms steps(2), background-color 90ms linear;
    }

    .scrubber-rail:hover .scrubber-tick {
      background: var(--site-muted);
    }

    .scrubber-tick[data-active] {
      width: 16px;
      height: 3px;
      background: var(--site-accent);
    }

    .scrubber-panel {
      position: absolute;
      right: calc(100% + 10px);
      width: 236px;
      max-height: min(62vh, 360px);
      display: flex;
      flex-direction: column;
      background: var(--site-surface);
      border: 2px solid var(--site-border);
      box-shadow: var(--site-shadow);
    }

    /* Invisible hover bridge so moving the pointer from the rail into the panel keeps it open. */
    .scrubber-panel::after {
      content: '';
      position: absolute;
      top: 0;
      right: -12px;
      width: 12px;
      height: 100%;
    }

    .scrubber-title {
      padding: 0.45rem 0.65rem;
      font: 700 10px / 1 var(--site-font-pixel);
      color: var(--site-muted);
      background: var(--site-surface-muted);
      border-bottom: 2px solid var(--site-border);
    }

    .scrubber-list {
      margin: 0;
      padding: 0.35rem;
      list-style: none;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .scrubber-link {
      width: 100%;
      display: flex;
      align-items: center;
      gap: 0.4rem;
      padding: 0.38rem 0.5rem;
      border: 0;
      background: transparent;
      color: var(--site-muted);
      font: 500 13px / 1.3 var(--site-font-sans);
      text-align: left;
      cursor: pointer;
    }

    .scrubber-link:hover {
      color: var(--site-ink);
      background: var(--site-surface-muted);
    }

    .scrubber-link[aria-current='true'] {
      color: var(--site-ink);
      font-weight: 600;
      background: var(--site-surface-muted);
      box-shadow: inset 3px 0 0 var(--site-accent);
    }

    .scrubber-marker {
      flex: none;
      width: 10px;
      color: var(--site-accent);
      font-family: var(--site-font-mono);
    }

    .scrubber-text {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    @media (max-width: 767px) {
      .scrubber-root {
        display: none;
      }
    }
  `,
})
export class TocScrubberComponent {
  protected readonly toc = inject(SiteTocService);
  protected readonly hovering = signal(false);
  protected readonly focused = signal(false);
  protected readonly pinnedOpen = signal(false);

  protected open(): boolean {
    return this.hovering() || this.focused() || this.pinnedOpen();
  }

  protected jump(id: string): void {
    this.toc.scrollTo(id);
    this.pinnedOpen.set(false);
  }

  protected close(): void {
    this.hovering.set(false);
    this.focused.set(false);
    this.pinnedOpen.set(false);
  }

  protected onFocusOut(event: FocusEvent): void {
    const host = event.currentTarget as HTMLElement;
    const next = event.relatedTarget as Node | null;
    if (!next || !host.contains(next)) {
      this.focused.set(false);
      this.pinnedOpen.set(false);
    }
  }
}
