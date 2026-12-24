import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'site-doc-header',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="doc-head">
      <div class="doc-kicker">
        <span class="px-badge px-badge-accent">{{ kicker() }}</span>
        @if (entryPoint()) {
          <span class="px-badge">{{ entryPoint() }}</span>
        }
        @for (extra of extraBadges(); track extra) {
          <span class="px-badge">{{ extra }}</span>
        }
      </div>
      <h1 class="doc-title">{{ title() }}</h1>
      <p class="doc-summary">{{ summary() }}</p>
    </header>
  `,
  styles: `
    .doc-head {
      padding-bottom: 1.4rem;
      border-bottom: 2px solid var(--site-border);
    }

    .doc-kicker {
      display: flex;
      align-items: center;
      gap: 0.45rem;
      flex-wrap: wrap;
      margin-bottom: 0.75rem;
    }

    .doc-title {
      margin: 0 0 0.5rem;
      font: 700 clamp(24px, 3vw, 32px) / 1.2 var(--site-font-pixel);
    }

    .doc-summary {
      margin: 0;
      font-size: 16px;
      color: var(--site-muted);
      max-width: 64ch;
    }
  `,
})
export class DocHeaderComponent {
  readonly kicker = input<string>('COMPONENT');
  readonly title = input.required<string>();
  readonly summary = input.required<string>();
  readonly entryPoint = input<string>('');
  readonly extraBadges = input<readonly string[]>([]);
}
