import { MkiTreeFolder, MkiTreeId, MkiTreeItem } from '@mki-ng/components/tree';

/** An item of the demo: the fields beyond `id` and `name` are the application's own. */
export interface DemoFile extends MkiTreeItem {
  readonly kind: 'doc' | 'image' | 'sheet';
  readonly size: number;
}

export interface DemoFolder extends MkiTreeFolder<DemoFile> {
  readonly folders?: readonly DemoFolder[];
  /** Cannot be deleted: the "Delete" action declares itself disabled for it. */
  readonly locked?: boolean;
}

const KINDS: readonly DemoFile['kind'][] = ['doc', 'image', 'sheet'];

/** `count` files named after `prefix`, numbered from `from`. */
export function files(prefix: string, count: number, from = 1): DemoFile[] {
  return Array.from({ length: count }, (_unused, index) => {
    const number = from + index;
    return {
      id: `${prefix}-${number}`,
      name: `${prefix} ${number}`,
      kind: KINDS[number % KINDS.length],
      size: ((number * 37) % 900) + 12,
    };
  });
}

/** Number of items the demo adds to a paged folder per request. */
export const PAGE_SIZE = 8;
/** A paged folder of the demo has no more data after this many items. */
export const PAGE_LIMIT = 4 * PAGE_SIZE;

export function initialFolders(): DemoFolder[] {
  return [
    {
      id: 'projects',
      name: 'Projects',
      locked: true,
      items: files('Brief', 3),
      folders: [
        {
          id: 'website',
          name: 'Website',
          items: files('Page', 9),
          folders: [
            {
              id: 'design',
              name: 'Design',
              items: files('Mockup', 14),
              folders: [
                { id: 'icons', name: 'Icons (level 4)', items: files('Icon', 18) },
                { id: 'photos', name: 'Photos (level 4)', items: files('Photo', 12) },
              ],
            },
            { id: 'copy', name: 'Copy', items: files('Text', 10) },
          ],
        },
        { id: 'new-folder', name: 'New folder' },
        { id: 'reports', name: 'Reports', items: files('Report', 12) },
      ],
    },
    {
      id: 'paged',
      name: 'Paged loading',
      locked: true,
      folders: [
        {
          id: 'feed',
          name: 'Feed (pages of 8)',
          items: files('Post', PAGE_SIZE),
          paging: { hasMore: true },
        },
        {
          id: 'short',
          name: 'Short first page (2 items)',
          items: files('Note', 2),
          paging: { hasMore: true },
        },
        { id: 'single', name: 'Single page', items: files('Memo', 4), paging: { hasMore: false } },
      ],
    },
    { id: 'archive', name: 'Archive (loads when expanded)', lazy: true },
    { id: 'empty', name: 'Empty folder' },
  ];
}

/** What the "server" answers for the lazy folder. */
export function archiveContent(): Pick<DemoFolder, 'folders' | 'items'> {
  return {
    folders: [{ id: 'archive-2024', name: '2024', items: files('Old report', 6) }],
    items: files('Scan', 5),
  };
}

/** A copy of the tree in which the folder `id` is replaced by what `change` returns. */
export function updateFolder(
  folders: readonly DemoFolder[],
  id: MkiTreeId,
  change: (folder: DemoFolder) => DemoFolder | null,
): DemoFolder[] {
  const result: DemoFolder[] = [];
  for (const folder of folders) {
    if (folder.id === id) {
      const changed = change(folder);
      if (changed) {
        result.push(changed);
      }
    } else if (folder.folders?.length) {
      const children = updateFolder(folder.folders, id, change);
      const same =
        children.length === folder.folders.length && children.every((child, index) => child === folder.folders![index]);
      result.push(same ? folder : { ...folder, folders: children });
    } else {
      result.push(folder);
    }
  }
  return result;
}

export function findFolder(folders: readonly DemoFolder[], id: MkiTreeId): DemoFolder | undefined {
  for (const folder of folders) {
    const found = folder.id === id ? folder : findFolder(folder.folders ?? [], id);
    if (found) {
      return found;
    }
  }
  return undefined;
}

/**
 * The tree never sorts. The application does, and hands over the result: here every folder
 * with a chosen sort key gets its subfolders and items in that order.
 */
export function sortFolders(
  folders: readonly DemoFolder[],
  keys: Readonly<Record<string, string | undefined>>,
): DemoFolder[] {
  return folders.map((folder) => {
    const children = folder.folders ? sortFolders(folder.folders, keys) : undefined;
    const key = keys[String(folder.id)];
    if (!key) {
      return children ? { ...folder, folders: children } : folder;
    }
    const direction = key === 'name-desc' ? -1 : 1;
    const byName = (a: { name: string }, b: { name: string }): number =>
      direction * a.name.localeCompare(b.name, 'en', { numeric: true });
    const bySize = (a: DemoFile, b: DemoFile): number => b.size - a.size;
    return {
      ...folder,
      folders: children ? [...children].sort(byName) : undefined,
      items: folder.items ? [...folder.items].sort(key === 'size' ? bySize : byName) : undefined,
    };
  });
}

/** 10,000 nodes: 100 folders with 99 files each. */
export function manyNodes(): MkiTreeFolder<DemoFile>[] {
  return Array.from({ length: 100 }, (_unused, index) => ({
    id: `bulk-${index + 1}`,
    name: `Folder ${index + 1}`,
    items: files(`File ${index + 1}.`, 99),
  }));
}
