import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, inject, signal } from '@angular/core';
import {
  MkiTree,
  MkiTreeAction,
  MkiTreeActionEvent,
  MkiTreeCreateEvent,
  MkiTreeIconTemplate,
  MkiTreeId,
  MkiTreeItemTemplate,
  MkiTreeItemsPlacement,
  MkiTreeLoadChildrenEvent,
  MkiTreeLoadMoreMode,
  MkiTreeNode,
  MkiTreeNodeEvent,
  MkiTreeOverflow,
  MkiTreeRenameEvent,
  MkiTreeSelectionMode,
  MkiTreeSortEvent,
  MkiTreeSortOption,
  MkiTreeSortScope,
} from '@mki-ng/components/tree';
import { MkiTreeDialogs } from '@mki-ng/components/tree/dialogs';

import { PageSwitchComponent } from './navigation';
import {
  DemoFolder,
  PAGE_LIMIT,
  PAGE_SIZE,
  archiveContent,
  files,
  findFolder,
  initialFolders,
  manyNodes,
  sortFolders,
  updateFolder,
} from './tree-data';

type Theme = 'system' | 'light' | 'dark';
type Arrangement = 'wrap' | 'grid' | 'list';
/** What draws an item of the browser: a template of the page, or the tree itself. */
type ItemTemplate = 'card' | 'star' | 'default';

/** How long the pretend server takes to answer. */
const DELAY = 700;

@Component({
  selector: 'demo-tree-page',
  imports: [MkiTree, MkiTreeDialogs, MkiTreeIconTemplate, MkiTreeItemTemplate, PageSwitchComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './tree-page.component.html',
  styleUrls: ['./window-page.component.css', './tree-page.component.css'],
})
export class TreePageComponent {
  private readonly document = inject(DOCUMENT);
  private readonly view = this.document.defaultView;
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  // ---------------------------------------------------------------- data, owned by the page

  private readonly folders = signal<readonly DemoFolder[]>(initialFolders());
  private readonly sortKeys = signal<Readonly<Record<string, string | undefined>>>({});
  /** What both trees show: the data in the order the page decided. */
  protected readonly nodes = computed(() => sortFolders(this.folders(), this.sortKeys()));
  protected readonly bulk = manyNodes();
  protected readonly selected = signal<readonly MkiTreeId[]>([]);
  protected readonly log = signal<readonly string[]>([]);
  protected readonly failNextLoad = signal(true);
  protected readonly renderedRows = signal(0);

  private sequence = 0;
  private requests = 0;

  // ---------------------------------------------------------------- settings

  protected readonly theme = signal<Theme>(
    (this.document.documentElement.getAttribute('data-mki-theme') as Theme | null) ?? 'system',
  );
  protected readonly selectionMode = signal<MkiTreeSelectionMode>('multiple');
  protected readonly readonly = signal(false);
  protected readonly inlineRename = signal(false);
  protected readonly stickyDepth = signal(3);
  protected readonly itemsPlacement = signal<MkiTreeItemsPlacement>('first');
  protected readonly arrangement = signal<Arrangement>('grid');
  protected readonly itemTemplate = signal<ItemTemplate>('card');
  protected readonly iconTemplate = signal(false);
  protected readonly loadMoreMode = signal<MkiTreeLoadMoreMode>('auto');
  protected readonly sortScope = signal<MkiTreeSortScope>('root');
  protected readonly lines = signal(true);
  protected readonly compact = signal(false);
  protected readonly overflow = signal<MkiTreeOverflow>('truncate');

  protected readonly browserClass = computed(() => `mki-tree-items-${this.arrangement()}`);
  protected readonly navigatorClass = computed(
    () => `${this.lines() ? 'mki-tree-lines' : ''} ${this.compact() ? 'mki-tree-compact' : ''}`,
  );

  /**
   * The page provides the actions. Each one says for itself where it applies; the tree has
   * no rule about any of them.
   */
  protected readonly actions: readonly MkiTreeAction[] = [
    { key: 'new-folder', label: 'New subfolder', icon: '+', intent: 'create' },
    { key: 'rename', label: 'Rename', icon: '✎', intent: 'rename' },
    { key: 'add-item', label: 'Add an item', icon: '▤', when: ({ node }) => !node.data.lazy },
    // Not for the top level: root folders do not list it at all.
    { key: 'share', label: 'Share', icon: '↗', when: ({ level }) => (level === 0 ? 'hidden' : true) },
    // Locked folders list it, but disabled.
    {
      key: 'delete',
      label: 'Delete',
      icon: '✕',
      variant: 'danger',
      when: ({ node }) => (node.data.locked ? 'disabled' : true),
    },
  ];

  protected readonly sortOptions: readonly MkiTreeSortOption[] = [
    { key: 'name', label: 'Name A–Z' },
    { key: 'name-desc', label: 'Name Z–A' },
    { key: 'size', label: 'Largest first' },
  ];

  /** The current sort key of a folder. The tree shows it; it never sorts. */
  protected readonly sortOf = (folder: MkiTreeNode): string | null => this.sortKeys()[String(folder.id)] ?? null;

  constructor() {
    // Scroll events do not bubble, so the row counter listens in the capture phase.
    const count = (): void => this.countRows();
    this.element.addEventListener('scroll', count, { capture: true, passive: true });
    inject(DestroyRef).onDestroy(() => this.element.removeEventListener('scroll', count, { capture: true }));
  }

  // ---------------------------------------------------------------- events of the trees

  protected onActivate(event: MkiTreeNodeEvent): void {
    this.addLog(`activate: ${event.node.name} (path: ${event.node.path.join(' / ') || 'top level'})`);
  }

  /** A control inside an item: it does its own thing and does not activate the item. */
  protected onStar(name: string): void {
    this.addLog(`star: ${name}`);
  }

  protected onAction(event: MkiTreeActionEvent): void {
    const { node, key } = event;
    this.addLog(`action "${key}" on ${node.name}`);
    if (key === 'add-item') {
      this.addItem(node.id);
    } else if (key === 'delete') {
      this.folders.update((folders) => updateFolder(folders, node.id, () => null));
    }
  }

  protected onCreate(event: MkiTreeCreateEvent): void {
    const folder: DemoFolder = { id: `created-${++this.sequence}`, name: event.name };
    const parent = event.parent;
    this.folders.update((folders) =>
      parent === null
        ? [...folders, folder]
        : updateFolder(folders, parent.id, (target) => ({ ...target, folders: [...(target.folders ?? []), folder] })),
    );
    this.addLog(`folderCreate: "${event.name}" in ${parent?.name ?? 'the top level'}`);
  }

  protected onRename(event: MkiTreeRenameEvent): void {
    this.folders.update((folders) => updateFolder(folders, event.node.id, (folder) => ({ ...folder, name: event.name })));
    this.addLog(`folderRename: "${event.node.name}" to "${event.name}"`);
  }

  protected onSort(event: MkiTreeSortEvent): void {
    this.sortKeys.update((keys) => ({ ...keys, [String(event.node.id)]: event.key ?? undefined }));
    this.addLog(`sortChange: ${event.node.name} by ${event.key ?? 'default order'}`);
  }

  /** A folder marked `lazy` was expanded. The first attempt fails while the checkbox is on. */
  protected onLoadChildren(event: MkiTreeLoadChildrenEvent): void {
    const fails = this.failNextLoad();
    this.addLog(`loadChildren: ${event.node.name}${fails ? ' (will fail)' : ''}`);
    this.view?.setTimeout(() => {
      if (fails) {
        this.failNextLoad.set(false);
        event.fail();
        return;
      }
      this.folders.update((folders) =>
        updateFolder(folders, event.node.id, (folder) => ({ ...folder, lazy: false, ...archiveContent() })),
      );
    }, DELAY);
  }

  /** The end of a paged folder is in reach. The page holds the paging state and reports back. */
  protected onLoadMore(event: MkiTreeNodeEvent): void {
    const id = event.node.id;
    this.addLog(`loadMore: ${event.node.name} (request ${++this.requests})`);
    this.setPaging(id, true, true);
    this.view?.setTimeout(() => {
      this.folders.update((folders) =>
        updateFolder(folders, id, (folder) => {
          const loaded = folder.items?.length ?? 0;
          const prefix = id === 'feed' ? 'Post' : 'Note';
          const items = [...(folder.items ?? []), ...files(prefix, PAGE_SIZE, loaded + 1)];
          return { ...folder, items, paging: { hasMore: items.length < PAGE_LIMIT, loading: false } };
        }),
      );
    }, DELAY);
  }

  // ---------------------------------------------------------------- controls of the page

  protected addItem(folderId: MkiTreeId): void {
    const folder = findFolder(this.folders(), folderId);
    if (!folder) {
      return;
    }
    const [file] = files('Added', 1, ++this.sequence);
    this.folders.update((folders) =>
      updateFolder(folders, folderId, (target) => ({ ...target, items: [...(target.items ?? []), file] })),
    );
    this.addLog(`data update: "${file.name}" added to ${folder.name}`);
  }

  protected reset(): void {
    this.folders.set(initialFolders());
    this.sortKeys.set({});
    this.selected.set([]);
    this.failNextLoad.set(true);
    this.requests = 0;
    this.addLog('data reset');
  }

  protected setTheme(theme: Theme): void {
    this.theme.set(theme);
    const root = this.document.documentElement;
    if (theme === 'system') {
      root.removeAttribute('data-mki-theme');
    } else {
      root.setAttribute('data-mki-theme', theme);
    }
  }

  protected countRows(): void {
    this.renderedRows.set(this.element.querySelectorAll('.bulk .mki-tree-node').length);
  }

  protected value(event: Event): string {
    return (event.target as HTMLInputElement | HTMLSelectElement).value;
  }

  protected checked(event: Event): boolean {
    return (event.target as HTMLInputElement).checked;
  }

  private setPaging(id: MkiTreeId, hasMore: boolean, loading: boolean): void {
    this.folders.update((folders) => updateFolder(folders, id, (folder) => ({ ...folder, paging: { hasMore, loading } })));
  }

  private addLog(message: string): void {
    this.log.update((entries) => [message, ...entries].slice(0, 12));
  }
}
