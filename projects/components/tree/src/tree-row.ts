import { NgTemplateOutlet } from '@angular/common';
import {
  AfterViewChecked,
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  Directive,
  ElementRef,
  InjectionToken,
  OnChanges,
  OnDestroy,
  computed,
  inject,
  input,
  viewChild,
} from '@angular/core';

import { TreeRow, folderRowKey } from './core/tree-store';
import { MkiTreeId, MkiTreeNode } from './core/types';
import {
  MkiTreeEmptyContext,
  MkiTreeHeaderContext,
  MkiTreeIconContext,
  MkiTreeItemContext,
} from './templates';
import type { MkiTree } from './tree';

/** @internal The tree a row belongs to. */
export const MKI_TREE = new InjectionToken<MkiTree>('MKI_TREE');

/** Controls inside a row that keep their own pointer behaviour. */
const INTERACTIVE = 'button, a[href], input, select, textarea, [contenteditable]';

/** Controls that can be an item of an item area themselves. */
const ITEM_CONTROL = 'button, a[href]';

/**
 * @internal
 * Marks the end of a paged list. The tree requests the next page when it comes into view.
 */
@Directive({
  selector: '[mkiTreeSentinel]',
  host: {
    class: 'mki-tree-sentinel',
    'aria-hidden': 'true',
    // A box of its own, so there is something to observe, that takes no room in the layout.
    style: 'display: block; width: 1px; height: 1px; margin-top: -1px; pointer-events: none',
  },
})
export class MkiTreeSentinel implements AfterViewInit, OnDestroy {
  /** The folder whose list ends here. */
  readonly folder = input.required<MkiTreeId>({ alias: 'mkiTreeSentinel' });

  readonly #tree = inject(MKI_TREE);
  readonly #element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  ngAfterViewInit(): void {
    this.#tree._observeEnd(this.#element, this.folder());
  }

  ngOnDestroy(): void {
    this.#tree._unobserveEnd(this.#element);
  }
}

/**
 * @internal
 * One entry of the visible list. The tree renders one per row, all siblings of each other:
 * nothing is nested, whatever the depth of the node.
 */
@Component({
  selector: '[mkiTreeRow]',
  imports: [NgTemplateOutlet, MkiTreeSentinel],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @switch (row().kind) {
      @case ('folder') {
        @if (tree._headerTemplate(); as header) {
          <ng-container *ngTemplateOutlet="header.template; context: headerContext()" />
        } @else {
          <span class="mki-tree-toggle" aria-hidden="true" (click)="onToggle($event)">
            @if (row().expandable) {
              <svg viewBox="0 0 16 16" width="16" height="16" focusable="false">
                <path d="M6 4l4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
            }
          </span>
          <span class="mki-tree-icon" aria-hidden="true">
            @if (tree._iconTemplate(); as icon) {
              <ng-container *ngTemplateOutlet="icon.template; context: iconContext()" />
            } @else if (row().expanded) {
              <svg viewBox="0 0 16 16" width="16" height="16" focusable="false">
                <path d="M1.5 12.5v-9h4l1.5 1.5h6v2M1.5 12.5l2-5.5h11l-2 5.5z" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round" />
              </svg>
            } @else {
              <svg viewBox="0 0 16 16" width="16" height="16" focusable="false">
                <path d="M1.5 12.5v-9h4l1.5 1.5h7.5v7.5z" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round" />
              </svg>
            }
          </span>
          @if (editing(); as edit) {
            <input
              #editor
              class="mki-tree-rename"
              type="text"
              [value]="row().node.name"
              [attr.aria-label]="tree.labels.rename(row().node.name)"
              [attr.aria-invalid]="edit.error ? 'true' : null"
              [attr.title]="edit.error"
              (keydown)="onEditorKeydown($event)"
              (blur)="onEditorBlur()"
            />
            @if (edit.error) {
              <span class="mki-tree-rename-error" role="alert">{{ edit.error }}</span>
            }
          } @else {
            <span class="mki-tree-label">{{ row().node.name }}</span>
          }
          @if (showSort()) {
            <select
              class="mki-tree-sort"
              [attr.aria-label]="tree.labels.sort"
              [attr.tabindex]="tabbable() ? 0 : -1"
              (change)="onSort($event)"
            >
              <option value="" [selected]="sortKey() === null">{{ tree.labels.sortDefault }}</option>
              @for (option of tree.sortOptions(); track option.key) {
                <option [value]="option.key" [selected]="option.key === sortKey()">{{ option.label }}</option>
              }
            </select>
          }
          @if (hasActions()) {
            <span class="mki-tree-actions">
              <button
                type="button"
                class="mki-tree-actions-button"
                tabindex="-1"
                aria-haspopup="menu"
                [attr.aria-expanded]="menuOpen()"
                [attr.aria-label]="tree.labels.actions(row().node.name)"
                (click)="onActionsClick($event)"
              >
                <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">
                  <circle cx="3.5" cy="8" r="1.2" fill="currentColor" />
                  <circle cx="8" cy="8" r="1.2" fill="currentColor" />
                  <circle cx="12.5" cy="8" r="1.2" fill="currentColor" />
                </svg>
              </button>
            </span>
          }
        }
      }
      @case ('item') {
        <span class="mki-tree-toggle" aria-hidden="true"></span>
        @if (tree._itemTemplate(); as item) {
          <ng-container *ngTemplateOutlet="item.template; context: itemContext()" />
        } @else {
          <span class="mki-tree-icon" aria-hidden="true">
            @if (tree._iconTemplate(); as icon) {
              <ng-container *ngTemplateOutlet="icon.template; context: iconContext()" />
            } @else {
              <svg viewBox="0 0 16 16" width="16" height="16" focusable="false">
                <path d="M3.5 1.5h6l3 3v10h-9zM9.5 1.5v3h3" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round" />
              </svg>
            }
          </span>
          <span class="mki-tree-label">{{ row().node.name }}</span>
        }
      }
      @case ('status') {
        <span class="mki-tree-toggle" aria-hidden="true"></span>
        @switch (status()) {
          @case ('loading') {
            <span class="mki-tree-label">{{ tree.labels.loading }}</span>
            @if (row().paging === 'auto') {
              <span [mkiTreeSentinel]="row().node.id"></span>
            }
          }
          @case ('error') {
            <span class="mki-tree-label">{{ tree.labels.loadError }}</span>
            <button type="button" class="mki-tree-retry" tabindex="-1" (click)="onStatusControl($event)">
              {{ tree.labels.retry }}
            </button>
          }
          @case ('more') {
            <button type="button" class="mki-tree-more-button" tabindex="-1" (click)="onStatusControl($event)">
              {{ tree.labels.loadMore }}
            </button>
          }
          @case ('end') {
            <span class="mki-tree-label">{{ tree.labels.end }}</span>
          }
        }
      }
      @case ('items') {
        @if (row().items.length) {
          <div class="mki-tree-items">
            @for (context of itemContexts(); track context.node.id) {
              <div
                class="mki-tree-item"
                [attr.data-selected]="context.selected ? '' : null"
                (click)="onItemClick(context.node, $event)"
              >
                @if (tree._itemTemplate(); as item) {
                  <ng-container *ngTemplateOutlet="item.template; context: context" />
                } @else {
                  <button type="button" class="mki-tree-item-button">
                    <span class="mki-tree-icon" aria-hidden="true">
                      @if (tree._iconTemplate(); as icon) {
                        <ng-container *ngTemplateOutlet="icon.template; context: itemIconContexts()[$index]" />
                      } @else {
                        <svg viewBox="0 0 16 16" width="16" height="16" focusable="false">
                          <path d="M3.5 1.5h6l3 3v10h-9zM9.5 1.5v3h3" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round" />
                        </svg>
                      }
                    </span>
                    <span class="mki-tree-label">{{ context.node.name }}</span>
                  </button>
                }
              </div>
            }
          </div>
        }
        @if (row().empty) {
          <div class="mki-tree-empty">
            @if (tree._emptyTemplate(); as empty) {
              <ng-container *ngTemplateOutlet="empty.template; context: emptyContext()" />
            } @else {
              {{ tree.labels.empty }}
            }
          </div>
        }
        @switch (row().paging) {
          @case ('loading') {
            <div class="mki-tree-loading" role="status">{{ tree.labels.loading }}</div>
          }
          @case ('auto') {
            <span [mkiTreeSentinel]="row().node.id"></span>
          }
          @case ('manual') {
            <div class="mki-tree-more">
              <button type="button" class="mki-tree-more-button" (click)="tree._requestMore(row().node.id)">
                {{ tree.labels.loadMore }}
              </button>
            </div>
          }
          @case ('end') {
            <div class="mki-tree-end">{{ tree.labels.end }}</div>
          }
        }
      }
    }
  `,
  host: {
    '[class]': 'classes()',
    '[attr.role]': 'row().kind === "items" ? "group" : "treeitem"',
    '[attr.data-kind]': 'row().kind === "items" ? null : row().kind',
    '[attr.data-level]': 'row().level',
    '[attr.data-expanded]': 'row().expanded ? "" : null',
    '[attr.data-selected]': 'row().selected ? "" : null',
    '[attr.data-loading]': 'status() === "loading" || row().children === "loading" ? "" : null',
    '[attr.data-error]': 'row().children === "error" ? "" : null',
    '[attr.data-sticky]': 'sticky() ? "" : null',
    '[attr.data-entering]': 'tree._entering().has(row().key) ? "" : null',
    '[attr.data-editing]': 'editing() ? "" : null',
    '[attr.aria-level]': 'row().kind === "items" ? null : row().level + 1',
    '[attr.aria-posinset]': 'row().posInSet || null',
    '[attr.aria-setsize]': 'row().setSize || null',
    '[attr.aria-expanded]': 'row().kind === "folder" && row().expandable ? row().expanded : null',
    '[attr.aria-selected]': 'row().selectable ? row().selected : null',
    '[attr.aria-busy]': 'row().kind === "folder" && row().children === "loading" ? "true" : null',
    '[attr.aria-label]': 'row().kind === "items" ? tree.labels.items(row().node.name) : null',
    '[attr.tabindex]': 'row().kind === "items" ? null : tabbable() ? 0 : -1',
    // The behavior layer writes the level; the stylesheet turns it into the indentation.
    '[style.--mki-tree-level]': 'row().level',
    '(click)': 'onClick($event)',
    '(dblclick)': 'onDoubleClick($event)',
  },
})
export class MkiTreeRow implements OnChanges, AfterViewChecked, OnDestroy {
  readonly row = input.required<TreeRow>({ alias: 'mkiTreeRow' });

  protected readonly tree = inject(MKI_TREE);
  readonly #element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  /** @internal */
  protected readonly editor = viewChild<ElementRef<HTMLInputElement>>('editor');
  #key: string | null = null;
  #editorFocused = false;

  protected readonly classes = computed(() => {
    const row = this.row();
    switch (row.kind) {
      case 'folder':
        return 'mki-tree-node mki-tree-header';
      case 'item':
        return 'mki-tree-node';
      case 'items':
        return 'mki-tree-area';
      default:
        return `mki-tree-node mki-tree-${this.status()}`;
    }
  });

  /** What a status row reports. */
  protected readonly status = computed<'loading' | 'error' | 'more' | 'end' | null>(() => {
    const row = this.row();
    if (row.kind !== 'status') {
      return null;
    }
    if (row.children) {
      return row.children;
    }
    return row.paging === 'manual' ? 'more' : row.paging === 'end' ? 'end' : 'loading';
  });

  protected readonly tabbable = computed(() => this.tree._isTabbable(this.row().key));
  protected readonly sticky = computed(
    () => this.row().kind === 'folder' && this.row().level < this.tree._stickyDepth(),
  );
  protected readonly editing = computed(() => {
    const editing = this.tree._editing();
    return editing && editing.key === this.row().key ? editing : null;
  });
  protected readonly menuOpen = computed(() => this.tree._menuKey() === this.row().key);
  protected readonly hasActions = computed(
    () => this.row().kind === 'folder' && this.tree._availableActions(this.row().node).length > 0,
  );
  protected readonly showSort = computed(
    () => this.row().kind === 'folder' && this.tree._showsSort(this.row().node),
  );
  protected readonly sortKey = computed(() => this.tree._sortKey(this.row().node));

  protected readonly headerContext = computed<MkiTreeHeaderContext>(() => {
    const row = this.row();
    const node = row.node;
    return Object.freeze({
      $implicit: node.data,
      node,
      level: row.level,
      expandable: row.expandable,
      expanded: row.expanded,
      selected: row.selected,
      loading: row.children === 'loading',
      error: row.children === 'error',
      hasActions: this.hasActions(),
      toggle: () => this.tree._toggle(node.id),
      openActions: (anchor: HTMLElement) => this.tree._openActions(node, anchor, anchor),
    });
  });

  protected readonly iconContext = computed<MkiTreeIconContext>(() => {
    const row = this.row();
    return Object.freeze({ $implicit: row.node, kind: row.node.kind, expanded: row.expanded });
  });

  protected readonly itemContext = computed<MkiTreeItemContext>(() =>
    this.#itemContextOf(this.row().node, this.row().selected),
  );

  protected readonly itemContexts = computed<readonly MkiTreeItemContext[]>(() => {
    const row = this.row();
    return row.items.map((node) => this.#itemContextOf(node, row.selectedItems.includes(node.id)));
  });

  /** Icon contexts of the items of an item area, in the order of `itemContexts`. */
  protected readonly itemIconContexts = computed<readonly MkiTreeIconContext[]>(() =>
    this.row().items.map((node) =>
      Object.freeze({ $implicit: node, kind: node.kind, expanded: false }),
    ),
  );

  protected readonly emptyContext = computed<MkiTreeEmptyContext>(() => {
    const node = this.row().node;
    return Object.freeze({ $implicit: node.data, node });
  });

  ngOnChanges(): void {
    // Runs only when the tree hands this row another entry. That is every change of the entry
    // itself, and with virtual scrolling also the reuse of this row for another node.
    const key = this.row().key;
    if (key !== this.#key) {
      if (this.#key !== null) {
        this.tree._unregisterRow(this.#key, this.#element);
      }
      this.#key = key;
      this.tree._registerRow(key, this.#element, this.row);
    }
  }

  ngAfterViewChecked(): void {
    const editor = this.editor()?.nativeElement;
    if (!editor) {
      this.#editorFocused = false;
    } else if (!this.#editorFocused) {
      this.#editorFocused = true;
      editor.focus();
      editor.select();
    }
  }

  ngOnDestroy(): void {
    if (this.#key !== null) {
      this.tree._unregisterRow(this.#key, this.#element);
    }
  }

  #itemContextOf(node: MkiTreeNode, selected: boolean): MkiTreeItemContext {
    const folder = node.parentId === null ? undefined : this.tree._node(node.parentId);
    return Object.freeze({
      $implicit: node.data,
      node,
      folder: folder?.data,
      path: node.path,
      selected,
    });
  }

  /** Whether the event started on a control that handles it itself. */
  #fromControl(event: Event): boolean {
    const control = (event.target as Element | null)?.closest?.(INTERACTIVE);
    return !!control && control !== this.#element && this.#element.contains(control);
  }

  protected onClick(event: MouseEvent): void {
    const row = this.row();
    if (row.kind === 'items' || this.#fromControl(event)) {
      return;
    }
    if (row.kind === 'status') {
      this.tree._activateStatus(row);
    } else {
      this.tree._activateNode(row.node, event);
    }
  }

  /**
   * A click inside an item of an item area. A control inside the item handles the click
   * itself, unless that control is the item: a button or a link that is its only element.
   */
  protected onItemClick(node: MkiTreeNode, event: MouseEvent): void {
    const item = event.currentTarget as HTMLElement;
    const control = (event.target as Element | null)?.closest?.(INTERACTIVE);
    if (control && control !== item && item.contains(control)) {
      const isItem =
        control.parentElement === item &&
        item.childElementCount === 1 &&
        control.matches(ITEM_CONTROL);
      if (!isItem) {
        return;
      }
    }
    this.tree._activateNode(node, event);
  }

  protected onDoubleClick(event: MouseEvent): void {
    const row = this.row();
    // A single click toggles a folder already, unless clicking selects it.
    if (row.kind === 'folder' && row.selectable && !this.#fromControl(event)) {
      this.tree._toggle(row.node.id);
    }
  }

  protected onToggle(event: MouseEvent): void {
    event.stopPropagation();
    this.tree._toggle(this.row().node.id);
  }

  protected onStatusControl(event: MouseEvent): void {
    event.stopPropagation();
    this.tree._activateStatus(this.row());
  }

  protected onActionsClick(event: MouseEvent): void {
    event.stopPropagation();
    const button = event.currentTarget as HTMLElement;
    this.tree._openActions(this.row().node, button, button);
  }

  protected onSort(event: Event): void {
    const select = event.target as HTMLSelectElement;
    const key = select.value === '' ? null : select.value;
    // The application owns the value: the control shows the chosen option only once the
    // application has passed it back in.
    select.value = this.sortKey() ?? '';
    this.tree._sort(this.row().node, key);
  }

  protected onEditorKeydown(event: KeyboardEvent): void {
    // Keys typed into the field are not tree navigation.
    event.stopPropagation();
    if (event.key === 'Enter') {
      event.preventDefault();
      this.tree._commitRename(this.row().node, (event.target as HTMLInputElement).value, true);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      this.tree._cancelRename(true);
    }
  }

  protected onEditorBlur(): void {
    const editor = this.editor()?.nativeElement;
    if (editor && this.editing()) {
      this.tree._commitRename(this.row().node, editor.value, false);
    }
  }
}

/** @internal Key of the row of the parent folder of a row, or `null` for a root. */
export function parentRowKey(row: TreeRow): string | null {
  if (row.kind === 'status' || row.kind === 'items') {
    return folderRowKey(row.node.id);
  }
  return row.node.parentId === null ? null : folderRowKey(row.node.parentId);
}
