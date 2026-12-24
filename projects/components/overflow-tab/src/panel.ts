import { Directive, ElementRef, OnChanges, OnDestroy, inject, input } from '@angular/core';

import { MkiOverflowTab } from './overflow-tab';

let nextPanelId = 0;

/**
 * Ties the element that holds the view of the selected tab to a strip:
 *
 * ```html
 * <mki-overflow-tab #strip="mkiOverflowTab" [tabs]="tabs" [(selected)]="view" />
 * <div [mkiOverflowTabPanel]="strip">…</div>
 * ```
 *
 * The element gets the tab panel role and is named by the selected tab, and the selected tab
 * refers to it. The directive shows and hides nothing: the application decides what the
 * element holds. An `id` of the element is kept; without one the directive gives it one.
 */
@Directive({
  selector: '[mkiOverflowTabPanel]',
  host: {
    class: 'mki-overflow-tab-panel',
    role: 'tabpanel',
    '[attr.id]': 'id',
    '[attr.aria-labelledby]': 'strip()._selectedElementId()',
  },
})
export class MkiOverflowTabPanel implements OnChanges, OnDestroy {
  /** The strip this element belongs to. */
  readonly strip = input.required<MkiOverflowTab>({ alias: 'mkiOverflowTabPanel' });

  /** @internal */
  protected readonly id =
    inject<ElementRef<HTMLElement>>(ElementRef).nativeElement.id || `mki-overflow-tab-panel-${nextPanelId++}`;

  #tied: MkiOverflowTab | null = null;

  ngOnChanges(): void {
    // The strip is the only input, so this runs when the element is tied to a strip and when it
    // is given another one, and not on every change detection pass. It runs before the strip is
    // rendered in this pass, so the selected tab can refer to the element.
    const strip = this.strip();
    if (strip !== this.#tied) {
      this.#tied?._setPanel(this.id, false);
      this.#tied = strip;
      strip._setPanel(this.id, true);
    }
  }

  ngOnDestroy(): void {
    this.#tied?._setPanel(this.id, false);
  }
}
