import { Directive, TemplateRef, inject } from '@angular/core';

import { MkiFacetFilterFacet, MkiFacetFilterValue } from './core/types';

/** Context of the option template. */
export interface MkiFacetFilterOptionContext {
  /** The value of the option. */
  readonly $implicit: MkiFacetFilterValue;
  /** The text of the option. */
  readonly label: string;
  /** How many items it leads to, given the choices of the other facets. */
  readonly count: number;
  readonly chosen: boolean;
  /** Whether it leads to an item. */
  readonly available: boolean;
  /** The facet as given in the input. */
  readonly facet: MkiFacetFilterFacet;
}

/**
 * Draws the content of every option. Put it inside `<mki-facet-filter>`:
 *
 * ```html
 * <ng-template mkiFacetFilterOption let-value let-label="label" let-count="count" let-facet="facet">…</ng-template>
 * ```
 *
 * The checkbox stays, and pressing the content chooses the option.
 */
@Directive({ selector: 'ng-template[mkiFacetFilterOption]' })
export class MkiFacetFilterOptionTemplate {
  /** @internal */
  readonly template = inject<TemplateRef<MkiFacetFilterOptionContext>>(TemplateRef);

  static ngTemplateContextGuard(
    _directive: MkiFacetFilterOptionTemplate,
    context: unknown,
  ): context is MkiFacetFilterOptionContext {
    return true;
  }
}
