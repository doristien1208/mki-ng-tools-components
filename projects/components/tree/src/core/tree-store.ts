import { TreeIndex, TreeIndexEntry, buildTreeIndex } from './tree-index';
import {
  MkiTreeId,
  MkiTreeInitialExpansion,
  MkiTreeNode,
  MkiTreeNodes,
  MkiTreeSelectionMode,
  TreePresentation,
} from './types';

/** @internal What the end of a paged item list shows. */
export type TreePagingState =
  /** Nothing: the folder is not paged, or its only page is complete. */
  | 'none'
  /** There is more, and reaching the end loads it. */
  | 'auto'
  /** There is more, and a control loads it. */
  | 'manual'
  | 'loading'
  /** Everything is loaded, and it took more than one page. */
  | 'end';

/** @internal State of lazily loaded children. */
export type TreeChildrenState = 'loading' | 'error' | null;

/** @internal What one entry of the visible list is. */
export type TreeRowKind =
  | 'folder'
  /** An item as a row of its own (navigator). */
  | 'item'
  /** The item area of one folder (browser). */
  | 'items'
  /** A row that only reports a state: children loading or failed, or the end of a paged list. */
  | 'status';

/**
 * @internal
 * One entry of the visible list. Rows are frozen. A row that did not change between two
 * computations is the same object, so the view can skip it.
 */
export interface TreeRow {
  readonly key: string;
  readonly kind: TreeRowKind;
  /** The node of the row. For `items` and `status` rows: the folder they belong to. */
  readonly node: MkiTreeNode;
  readonly level: number;
  readonly expandable: boolean;
  readonly expanded: boolean;
  readonly selected: boolean;
  /** Whether selection applies to this row at all. */
  readonly selectable: boolean;
  /** Position among the siblings, starting at 1. `0` for rows that are not nodes. */
  readonly posInSet: number;
  readonly setSize: number;
  /** State of lazily loaded children. Set on the folder row and on its status row. */
  readonly children: TreeChildrenState;
  /** The items of an `items` row. */
  readonly items: readonly MkiTreeNode[];
  /** Selected items of an `items` row. */
  readonly selectedItems: readonly MkiTreeId[];
  readonly paging: TreePagingState;
  /** An `items` row with nothing to show. */
  readonly empty: boolean;
  /** Number of rows this row and its descendants take in the list. */
  readonly span: number;
}

/** @internal What the visible list depends on besides the data and the state. */
export interface TreeViewOptions {
  readonly presentation: TreePresentation;
  /** Browser: whether the item area comes before the subfolders. */
  readonly itemsFirst: boolean;
  readonly manualLoadMore: boolean;
  /** Browser: show an empty state for every folder without items, not only for empty folders. */
  readonly emptyForAnyFolder: boolean;
  readonly selectionMode: MkiTreeSelectionMode;
  readonly selectable: (node: MkiTreeNode) => boolean;
}

/** @internal A state change worth announcing. */
export type TreeNotice =
  | { readonly type: 'loading' | 'error' | 'end'; readonly node: MkiTreeNode };

interface PagingRecord {
  pending: boolean;
  sawLoading: boolean;
  count: number;
  /** Completed pages, the first one included. */
  pages: number;
  /** The last request ended without new items. Loading falls back to the manual control. */
  stalled: boolean;
}

const EMPTY: readonly never[] = Object.freeze([]);

const DEFAULT_OPTIONS: TreeViewOptions = Object.freeze({
  presentation: 'nav',
  itemsFirst: true,
  manualLoadMore: false,
  emptyForAnyFolder: false,
  selectionMode: 'none',
  selectable: () => true,
});

const keyOf = (prefix: string, id: MkiTreeId): string =>
  `${prefix}${typeof id === 'number' ? '#' : ':'}${id}`;

/** @internal Key of the row of a folder. */
export const folderRowKey = (id: MkiTreeId): string => keyOf('f', id);
/** @internal Key of the row of an item (navigator). */
export const itemRowKey = (id: MkiTreeId): string => keyOf('i', id);
/** @internal Key of the item area of a folder (browser). */
export const itemsRowKey = (id: MkiTreeId): string => keyOf('a', id);
/** @internal Key of the status row of a folder. */
export const statusRowKey = (id: MkiTreeId): string => keyOf('s', id);

type Draft = { -readonly [K in keyof TreeRow]: TreeRow[K] };

function sameList<T>(a: readonly T[], b: readonly T[]): boolean {
  return a === b || (a.length === b.length && a.every((value, index) => value === b[index]));
}

function sameRow(a: TreeRow, b: TreeRow): boolean {
  return (
    a.node === b.node &&
    a.kind === b.kind &&
    a.level === b.level &&
    a.expandable === b.expandable &&
    a.expanded === b.expanded &&
    a.selected === b.selected &&
    a.selectable === b.selectable &&
    a.posInSet === b.posInSet &&
    a.setSize === b.setSize &&
    a.children === b.children &&
    a.paging === b.paging &&
    a.empty === b.empty &&
    a.span === b.span &&
    sameList(a.items, b.items) &&
    sameList(a.selectedItems, b.selectedItems)
  );
}

/**
 * @internal
 * Framework-free state of one tree: the node index, the expanded set, the selected set, the
 * load state of lazy folders and paged lists, and the visible list computed from all of them.
 *
 * Operations that change the expansion or the selection return the resulting list of
 * identifiers, or `null` when nothing changes. While a set is controlled the store does not
 * change it: the caller reports the returned list and waits for the new value.
 */
export class TreeStore {
  #index: TreeIndex = buildTreeIndex([]);
  #options: TreeViewOptions = DEFAULT_OPTIONS;
  #revision = 0;
  #rows: readonly TreeRow[] | null = null;
  #rowCache = new Map<string, TreeRow>();

  #rule: MkiTreeInitialExpansion = 'all';
  #ruleIds: ReadonlySet<MkiTreeId> | null = null;
  readonly #overrides = new Map<MkiTreeId, boolean>();
  #controlledExpanded: ReadonlySet<MkiTreeId> | null = null;
  #controlledExpandedSource: readonly MkiTreeId[] | undefined;

  #selected: ReadonlySet<MkiTreeId> = new Set();
  #controlledSelected: ReadonlySet<MkiTreeId> | null = null;
  #controlledSelectedSource: readonly MkiTreeId[] | undefined;
  #anchor: MkiTreeId | null = null;

  readonly #children = new Map<MkiTreeId, 'loading' | 'error'>();
  readonly #paging = new Map<MkiTreeId, PagingRecord>();
  #childRequests: MkiTreeNode[] = [];
  #notices: TreeNotice[] = [];

  // ---------------------------------------------------------------- reading

  /** Grows with every change that can alter the visible list. */
  get revision(): number {
    return this.#revision;
  }

  get index(): TreeIndex {
    return this.#index;
  }

  get(id: MkiTreeId): MkiTreeNode | undefined {
    return this.#index.byId.get(id)?.node;
  }

  /** The visible list: what is drawn from top to bottom, given the current state. */
  get rows(): readonly TreeRow[] {
    return (this.#rows ??= this.#compute());
  }

  /** Names of the subfolders of a folder (`null`: the roots), optionally without one of them. */
  folderNames(parentId: MkiTreeId | null, except?: MkiTreeId): readonly string[] {
    const folders = parentId === null ? this.#index.roots : this.#index.byId.get(parentId)?.folders;
    return (folders ?? EMPTY)
      .filter((entry) => entry.node.id !== except)
      .map((entry) => entry.node.name);
  }

  // ---------------------------------------------------------------- data and options

  /** Replaces the data. Nodes that still exist keep their expansion and selection state. */
  setData(input: MkiTreeNodes | null | undefined): void {
    this.#index = buildTreeIndex(input, this.#index);
    for (const id of [...this.#children.keys()]) {
      if (!this.#index.byId.get(id)?.lazy) {
        this.#children.delete(id);
      }
    }
    for (const [id, record] of [...this.#paging]) {
      const entry = this.#index.byId.get(id);
      if (!entry) {
        this.#paging.delete(id);
      } else if (record.pending) {
        this.#settlePaging(entry, record);
      }
    }
    this.#touch();
  }

  configure(options: Partial<TreeViewOptions>): void {
    const next = { ...this.#options, ...options };
    const keys = Object.keys(next) as (keyof TreeViewOptions)[];
    if (keys.some((key) => next[key] !== this.#options[key])) {
      this.#options = Object.freeze(next);
      this.#touch();
    }
  }

  // ---------------------------------------------------------------- expansion

  /** The rule for folders the user has not expanded or collapsed. */
  setInitialExpansion(rule: MkiTreeInitialExpansion): void {
    if (rule === this.#rule) {
      return;
    }
    this.#rule = rule;
    this.#ruleIds = typeof rule === 'object' ? new Set(rule) : null;
    this.#touch();
  }

  /** Puts the expansion under the control of the caller, or back (`undefined`). */
  setControlledExpansion(ids: readonly MkiTreeId[] | undefined): void {
    if (ids === this.#controlledExpandedSource) {
      return;
    }
    this.#controlledExpandedSource = ids;
    this.#controlledExpanded = ids ? new Set(ids) : null;
    this.#touch();
  }

  isExpanded(id: MkiTreeId): boolean {
    const entry = this.#folder(id);
    return !!entry && this.#isExpanded(entry);
  }

  get expandedIds(): readonly MkiTreeId[] {
    return this.#listExpanded((entry) => this.#isExpanded(entry));
  }

  toggle(id: MkiTreeId): readonly MkiTreeId[] | null {
    const entry = this.#folder(id);
    return entry && this.#expandable(entry) ? this.#setOne(entry, !this.#isExpanded(entry)) : null;
  }

  expand(id: MkiTreeId): readonly MkiTreeId[] | null {
    const entry = this.#folder(id);
    return entry ? this.#setOne(entry, true) : null;
  }

  collapse(id: MkiTreeId): readonly MkiTreeId[] | null {
    const entry = this.#folder(id);
    return entry ? this.#setOne(entry, false) : null;
  }

  /** Expands every folder. Folders whose children are not loaded yet stay as they are. */
  expandAll(): readonly MkiTreeId[] | null {
    return this.#setMany((entry) => !entry.lazy || this.#isExpanded(entry));
  }

  collapseAll(): readonly MkiTreeId[] | null {
    return this.#setMany(() => false);
  }

  /** Expands the ancestors of a node, so the node becomes part of the visible list. */
  expandTo(id: MkiTreeId): readonly MkiTreeId[] | null {
    const ancestors = new Set<TreeIndexEntry>();
    for (let entry = this.#index.byId.get(id)?.parent; entry; entry = entry.parent) {
      ancestors.add(entry);
    }
    return this.#setMany((entry) => ancestors.has(entry) || this.#isExpanded(entry));
  }

  // ---------------------------------------------------------------- selection

  setControlledSelection(ids: readonly MkiTreeId[] | undefined): void {
    if (ids === this.#controlledSelectedSource) {
      return;
    }
    this.#controlledSelectedSource = ids;
    this.#controlledSelected = ids ? new Set(ids) : null;
    this.#touch();
  }

  /** The selected nodes that exist, in the order they were selected. */
  get selectedIds(): readonly MkiTreeId[] {
    const selected = this.#controlledSelected ?? this.#selected;
    return [...selected].filter((id) => this.#index.byId.has(id));
  }

  /**
   * Selects a node: alone (`replace`), added to or removed from the selection (`toggle`), or
   * together with everything between it and the node selected last (`range`). Modes that the
   * selection mode does not allow fall back to `replace`.
   */
  select(id: MkiTreeId, how: 'replace' | 'toggle' | 'range' = 'replace'): readonly MkiTreeId[] | null {
    const { selectionMode, selectable } = this.#options;
    const node = this.get(id);
    if (selectionMode === 'none' || !node || !selectable(node)) {
      return null;
    }
    const current = this.selectedIds;
    let next: MkiTreeId[];
    if (how === 'toggle') {
      next = current.includes(id)
        ? current.filter((other) => other !== id)
        : selectionMode === 'single'
          ? [id]
          : [...current, id];
    } else if (how === 'range' && selectionMode === 'multiple' && this.#anchor !== null) {
      const order = this.#selectableOrder();
      const from = order.indexOf(this.#anchor);
      const to = order.indexOf(id);
      next = from < 0 || to < 0 ? [id] : order.slice(Math.min(from, to), Math.max(from, to) + 1);
    } else {
      next = [id];
    }
    if (how !== 'range') {
      this.#anchor = id;
    }
    if (sameList(current, next)) {
      return null;
    }
    if (!this.#controlledSelected) {
      this.#selected = new Set(next);
      this.#touch();
    }
    return Object.freeze(next);
  }

  // ---------------------------------------------------------------- lazy children

  /** Folders whose children must be requested now. Every folder is listed once per request. */
  takeChildRequests(): readonly MkiTreeNode[] {
    void this.rows;
    const requests = this.#childRequests;
    this.#childRequests = [];
    return requests;
  }

  /** Reports that loading the children of a folder failed. */
  failChildren(id: MkiTreeId): void {
    const node = this.get(id);
    if (node && this.#children.get(id) === 'loading') {
      this.#children.set(id, 'error');
      this.#notices.push({ type: 'error', node });
      this.#touch();
    }
  }

  /** Requests the children of a folder again after a failure. */
  retryChildren(id: MkiTreeId): void {
    if (this.#children.get(id) === 'error') {
      this.#children.delete(id);
      this.#touch();
    }
  }

  // ---------------------------------------------------------------- paging

  /**
   * Asks for the next page of a folder. Returns `true` when the caller should emit the request:
   * there is more, and no request for this folder is waiting for its result.
   */
  requestMore(id: MkiTreeId): boolean {
    const entry = this.#folder(id);
    if (!entry?.paging?.hasMore || entry.paging.loading) {
      return false;
    }
    let record = this.#paging.get(id);
    if (record?.pending) {
      return false;
    }
    if (!record) {
      record = { pending: false, sawLoading: false, count: 0, pages: 1, stalled: false };
      this.#paging.set(id, record);
    }
    record.pending = true;
    record.sawLoading = false;
    record.count = entry.items.length;
    this.#notices.push({ type: 'loading', node: entry.node });
    this.#touch();
    return true;
  }

  /** State changes worth announcing since the last call. */
  takeNotices(): readonly TreeNotice[] {
    void this.rows;
    const notices = this.#notices;
    this.#notices = [];
    return notices;
  }

  // ---------------------------------------------------------------- internals

  #touch(): void {
    this.#revision++;
    this.#rows = null;
  }

  #folder(id: MkiTreeId): TreeIndexEntry | undefined {
    const entry = this.#index.byId.get(id);
    return entry?.node.kind === 'folder' ? entry : undefined;
  }

  #expandable(entry: TreeIndexEntry): boolean {
    return (
      this.#options.presentation === 'browser' ||
      entry.folders.length + entry.items.length > 0 ||
      entry.lazy ||
      !!entry.paging?.hasMore
    );
  }

  #ruleSays(entry: TreeIndexEntry): boolean {
    const rule = this.#rule;
    if (this.#ruleIds) {
      return this.#ruleIds.has(entry.node.id);
    }
    // A rule never expands a folder that would have to load its children first.
    if (entry.lazy) {
      return false;
    }
    return rule === 'all' || (typeof rule === 'number' && entry.node.level < rule);
  }

  #isExpanded(entry: TreeIndexEntry): boolean {
    return this.#controlledExpanded
      ? this.#controlledExpanded.has(entry.node.id)
      : (this.#overrides.get(entry.node.id) ?? this.#ruleSays(entry));
  }

  #override(entry: TreeIndexEntry, expanded: boolean): void {
    if (expanded === this.#ruleSays(entry)) {
      this.#overrides.delete(entry.node.id);
    } else {
      this.#overrides.set(entry.node.id, expanded);
    }
  }

  #listExpanded(expanded: (entry: TreeIndexEntry) => boolean): readonly MkiTreeId[] {
    return Object.freeze(this.#index.folders.filter(expanded).map((entry) => entry.node.id));
  }

  #setOne(entry: TreeIndexEntry, expanded: boolean): readonly MkiTreeId[] | null {
    if (this.#isExpanded(entry) === expanded) {
      return null;
    }
    if (this.#controlledExpanded) {
      return this.#listExpanded((other) => (other === entry ? expanded : this.#isExpanded(other)));
    }
    this.#override(entry, expanded);
    this.#touch();
    return this.expandedIds;
  }

  #setMany(expanded: (entry: TreeIndexEntry) => boolean): readonly MkiTreeId[] | null {
    const changes = this.#index.folders
      .map((entry) => [entry, expanded(entry)] as const)
      .filter(([entry, value]) => value !== this.#isExpanded(entry));
    if (!changes.length) {
      return null;
    }
    if (this.#controlledExpanded) {
      const changed = new Map(changes);
      return this.#listExpanded((entry) => changed.get(entry) ?? this.#isExpanded(entry));
    }
    for (const [entry, value] of changes) {
      this.#override(entry, value);
    }
    this.#touch();
    return this.expandedIds;
  }

  /** Selectable nodes in the order they appear on screen. */
  #selectableOrder(): MkiTreeId[] {
    const order: MkiTreeId[] = [];
    for (const row of this.rows) {
      if (row.kind === 'items') {
        order.push(
          ...row.items.filter((node) => this.#options.selectable(node)).map((node) => node.id),
        );
      } else if (row.kind !== 'status' && row.selectable) {
        order.push(row.node.id);
      }
    }
    return order;
  }

  /** Called with new data while a request for more items is waiting for its result. */
  #settlePaging(entry: TreeIndexEntry, record: PagingRecord): void {
    if (entry.paging?.loading) {
      record.sawLoading = true;
      return;
    }
    const grew = entry.items.length > record.count;
    const hasMore = !!entry.paging?.hasMore;
    if (!grew && hasMore && !record.sawLoading) {
      // Nothing about this folder changed: the update was about something else.
      return;
    }
    record.pending = false;
    if (grew) {
      record.pages++;
      record.stalled = false;
    } else {
      record.stalled = hasMore;
    }
    if (!hasMore && record.pages > 1) {
      this.#notices.push({ type: 'end', node: entry.node });
    }
  }

  #pagingState(entry: TreeIndexEntry): TreePagingState {
    const paging = entry.paging;
    if (!paging) {
      return 'none';
    }
    const record = this.#paging.get(entry.node.id);
    if (!paging.hasMore) {
      return (record?.pages ?? 1) > 1 ? 'end' : 'none';
    }
    if (paging.loading || record?.pending) {
      return 'loading';
    }
    return this.#options.manualLoadMore || record?.stalled ? 'manual' : 'auto';
  }

  /** State of the children of an expanded lazy folder. Starts the request when there is none. */
  #childrenState(entry: TreeIndexEntry): TreeChildrenState {
    if (!entry.lazy) {
      return null;
    }
    const id = entry.node.id;
    let state = this.#children.get(id);
    if (!state) {
      state = 'loading';
      this.#children.set(id, state);
      this.#childRequests.push(entry.node);
      this.#notices.push({ type: 'loading', node: entry.node });
    }
    return state;
  }

  #compute(): readonly TreeRow[] {
    const { presentation, itemsFirst, emptyForAnyFolder, selectionMode, selectable } = this.#options;
    const browser = presentation === 'browser';
    const selecting = selectionMode !== 'none';
    const selected = this.#controlledSelected ?? this.#selected;
    const drafts: Draft[] = [];

    const draft = (kind: TreeRowKind, key: string, node: MkiTreeNode, level: number): Draft => {
      const row: Draft = {
        key,
        kind,
        node,
        level,
        expandable: false,
        expanded: false,
        selected: false,
        selectable: false,
        posInSet: 0,
        setSize: 0,
        children: null,
        items: EMPTY,
        selectedItems: EMPTY,
        paging: 'none',
        empty: false,
        span: 1,
      };
      drafts.push(row);
      return row;
    };

    const nodeRow = (entry: TreeIndexEntry, position: number, size: number): Draft => {
      const node = entry.node;
      const row = draft(
        node.kind,
        node.kind === 'folder' ? folderRowKey(node.id) : itemRowKey(node.id),
        node,
        node.level,
      );
      row.posInSet = position;
      row.setSize = size;
      row.selectable = selecting && selectable(node);
      row.selected = row.selectable && selected.has(node.id);
      return row;
    };

    // A stack of tasks instead of recursion: a number closes the folder row at that index.
    type Task = number | { entry: TreeIndexEntry; position: number; size: number } | (() => void);
    const tasks: Task[] = [];
    const pushSiblings = (entries: readonly TreeIndexEntry[], offset: number, size: number): void => {
      for (let index = entries.length - 1; index >= 0; index--) {
        tasks.push({ entry: entries[index], position: offset + index + 1, size });
      }
    };

    pushSiblings(this.#index.roots, 0, this.#index.roots.length);

    while (tasks.length) {
      const task = tasks.pop()!;
      if (typeof task === 'number') {
        drafts[task].span = drafts.length - task;
        continue;
      }
      if (typeof task === 'function') {
        task();
        continue;
      }
      const { entry, position, size } = task;
      const row = nodeRow(entry, position, size);
      if (entry.node.kind !== 'folder') {
        continue;
      }
      row.expandable = this.#expandable(entry);
      row.expanded = row.expandable && this.#isExpanded(entry);
      if (!row.expanded) {
        continue;
      }
      const node = entry.node;
      const level = node.level + 1;
      row.children = this.#childrenState(entry);
      tasks.push(drafts.length - 1);

      if (row.children) {
        const state = row.children;
        tasks.push(() => (draft('status', statusRowKey(node.id), node, level).children = state));
        continue;
      }

      const paging = this.#pagingState(entry);
      if (browser) {
        const area = (): void => {
          const empty = !entry.items.length && paging === 'none';
          if (empty && entry.folders.length && !emptyForAnyFolder) {
            return;
          }
          const items = draft('items', itemsRowKey(node.id), node, level);
          items.items = entry.items.map((item) => item.node);
          items.selectedItems = selecting
            ? items.items.filter((item) => selected.has(item.id) && selectable(item)).map((item) => item.id)
            : EMPTY;
          items.paging = paging;
          items.empty = empty;
        };
        const subfolders = (): void => pushSiblings(entry.folders, 0, entry.folders.length);
        // Tasks run last in, first out.
        tasks.push(itemsFirst ? subfolders : area, itemsFirst ? area : subfolders);
      } else {
        const total = entry.folders.length + entry.items.length;
        if (paging !== 'none') {
          tasks.push(() => (draft('status', statusRowKey(node.id), node, level).paging = paging));
        }
        pushSiblings(entry.items, entry.folders.length, total);
        pushSiblings(entry.folders, 0, total);
      }
    }

    const cache = new Map<string, TreeRow>();
    const rows = drafts.map((row) => {
      const old = this.#rowCache.get(row.key);
      const kept = old && sameRow(old, row) ? old : Object.freeze(row);
      cache.set(row.key, kept);
      return kept;
    });
    this.#rowCache = cache;
    return Object.freeze(rows);
  }
}
