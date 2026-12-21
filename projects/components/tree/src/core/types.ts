/** Identifier of a node. Unique within the whole tree; `1` and `'1'` are different identifiers. */
export type MkiTreeId = string | number;

/** @internal */
export type TreeNodeKind = 'folder' | 'item';

/**
 * Paging state of the items of one folder. The application owns it: set `loading` while a page
 * is being fetched, and `hasMore` to `false` once the last page has arrived.
 */
export interface MkiTreePaging {
  readonly hasMore: boolean;
  readonly loading?: boolean;
}

/** The least an item needs. Add your own fields by extending this interface. */
export interface MkiTreeItem {
  readonly id: MkiTreeId;
  readonly name: string;
}

/**
 * A folder of nested input. Add your own fields by extending this interface.
 *
 * At run time the tree skips empty entries (`null`, `undefined`) in `folders` and `items`
 * instead of failing, so data that comes straight from a server needs no cleaning first.
 */
export interface MkiTreeFolder<I extends MkiTreeItem = MkiTreeItem> {
  readonly id: MkiTreeId;
  readonly name: string;
  readonly folders?: readonly MkiTreeFolder<I>[];
  readonly items?: readonly I[];
  /**
   * The children of this folder are not loaded yet. Expanding it for the first time emits
   * `loadChildren`. Provide the children and drop the flag once they have arrived.
   */
  readonly lazy?: boolean;
  /** Paging state of the items. Leave it out when the folder is not paged. */
  readonly paging?: MkiTreePaging;
}

/**
 * A node of flat input: every node names its parent. Roots have `parentId: null`. A node is a
 * folder unless `kind` is `'item'`. Items need a parent folder.
 */
export interface MkiTreeFlatNode {
  readonly id: MkiTreeId;
  readonly name: string;
  readonly parentId: MkiTreeId | null;
  readonly kind?: 'folder' | 'item';
  /** Folders only, see {@link MkiTreeFolder.lazy}. */
  readonly lazy?: boolean;
  /** Folders only, see {@link MkiTreeFolder.paging}. */
  readonly paging?: MkiTreePaging;
}

/**
 * What the tree accepts as data: nested folders, or flat nodes. The input counts as flat when
 * no entry has a `folders` or `items` array and at least one entry has a `parentId` property.
 */
export type MkiTreeNodes = readonly (
  | MkiTreeFolder<any>
  | MkiTreeFlatNode
  | null
  | undefined
)[];

/**
 * Snapshot of one node as the tree sees it. Frozen. `data` is the object from the input, passed
 * through as given: it is neither copied nor frozen.
 */
export interface MkiTreeNode<D = any> {
  readonly id: MkiTreeId;
  readonly name: string;
  readonly kind: 'folder' | 'item';
  /** Depth of the node. Roots are at level 0. */
  readonly level: number;
  readonly parentId: MkiTreeId | null;
  /** Identifiers of the ancestors, the root first. Empty for a root. */
  readonly path: readonly MkiTreeId[];
  readonly data: D;
}

/** Which folders start expanded: all, none, the first `n` levels, or the listed folders. */
export type MkiTreeInitialExpansion = 'all' | 'none' | number | readonly MkiTreeId[];

export type MkiTreeSelectionMode = 'none' | 'single' | 'multiple';

/** @internal */
export type TreePresentation = 'browser' | 'nav';
