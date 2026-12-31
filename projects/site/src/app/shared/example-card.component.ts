import { ChangeDetectionStrategy, Component, input, signal } from '@angular/core';

import { CodeBlockComponent } from './code-block.component';

export interface ExampleCodeTab {
  readonly label: string;
  readonly lang: string;
  readonly code: string;
}

/**
 * DaisyUI-inspired showcase card:
 * - Header with title + [Preview | TS | HTML | CSS] pixel tabs
 * - Dotted pixel preview canvas for live interactive components
 * - Clean code view with copy button
 */
@Component({
  selector: 'site-example-card',
  imports: [CodeBlockComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card" [id]="sectionId() || null">
      <div class="card-head">
        <div class="card-meta">
          <h3 class="card-title">{{ title() }}</h3>
          @if (description()) {
            <p class="card-desc">{{ description() }}</p>
          }
        </div>
        <div class="card-tabs" role="tablist" [attr.aria-label]="title() + ' view'">
          <button
            type="button"
            role="tab"
            class="tab-btn"
            [attr.aria-selected]="activeTab() === 'preview'"
            (click)="activeTab.set('preview')"
          >
            PREVIEW
          </button>
          @for (tab of codeTabs(); track tab.label) {
            <button
              type="button"
              role="tab"
              class="tab-btn"
              [attr.aria-selected]="activeTab() === tab.label"
              (click)="activeTab.set(tab.label)"
            >
              {{ tab.label }}
            </button>
          }
        </div>
      </div>

      @if (activeTab() === 'preview') {
        <div class="card-toolbar">
          <ng-content select="[cardControls]" />
        </div>
        <div class="card-preview px-dots" [class.padded]="padded()">
          <ng-content />
        </div>
      } @else {
        @for (tab of codeTabs(); track tab.label) {
          @if (activeTab() === tab.label) {
            <div class="card-code">
              <site-code-block [code]="tab.code" [lang]="tab.lang" />
            </div>
          }
        }
      }
    </section>
  `,
  styles: `
    .card {
      margin: 1.5rem 0 2rem;
      background: var(--site-surface);
      border: 2px solid var(--site-border);
      box-shadow: var(--site-shadow);
    }

    .card-head {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 1rem;
      flex-wrap: wrap;
      padding: 0.85rem 1rem;
      background: var(--site-surface-muted);
      border-bottom: 2px solid var(--site-border);
    }

    .card-meta {
      min-width: 0;
      flex: 1 1 260px;
    }

    .card-title {
      margin: 0;
      font: 700 13px / 1.3 var(--site-font-pixel);
      color: var(--site-ink);
    }

    .card-desc {
      margin: 0.25rem 0 0;
      font-size: 13px;
      color: var(--site-muted);
    }

    .card-tabs {
      display: inline-flex;
      max-width: 100%;
      overflow-x: auto;
      border: 2px solid var(--site-border);
      background: var(--site-surface);
      flex: none;
    }

    .tab-btn {
      min-height: 28px;
      padding: 0.25rem 0.65rem;
      border: 0;
      border-right: 1.5px solid var(--site-border);
      background: transparent;
      color: var(--site-muted);
      font: 700 10px / 1 var(--site-font-pixel);
      cursor: pointer;
    }

    .tab-btn:last-child {
      border-right: 0;
    }

    .tab-btn:hover {
      color: var(--site-ink);
      background: var(--site-surface-muted);
    }

    .tab-btn[aria-selected='true'] {
      color: var(--site-on-accent);
      background: var(--site-accent);
    }

    .card-toolbar {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      flex-wrap: wrap;
      padding: 0.65rem 1rem;
      border-bottom: 1.5px solid var(--site-border-soft);
      background: var(--site-surface);
    }

    .card-toolbar:empty {
      display: none;
    }

    .card-preview {
      position: relative;
      min-height: 160px;
    }

    .card-preview.padded {
      padding: 1.25rem;
    }

    .card-code :is(.code-shell) {
      border: 0;
    }
  `,
})
export class ExampleCardComponent {
  readonly title = input.required<string>();
  readonly description = input<string>('');
  readonly sectionId = input<string>('');
  readonly padded = input<boolean>(true);
  readonly codeTabs = input<readonly ExampleCodeTab[]>([]);

  protected readonly activeTab = signal<string>('preview');
}
