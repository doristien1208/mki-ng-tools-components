import { DOCUMENT } from '@angular/common';
import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import {
  MkiTree,
  MkiTreeAction,
  MkiTreeActionEvent,
  MkiTreeCreateEvent,
  MkiTreeFolder,
  MkiTreeIconTemplate,
  MkiTreeId,
  MkiTreeItem,
  MkiTreeItemsPlacement,
  MkiTreeLoadChildrenEvent,
  MkiTreeLoadMoreMode,
  MkiTreeNodeEvent,
  MkiTreeRenameEvent,
  MkiTreeSelectionMode,
} from '@mki-ng/components/tree';
import { MkiTreeDialogs } from '@mki-ng/components/tree/dialogs';

import { SiteTocService } from '../services/site-toc.service';
import { ApiRow, ApiTableComponent } from '../shared/api-table.component';
import { DocHeaderComponent } from '../shared/doc-header.component';
import { DocPagerComponent } from '../shared/doc-pager.component';
import { ExampleCardComponent, ExampleCodeTab } from '../shared/example-card.component';

interface SiteFile extends MkiTreeItem {
  readonly ext: string;
}

interface SiteFolder extends MkiTreeFolder<SiteFile> {
  readonly folders?: readonly SiteFolder[];
  readonly locked?: boolean;
}

function patchFolder(
  list: readonly SiteFolder[],
  id: MkiTreeId,
  fn: (folder: SiteFolder) => SiteFolder | null,
): readonly SiteFolder[] {
  const out: SiteFolder[] = [];
  for (const folder of list) {
    if (folder.id === id) {
      const next = fn(folder);
      if (next) {
        out.push(next);
      }
      continue;
    }
    const folders = folder.folders ? patchFolder(folder.folders, id, fn) : folder.folders;
    out.push(folders === folder.folders ? folder : { ...folder, folders });
  }
  return out;
}

function makeBulkFolders(): readonly MkiTreeFolder[] {
  const groups: MkiTreeFolder[] = [];
  for (let g = 1; g <= 50; g++) {
    const items: MkiTreeItem[] = [];
    for (let i = 1; i <= 199; i++) {
      items.push({ id: `v-${g}-${i}`, name: `asset-${String(g).padStart(2, '0')}-${String(i).padStart(3, '0')}.png` });
    }
    groups.push({ id: `vg-${g}`, name: `Sprite Pack ${String(g).padStart(2, '0')}`, items });
  }
  return groups;
}

@Component({
  selector: 'site-tree-doc',
  imports: [
    MkiTree,
    MkiTreeDialogs,
    MkiTreeIconTemplate,
    DocHeaderComponent,
    ExampleCardComponent,
    ApiTableComponent,
    DocPagerComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <site-doc-header
      kicker="COMPONENT"
      title="Tree"
      entryPoint="@mki-ng/components/tree"
      summary="Data-owned folder tree with Navigator and Browser presentations, keyboard WAI-ARIA navigation, sticky headers, lazy/paged loading, 10k-row virtual scrolling, and optional dialogs."
      [extraBadges]="['Optional /tree/dialogs', 'WAI-ARIA Tree', 'Zoneless Ready']"
    />

    <!-- Example 1: Navigator -->
    <site-example-card
      sectionId="navigator"
      title="Navigator Presentation (Default)"
      description="Compact indented rows for sidebars. Supports guide lines, compact density, single/multiple selection, and full arrow-key + typeahead navigation."
      [codeTabs]="navCode"
    >
      <div cardControls class="demo-bar">
        <button type="button" class="px-btn px-btn-sm" [attr.aria-pressed]="navLines()" (click)="navLines.set(!navLines())">
          LINES
        </button>
        <button type="button" class="px-btn px-btn-sm" [attr.aria-pressed]="navCompact()" (click)="navCompact.set(!navCompact())">
          COMPACT
        </button>
        <button type="button" class="px-btn px-btn-sm" (click)="cycleSelection()">
          SELECT: {{ selectionMode().toUpperCase() }}
        </button>
        @if (lastActivated()) {
          <span class="px-badge">{{ lastActivated() }}</span>
        }
      </div>

      <div class="tree-surface">
        <mki-tree
          label="Project files"
          [class]="navClass()"
          [selectionMode]="selectionMode()"
          [nodes]="navNodes"
          (activate)="onNavActivate($event)"
        />
      </div>
    </site-example-card>

    <!-- Example 2: Browser + Pixel Icon Template -->
    <site-example-card
      sectionId="browser"
      title="Browser Presentation & Custom Pixel Icons"
      description="Folders display an item area arranged via modifier classes (wrap, grid, list). Toggle Pixel Icons to replace both folder and default item icons using mkiTreeIcon."
      [codeTabs]="browserCode"
    >
      <div cardControls class="demo-bar">
        @for (mode of arrangements; track mode) {
          <button
            type="button"
            class="px-btn px-btn-sm"
            [attr.aria-pressed]="arrangement() === mode"
            (click)="arrangement.set(mode)"
          >
            {{ mode.toUpperCase() }}
          </button>
        }
        <button
          type="button"
          class="px-btn px-btn-sm"
          (click)="itemsPlacement.set(itemsPlacement() === 'first' ? 'last' : 'first')"
        >
          ITEMS: {{ itemsPlacement().toUpperCase() }}
        </button>
        <button
          type="button"
          class="px-btn px-btn-sm"
          [attr.aria-pressed]="pixelIcons()"
          (click)="pixelIcons.set(!pixelIcons())"
        >
          PIXEL ICONS
        </button>
      </div>

      <div class="tree-surface">
        @if (pixelIcons()) {
          <mki-tree
            label="Asset browser"
            presentation="browser"
            [class]="'mki-tree-items-' + arrangement()"
            [itemsPlacement]="itemsPlacement()"
            [nodes]="browserNodes"
          >
            <ng-template mkiTreeIcon let-node let-expanded="expanded">
              @if (node.kind === 'folder') {
                <svg viewBox="0 0 16 16" width="14" height="14" shape-rendering="crispEdges" aria-hidden="true">
                  <path
                    [attr.d]="expanded ? 'M1 3h5l2 2h7v2H3l-2 6V3zm2 5h12l-2 5H1l2-5z' : 'M1 3h5l2 2h7v8H1V3z'"
                    fill="currentColor"
                  />
                </svg>
              } @else {
                <svg viewBox="0 0 16 16" width="14" height="14" shape-rendering="crispEdges" aria-hidden="true">
                  <path d="M3 1h7l3 3v11H3V1zm2 2v10h6V5H9V3H5z" fill="currentColor" />
                </svg>
              }
            </ng-template>
          </mki-tree>
        } @else {
          <mki-tree
            label="Asset browser"
            presentation="browser"
            [class]="'mki-tree-items-' + arrangement()"
            [itemsPlacement]="itemsPlacement()"
            [nodes]="browserNodes"
          />
        }
      </div>
    </site-example-card>

    <!-- Example 3: Actions, Inline Rename & Optional Dialogs -->
    <site-example-card
      sectionId="dialogs"
      title="Actions, Inline Rename & Optional Dialogs"
      description="Click the '...' menu on any folder to create or rename. Toggle Inline Rename to edit in place instead of opening the optional @mki-ng/components/tree/dialogs modal."
      [codeTabs]="dialogsCode"
    >
      <div cardControls class="demo-bar">
        <button
          type="button"
          class="px-btn px-btn-sm px-btn-primary"
          (click)="actionTree.requestCreate(null)"
        >
          + NEW ROOT FOLDER
        </button>
        <button
          type="button"
          class="px-btn px-btn-sm"
          [attr.aria-pressed]="inlineRename()"
          (click)="inlineRename.set(!inlineRename())"
        >
          INLINE RENAME: {{ inlineRename() ? 'ON' : 'OFF' }}
        </button>
        @if (actionLog()) {
          <span class="px-badge">{{ actionLog() }}</span>
        }
      </div>

      <div class="tree-surface">
        <mki-tree
          #actionTree
          mkiTreeDialogs
          label="Editable folders"
          class="mki-tree-lines"
          [nodes]="editableFolders()"
          [actions]="folderActions"
          [inlineRename]="inlineRename()"
          (action)="onAction($event)"
          (folderCreate)="onCreate($event)"
          (folderRename)="onRename($event)"
        />
      </div>
    </site-example-card>

    <!-- Example 4: Lazy, Paging & 10k Virtual Scroll -->
    <site-example-card
      sectionId="scale"
      title="Lazy Loading, Paging & 10,000-Row Virtual Scroll"
      description="Expand 'Remote Archive' (fails once to demo Retry), load paged items, or scroll 10,000 rows while keeping DOM nodes minimal."
      [codeTabs]="scaleCode"
    >
      <div cardControls class="demo-bar">
        <button
          type="button"
          class="px-btn px-btn-sm"
          [attr.aria-pressed]="scaleTab() === 'virtual'"
          (click)="scaleTab.set('virtual')"
        >
          10K VIRTUAL SCROLL
        </button>
        <button
          type="button"
          class="px-btn px-btn-sm"
          [attr.aria-pressed]="scaleTab() === 'async'"
          (click)="scaleTab.set('async')"
        >
          LAZY &amp; PAGED
        </button>
        @if (scaleTab() === 'virtual') {
          <span class="px-badge px-badge-accent">DOM ROWS: {{ renderedCount() }} / 10,000</span>
        } @else {
          <button
            type="button"
            class="px-btn px-btn-sm"
            (click)="loadMoreMode.set(loadMoreMode() === 'auto' ? 'manual' : 'auto')"
          >
            PAGING: {{ loadMoreMode().toUpperCase() }}
          </button>
        }
      </div>

      @if (scaleTab() === 'virtual') {
        <div class="tree-surface">
          <mki-tree
            #virtualTree
            label="10,000 nodes"
            virtualScroll
            class="mki-tree-lines mki-tree-compact virtual-box"
            [virtualRowHeight]="28"
            [nodes]="bulkNodes"
          />
        </div>
      } @else {
        <div class="tree-surface async-box">
          <mki-tree
            label="Async folders"
            presentation="browser"
            class="mki-tree-items-wrap"
            [loadMoreMode]="loadMoreMode()"
            [nodes]="asyncFolders()"
            (loadChildren)="onLoadChildren($event)"
            (loadMore)="onLoadMore($event)"
          />
        </div>
      }
    </site-example-card>

    <section class="doc-section" id="api">
      <h2>API Reference</h2>

      <h3 class="doc-h3">Key Inputs</h3>
      <site-api-table [rows]="inputRows" />

      <h3 class="doc-h3">Events (Outputs)</h3>
      <site-api-table [showDefault]="false" [rows]="outputRows" />

      <h3 class="doc-h3">Public Methods</h3>
      <site-api-table [showDefault]="false" [rows]="methodRows" />
    </section>

    <section class="doc-section" id="styling">
      <h2>Style Contract</h2>
      <p>
        Rows are flat siblings inside <code>.mki-tree-list</code>. Indentation is driven by
        <code>--mki-tree-level</code> and <code>--mki-tree-indent</code>.
      </p>
      <site-api-table nameLabel="CLASS / VARIABLE" typeLabel="ROLE" [rows]="cssRows" />
    </section>

    <site-doc-pager currentPath="/components/tree" />
  `,
  styles: `
    .demo-bar {
      display: flex;
      align-items: center;
      gap: 0.45rem;
      flex-wrap: wrap;
    }

    .tree-surface {
      background: var(--site-surface);
      border: 2px solid var(--site-border);
      padding: 0.5rem;
    }

    .virtual-box {
      height: 260px;
    }

    .async-box {
      max-height: 280px;
      overflow-y: auto;
    }
  `,
})
export class TreeDocComponent implements OnInit, AfterViewInit, OnDestroy {
  readonly #toc = inject(SiteTocService);
  readonly #document = inject(DOCUMENT);
  readonly #host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  #virtualObserver: MutationObserver | null = null;

  // Demo 1 state
  protected readonly navLines = signal(true);
  protected readonly navCompact = signal(false);
  protected readonly selectionMode = signal<MkiTreeSelectionMode>('single');
  protected readonly lastActivated = signal('');
  protected readonly navClass = computed(
    () => `${this.navLines() ? 'mki-tree-lines' : ''} ${this.navCompact() ? 'mki-tree-compact' : ''}`,
  );
  protected readonly navNodes: readonly MkiTreeFolder[] = [
    {
      id: 'src',
      name: 'src',
      folders: [
        {
          id: 'core',
          name: 'core',
          items: [
            { id: 'store', name: 'tree-store.ts' },
            { id: 'naming', name: 'naming.ts' },
          ],
        },
      ],
      items: [
        { id: 'tree-ts', name: 'tree.ts' },
        { id: 'row-ts', name: 'tree-row.ts' },
      ],
    },
    {
      id: 'styles',
      name: 'styles',
      items: [
        { id: 'theme-css', name: 'theme.css' },
        { id: 'tree-css', name: 'tree.css' },
      ],
    },
  ];

  // Demo 2 state
  protected readonly arrangements = ['wrap', 'grid', 'list'] as const;
  protected readonly arrangement = signal<'wrap' | 'grid' | 'list'>('grid');
  protected readonly itemsPlacement = signal<MkiTreeItemsPlacement>('first');
  protected readonly pixelIcons = signal(true);
  protected readonly browserNodes: readonly MkiTreeFolder[] = [
    {
      id: 'sprites',
      name: 'Sprites',
      items: [
        { id: 'hero', name: 'hero-idle.png' },
        { id: 'coin', name: 'coin-spin.png' },
        { id: 'tiles', name: 'dungeon-tiles.png' },
      ],
      folders: [
        {
          id: 'ui',
          name: 'UI Icons',
          items: [
            { id: 'heart', name: 'heart-16.svg' },
            { id: 'sword', name: 'sword-16.svg' },
          ],
        },
      ],
    },
  ];

  // Demo 3 state
  #seq = 0;
  protected readonly inlineRename = signal(false);
  protected readonly actionLog = signal('');
  protected readonly editableFolders = signal<readonly SiteFolder[]>([
    {
      id: 'docs',
      name: 'Documents',
      folders: [
        { id: 'specs', name: 'Specs', items: [{ id: 's1', name: 'window.md', ext: 'md' }] },
        { id: 'locked', name: 'Locked Folder', locked: true },
      ],
    },
    { id: 'inbox', name: 'Inbox' },
  ]);
  protected readonly folderActions: readonly MkiTreeAction[] = [
    { key: 'create', label: 'New subfolder', icon: '+', intent: 'create' },
    { key: 'rename', label: 'Rename', icon: '✎', intent: 'rename' },
    {
      key: 'delete',
      label: 'Delete',
      icon: '×',
      variant: 'danger',
      when: ({ node }) => ((node.data as SiteFolder).locked ? 'disabled' : true),
    },
  ];

  // Demo 4 state
  protected readonly scaleTab = signal<'virtual' | 'async'>('virtual');
  protected readonly bulkNodes = makeBulkFolders();
  protected readonly renderedCount = signal(0);
  protected readonly loadMoreMode = signal<MkiTreeLoadMoreMode>('manual');
  #failOnce = true;
  protected readonly asyncFolders = signal<readonly SiteFolder[]>([
    { id: 'remote', name: 'Remote Archive (lazy)', lazy: true },
    {
      id: 'feed',
      name: 'Paged Releases',
      items: [
        { id: 'r1', name: 'release-01.tgz', ext: 'tgz' },
        { id: 'r2', name: 'release-02.tgz', ext: 'tgz' },
      ],
      paging: { hasMore: true, loading: false },
    },
  ]);

  protected readonly navCode: readonly ExampleCodeTab[] = [
    {
      label: 'HTML',
      lang: 'html',
      code: `<mki-tree
  label="Project files"
  class="mki-tree-lines"
  selectionMode="single"
  [nodes]="folders"
  (activate)="onActivate($event)"
/>`,
    },
    {
      label: 'TS',
      lang: 'ts',
      code: `import { Component } from '@angular/core';
import { MkiTree, MkiTreeFolder, MkiTreeNodeEvent } from '@mki-ng/components/tree';

@Component({
  selector: 'app-project-files',
  imports: [MkiTree],
  templateUrl: './project-files.component.html',
})
export class ProjectFilesComponent {
  readonly folders: MkiTreeFolder[] = [
    {
      id: 'src',
      name: 'src',
      items: [
        { id: 'tree-ts', name: 'tree.ts' },
        { id: 'row-ts', name: 'tree-row.ts' },
      ],
    },
  ];

  onActivate(event: MkiTreeNodeEvent): void {
    console.log('Activated:', event.node.id);
  }
}`,
    },
  ];

  protected readonly browserCode: readonly ExampleCodeTab[] = [
    {
      label: 'HTML',
      lang: 'html',
      code: `<mki-tree
  label="Asset browser"
  presentation="browser"
  class="mki-tree-items-grid"
  [nodes]="folders"
>
  <ng-template mkiTreeIcon let-node let-expanded="expanded">
    <!-- Custom 1-bit SVG icon for folders and default items -->
    <svg viewBox="0 0 16 16" width="14" height="14">...</svg>
  </ng-template>
</mki-tree>`,
    },
  ];

  protected readonly dialogsCode: readonly ExampleCodeTab[] = [
    {
      label: 'HTML',
      lang: 'html',
      code: `<mki-tree
  mkiTreeDialogs
  label="Editable folders"
  [nodes]="folders()"
  [actions]="actions"
  [inlineRename]="inlineRename()"
  (folderCreate)="onCreate($event)"
  (folderRename)="onRename($event)"
/>`,
    },
    {
      label: 'TS',
      lang: 'ts',
      code: `import { Component, signal } from '@angular/core';
import {
  MkiTree,
  MkiTreeAction,
  MkiTreeCreateEvent,
  MkiTreeFlatNode,
  MkiTreeRenameEvent,
} from '@mki-ng/components/tree';
import { MkiTreeDialogs } from '@mki-ng/components/tree/dialogs';

interface SiteFolder extends MkiTreeFlatNode {
  readonly locked?: boolean;
}

@Component({
  selector: 'app-editable-folders',
  imports: [MkiTree, MkiTreeDialogs],
  templateUrl: './editable-folders.component.html',
})
export class EditableFoldersComponent {
  readonly folders = signal<readonly SiteFolder[]>([
    { id: 'docs', name: 'Documents', parentId: null },
    { id: 'system', name: 'System', parentId: null, locked: true },
  ]);
  readonly inlineRename = signal(false);

  readonly actions: MkiTreeAction[] = [
    { key: 'create', label: 'New subfolder', intent: 'create' },
    { key: 'rename', label: 'Rename', intent: 'rename' },
    {
      key: 'delete',
      label: 'Delete',
      variant: 'danger',
      when: ({ node }) => ((node.data as SiteFolder).locked ? 'disabled' : true),
    },
  ];

  // The tree never changes [nodes]: apply each edit to your own data.
  onCreate(event: MkiTreeCreateEvent): void {
    const folder = { id: crypto.randomUUID(), name: event.name, parentId: event.parent?.id ?? null };
    this.folders.update((list) => [...list, folder]);
  }

  onRename(event: MkiTreeRenameEvent): void {
    this.folders.update((list) =>
      list.map((folder) => (folder.id === event.node.id ? { ...folder, name: event.name } : folder)),
    );
  }
}`,
    },
  ];

  protected readonly scaleCode: readonly ExampleCodeTab[] = [
    {
      label: 'VIRTUAL',
      lang: 'html',
      code: `<mki-tree
  label="10,000 nodes"
  virtualScroll
  [virtualRowHeight]="28"
  style="height: 260px"
  [nodes]="bulkNodes"
/>`,
    },
    {
      label: 'LAZY',
      lang: 'ts',
      code: `import { Component, signal } from '@angular/core';
import { MkiTree, MkiTreeFolder, MkiTreeLoadChildrenEvent } from '@mki-ng/components/tree';

@Component({
  selector: 'app-async-tree',
  imports: [MkiTree],
  template: \`<mki-tree [nodes]="folders()" (loadChildren)="onLoadChildren($event)" />\`,
})
export class AsyncTreeComponent {
  readonly folders = signal<readonly MkiTreeFolder[]>([
    { id: 'archive', name: 'Remote Archive', lazy: true },
  ]);

  async onLoadChildren(event: MkiTreeLoadChildrenEvent): Promise<void> {
    try {
      const response = await fetch('/api/folders/' + event.node.id);
      const items = await response.json(); // [{ id, name }]
      this.folders.update((list) =>
        list.map((folder) =>
          folder.id === event.node.id ? { ...folder, items, lazy: false } : folder,
        ),
      );
    } catch {
      event.fail(); // Shows error row with Retry button
    }
  }
}`,
    },
  ];

  protected readonly inputRows: readonly ApiRow[] = [
    { name: 'nodes', type: 'MkiTreeNodes | null | undefined', defaultValue: 'undefined', description: 'Nested folders or flat nodes with parentId. Never mutated.' },
    { name: 'presentation', type: "'nav' | 'browser'", defaultValue: "'nav'", description: 'Compact sidebar rows or folder headers with item areas.' },
    { name: 'initialExpansion', type: "'all' | 'none' | number | MkiTreeId[]", defaultValue: "'all'", description: 'Initial expanded rule for uncontrolled trees.' },
    { name: 'expandedIds / selectedIds', type: 'readonly MkiTreeId[]', defaultValue: 'uncontrolled', description: 'Bind to take full control over expansion or selection state.' },
    { name: 'selectionMode', type: "'none' | 'single' | 'multiple'", defaultValue: "'none'", description: 'Enables click, Ctrl/Cmd toggle, and Shift range selection.' },
    { name: 'actions / inlineRename', type: 'MkiTreeAction[] / boolean', defaultValue: '[] / false', description: 'Folder action menu definitions with per-node when() guards.' },
    { name: 'stickyDepth', type: 'number', defaultValue: '0', description: 'Browser: number of header levels that stack while scrolling.' },
    { name: 'virtualScroll / virtualRowHeight', type: 'boolean / number', defaultValue: 'false / 32', description: 'Navigator: CDK fixed-size virtual scrolling for large trees.' },
  ];

  protected readonly outputRows: readonly ApiRow[] = [
    { name: 'activate', type: 'MkiTreeNodeEvent', description: 'Fired on node click or keyboard confirmation with full ancestor id path.' },
    { name: 'expandedIdsChange / selectedIdsChange', type: 'readonly MkiTreeId[]', description: 'Emitted when expansion or selection changes.' },
    { name: 'action', type: 'MkiTreeActionEvent', description: 'Emitted when a menu action is chosen.' },
    { name: 'folderCreate / folderRename', type: 'MkiTreeCreateEvent / MkiTreeRenameEvent', description: 'Emitted with a validated, trimmed, deduplicated folder name.' },
    { name: 'loadChildren / loadMore', type: 'MkiTreeLoadChildrenEvent / MkiTreeNodeEvent', description: 'Requests lazy children (with fail() callback) or next item page.' },
  ];

  protected readonly methodRows: readonly ApiRow[] = [
    { name: 'expandAll() / collapseAll() / expandTo(id)', type: 'void', description: 'Programmatic expansion helpers.' },
    { name: 'requestCreate(parentId?) / requestRename(id)', type: 'void', description: 'Triggers createRequest / renameRequest or inline rename.' },
    { name: 'checkName() / submitCreate() / submitRename()', type: 'MkiTreeNameResult', description: 'Runs configured validators and duplicate strategy.' },
  ];

  protected readonly cssRows: readonly ApiRow[] = [
    { name: '.mki-tree-lines / .mki-tree-compact', type: 'Modifier class', defaultValue: 'off', description: 'Indentation guide lines and tighter row height.' },
    { name: '.mki-tree-items-wrap, .mki-tree-items-grid, .mki-tree-items-list', type: 'Modifier class', defaultValue: 'wrap', description: 'Browser item area layout.' },
    { name: '--mki-tree-indent', type: 'CSS variable', defaultValue: '1.25rem', description: 'Indentation per nesting level.' },
    { name: '--mki-tree-row-height', type: 'CSS variable', defaultValue: '2rem', description: 'Row min-height (written inline when virtualScroll is on).' },
    { name: '--mki-tree-sticky-z', type: 'CSS variable', defaultValue: '20', description: 'Stacking level for sticky browser headers.' },
  ];

  ngOnInit(): void {
    this.#toc.setHeadings([
      { id: 'navigator', label: 'Navigator (Default)' },
      { id: 'browser', label: 'Browser & Pixel Icons' },
      { id: 'dialogs', label: 'Actions & Dialogs' },
      { id: 'scale', label: 'Lazy, Paging & 10k Virtual' },
      { id: 'api', label: 'API Reference' },
      { id: 'styling', label: 'Style Contract' },
    ]);
  }

  ngAfterViewInit(): void {
    this.updateRenderedCount();
    const view = this.#document.defaultView;
    if (view?.MutationObserver) {
      this.#virtualObserver = new view.MutationObserver(() => this.updateRenderedCount());
      this.#virtualObserver.observe(this.#host, { childList: true, subtree: true });
    }
  }

  ngOnDestroy(): void {
    this.#virtualObserver?.disconnect();
    this.#virtualObserver = null;
    this.#toc.clear();
  }

  protected cycleSelection(): void {
    const order: readonly MkiTreeSelectionMode[] = ['none', 'single', 'multiple'];
    const next = order[(order.indexOf(this.selectionMode()) + 1) % order.length];
    this.selectionMode.set(next);
  }

  protected onNavActivate(event: MkiTreeNodeEvent): void {
    const path = [...event.node.path, event.node.id].join(' / ');
    this.lastActivated.set(`activate: ${path}`);
  }

  protected onAction(event: MkiTreeActionEvent): void {
    if (event.key === 'delete') {
      this.editableFolders.update((list) => patchFolder(list, event.node.id, () => null));
      this.actionLog.set(`Deleted "${event.node.name}"`);
    }
  }

  protected onCreate(event: MkiTreeCreateEvent): void {
    const created: SiteFolder = { id: `new-${++this.#seq}`, name: event.name };
    this.editableFolders.update((list) =>
      event.parent === null
        ? [...list, created]
        : patchFolder(list, event.parent.id, (folder) => ({
            ...folder,
            folders: [...(folder.folders ?? []), created],
          })),
    );
    this.actionLog.set(`Created "${event.name}"`);
  }

  protected onRename(event: MkiTreeRenameEvent): void {
    this.editableFolders.update((list) =>
      patchFolder(list, event.node.id, (folder) => ({ ...folder, name: event.name })),
    );
    this.actionLog.set(`Renamed to "${event.name}"`);
  }

  protected onLoadChildren(event: MkiTreeLoadChildrenEvent): void {
    const view = this.#document.defaultView;
    view?.setTimeout(() => {
      if (this.#failOnce) {
        this.#failOnce = false;
        event.fail();
        return;
      }
      this.asyncFolders.update((list) =>
        patchFolder(list, event.node.id, (folder) => ({
          ...folder,
          lazy: false,
          items: [
            { id: 'arc-1', name: 'archive-2025.zip', ext: 'zip' },
            { id: 'arc-2', name: 'changelog.txt', ext: 'txt' },
          ],
        })),
      );
    }, 450);
  }

  protected onLoadMore(event: MkiTreeNodeEvent): void {
    const id = event.node.id;
    this.asyncFolders.update((list) =>
      patchFolder(list, id, (folder) => ({ ...folder, paging: { hasMore: true, loading: true } })),
    );
    this.#document.defaultView?.setTimeout(() => {
      this.asyncFolders.update((list) =>
        patchFolder(list, id, (folder) => {
          const count = folder.items?.length ?? 0;
          const added: SiteFile[] = [1, 2].map((offset) => ({
            id: `r-${count + offset}`,
            name: `release-${String(count + offset).padStart(2, '0')}.tgz`,
            ext: 'tgz',
          }));
          const items = [...(folder.items ?? []), ...added];
          return { ...folder, items, paging: { hasMore: items.length < 6, loading: false } };
        }),
      );
    }, 450);
  }

  protected updateRenderedCount(): void {
    const count = this.#host.querySelectorAll('.virtual-box .mki-tree-node').length;
    this.renderedCount.set(count);
  }
}
