import { Overlay, OverlayRef } from '@angular/cdk/overlay';
import { Platform } from '@angular/cdk/platform';
import { TemplatePortal } from '@angular/cdk/portal';
import {
  CdkFixedSizeVirtualScroll,
  CdkVirtualForOf,
  CdkVirtualScrollViewport,
} from '@angular/cdk/scrolling';
import { DOCUMENT, NgTemplateOutlet } from '@angular/common';
import {
  AfterContentChecked,
  AfterViewChecked,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  NgZone,
  OnDestroy,
  TemplateRef,
  ViewContainerRef,
  booleanAttribute,
  computed,
  contentChild,
  forwardRef,
  inject,
  input,
  isDevMode,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';

import { MKI_TREE_CONFIG, MkiTreeItemsPlacement, MkiTreeLoadMoreMode, mergeMkiTreeDuplicateStrategy } from './config';
import { MkiTreeLabels } from './core/labels';
import {
  MkiTreeDuplicateSetting,
  MkiTreeNameComparison,
  MkiTreeNameResult,
  MkiTreeNameValidator,
  TreeNameSettings,
  resolveTreeName,
} from './core/naming';
import { TreeRow, TreeStore, folderRowKey, itemsRowKey } from './core/tree-store';
import {
  MkiTreeId,
  MkiTreeInitialExpansion,
  MkiTreeNode,
  MkiTreeNodes,
  MkiTreeSelectionMode,
} from './core/types';
import { TreePagingObserver } from './paging-observer';
import { firstFocusable } from './scroll';
import { TreeStickyController, TreeStickyTarget } from './sticky';
import {
  MkiTreeEmptyTemplate,
  MkiTreeHeaderTemplate,
  MkiTreeIconTemplate,
  MkiTreeItemTemplate,
} from './templates';
import { MKI_TREE, MkiTreeRow, parentRowKey } from './tree-row';
import {
  MkiTreeAction,
  MkiTreeActionEvent,
  MkiTreeCreateEvent,
  MkiTreeCreateRequest,
  MkiTreeLoadChildrenEvent,
  MkiTreeNodeEvent,
  MkiTreeOverflow,
  MkiTreePresentation,
  MkiTreeRenameEvent,
  MkiTreeSelectable,
  MkiTreeSortEvent,
  MkiTreeSortOption,
  MkiTreeSortScope,
  MkiTreeSortValue,
} from './tree-types';

/** @internal An action as it applies to one folder. */
export interface TreeMenuEntry {
  readonly action: MkiTreeAction;
  readonly disabled: boolean;
}

/** Typing characters within this time of each other searches for the combined text. */
const TYPEAHEAD_MS = 600;

const NO_ACTIONS: readonly TreeMenuEntry[] = Object.freeze([]);
const NO_KEYS: ReadonlySet<string> = new Set();

/**
 * A folder tree. Give it folders and it shows them; everything else is optional.
 *
 * ```html
 * <mki-tree [nodes]="folders" />
 * ```
 *
 * Two presentations share the same behavior: `nav` (default) is a compact list with one row
 * per folder and item, `browser` shows the items of every expanded folder in an item area.
 *
 * The tree neither owns nor changes the data. Whatever the user does that would change it is
 * reported as an event, and the application decides what happens.
 */
@Component({
  selector: 'mki-tree',
  exportAs: 'mkiTree',
  imports: [
    MkiTreeRow,
    NgTemplateOutlet,
    CdkVirtualScrollViewport,
    CdkFixedSizeVirtualScroll,
    CdkVirtualForOf,
  ],
  providers: [{ provide: MKI_TREE, useExisting: forwardRef(() => MkiTree) }],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (_virtual()) {
      <cdk-virtual-scroll-viewport
        #list
        class="mki-tree-list"
        role="tree"
        style="height: 100%"
        [itemSize]="virtualRowHeight()"
        [attr.aria-label]="label() || null"
        [attr.aria-multiselectable]="selectionMode() === 'multiple' ? 'true' : null"
        [attr.tabindex]="focusWithin() ? -1 : 0"
        (focus)="onListFocus()"
        (focusin)="onFocusIn($event)"
        (focusout)="onFocusOut($event)"
        (keydown)="onKeydown($event)"
        (animationend)="onAnimationEnd()"
      >
        <div
          *cdkVirtualFor="let row of rows(); trackBy: trackRow"
          [mkiTreeRow]="row"
          style="box-sizing: border-box; overflow: hidden"
          [style.height.px]="virtualRowHeight()"
        ></div>
      </cdk-virtual-scroll-viewport>
    } @else {
      <div
        #list
        class="mki-tree-list"
        role="tree"
        [attr.aria-label]="label() || null"
        [attr.aria-multiselectable]="selectionMode() === 'multiple' ? 'true' : null"
        (focusin)="onFocusIn($event)"
        (focusout)="onFocusOut($event)"
        (keydown)="onKeydown($event)"
        (animationend)="onAnimationEnd()"
      >
        @for (row of rows(); track row.key) {
          <div [mkiTreeRow]="row"></div>
        }
      </div>
    }
    <!-- Announces loading, failures and the end of a list. Hidden from view, not from assistive technologies. -->
    <div
      class="mki-tree-live"
      aria-live="polite"
      style="position: absolute; width: 1px; height: 1px; margin: -1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap"
    >{{ announcement() }}</div>
    <ng-template #menuTemplate>
      @if (menu(); as open) {
        <div
          class="mki-tree-menu"
          role="menu"
          tabindex="-1"
          [attr.aria-label]="labels.actions(open.node.name)"
          (keydown)="onMenuKeydown($event)"
        >
          @for (entry of open.entries; track entry.action.key) {
            <button
              type="button"
              role="menuitem"
              class="mki-tree-menu-item"
              tabindex="-1"
              [attr.data-key]="entry.action.key"
              [attr.data-variant]="entry.action.variant ?? null"
              [attr.aria-disabled]="entry.disabled ? 'true' : null"
              (click)="runAction(open.node, entry)"
            >
              @if (iconTemplate(entry.action); as icon) {
                <span class="mki-tree-icon" aria-hidden="true"><ng-container *ngTemplateOutlet="icon" /></span>
              } @else if (iconText(entry.action)) {
                <span class="mki-tree-icon" aria-hidden="true">{{ iconText(entry.action) }}</span>
              }
              <span class="mki-tree-label">{{ entry.action.label }}</span>
            </button>
          }
        </div>
      }
    </ng-template>
  `,
  host: {
    class: 'mki-tree',
    '[class.mki-tree-nav]': 'presentation() === "nav"',
    '[class.mki-tree-browser]': 'presentation() === "browser"',
    '[attr.data-overflow]': 'presentation() === "nav" ? overflow() : null',
    '[attr.data-readonly]': 'readonly() ? "" : null',
    '[attr.data-virtual]': '_virtual() ? "" : null',
    // A custom element is inline by default. The list inside needs a block to live in.
    '[style.display]': '"block"',
    '[style.--mki-tree-row-height]': '_virtual() ? virtualRowHeight() + "px" : null',
  },
})
export class MkiTree implements AfterContentChecked, AfterViewChecked, OnDestroy {
  // ---------------------------------------------------------------- inputs

  /** The data: nested folders, or flat nodes that name their parent. */
  readonly nodes = input<MkiTreeNodes | null | undefined>();
  /** `nav`: one row per folder and item. `browser`: folders with an item area. Default `nav`. */
  readonly presentation = input<MkiTreePresentation>('nav');
  /** Accessible name of the tree. */
  readonly label = input<string | undefined>();

  /** Which folders start expanded. Default: the `initialExpansion` of the tree config. */
  readonly initialExpansion = input<MkiTreeInitialExpansion | undefined>();
  /**
   * The expanded folders. Bind it to control the expansion yourself: the tree then reports
   * every change through `expandedIdsChange` and shows what you pass back in. Leave it out and
   * the tree manages the expansion.
   */
  readonly expandedIds = input<readonly MkiTreeId[] | undefined>();

  /** Default `'none'`. */
  readonly selectionMode = input<MkiTreeSelectionMode>('none');
  /** The selected nodes. Bind it to control the selection yourself, like `expandedIds`. */
  readonly selectedIds = input<readonly MkiTreeId[] | undefined>();
  /** Which nodes can be selected. Default `'all'`. */
  readonly selectable = input<MkiTreeSelectable>('all');

  /** The operations offered on folders. */
  readonly actions = input<readonly MkiTreeAction[]>([]);
  /** Turns off every action, and with them creating and renaming. */
  readonly readonly = input(false, { transform: booleanAttribute });
  /** Renames a folder right where its name is, instead of emitting `renameRequest`. */
  readonly inlineRename = input(false, { transform: booleanAttribute });

  /** Browser: where the item area of a folder goes. Default: the tree config. */
  readonly itemsPlacement = input<MkiTreeItemsPlacement | undefined>();
  /** Browser: number of levels whose headers stay in view while scrolling. Default: the tree config. */
  readonly stickyDepth = input<number | undefined>();

  /** Distance in pixels before the end of a paged list at which more is requested. Default: the tree config. */
  readonly loadMoreMargin = input<number | undefined>();
  /** Default: the tree config. */
  readonly loadMoreMode = input<MkiTreeLoadMoreMode | undefined>();

  /** Sort options. Providing at least one shows the sort control. */
  readonly sortOptions = input<readonly MkiTreeSortOption[]>([]);
  /** The chosen sort option. The application owns it; the tree never sorts. */
  readonly sortValue = input<MkiTreeSortValue>(null);
  /** The folders that show the sort control. Default `'root'`. */
  readonly sortScope = input<MkiTreeSortScope>('root');

  /** Checks a folder name passes. Default: the tree config. */
  readonly nameValidators = input<readonly MkiTreeNameValidator[] | undefined>();
  /** Default: the tree config. */
  readonly nameComparison = input<MkiTreeNameComparison | undefined>();
  /** Default: the tree config. */
  readonly duplicateStrategy = input<MkiTreeDuplicateSetting | undefined>();

  /** Navigator: what happens to a name wider than its row. Default `'truncate'`. */
  readonly overflow = input<MkiTreeOverflow>('truncate');
  /**
   * Navigator: renders only the rows in view. The tree needs a height of its own, and every
   * row is `virtualRowHeight` pixels tall.
   */
  readonly virtualScroll = input(false, { transform: booleanAttribute });
  /** Height of a row in pixels while virtual scrolling is on. Default `32`. */
  readonly virtualRowHeight = input(32);

  // ---------------------------------------------------------------- outputs

  readonly expandedIdsChange = output<readonly MkiTreeId[]>();
  readonly selectedIdsChange = output<readonly MkiTreeId[]>();
  /** A node was clicked or confirmed with the keyboard. */
  readonly activate = output<MkiTreeNodeEvent>();
  /** An action was chosen for a folder. */
  readonly action = output<MkiTreeActionEvent>();
  /** A folder marked `lazy` was expanded: load its children. */
  readonly loadChildren = output<MkiTreeLoadChildrenEvent>();
  /** The end of a paged list is in reach: load the next page of the folder. */
  readonly loadMore = output<MkiTreeNodeEvent>();
  /** A sort option was chosen for a folder. */
  readonly sortChange = output<MkiTreeSortEvent>();
  /** The user wants a new folder. Ask for its name, then call `submitCreate()`. */
  readonly createRequest = output<MkiTreeCreateRequest>();
  /** The user wants to rename a folder. Ask for the name, then call `submitRename()`. */
  readonly renameRequest = output<MkiTreeNodeEvent>();
  /** A new folder with a checked name is to be created. */
  readonly folderCreate = output<MkiTreeCreateEvent>();
  /** A folder is to be renamed to a checked name. */
  readonly folderRename = output<MkiTreeRenameEvent>();

  // ---------------------------------------------------------------- internals

  readonly #config = inject(MKI_TREE_CONFIG);
  readonly #document = inject(DOCUMENT);
  readonly #zone = inject(NgZone);
  readonly #overlay = inject(Overlay);
  readonly #viewContainer = inject(ViewContainerRef);
  readonly #element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  readonly #isBrowser = inject(Platform).isBrowser;

  readonly #store = new TreeStore();
  readonly #revision = signal(0);
  #seenRevision = 0;
  #nodes: MkiTreeNodes | null | undefined;
  #initialized = false;

  /**
   * The elements of the rows by key. Virtual scrolling keeps rows it took out of the list for
   * reuse, and such a row still stands for the node it showed last, so a key can have more than
   * one element. At most one of them is in the document.
   */
  readonly #elements = new Map<string, HTMLElement[]>();
  readonly #rowsByElement = new WeakMap<Element, () => TreeRow>();
  readonly #activeKey = signal<string | null>(null);
  #activeNode: MkiTreeNode | null = null;
  #pendingFocus: string | null = null;
  #typed = '';
  #typedAt = 0;

  #menuRef: OverlayRef | null = null;
  #menuRestore: HTMLElement | null = null;
  #sticky: TreeStickyController | null = null;
  #stickyRows: readonly TreeRow[] | null = null;
  #stickyDepth = 0;
  #stickyList: HTMLElement | null = null;
  #pagingObserver: TreePagingObserver | null = null;

  /** @internal The element that holds the rows. */
  protected readonly list = viewChild<unknown, ElementRef<HTMLElement>>('list', { read: ElementRef });
  /** @internal */
  protected readonly viewport = viewChild(CdkVirtualScrollViewport);
  /** @internal */
  protected readonly menuTemplate = viewChild.required<TemplateRef<unknown>>('menuTemplate');

  /** The texts this tree shows and announces, as configured. Frozen. */
  readonly labels: MkiTreeLabels = this.#config.labels;
  /** @internal */
  readonly _headerTemplate = contentChild(MkiTreeHeaderTemplate);
  /** @internal */
  readonly _itemTemplate = contentChild(MkiTreeItemTemplate);
  /** @internal */
  readonly _emptyTemplate = contentChild(MkiTreeEmptyTemplate);
  /** @internal */
  readonly _iconTemplate = contentChild(MkiTreeIconTemplate);

  /** @internal Virtual scrolling needs rows of one height, which only the navigator has. */
  readonly _virtual = computed(() => this.virtualScroll() && this.presentation() === 'nav');
  /** @internal */
  readonly _stickyDepth = computed(() =>
    this.presentation() === 'browser'
      ? Math.max(0, Math.floor(this.stickyDepth() ?? this.#config.stickyDepth))
      : 0,
  );
  /** @internal The folder being renamed in place, and why its new name was refused. */
  readonly _editing = signal<{ readonly key: string; readonly error: string | null } | null>(null);
  /** @internal Rows revealed by the last expansion. */
  readonly _entering = signal<ReadonlySet<string>>(NO_KEYS);
  /** @internal */
  readonly _menuKey = computed(() => {
    const open = this.menu();
    return open ? folderRowKey(open.node.id) : null;
  });

  readonly #selectableNode = computed<(node: MkiTreeNode) => boolean>(() => {
    const selectable = this.selectable();
    if (typeof selectable === 'function') {
      return selectable;
    }
    return selectable === 'all' ? () => true : (node) => node.kind === (selectable === 'folders' ? 'folder' : 'item');
  });

  readonly #nameSettings = computed<TreeNameSettings>(() => {
    const validators = this.nameValidators();
    return Object.freeze({
      validators: validators ? Object.freeze([...validators]) : this.#config.nameValidators,
      comparison: this.nameComparison() ?? this.#config.nameComparison,
      duplicate: mergeMkiTreeDuplicateStrategy(this.#config.duplicateStrategy, this.duplicateStrategy()),
      defaultName: this.#config.defaultFolderName,
      labels: this.#config.labels,
    });
  });

  /** @internal The visible list. */
  protected readonly rows = computed(() => {
    this.#revision();
    return this.#store.rows;
  });
  readonly #rowIndex = computed(() => new Map(this.rows().map((row, index) => [row.key, index])));

  /** The one row that is in the Tab order. */
  readonly #tabbableKey = computed(() => {
    const index = this.#rowIndex();
    const active = this.#activeKey();
    if (active !== null && index.has(active)) {
      return active;
    }
    // The active row is gone, for example because an ancestor was collapsed.
    const path = this.#activeNode?.path ?? [];
    for (let position = path.length - 1; position >= 0; position--) {
      const key = folderRowKey(path[position]);
      if (index.has(key)) {
        return key;
      }
    }
    return this.rows().find((row) => row.kind !== 'items')?.key ?? null;
  });

  /** @internal */
  protected readonly focusWithin = signal(false);
  /** @internal */
  protected readonly announcement = signal('');
  /** @internal The open action menu. */
  protected readonly menu = signal<{
    readonly node: MkiTreeNode;
    readonly entries: readonly TreeMenuEntry[];
  } | null>(null);

  /** @internal */
  protected readonly trackRow = (_index: number, row: TreeRow): string => row.key;

  // ---------------------------------------------------------------- public methods

  /** Expands every folder. Folders whose children are not loaded yet stay collapsed. */
  expandAll(): void {
    this.#syncNow();
    this.#emitExpanded(this.#store.expandAll());
  }

  collapseAll(): void {
    this.#syncNow();
    this.#emitExpanded(this.#store.collapseAll());
  }

  /** Expands the ancestors of a node, so the node is shown. */
  expandTo(id: MkiTreeId): void {
    this.#syncNow();
    this.#emitExpanded(this.#store.expandTo(id));
  }

  expand(id: MkiTreeId): void {
    this.#syncNow();
    this.#emitExpanded(this.#store.expand(id));
  }

  collapse(id: MkiTreeId): void {
    this.#syncNow();
    this.#emitExpanded(this.#store.collapse(id));
  }

  /**
   * Starts creating a folder inside the given folder (`null`: at the top level) by emitting
   * `createRequest`. Does nothing while the tree is read-only.
   */
  requestCreate(parentId: MkiTreeId | null = null): void {
    this.#syncNow();
    const parent = parentId === null ? null : this.#folder(parentId);
    if (this.readonly() || parent === undefined) {
      return;
    }
    this.createRequest.emit(Object.freeze({ parent }));
  }

  /**
   * Starts renaming a folder: in place when `inlineRename` is on, otherwise by emitting
   * `renameRequest`. Does nothing while the tree is read-only.
   */
  requestRename(id: MkiTreeId): void {
    this.#syncNow();
    const node = this.#folder(id);
    if (this.readonly() || !node) {
      return;
    }
    if (!this.inlineRename()) {
      this.renameRequest.emit(Object.freeze({ node }));
      return;
    }
    this.#emitExpanded(this.#store.expandTo(id));
    this.#setActive(folderRowKey(id), node);
    this._editing.set({ key: folderRowKey(id), error: null });
  }

  /**
   * Checks a folder name without submitting it. Use it to validate while the user types.
   *
   * @param mode `'create'`: `target` is the parent folder (`null`: the top level).
   *   `'rename'`: `target` is the folder to rename.
   */
  checkName(mode: 'create' | 'rename', target: MkiTreeId | null, name: string): MkiTreeNameResult {
    this.#syncNow();
    const settings = this.#nameSettings();
    if (mode === 'create') {
      if (target !== null && !this.#folder(target)) {
        return { status: 'invalid', name: name.trim(), error: '' };
      }
      return resolveTreeName({ mode, name, siblings: this.#store.folderNames(target) }, settings);
    }
    const node = target === null ? undefined : this.#folder(target);
    if (!node) {
      return { status: 'invalid', name: name.trim(), error: '' };
    }
    return resolveTreeName(
      {
        mode,
        name,
        currentName: node.name,
        siblings: this.#store.folderNames(node.parentId, node.id),
      },
      settings,
    );
  }

  /**
   * Submits the name of a new folder. Emits `folderCreate` when the name passes; the result
   * says what happened. The name is trimmed, defaulted and made unique first.
   */
  submitCreate(parentId: MkiTreeId | null, name: string): MkiTreeNameResult {
    const result = this.checkName('create', parentId, name);
    if (result.status === 'ok' && !this.readonly()) {
      const parent = parentId === null ? null : (this.#folder(parentId) ?? null);
      this.folderCreate.emit(Object.freeze({ parent, name: result.name }));
    }
    return result;
  }

  /**
   * Submits the new name of a folder. Emits `folderRename` when the name passes and differs
   * from the current one; the result says what happened.
   */
  submitRename(id: MkiTreeId, name: string): MkiTreeNameResult {
    const result = this.checkName('rename', id, name);
    const node = this.#folder(id);
    if (result.status === 'ok' && node && !this.readonly()) {
      this.folderRename.emit(Object.freeze({ node, name: result.name }));
    }
    return result;
  }

  // ---------------------------------------------------------------- lifecycle

  ngAfterContentChecked(): void {
    // The one place where a change detection pass brings the store in line with the inputs:
    // the inputs are set, the templates placed inside the tree are known, and the tree itself
    // is rendered only after this.
    this.#syncInputs();
  }

  ngAfterViewChecked(): void {
    if (!this.#isBrowser) {
      return;
    }
    this.#syncVirtualRoles();
    this.#syncSticky();
    const key = this.#pendingFocus;
    if (key !== null) {
      if (!this.#rowIndex().has(key)) {
        // The row left the list before it was rendered.
        this.#pendingFocus = null;
      } else {
        // An element that virtual scrolling took out cannot take focus: wait for the row itself.
        const element = this.#rowElement(key);
        if (element?.isConnected) {
          this.#pendingFocus = null;
          element.focus();
        }
      }
    }
  }

  ngOnDestroy(): void {
    this.#closeMenu(false);
    this.#sticky?.destroy();
    this.#pagingObserver?.disconnect();
  }

  // ---------------------------------------------------------------- used by the rows

  /** @internal */
  _node(id: MkiTreeId): MkiTreeNode | undefined {
    return this.#store.get(id);
  }

  /** @internal */
  _isTabbable(key: string): boolean {
    // With virtual scrolling the list itself is the Tab stop while focus is elsewhere,
    // because the row that would be may not be rendered.
    return this.#tabbableKey() === key && (!this._virtual() || this.focusWithin());
  }

  /** @internal */
  _registerRow(key: string, element: HTMLElement, row: () => TreeRow): void {
    const elements = this.#elements.get(key);
    if (!elements) {
      this.#elements.set(key, [element]);
    } else if (!elements.includes(element)) {
      elements.push(element);
    }
    this.#rowsByElement.set(element, row);
  }

  /** @internal */
  _unregisterRow(key: string, element: HTMLElement): void {
    const elements = this.#elements.get(key);
    const index = elements ? elements.indexOf(element) : -1;
    if (!elements || index < 0) {
      return;
    }
    if (elements.length === 1) {
      this.#elements.delete(key);
    } else {
      elements.splice(index, 1);
    }
  }

  /** @internal */
  _observeEnd(element: HTMLElement, id: MkiTreeId): void {
    if (!this.#isBrowser) {
      return;
    }
    this.#pagingObserver ??= new TreePagingObserver(
      this.#document.defaultView,
      this.loadMoreMargin() ?? this.#config.loadMoreMargin,
      (folder) => this.#zone.run(() => this._requestMore(folder)),
    );
    this.#pagingObserver.observe(element, id);
  }

  /** @internal */
  _unobserveEnd(element: HTMLElement): void {
    this.#pagingObserver?.unobserve(element);
  }

  /** @internal Asks for the next page of a folder, unless a request is running already. */
  _requestMore(id: MkiTreeId): void {
    const node = this.#store.get(id);
    if (node && this.#store.requestMore(id)) {
      this.#flush();
      this.loadMore.emit(Object.freeze({ node }));
    }
  }

  /** @internal */
  _toggle(id: MkiTreeId): void {
    const wasExpanded = this.#store.isExpanded(id);
    const next = this.#store.toggle(id);
    if (next && !wasExpanded) {
      this.#markEntering(id);
    }
    this.#emitExpanded(next);
  }

  /**
   * @internal
   * A node was clicked or confirmed. Selects it when selection applies to it; a folder that
   * cannot be selected expands or collapses instead.
   */
  _activateNode(node: MkiTreeNode, event: MouseEvent | null): void {
    if (this.selectionMode() !== 'none' && this.#selectableNode()(node)) {
      const how = event?.ctrlKey || event?.metaKey ? 'toggle' : event?.shiftKey ? 'range' : 'replace';
      this.#emitSelected(this.#store.select(node.id, how));
    } else if (node.kind === 'folder') {
      this._toggle(node.id);
    }
    this.activate.emit(Object.freeze({ node }));
  }

  /** @internal A status row was clicked or confirmed: retry, or load the next page. */
  _activateStatus(row: TreeRow): void {
    if (row.children === 'error') {
      this.#store.retryChildren(row.node.id);
      this.#flush();
    } else if (row.paging === 'manual') {
      this._requestMore(row.node.id);
    }
  }

  /** @internal The actions shown for a folder. Empty while the tree is read-only. */
  _availableActions(node: MkiTreeNode): readonly TreeMenuEntry[] {
    if (this.readonly() || node.kind !== 'folder') {
      return NO_ACTIONS;
    }
    const context = Object.freeze({ node, level: node.level });
    const entries: TreeMenuEntry[] = [];
    for (const action of this.actions()) {
      const verdict = action.when ? action.when(context) : true;
      if (verdict !== false && verdict !== 'hidden') {
        entries.push({ action, disabled: verdict === 'disabled' });
      }
    }
    return entries;
  }

  /** @internal Opens the action menu of a folder. Focus goes back to `restore` when it closes. */
  _openActions(node: MkiTreeNode, anchor: HTMLElement, restore: HTMLElement): void {
    const entries = this._availableActions(node);
    this.#closeMenu(false);
    if (!this.#isBrowser || !entries.length) {
      return;
    }
    this.menu.set({ node, entries });
    const positionStrategy = this.#overlay
      .position()
      .flexibleConnectedTo(anchor)
      .withPositions([
        { originX: 'end', originY: 'bottom', overlayX: 'end', overlayY: 'top' },
        { originX: 'end', originY: 'top', overlayX: 'end', overlayY: 'bottom' },
        { originX: 'start', originY: 'bottom', overlayX: 'start', overlayY: 'top' },
        { originX: 'start', originY: 'top', overlayX: 'start', overlayY: 'bottom' },
      ]);
    // The open state is explicit: the menu closes on a choice, Escape, Tab or a press outside,
    // never as a side effect of losing focus.
    const ref = this.#overlay.create({
      positionStrategy,
      hasBackdrop: true,
      backdropClass: 'cdk-overlay-transparent-backdrop',
      panelClass: 'mki-tree-menu-pane',
      scrollStrategy: this.#overlay.scrollStrategies.reposition(),
    });
    this.#menuRef = ref;
    this.#menuRestore = restore;
    ref.backdropClick().subscribe(() => this.#closeMenu(true));
    // The menu is drawn outside the tree, so it would miss a theme set on a local ancestor.
    // Skip when the ancestor already contains the overlay (for example <html>), so root-level
    // CSS custom property overrides are not reset by `[data-mki-theme]` in theme.css.
    const themeHost = this.#element.closest('[data-mki-theme]');
    if (themeHost && !themeHost.contains(ref.overlayElement)) {
      const theme = themeHost.getAttribute('data-mki-theme');
      if (theme) {
        ref.overlayElement.setAttribute('data-mki-theme', theme);
      }
    }
    ref.attach(new TemplatePortal(this.menuTemplate(), this.#viewContainer));
    // Without an entry that can be chosen the menu itself takes the focus. Left where it was, the
    // focus would send every key to the row below the menu, and Escape to whatever holds the tree.
    (this.#menuItems()[0] ?? ref.overlayElement.querySelector<HTMLElement>('[role="menu"]'))?.focus();
  }

  /** @internal */
  _showsSort(node: MkiTreeNode): boolean {
    if (!this.sortOptions().length) {
      return false;
    }
    const scope = this.sortScope();
    if (typeof scope === 'function') {
      return scope(node);
    }
    return scope === 'all' || node.level < (scope === 'root' ? 1 : scope);
  }

  /** @internal */
  _sortKey(node: MkiTreeNode): string | null {
    const value = this.sortValue();
    return typeof value === 'function' ? value(node) : value;
  }

  /** @internal */
  _sort(node: MkiTreeNode, key: string | null): void {
    this.sortChange.emit(Object.freeze({ node, key }));
  }

  /** @internal Ends renaming in place with the typed name. */
  _commitRename(node: MkiTreeNode, name: string, restoreFocus: boolean): void {
    const editing = this._editing();
    if (!editing) {
      return;
    }
    // Emitting may make the application replace the data, which removes the field.
    const result = this.checkName('rename', node.id, name);
    if (result.status === 'invalid' && restoreFocus) {
      this._editing.set({ key: editing.key, error: result.error });
      return;
    }
    this._cancelRename(restoreFocus);
    if (result.status === 'ok') {
      this.folderRename.emit(Object.freeze({ node, name: result.name }));
    }
  }

  /** @internal */
  _cancelRename(restoreFocus: boolean): void {
    const editing = this._editing();
    if (!editing) {
      return;
    }
    this._editing.set(null);
    if (restoreFocus) {
      this.#rowElement(editing.key)?.focus();
    }
  }

  // ---------------------------------------------------------------- template handlers

  /** @internal */
  protected onListFocus(): void {
    const key = this.#tabbableKey();
    if (key !== null) {
      this.focusWithin.set(true);
      this.#focusRow(key);
    }
  }

  /** @internal */
  protected onFocusIn(event: FocusEvent): void {
    this.focusWithin.set(true);
    const row = this.#rowsByElement.get(event.target as Element)?.();
    if (row && row.kind !== 'items') {
      this.#setActive(row.key, row.node);
    }
  }

  /** @internal */
  protected onFocusOut(event: FocusEvent): void {
    const next = event.relatedTarget as Node | null;
    if (!next || !this.list()?.nativeElement.contains(next)) {
      this.focusWithin.set(false);
    }
  }

  /** @internal */
  protected onAnimationEnd(): void {
    if (this._entering().size) {
      this._entering.set(NO_KEYS);
    }
  }

  /** @internal */
  protected onKeydown(event: KeyboardEvent): void {
    if (event.defaultPrevented) {
      return;
    }
    const target = event.target as HTMLElement;
    // The row as it is now, not as it was rendered: with coalesced or zoneless change
    // detection a second key can arrive before the first one is on screen.
    const row = this.#currentRow(target);
    if (!row || row.kind === 'items') {
      // Inside an item area, Escape goes back to the folder the area belongs to.
      if (event.key === 'Escape') {
        const area = this.#areaOf(target);
        if (area) {
          event.preventDefault();
          this.#focusRow(folderRowKey(area.node.id));
        }
      }
      return;
    }

    const rows = this.rows();
    const index = this.#rowIndex().get(row.key) ?? -1;
    const node = row.node;
    let handled = true;
    switch (event.key) {
      case 'ArrowDown':
        this.#focusIndex(this.#step(index, 1));
        break;
      case 'ArrowUp':
        this.#focusIndex(this.#step(index, -1));
        break;
      case 'Home':
        this.#focusIndex(this.#step(-1, 1));
        break;
      case 'End':
        this.#focusIndex(this.#step(rows.length, -1));
        break;
      case 'ArrowRight':
        if (row.kind === 'folder' && row.expandable && !row.expanded) {
          this._toggle(node.id);
        } else if (row.kind === 'folder' && row.expanded) {
          const child = this.#step(index, 1);
          if (child > index && child < index + row.span) {
            this.#focusIndex(child);
          }
        }
        break;
      case 'ArrowLeft': {
        if (row.kind === 'folder' && row.expanded) {
          this._toggle(node.id);
        } else {
          const parent = parentRowKey(row);
          if (parent !== null) {
            this.#focusRow(parent);
          }
        }
        break;
      }
      case 'Enter':
        if (row.kind === 'status') {
          this._activateStatus(row);
        } else {
          this._activateNode(node, null);
        }
        break;
      case ' ':
        if (row.kind === 'status') {
          this._activateStatus(row);
        } else if (row.selectable) {
          this.#emitSelected(
            this.#store.select(node.id, this.selectionMode() === 'multiple' ? 'toggle' : 'replace'),
          );
        } else {
          this._activateNode(node, null);
        }
        break;
      case 'F2': {
        const rename = this._availableActions(node).find(
          (entry) => entry.action.intent === 'rename' && !entry.disabled,
        );
        if (row.kind === 'folder' && rename) {
          this.#runAction(node, rename);
        } else {
          handled = false;
        }
        break;
      }
      case 'F10':
      case 'ContextMenu':
        if ((event.key === 'ContextMenu' || event.shiftKey) && row.kind === 'folder') {
          this._openActions(
            node,
            target.querySelector<HTMLElement>('.mki-tree-actions-button') ?? target,
            target,
          );
        } else {
          handled = false;
        }
        break;
      case 'Tab': {
        // Browser: Tab on a folder goes into its item area, wherever that is in the list.
        const area = event.shiftKey || row.kind !== 'folder' ? null : this.#rowElement(itemsRowKey(node.id));
        const first = area ? firstFocusable(area) : null;
        if (first) {
          first.focus();
        } else {
          handled = false;
        }
        break;
      }
      default:
        handled = this.#typeahead(event, index);
    }
    if (handled) {
      event.preventDefault();
    }
  }

  /**
   * The row an element stands for in the current visible list. `undefined` when the element is
   * not a row, or when its row has left the list and is only waiting to be removed.
   */
  #currentRow(element: Element): TreeRow | undefined {
    const rendered = this.#rowsByElement.get(element)?.();
    const index = rendered ? this.#rowIndex().get(rendered.key) : undefined;
    return index === undefined ? undefined : this.rows()[index];
  }

  /** @internal */
  protected onMenuKeydown(event: KeyboardEvent): void {
    const items = this.#menuItems();
    // -1 when the focus is on the menu itself, or on an entry that cannot be chosen.
    const current = items.indexOf(this.#document.activeElement as HTMLElement);
    let next = -1;
    switch (event.key) {
      case 'ArrowDown':
        next = (current + 1) % items.length;
        break;
      case 'ArrowUp':
        next = current <= 0 ? items.length - 1 : current - 1;
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = items.length - 1;
        break;
      case 'Escape':
      case 'Tab':
        this.#closeMenu(true);
        break;
      default:
        return;
    }
    event.preventDefault();
    event.stopPropagation();
    items[next]?.focus();
  }

  /** @internal */
  protected runAction(node: MkiTreeNode, entry: TreeMenuEntry): void {
    if (!entry.disabled) {
      this.#runAction(node, entry);
    }
  }

  /** @internal */
  protected iconText(action: MkiTreeAction): string | null {
    return typeof action.icon === 'string' ? action.icon : null;
  }

  /** @internal */
  protected iconTemplate(action: MkiTreeAction): TemplateRef<unknown> | null {
    return action.icon instanceof TemplateRef ? action.icon : null;
  }

  // ---------------------------------------------------------------- private

  /** The element that shows a row: the one in the document when the key has several. */
  #rowElement(key: string): HTMLElement | undefined {
    const elements = this.#elements.get(key);
    return elements?.find((element) => element.isConnected) ?? elements?.[elements.length - 1];
  }

  #folder(id: MkiTreeId): MkiTreeNode | undefined {
    const node = this.#store.get(id);
    return node?.kind === 'folder' ? node : undefined;
  }

  /**
   * Brings the store in line with the inputs right now, for a method the application calls.
   * A change detection pass does that before it renders the tree, but a method can be called
   * between two passes, when the tree has been given new data it has not rendered yet.
   */
  #syncNow(): void {
    // The inputs must not become dependencies of the caller, an effect for example.
    untracked(() => this.#syncInputs());
  }

  /** Brings the store in line with the inputs. Cheap when nothing changed. */
  #syncInputs(): void {
    const store = this.#store;
    store.configure({
      presentation: this.presentation(),
      itemsFirst: (this.itemsPlacement() ?? this.#config.itemsPlacement) === 'first',
      manualLoadMore: (this.loadMoreMode() ?? this.#config.loadMoreMode) === 'manual',
      emptyForAnyFolder: !!this._emptyTemplate(),
      selectionMode: this.selectionMode(),
      selectable: this.#selectableNode(),
    });
    store.setInitialExpansion(this.initialExpansion() ?? this.#config.initialExpansion);
    const nodes = this.nodes();
    if (nodes !== this.#nodes || !this.#initialized) {
      this.#initialized = true;
      this.#nodes = nodes;
      store.setData(nodes);
      if (isDevMode() && store.index.duplicates.length) {
        console.warn(
          `mki-tree: identifiers must be unique. Ignored the repeated nodes of: ${store.index.duplicates.join(', ')}`,
        );
      }
    }
    store.setControlledExpansion(this.expandedIds());
    store.setControlledSelection(this.selectedIds());
    this.#pagingObserver?.setMargin(this.loadMoreMargin() ?? this.#config.loadMoreMargin);
    this.#flush(true);
  }

  /**
   * Publishes what changed in the store: the visible list, announcements, and the requests
   * for children of lazy folders. During change detection the requests wait for a microtask,
   * so the application can change its state in the handler.
   */
  #flush(defer = false): void {
    const store = this.#store;
    const requests = store.takeChildRequests();
    const notices = store.takeNotices();
    if (store.revision !== this.#seenRevision) {
      this.#seenRevision = store.revision;
      this.#revision.set(store.revision);
    }
    const last = notices[notices.length - 1];
    if (last) {
      const name = last.node.name;
      this.announcement.set(
        last.type === 'loading'
          ? this.labels.announceLoading(name)
          : last.type === 'error'
            ? this.labels.announceError(name)
            : this.labels.announceEnd(name),
      );
    }
    if (!requests.length) {
      return;
    }
    const emit = (): void => {
      for (const node of requests) {
        this.loadChildren.emit(
          Object.freeze({
            node,
            fail: () => {
              this.#store.failChildren(node.id);
              this.#flush();
            },
          }),
        );
      }
    };
    if (defer) {
      void Promise.resolve().then(emit);
    } else {
      emit();
    }
  }

  #emitExpanded(next: readonly MkiTreeId[] | null): void {
    this.#flush();
    if (next) {
      this.expandedIdsChange.emit(next);
    }
  }

  #emitSelected(next: readonly MkiTreeId[] | null): void {
    this.#flush();
    if (next) {
      this.selectedIdsChange.emit(next);
    }
  }

  /** Marks the rows a folder reveals, so the stylesheet can animate them in. */
  #markEntering(id: MkiTreeId): void {
    const rows = this.#store.rows;
    const index = rows.findIndex((row) => row.key === folderRowKey(id));
    if (index < 0) {
      return;
    }
    this._entering.set(new Set(rows.slice(index + 1, index + rows[index].span).map((row) => row.key)));
  }

  #setActive(key: string, node: MkiTreeNode): void {
    this.#activeNode = node;
    this.#activeKey.set(key);
  }

  /** The next row from `index` in the given direction that takes focus, or `index` itself. */
  #step(index: number, direction: 1 | -1): number {
    const rows = this.rows();
    for (let next = index + direction; next >= 0 && next < rows.length; next += direction) {
      if (rows[next].kind !== 'items') {
        return next;
      }
    }
    return index;
  }

  #focusIndex(index: number): void {
    const row = this.rows()[index];
    if (row && row.kind !== 'items') {
      this.#focusRow(row.key);
    }
  }

  #focusRow(key: string): void {
    const index = this.#rowIndex().get(key);
    if (index === undefined) {
      return;
    }
    this.#setActive(key, this.rows()[index].node);
    const element = this.#rowElement(key);
    if (element?.isConnected) {
      element.focus();
      return;
    }
    // Virtual scrolling: the row is not rendered. Scroll to it and focus it once it is.
    this.#pendingFocus = key;
    this.viewport()?.scrollToIndex(index);
  }

  /** Typing characters moves to the next node whose name starts with them. */
  #typeahead(event: KeyboardEvent, index: number): boolean {
    if (event.key.length !== 1 || event.ctrlKey || event.metaKey || event.altKey) {
      return false;
    }
    const now = Date.now();
    this.#typed = now - this.#typedAt > TYPEAHEAD_MS ? event.key : this.#typed + event.key;
    this.#typedAt = now;
    const text = this.#typed.toLocaleLowerCase();
    const rows = this.rows();
    // A longer text keeps the current row when it still matches; a single key moves on.
    const start = text.length > 1 ? index : index + 1;
    for (let offset = 0; offset < rows.length; offset++) {
      const candidate = rows[(start + offset) % rows.length];
      if (
        (candidate.kind === 'folder' || candidate.kind === 'item') &&
        candidate.node.name.toLocaleLowerCase().startsWith(text)
      ) {
        this.#focusRow(candidate.key);
        break;
      }
    }
    return true;
  }

  /** The item area an element lies in, if any. */
  #areaOf(element: HTMLElement): TreeRow | null {
    const list = this.list()?.nativeElement;
    for (let current: HTMLElement | null = element; current && current !== list; current = current.parentElement) {
      const row = this.#rowsByElement.get(current)?.();
      if (row) {
        return row.kind === 'items' ? row : null;
      }
    }
    return null;
  }

  #menuItems(): HTMLElement[] {
    const menu = this.#menuRef?.overlayElement;
    return menu
      ? Array.from(menu.querySelectorAll<HTMLElement>('[role="menuitem"]:not([aria-disabled="true"])'))
      : [];
  }

  #closeMenu(restoreFocus: boolean): void {
    const ref = this.#menuRef;
    if (!ref) {
      return;
    }
    this.#menuRef = null;
    ref.dispose();
    this.menu.set(null);
    const restore = this.#menuRestore;
    this.#menuRestore = null;
    if (restoreFocus && restore?.isConnected) {
      restore.focus();
    }
  }

  /**
   * An action was chosen: the menu closes, focus goes back to where the menu was opened, then
   * the application hears about it. The tree knows nothing about any particular action; an
   * action that declares an intent starts the matching flow.
   */
  #runAction(node: MkiTreeNode, entry: TreeMenuEntry): void {
    this.#closeMenu(true);
    this.action.emit(Object.freeze({ node, key: entry.action.key }));
    if (entry.action.intent === 'create') {
      this.requestCreate(node.id);
    } else if (entry.action.intent === 'rename') {
      this.requestRename(node.id);
    }
  }

  /**
   * The virtual scroll viewport wraps the rows in an element of its own. Without a role that
   * wrapper would sit between the tree and its nodes for assistive technologies.
   */
  #syncVirtualRoles(): void {
    const wrapper = this._virtual()
      ? this.list()?.nativeElement.querySelector('.cdk-virtual-scroll-content-wrapper')
      : null;
    if (wrapper && !wrapper.hasAttribute('role')) {
      wrapper.setAttribute('role', 'presentation');
    }
  }

  /** Hands the headers that stay in view to the sticky controller when the list changed. */
  #syncSticky(): void {
    const depth = this._virtual() ? 0 : this._stickyDepth();
    const rows = this.rows();
    const list = this.list()?.nativeElement;
    const view = this.#document.defaultView;
    if (!list || !view || (depth === 0 && !this.#sticky)) {
      return;
    }
    if (rows === this.#stickyRows && depth === this.#stickyDepth && list === this.#stickyList) {
      return;
    }
    if (list !== this.#stickyList) {
      // The list element was replaced, for example by switching virtual scrolling.
      this.#sticky?.destroy();
      this.#sticky = null;
      this.#stickyList = list;
    }
    this.#stickyRows = rows;
    this.#stickyDepth = depth;
    const targets: TreeStickyTarget[] = [];
    if (depth > 0) {
      rows.forEach((row, index) => {
        const element = this.#rowElement(row.key);
        if (row.kind === 'folder' && row.level < depth && element) {
          const end = rows[index + row.span];
          targets.push({ element, level: row.level, end: (end && this.#rowElement(end.key)) ?? null });
        }
      });
    }
    // Scrolling and resizing must not trigger change detection.
    this.#zone.runOutsideAngular(() => {
      this.#sticky ??= new TreeStickyController(list, view);
      this.#sticky.setTargets(targets);
    });
  }
}
