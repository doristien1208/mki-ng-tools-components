import { MkiTreeId, MkiTreeNode, MkiTreeNodes, MkiTreePaging, TreeNodeKind } from './types';

const NO_PATH: readonly MkiTreeId[] = Object.freeze([]);

/**
 * @internal
 * Resolves ancestor paths against the newest index.
 *
 * Paths are computed on demand and without recursion, so a very deep tree costs neither memory
 * up front nor call stack.
 */
export class TreePathResolver {
  #byId: ReadonlyMap<MkiTreeId, TreeIndexEntry> = new Map();
  #cache = new Map<MkiTreeId, readonly MkiTreeId[]>();

  attach(byId: ReadonlyMap<MkiTreeId, TreeIndexEntry>): void {
    this.#byId = byId;
    this.#cache = new Map();
  }

  /** Path of the children of a node: its ancestors followed by the node itself. */
  childrenOf(parentId: MkiTreeId | null): readonly MkiTreeId[] {
    if (parentId === null) {
      return NO_PATH;
    }
    const chain: MkiTreeId[] = [];
    let base = NO_PATH;
    let current: MkiTreeId | null = parentId;
    while (current !== null) {
      const known = this.#cache.get(current);
      if (known) {
        base = known;
        break;
      }
      chain.push(current);
      current = this.#byId.get(current)?.node.parentId ?? null;
    }
    if (!chain.length) {
      return base;
    }
    chain.reverse();
    const path = Object.freeze([...base, ...chain]);
    this.#cache.set(parentId, path);
    return path;
  }
}

class TreeNode implements MkiTreeNode {
  readonly #paths: TreePathResolver;

  constructor(
    readonly id: MkiTreeId,
    readonly name: string,
    readonly kind: TreeNodeKind,
    readonly level: number,
    readonly parentId: MkiTreeId | null,
    readonly data: unknown,
    paths: TreePathResolver,
  ) {
    this.#paths = paths;
    Object.freeze(this);
  }

  get path(): readonly MkiTreeId[] {
    return this.#paths.childrenOf(this.parentId);
  }
}

/** @internal One node of the index with its place in the structure. */
export interface TreeIndexEntry {
  readonly node: MkiTreeNode;
  readonly parent: TreeIndexEntry | null;
  readonly folders: readonly TreeIndexEntry[];
  readonly items: readonly TreeIndexEntry[];
  /** Folder whose children are not loaded yet. */
  readonly lazy: boolean;
  readonly paging: MkiTreePaging | null;
}

/** @internal Every node of a tree, by structure and by identifier. */
export interface TreeIndex {
  readonly roots: readonly TreeIndexEntry[];
  readonly byId: ReadonlyMap<MkiTreeId, TreeIndexEntry>;
  /** Every folder, parents before their children. */
  readonly folders: readonly TreeIndexEntry[];
  /** Identifiers that appeared more than once. Only the first node of each was kept. */
  readonly duplicates: readonly MkiTreeId[];
  /** Number of entries that were left out: empty values, entries without identifier, orphans. */
  readonly ignored: number;
  readonly paths: TreePathResolver;
}

interface MutableEntry {
  node: MkiTreeNode;
  parent: MutableEntry | null;
  folders: MutableEntry[];
  items: MutableEntry[];
  lazy: boolean;
  paging: MkiTreePaging | null;
}

type Source = Record<string, unknown>;

const isSource = (value: unknown): value is Source => typeof value === 'object' && value !== null;

const isId = (value: unknown): value is MkiTreeId =>
  typeof value === 'string' || (typeof value === 'number' && !Number.isNaN(value));

function pagingOf(value: unknown): MkiTreePaging | null {
  if (!isSource(value)) {
    return null;
  }
  return Object.freeze({ hasMore: value['hasMore'] === true, loading: value['loading'] === true });
}

/** Flat when nothing is nested and at least one entry names its parent. */
function isFlat(list: readonly unknown[]): boolean {
  let flat = false;
  for (const source of list) {
    if (!isSource(source)) {
      continue;
    }
    if (Array.isArray(source['folders']) || Array.isArray(source['items'])) {
      return false;
    }
    flat ||= Object.prototype.hasOwnProperty.call(source, 'parentId');
  }
  return flat;
}

/**
 * @internal
 * Builds the node index from nested or flat input. The input is only read, never changed.
 *
 * Passing the previous index keeps the snapshot of every node that did not change, so the
 * parts of the view that show it need no update.
 */
export function buildTreeIndex(
  input: MkiTreeNodes | null | undefined,
  previous?: TreeIndex,
): TreeIndex {
  const paths = previous?.paths ?? new TreePathResolver();
  const byId = new Map<MkiTreeId, MutableEntry>();
  const roots: MutableEntry[] = [];
  const folders: MutableEntry[] = [];
  const duplicates: MkiTreeId[] = [];
  let ignored = 0;
  const list: readonly unknown[] = Array.isArray(input) ? input : [];

  const add = (source: unknown, kind: TreeNodeKind, parent: MutableEntry | null): MutableEntry | null => {
    if (!isSource(source) || !isId(source['id'])) {
      ignored++;
      return null;
    }
    const id = source['id'];
    if (byId.has(id)) {
      duplicates.push(id);
      return null;
    }
    const level = parent ? parent.node.level + 1 : 0;
    const parentId = parent ? parent.node.id : null;
    const name = typeof source['name'] === 'string' ? source['name'] : String(source['name'] ?? '');
    const old = previous?.byId.get(id)?.node;
    const node =
      old &&
      old.data === source &&
      old.name === name &&
      old.kind === kind &&
      old.level === level &&
      old.parentId === parentId
        ? old
        : new TreeNode(id, name, kind, level, parentId, source, paths);
    const entry: MutableEntry = {
      node,
      parent,
      folders: [],
      items: [],
      lazy: kind === 'folder' && source['lazy'] === true,
      paging: kind === 'folder' ? pagingOf(source['paging']) : null,
    };
    byId.set(id, entry);
    if (kind === 'item') {
      parent?.items.push(entry);
    } else {
      folders.push(entry);
      (parent ? parent.folders : roots).push(entry);
    }
    return entry;
  };

  // Both shapes are walked with a queue instead of recursion, so depth has no limit.
  const queue: [source: unknown, parent: MutableEntry | null][] = [];

  if (isFlat(list)) {
    const children = new Map<MkiTreeId | null, Source[]>();
    let valid = 0;
    for (const source of list) {
      if (!isSource(source) || !isId(source['id'])) {
        ignored++;
        continue;
      }
      valid++;
      const parentId = isId(source['parentId']) ? source['parentId'] : null;
      const group = children.get(parentId);
      if (group) {
        group.push(source);
      } else {
        children.set(parentId, [source]);
      }
    }
    for (const source of children.get(null) ?? []) {
      if (source['kind'] !== 'item') {
        queue.push([source, null]);
      }
    }
    for (let index = 0; index < queue.length; index++) {
      const [source, parent] = queue[index];
      const entry = add(source, 'folder', parent);
      if (!entry) {
        continue;
      }
      for (const child of children.get(entry.node.id) ?? []) {
        if (child['kind'] === 'item') {
          add(child, 'item', entry);
        } else {
          queue.push([child, entry]);
        }
      }
    }
    // Whatever was never reached has no parent folder in the input.
    ignored += valid - byId.size - duplicates.length;
  } else {
    for (const source of list) {
      queue.push([source, null]);
    }
    for (let index = 0; index < queue.length; index++) {
      const [source, parent] = queue[index];
      const entry = add(source, 'folder', parent);
      if (!entry) {
        continue;
      }
      const record = source as Source;
      if (Array.isArray(record['items'])) {
        for (const item of record['items']) {
          add(item, 'item', entry);
        }
      }
      if (Array.isArray(record['folders'])) {
        for (const folder of record['folders']) {
          queue.push([folder, entry]);
        }
      }
    }
  }

  paths.attach(byId);
  return Object.freeze({ roots, byId, folders, duplicates, ignored, paths });
}
