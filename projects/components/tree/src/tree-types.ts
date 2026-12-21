import { TemplateRef } from '@angular/core';

import { MkiTreeId, MkiTreeNode } from './core/types';

/** The two presentations of the tree. */
export type MkiTreePresentation = 'nav' | 'browser';

/** What happens to a name that is wider than its row in the navigator. */
export type MkiTreeOverflow = 'truncate' | 'scroll';

/** Which nodes can be selected. */
export type MkiTreeSelectable = 'all' | 'folders' | 'items' | ((node: MkiTreeNode) => boolean);

/** What an action gets to see when it decides whether it applies. The context is frozen. */
export interface MkiTreeActionContext<D = any> {
  readonly node: MkiTreeNode<D>;
  readonly level: number;
}

/**
 * An operation on a folder, defined by the application. The tree lists the actions that apply
 * to a folder in its action menu and reports the one the user chose.
 */
export interface MkiTreeAction {
  /** Identifies the action in the `action` event. */
  readonly key: string;
  readonly label: string;
  /** Text (an emoji, an icon-font ligature) or a template that renders the icon. */
  readonly icon?: string | TemplateRef<unknown>;
  /** Appearance variant, written to the menu entry as `data-variant`. For example `'danger'`. */
  readonly variant?: string;
  /**
   * Decides whether the action applies to a folder. Return `false` or `'hidden'` to leave it
   * out, `'disabled'` to show it disabled. Default: the action applies to every folder.
   */
  readonly when?: (context: MkiTreeActionContext) => boolean | 'hidden' | 'disabled';
  /**
   * Makes the action start the creating or renaming flow of the tree: after the `action` event
   * the tree emits `createRequest` or `renameRequest` (or renames in place) for the folder.
   */
  readonly intent?: 'create' | 'rename';
}

export interface MkiTreeSortOption {
  readonly key: string;
  readonly label: string;
}

/** The chosen sort option: one for every sort control, or one per folder. `null`: none. */
export type MkiTreeSortValue = string | null | ((folder: MkiTreeNode) => string | null);

/**
 * The folders that show the sort control: the roots, every folder, the first `n` levels, or
 * the folders a function accepts.
 */
export type MkiTreeSortScope = 'root' | 'all' | number | ((folder: MkiTreeNode) => boolean);

/** An event about one node. `node.path` holds the identifiers of its ancestors. */
export interface MkiTreeNodeEvent<D = any> {
  readonly node: MkiTreeNode<D>;
}

export interface MkiTreeActionEvent<D = any> extends MkiTreeNodeEvent<D> {
  /** The `key` of the action. */
  readonly key: string;
}

export interface MkiTreeLoadChildrenEvent<D = any> extends MkiTreeNodeEvent<D> {
  /**
   * Reports that loading failed. The folder shows an error with a way to retry. Success needs
   * no call: provide the children in the data and drop the `lazy` flag of the folder.
   */
  readonly fail: () => void;
}

export interface MkiTreeSortEvent<D = any> extends MkiTreeNodeEvent<D> {
  /** The `key` of the chosen option, or `null` when the sorting was reset. */
  readonly key: string | null;
}

/** The user wants a new folder. `parent` is `null` at the top level. */
export interface MkiTreeCreateRequest<D = any> {
  readonly parent: MkiTreeNode<D> | null;
}

/** A new folder with a checked name is to be created. `parent` is `null` at the top level. */
export interface MkiTreeCreateEvent<D = any> {
  readonly parent: MkiTreeNode<D> | null;
  /** The name to use: trimmed, defaulted and made unique among the siblings. */
  readonly name: string;
}

/** A folder is to be renamed to a checked name. */
export interface MkiTreeRenameEvent<D = any> extends MkiTreeNodeEvent<D> {
  readonly name: string;
}
