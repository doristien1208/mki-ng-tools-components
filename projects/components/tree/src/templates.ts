import { Directive, TemplateRef, inject } from '@angular/core';

import { MkiTreeId, MkiTreeNode } from './core/types';

/** Context of the item template. */
// The data of the application is typed `any`, so templates can read its fields directly.
export interface MkiTreeItemContext<D = any> {
  /** The item as given in the input. */
  readonly $implicit: D;
  readonly node: MkiTreeNode<D>;
  /** The folder of the item, as given in the input. */
  readonly folder: any;
  /** Identifiers of the ancestors of the item, the root first. */
  readonly path: readonly MkiTreeId[];
  readonly selected: boolean;
}

/** Context of the folder header template. */
export interface MkiTreeHeaderContext<D = any> {
  /** The folder as given in the input. */
  readonly $implicit: D;
  readonly node: MkiTreeNode<D>;
  readonly level: number;
  readonly expandable: boolean;
  readonly expanded: boolean;
  readonly selected: boolean;
  /** The children of the folder are being loaded. */
  readonly loading: boolean;
  /** Loading the children of the folder failed. */
  readonly error: boolean;
  /** Whether the folder has at least one action that is shown. */
  readonly hasActions: boolean;
  /** Expands or collapses the folder. */
  readonly toggle: () => void;
  /** Opens the action menu of the folder next to the given element. */
  readonly openActions: (anchor: HTMLElement) => void;
}

/** Context of the empty-state template. */
export interface MkiTreeEmptyContext<D = any> {
  /** The folder as given in the input. */
  readonly $implicit: D;
  readonly node: MkiTreeNode<D>;
}

/** Context of the icon template. */
export interface MkiTreeIconContext<D = any> {
  readonly $implicit: MkiTreeNode<D>;
  readonly kind: 'folder' | 'item';
  /** Whether the folder is expanded. Always `false` for an item. */
  readonly expanded: boolean;
}

/**
 * Decides how an item looks. Put it inside `<mki-tree>`:
 *
 * ```html
 * <ng-template mkiTreeItem let-item let-folder="folder" let-path="path">…</ng-template>
 * ```
 *
 * Browser: the content of every item in the item area. Navigator: the content of every item row.
 */
@Directive({ selector: 'ng-template[mkiTreeItem]' })
export class MkiTreeItemTemplate {
  /** @internal */
  readonly template = inject<TemplateRef<MkiTreeItemContext>>(TemplateRef);

  static ngTemplateContextGuard(
    _directive: MkiTreeItemTemplate,
    context: unknown,
  ): context is MkiTreeItemContext {
    return true;
  }
}

/**
 * Replaces the whole content of every folder header. Put it inside `<mki-tree>`:
 *
 * ```html
 * <ng-template mkiTreeHeader let-folder let-expanded="expanded" let-toggle="toggle">…</ng-template>
 * ```
 */
@Directive({ selector: 'ng-template[mkiTreeHeader]' })
export class MkiTreeHeaderTemplate {
  /** @internal */
  readonly template = inject<TemplateRef<MkiTreeHeaderContext>>(TemplateRef);

  static ngTemplateContextGuard(
    _directive: MkiTreeHeaderTemplate,
    context: unknown,
  ): context is MkiTreeHeaderContext {
    return true;
  }
}

/**
 * Shown in a folder that has no items. Put it inside `<mki-tree>`:
 *
 * ```html
 * <ng-template mkiTreeEmpty let-folder>…</ng-template>
 * ```
 */
@Directive({ selector: 'ng-template[mkiTreeEmpty]' })
export class MkiTreeEmptyTemplate {
  /** @internal */
  readonly template = inject<TemplateRef<MkiTreeEmptyContext>>(TemplateRef);

  static ngTemplateContextGuard(
    _directive: MkiTreeEmptyTemplate,
    context: unknown,
  ): context is MkiTreeEmptyContext {
    return true;
  }
}

/**
 * Replaces the default icon of folders and items. Put it inside `<mki-tree>`:
 *
 * ```html
 * <ng-template mkiTreeIcon let-node let-expanded="expanded">…</ng-template>
 * ```
 */
@Directive({ selector: 'ng-template[mkiTreeIcon]' })
export class MkiTreeIconTemplate {
  /** @internal */
  readonly template = inject<TemplateRef<MkiTreeIconContext>>(TemplateRef);

  static ngTemplateContextGuard(
    _directive: MkiTreeIconTemplate,
    context: unknown,
  ): context is MkiTreeIconContext {
    return true;
  }
}
