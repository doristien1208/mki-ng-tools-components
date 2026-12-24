import { Directive, TemplateRef, inject } from '@angular/core';

/** Context of the icon template. */
// The data of the application is typed `any`, so templates can read its fields directly.
export interface MkiOverflowTabIconContext<D = any> {
  /** The tab as given in the input. */
  readonly $implicit: D;
  readonly selected: boolean;
}

/**
 * Draws the icon of every tab, in the strip and in the menu. Put it inside
 * `<mki-overflow-tab>`:
 *
 * ```html
 * <ng-template mkiOverflowTabIcon let-tab let-selected="selected">…</ng-template>
 * ```
 *
 * With this template every tab counts as having an icon, so every tab has a compact form. A
 * tab whose own `icon` is a template keeps that template.
 */
@Directive({ selector: 'ng-template[mkiOverflowTabIcon]' })
export class MkiOverflowTabIconTemplate {
  /** @internal */
  readonly template = inject<TemplateRef<MkiOverflowTabIconContext>>(TemplateRef);

  static ngTemplateContextGuard(
    _directive: MkiOverflowTabIconTemplate,
    context: unknown,
  ): context is MkiOverflowTabIconContext {
    return true;
  }
}
