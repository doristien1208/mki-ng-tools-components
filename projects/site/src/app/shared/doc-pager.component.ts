import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { adjacentPages } from '../registry/components.registry';

@Component({
  selector: 'site-doc-pager',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nav class="pager" aria-label="Adjacent pages">
      @if (links().prev; as prev) {
        <a class="pager-card" [routerLink]="prev.path">
          <span class="pager-dir">← PREVIOUS</span>
          <span class="pager-title">{{ prev.title }}</span>
        </a>
      } @else {
        <span></span>
      }
      @if (links().next; as next) {
        <a class="pager-card pager-next" [routerLink]="next.path">
          <span class="pager-dir">NEXT →</span>
          <span class="pager-title">{{ next.title }}</span>
        </a>
      }
    </nav>
  `,
  styles: `
    .pager {
      margin-top: 3.5rem;
      padding-top: 1.5rem;
      border-top: 2px solid var(--site-border);
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 1rem;
    }

    .pager-card {
      display: flex;
      flex-direction: column;
      gap: 0.3rem;
      padding: 0.85rem 1rem;
      text-decoration: none;
      background: var(--site-surface);
      border: 2px solid var(--site-border);
      box-shadow: var(--site-shadow-sm);
    }

    .pager-card:hover {
      background: var(--site-surface-muted);
    }

    .pager-next {
      text-align: right;
      align-items: flex-end;
    }

    .pager-dir {
      font: 700 10px / 1 var(--site-font-pixel);
      color: var(--site-accent);
    }

    .pager-title {
      font: 600 15px / 1.3 var(--site-font-sans);
    }

    @media (max-width: 560px) {
      .pager {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class DocPagerComponent {
  readonly currentPath = input.required<string>();
  protected readonly links = computed(() => adjacentPages(this.currentPath()));
}
