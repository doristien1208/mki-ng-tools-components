import { Directive, TemplateRef, inject } from '@angular/core';

import { MkiLinkMapperSide } from './core/types';

/** Context of the item template. */
// The data of the application is typed `any`, so templates can read its fields directly.
export interface MkiLinkMapperItemContext<D = any> {
  /** The item as given in the input. */
  readonly $implicit: D;
  /** The list the item belongs to. */
  readonly side: MkiLinkMapperSide;
  /** The items it is linked with, as given in the input, in the order of their list. */
  readonly partners: readonly any[];
  /** Whether its links differ from the original ones. */
  readonly changed: boolean;
}

/** Why a list shows no item: it has none, or each of them has a link while only the others are shown. */
export type MkiLinkMapperEmptyReason = 'no-items' | 'all-linked';

/** Context of the template of a list that shows no item. */
export interface MkiLinkMapperEmptyContext {
  /** Which of the two lists shows no item. */
  readonly $implicit: MkiLinkMapperSide;
  readonly reason: MkiLinkMapperEmptyReason;
}

/**
 * Draws the content of every item, in both lists. Put it inside `<mki-link-mapper>`:
 *
 * ```html
 * <ng-template mkiLinkMapperItem let-item let-side="side" let-partners="partners">…</ng-template>
 * ```
 *
 * The anchor, the number of links and the remove control of the item stay.
 */
@Directive({ selector: 'ng-template[mkiLinkMapperItem]' })
export class MkiLinkMapperItemTemplate {
  /** @internal */
  readonly template = inject<TemplateRef<MkiLinkMapperItemContext>>(TemplateRef);

  static ngTemplateContextGuard(
    _directive: MkiLinkMapperItemTemplate,
    context: unknown,
  ): context is MkiLinkMapperItemContext {
    return true;
  }
}

/**
 * Shown in a list that shows no item. Put it inside `<mki-link-mapper>`:
 *
 * ```html
 * <ng-template mkiLinkMapperEmpty let-side let-reason="reason">…</ng-template>
 * ```
 */
@Directive({ selector: 'ng-template[mkiLinkMapperEmpty]' })
export class MkiLinkMapperEmptyTemplate {
  /** @internal */
  readonly template = inject<TemplateRef<MkiLinkMapperEmptyContext>>(TemplateRef);

  static ngTemplateContextGuard(
    _directive: MkiLinkMapperEmptyTemplate,
    context: unknown,
  ): context is MkiLinkMapperEmptyContext {
    return true;
  }
}
