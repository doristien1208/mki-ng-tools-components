import { CdkVirtualScrollViewport } from '@angular/cdk/scrolling';
import {
  Component,
  EnvironmentProviders,
  Provider,
  Type,
  effect,
  provideExperimentalZonelessChangeDetection,
  signal,
  viewChild,
} from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { MkiTreeItemsPlacement, MkiTreeLoadMoreMode, provideMkiTreeConfig } from './config';
import { rejectDuplicate } from './core/naming';
import {
  MkiTreeFolder,
  MkiTreeId,
  MkiTreeInitialExpansion,
  MkiTreeItem,
  MkiTreeNodes,
  MkiTreeSelectionMode,
} from './core/types';
import {
  MkiTreeEmptyTemplate,
  MkiTreeHeaderTemplate,
  MkiTreeIconTemplate,
  MkiTreeItemTemplate,
} from './templates';
import { MkiTree } from './tree';
import {
  MkiTreeAction,
  MkiTreeLoadChildrenEvent,
  MkiTreeOverflow,
  MkiTreePresentation,
  MkiTreeSelectable,
  MkiTreeSortOption,
  MkiTreeSortScope,
  MkiTreeSortValue,
} from './tree-types';

// ------------------------------------------------------------------ fixtures

interface Doc extends MkiTreeItem {
  readonly size?: number;
}

/**
 * docs
 *   guides        (intro, setup)
 *     advanced    (tuning)
 *   specs         (window, tree)
 *   readme
 * media           (empty)
 */
function sample(): MkiTreeFolder<Doc>[] {
  return [
    {
      id: 'docs',
      name: 'Docs',
      folders: [
        {
          id: 'guides',
          name: 'Guides',
          folders: [{ id: 'advanced', name: 'Advanced', items: [{ id: 'tuning', name: 'Tuning' }] }],
          items: [
            { id: 'intro', name: 'Intro', size: 3 },
            { id: 'setup', name: 'Setup' },
          ],
        },
        {
          id: 'specs',
          name: 'Specs',
          items: [
            { id: 'window', name: 'Window' },
            { id: 'tree', name: 'Tree' },
          ],
        },
      ],
      items: [{ id: 'readme', name: 'Readme' }],
    },
    { id: 'media', name: 'Media' },
  ];
}

const items = (prefix: string, count: number, from = 0): MkiTreeItem[] =>
  Array.from({ length: count }, (_unused, index) => ({
    id: `${prefix}-${from + index}`,
    name: `${prefix} ${from + index}`,
  }));

const TREE_OUTPUTS = `
  (expandedIdsChange)="on('expandedIdsChange', $event)"
  (selectedIdsChange)="on('selectedIdsChange', $event)"
  (activate)="on('activate', $event)"
  (action)="on('action', $event)"
  (loadChildren)="on('loadChildren', $event)"
  (loadMore)="on('loadMore', $event)"
  (sortChange)="on('sortChange', $event)"
  (createRequest)="on('createRequest', $event)"
  (renameRequest)="on('renameRequest', $event)"
  (folderCreate)="on('folderCreate', $event)"
  (folderRename)="on('folderRename', $event)"
`;

abstract class Recorder {
  readonly events: [string, any][] = [];

  on(name: string, event: unknown): void {
    this.events.push([name, event]);
  }

  of(name: string): any[] {
    return this.events.filter(([type]) => type === name).map(([, event]) => event);
  }
}

@Component({
  imports: [MkiTree],
  template: `
    <button class="before">before</button>
    <div class="scroller" [style.height]="scrollerHeight()" [style.overflow]="scrollerHeight() ? 'auto' : null" style="position: relative">
      <mki-tree
        #tree="mkiTree"
        label="Files"
        [class]="treeClass()"
        [style.height]="treeHeight()"
        [nodes]="nodes()"
        [presentation]="presentation()"
        [initialExpansion]="initialExpansion()"
        [expandedIds]="expanded()"
        [selectionMode]="selectionMode()"
        [selectedIds]="selected()"
        [selectable]="selectable()"
        [actions]="actions()"
        [readonly]="readonly()"
        [inlineRename]="inlineRename()"
        [itemsPlacement]="itemsPlacement()"
        [stickyDepth]="stickyDepth()"
        [loadMoreMargin]="loadMoreMargin()"
        [loadMoreMode]="loadMoreMode()"
        [sortOptions]="sortOptions()"
        [sortValue]="sortValue()"
        [sortScope]="sortScope()"
        [overflow]="overflow()"
        [virtualScroll]="virtualScroll()"
        ${TREE_OUTPUTS}
      />
    </div>
    <button class="after">after</button>
  `,
})
class TreeHost extends Recorder {
  readonly tree = viewChild.required(MkiTree);
  readonly nodes = signal<MkiTreeNodes | null | undefined>(sample());
  readonly presentation = signal<MkiTreePresentation>('nav');
  readonly initialExpansion = signal<MkiTreeInitialExpansion | undefined>(undefined);
  readonly expanded = signal<readonly MkiTreeId[] | undefined>(undefined);
  readonly selectionMode = signal<MkiTreeSelectionMode>('none');
  readonly selected = signal<readonly MkiTreeId[] | undefined>(undefined);
  readonly selectable = signal<MkiTreeSelectable>('all');
  readonly actions = signal<readonly MkiTreeAction[]>([]);
  readonly readonly = signal(false);
  readonly inlineRename = signal(false);
  readonly itemsPlacement = signal<MkiTreeItemsPlacement | undefined>(undefined);
  readonly stickyDepth = signal<number | undefined>(undefined);
  readonly loadMoreMargin = signal<number | undefined>(undefined);
  readonly loadMoreMode = signal<MkiTreeLoadMoreMode | undefined>(undefined);
  readonly sortOptions = signal<readonly MkiTreeSortOption[]>([]);
  readonly sortValue = signal<MkiTreeSortValue>(null);
  readonly sortScope = signal<MkiTreeSortScope>('root');
  readonly overflow = signal<MkiTreeOverflow>('truncate');
  readonly virtualScroll = signal(false);
  readonly treeClass = signal('');
  readonly treeHeight = signal<string | null>(null);
  readonly scrollerHeight = signal<string | null>(null);
}

@Component({
  imports: [MkiTree, MkiTreeItemTemplate, MkiTreeHeaderTemplate, MkiTreeEmptyTemplate, MkiTreeIconTemplate],
  template: `
    <mki-tree [nodes]="nodes()" [presentation]="presentation()" [actions]="actions()" (activate)="on('activate', $event)" (action)="on('action', $event)">
      @if (slots().item) {
        <ng-template mkiTreeItem let-item let-folder="folder" let-path="path" let-selected="selected">
          <button class="card" [attr.data-size]="item.size ?? null">{{ item.name }} in {{ folder?.name }} at {{ path.join('/') }}</button>
        </ng-template>
      }
      @if (slots().header) {
        <ng-template
          mkiTreeHeader
          let-folder
          let-node="node"
          let-level="level"
          let-expanded="expanded"
          let-expandable="expandable"
          let-hasActions="hasActions"
          let-toggle="toggle"
          let-openActions="openActions"
        >
          <button class="own-toggle" [disabled]="!expandable" (click)="toggle()">{{ expanded ? 'close' : 'open' }}</button>
          <strong class="own-name">{{ folder.name }} ({{ node.id }}, level {{ level }})</strong>
          @if (hasActions) {
            <button #more class="own-actions" (click)="openActions(more)">more</button>
          }
        </ng-template>
      }
      @if (slots().empty) {
        <ng-template mkiTreeEmpty let-folder>
          <em class="own-empty">Nothing in {{ folder.name }} yet</em>
        </ng-template>
      }
      @if (slots().icon) {
        <ng-template mkiTreeIcon let-node let-kind="kind" let-expanded="expanded">
          <i class="own-icon">{{ kind }}:{{ node.id }}:{{ expanded }}</i>
        </ng-template>
      }
    </mki-tree>
  `,
})
class SlotsHost extends Recorder {
  readonly nodes = signal<MkiTreeNodes>(sample());
  readonly presentation = signal<MkiTreePresentation>('browser');
  readonly actions = signal<readonly MkiTreeAction[]>([]);
  readonly slots = signal<{ item?: boolean; header?: boolean; empty?: boolean; icon?: boolean }>({});
}

type ItemVariant = 'siblings' | 'card' | 'link' | 'nested' | 'field';

/** A browser whose item template has controls in it, arranged in different ways. */
@Component({
  imports: [MkiTree, MkiTreeItemTemplate],
  template: `
    <mki-tree
      [nodes]="nodes"
      presentation="browser"
      [selectionMode]="selectionMode()"
      (activate)="on('activate', $event)"
    >
      @switch (variant()) {
        @case ('siblings') {
          <ng-template mkiTreeItem let-item>
            <span class="name">{{ item.name }}</span>
            <button type="button" class="star" (click)="on('star', item.id)">star</button>
          </ng-template>
        }
        @case ('card') {
          <ng-template mkiTreeItem let-item>
            <button type="button" class="card"><span class="name">{{ item.name }}</span></button>
          </ng-template>
        }
        @case ('link') {
          <ng-template mkiTreeItem let-item>
            <a class="card" href="#item" (click)="$event.preventDefault()">
              <span class="name">{{ item.name }}</span>
            </a>
          </ng-template>
        }
        @case ('nested') {
          <ng-template mkiTreeItem let-item>
            <div class="wrap">
              <span class="name">{{ item.name }}</span>
              <button type="button" class="star" (click)="on('star', item.id)">star</button>
              <a class="link" href="#more" (click)="$event.preventDefault()">more</a>
              <input class="field" />
            </div>
          </ng-template>
        }
        @case ('field') {
          <ng-template mkiTreeItem let-item>
            <input class="field" [value]="item.name" />
          </ng-template>
        }
      }
    </mki-tree>
  `,
})
class ItemControlsHost extends Recorder {
  readonly nodes = sample();
  readonly variant = signal<ItemVariant>('siblings');
  readonly selectionMode = signal<MkiTreeSelectionMode>('none');
}

/** An application that calls a method of the tree from an effect. */
@Component({
  imports: [MkiTree],
  template: `<mki-tree [nodes]="nodes()" [selectionMode]="selectionMode()" initialExpansion="none" />`,
})
class EffectHost {
  readonly tree = viewChild.required(MkiTree);
  readonly nodes = signal<MkiTreeNodes>(sample());
  readonly selectionMode = signal<MkiTreeSelectionMode>('none');
  readonly target = signal<MkiTreeId>('tuning');
  runs = 0;

  constructor() {
    // `effect()` is in developer preview in Angular 19. Only this fixture uses it, to stand for
    // an application that does.
    effect(() => {
      this.runs++;
      this.tree().expandTo(this.target());
    });
  }
}

// ------------------------------------------------------------------ helpers

interface Harness<T> {
  readonly fixture: ComponentFixture<T>;
  readonly host: T;
  readonly root: HTMLElement;
}

function setup<T>(
  component: Type<T>,
  configure?: (host: T) => void,
  providers: (Provider | EnvironmentProviders)[] = [],
): Harness<T> {
  TestBed.configureTestingModule({ providers });
  const fixture = TestBed.createComponent(component);
  configure?.(fixture.componentInstance);
  fixture.detectChanges();
  return { fixture, host: fixture.componentInstance, root: fixture.nativeElement as HTMLElement };
}

const setupTree = (
  configure?: (host: TreeHost) => void,
  providers: (Provider | EnvironmentProviders)[] = [],
): Harness<TreeHost> => setup(TreeHost, configure, providers);

const all = (root: ParentNode, selector: string): HTMLElement[] =>
  Array.from(root.querySelectorAll<HTMLElement>(selector));

const text = (element: Element | null | undefined): string => (element?.textContent ?? '').trim();

/** Every row in document order: the name of a node row, or the item names of an item area in brackets. */
function outline(root: ParentNode): string[] {
  return all(root, '.mki-tree-node, .mki-tree-area').map((row) => {
    if (row.classList.contains('mki-tree-area')) {
      return `[${all(row, '.mki-tree-item').map(text).join(', ')}]`;
    }
    return text(row.querySelector('.mki-tree-label') ?? row);
  });
}

function nodeRow(root: ParentNode, name: string): HTMLElement {
  const row = all(root, '.mki-tree-node').find((candidate) => text(candidate.querySelector('.mki-tree-label')) === name);
  if (!row) {
    throw new Error(`No row named "${name}" in: ${outline(root).join(' | ')}`);
  }
  return row;
}

function area(root: ParentNode, folder: string): HTMLElement {
  const found = all(root, '.mki-tree-area').find(
    (candidate) => candidate.getAttribute('aria-label') === `Items in ${folder}`,
  );
  if (!found) {
    throw new Error(`No item area of "${folder}"`);
  }
  return found;
}

function press(target: EventTarget, key: string, init: KeyboardEventInit = {}): KeyboardEvent {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
  target.dispatchEvent(event);
  return event;
}

function click(target: EventTarget, init: MouseEventInit = {}): void {
  target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ...init }));
}

const menuItems = (): HTMLElement[] => all(document, '.mki-tree-menu .mki-tree-menu-item');
/** Where an element is inside a scrolling box, whatever is positioned in between. */
const offsetIn = (scroller: HTMLElement, element: Element): number =>
  element.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop;
const sleep = (ms = 0): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
const frame = (): Promise<void> => new Promise((resolve) => requestAnimationFrame(() => resolve()));

/** Lets promises, timers and animation frames run, then renders. */
async function settle(fixture: ComponentFixture<unknown>, rounds = 3): Promise<void> {
  for (let round = 0; round < rounds; round++) {
    await sleep();
    await frame();
    fixture.detectChanges();
  }
}

async function waitFor(fixture: ComponentFixture<unknown>, condition: () => boolean, timeout = 2000): Promise<void> {
  const start = Date.now();
  while (!condition() && Date.now() - start < timeout) {
    await sleep(10);
    fixture.detectChanges();
  }
  fixture.detectChanges();
}

/** Turns off every stylesheet that styles the tree, and returns how to turn them back on. */
function withoutStylesheet(): () => void {
  const disabled = [...document.styleSheets].filter((sheet) => {
    try {
      return [...sheet.cssRules].some((rule) => rule.cssText.includes('.mki-tree'));
    } catch {
      return false;
    }
  });
  expect(disabled.length).withContext('the stylesheet was found and turned off').toBeGreaterThan(0);
  disabled.forEach((sheet) => (sheet.disabled = true));
  return () => disabled.forEach((sheet) => (sheet.disabled = false));
}

const ACTIONS: MkiTreeAction[] = [
  { key: 'add', label: 'New subfolder', icon: '+', intent: 'create' },
  { key: 'rename', label: 'Rename', intent: 'rename' },
  { key: 'share', label: 'Share', when: ({ level }) => (level === 0 ? true : 'hidden') },
  { key: 'archive', label: 'Archive', when: ({ node }) => (node.id === 'specs' ? 'disabled' : true) },
  { key: 'delete', label: 'Delete', variant: 'danger', when: ({ node }) => node.id !== 'docs' },
];

// ------------------------------------------------------------------ specs

describe('MkiTree', () => {
  afterEach(() => {
    // Menus are drawn in the overlay container, outside the fixture.
    all(document, '.cdk-overlay-container').forEach((container) => (container.innerHTML = ''));
  });

  describe('rendering the visible list', () => {
    it('T-06: an empty folder has a row like any other, without an expand control', () => {
      const { root } = setupTree();
      const media = nodeRow(root, 'Media');

      expect(media.getAttribute('role')).toBe('treeitem');
      expect(media.hasAttribute('aria-expanded')).toBeFalse();
      expect(media.querySelector('.mki-tree-toggle svg')).toBeNull();
      expect(nodeRow(root, 'Docs').querySelector('.mki-tree-toggle svg')).not.toBeNull();
    });

    it('T-05: empty input and empty entries render nothing and throw nothing', () => {
      const { fixture, host, root } = setupTree((host) => host.nodes.set(null));
      expect(outline(root)).toEqual([]);

      host.nodes.set([null, { id: 'a', name: 'A', items: [null as unknown as MkiTreeItem] }, undefined]);
      fixture.detectChanges();
      expect(outline(root)).toEqual(['A']);

      host.nodes.set(undefined);
      expect(() => fixture.detectChanges()).not.toThrow();
      expect(outline(root)).toEqual([]);
    });

    it('T-07: the tree works on frozen input and leaves it as it was', () => {
      const data = sample();
      const before = JSON.stringify(data);
      const freeze = (value: unknown): void => {
        if (value && typeof value === 'object') {
          Object.values(value).forEach(freeze);
          Object.freeze(value);
        }
      };
      freeze(data);
      const { fixture, host, root } = setupTree((host) => {
        host.nodes.set(data);
        host.selectionMode.set('multiple');
      });

      click(nodeRow(root, 'Guides').querySelector('.mki-tree-toggle')!);
      click(nodeRow(root, 'Readme'));
      host.tree().collapseAll();
      host.tree().expandAll();
      fixture.detectChanges();

      expect(JSON.stringify(data)).toBe(before);
    });

    it('T-07: what the tree hands out is frozen: event payloads, node snapshots, id lists and labels', () => {
      const { fixture, host, root } = setupTree((host) => {
        host.selectionMode.set('multiple');
        host.actions.set([{ key: 'new', label: 'New', intent: 'create' }]);
      });

      click(nodeRow(root, 'Guides').querySelector('.mki-tree-toggle')!);
      click(nodeRow(root, 'Readme'));
      host.tree().requestCreate('docs');
      host.tree().submitCreate('docs', 'Notes');
      fixture.detectChanges();

      const names = ['expandedIdsChange', 'selectedIdsChange', 'activate', 'createRequest', 'folderCreate'];
      for (const name of names) {
        const [payload] = host.of(name);
        expect(payload).withContext(name).toBeDefined();
        expect(Object.isFrozen(payload)).withContext(name).toBeTrue();
      }
      const node = host.of('activate')[0].node;
      expect(Object.isFrozen(node)).toBeTrue();
      expect(Object.isFrozen(node.path)).toBeTrue();
      expect(Object.isFrozen(host.of('folderCreate')[0].parent)).toBeTrue();
      expect(Object.isFrozen(host.tree().labels)).toBeTrue();
      expect(() => ((host.tree().labels as { retry: string }).retry = 'x')).toThrowError(TypeError);
    });

    it('T-12: every row is a sibling in one list; nothing is nested, whatever the depth', () => {
      const { root } = setupTree();
      const list = root.querySelector('.mki-tree-list')!;
      const rows = all(root, '.mki-tree-node');

      expect(rows.length).toBe(11);
      expect(rows.every((row) => row.parentElement === list)).toBeTrue();
      expect(root.querySelector('.mki-tree-node .mki-tree-node')).toBeNull();
      expect(outline(root)).toEqual([
        'Docs',
        'Guides',
        'Advanced',
        'Tuning',
        'Intro',
        'Setup',
        'Specs',
        'Window',
        'Tree',
        'Readme',
        'Media',
      ]);
    });

    it('T-12: with virtual scrolling 10,000 nodes render only the rows in view', async () => {
      const big: MkiTreeFolder[] = Array.from({ length: 10 }, (_unused, index) => ({
        id: `folder-${index}`,
        name: `Folder ${index}`,
        items: items(`f${index}`, 999),
      }));
      const { fixture, root } = setupTree((host) => {
        host.nodes.set(big);
        host.virtualScroll.set(true);
        host.treeHeight.set('320px');
      });
      await settle(fixture);

      const viewport = root.querySelector<HTMLElement>('.mki-tree-list')!;
      expect(viewport.tagName.toLowerCase()).toBe('cdk-virtual-scroll-viewport');
      expect(viewport.scrollHeight).toBe(10_000 * 32);
      const rendered = all(root, '.mki-tree-node');
      expect(rendered.length).toBeGreaterThan(9);
      expect(rendered.length).toBeLessThan(40);
      expect(outline(root).slice(0, 3)).toEqual(['Folder 0', 'f0 0', 'f0 1']);
      expect(rendered[0].getBoundingClientRect().height).toBe(32);

      viewport.scrollTop = 5000 * 32;
      await settle(fixture, 4);

      // Row 5000 is the header of the sixth folder.
      expect(outline(root)).toContain('Folder 5');
      expect(outline(root)).not.toContain('Folder 0');
      expect(all(root, '.mki-tree-node').length).toBeLessThan(40);
      // Position among siblings does not depend on which rows are rendered.
      expect(nodeRow(root, 'Folder 5').getAttribute('aria-posinset')).toBe('6');
      expect(nodeRow(root, 'Folder 5').getAttribute('aria-setsize')).toBe('10');
    });

    it('T-12: a row that virtual scrolling reuses for another node stands for that node', async () => {
      const { fixture, root } = setupTree((host) => {
        host.nodes.set([{ id: 'big', name: 'Big', items: items('Row', 500) }]);
        host.virtualScroll.set(true);
        host.treeHeight.set('200px');
      });
      await settle(fixture);
      const viewport = root.querySelector<HTMLElement>('.mki-tree-list')!;
      const first = nodeRow(root, 'Row 0');

      viewport.scrollTop = 300 * 32;
      await settle(fixture, 4);

      // The rows of the top are gone and their elements show other nodes now.
      expect(outline(root)).not.toContain('Row 0');
      const row = nodeRow(root, 'Row 300');
      expect(all(root, '.mki-tree-node')).toContain(first);
      expect(row.getAttribute('aria-posinset')).toBe('301');

      // Focus and the keyboard go by the node a row shows now, not by the one it showed before.
      row.focus();
      fixture.detectChanges();
      press(row, 'ArrowDown');
      fixture.detectChanges();
      expect(document.activeElement).toBe(nodeRow(root, 'Row 301'));
      press(document.activeElement!, 'ArrowUp');
      press(document.activeElement!, 'ArrowUp');
      fixture.detectChanges();
      expect(document.activeElement).toBe(nodeRow(root, 'Row 299'));

      // The first node gave its element away, so it is not rendered: going to it scrolls there.
      // Its former element, which shows another node now, does not stand for it any more.
      press(document.activeElement!, 'Home');
      await settle(fixture, 5);
      expect(viewport.scrollTop).toBe(0);
      expect(document.activeElement).toBe(nodeRow(root, 'Big'));
      expect(nodeRow(root, 'Big').getAttribute('aria-posinset')).toBe('1');
    });

    it('T-12: a row taken out and put back with the same node is still found, whatever its element showed in between', async () => {
      const { fixture, root } = setupTree((host) => {
        host.nodes.set(Array.from({ length: 40 }, (_unused, index) => ({ id: `n${index}`, name: `Node ${index}` })));
        host.virtualScroll.set(true);
        host.treeHeight.set('64px');
      });
      await settle(fixture);
      const viewport = fixture.debugElement.query(By.directive(CdkVirtualScrollViewport))
        .componentInstance as CdkVirtualScrollViewport;
      const rendered = (): string[] => all(root, '.mki-tree-node').map((row) => text(row.querySelector('.mki-tree-label')));
      /** Renders exactly the given rows, the way scrolling by a few rows does. */
      const show = async (start: number, end: number): Promise<void> => {
        viewport.setRenderedRange({ start, end });
        await settle(fixture, 2);
      };
      expect(rendered().length).toBe(9);
      const seven = nodeRow(root, 'Node 7');

      // Virtual scrolling keeps the rows it takes out and reuses the one it took out last.
      await show(3, 9);
      await show(3, 7); // Node 7 and Node 8 are taken out, in that order.
      await show(3, 8); // Node 7 is back, in the element that showed Node 8.
      expect(nodeRow(root, 'Node 7')).not.toBe(seven);
      await show(3, 7);
      await show(2, 7); // That element shows Node 2 now.
      await show(2, 8); // Node 7 is back in its first element, which never showed anything else.
      expect(rendered()).toEqual(['Node 2', 'Node 3', 'Node 4', 'Node 5', 'Node 6', 'Node 7']);
      expect(nodeRow(root, 'Node 7')).toBe(seven);

      nodeRow(root, 'Node 6').focus();
      fixture.detectChanges();
      press(document.activeElement!, 'ArrowDown');
      fixture.detectChanges();

      expect(document.activeElement).toBe(seven);
    });

    it('T-12: the wrapper virtual scrolling adds does not come between the tree and its nodes', async () => {
      const { fixture, root } = setupTree((host) => {
        host.virtualScroll.set(true);
        host.treeHeight.set('200px');
      });
      await settle(fixture);

      const wrapper = root.querySelector<HTMLElement>('.cdk-virtual-scroll-content-wrapper')!;
      expect(wrapper.getAttribute('role')).toBe('presentation');
      expect(nodeRow(root, 'Docs').parentElement).toBe(wrapper);
    });

    it('T-12: virtual scrolling is for the navigator; the browser renders its rows as usual', () => {
      const { root } = setupTree((host) => {
        host.presentation.set('browser');
        host.virtualScroll.set(true);
      });

      expect(root.querySelector('cdk-virtual-scroll-viewport')).toBeNull();
      expect(root.querySelector('mki-tree')!.hasAttribute('data-virtual')).toBeFalse();
      expect(all(root, '.mki-tree-area').length).toBeGreaterThan(0);
    });

    it('T-13: 300 nested levels render as 300 sibling rows with their level', () => {
      let chain: MkiTreeFolder = { id: 299, name: 'Level 299' };
      for (let id = 298; id >= 0; id--) {
        chain = { id, name: `Level ${id}`, folders: [chain] };
      }
      const { root } = setupTree((host) => host.nodes.set([chain]));

      const deepest = nodeRow(root, 'Level 299');
      expect(all(root, '.mki-tree-node').length).toBe(300);
      expect(deepest.getAttribute('aria-level')).toBe('300');
      expect(deepest.style.getPropertyValue('--mki-tree-level')).toBe('299');
    });
  });

  describe('expanding and collapsing', () => {
    it('T-20: clicking a folder collapses it and clicking again expands it, on its own', () => {
      const { fixture, root } = setupTree();

      click(nodeRow(root, 'Guides'));
      fixture.detectChanges();

      expect(nodeRow(root, 'Guides').getAttribute('aria-expanded')).toBe('false');
      expect(nodeRow(root, 'Specs').getAttribute('aria-expanded')).toBe('true');
      expect(outline(root)).toEqual(['Docs', 'Guides', 'Specs', 'Window', 'Tree', 'Readme', 'Media']);

      click(nodeRow(root, 'Guides'));
      fixture.detectChanges();
      expect(nodeRow(root, 'Guides').hasAttribute('data-expanded')).toBeTrue();
      expect(outline(root)).toContain('Intro');
    });

    it('T-21: uncontrolled, the tree applies the change and reports the new list', () => {
      const { fixture, host, root } = setupTree();

      click(nodeRow(root, 'Guides'));
      fixture.detectChanges();

      expect(host.of('expandedIdsChange')).toEqual([['docs', 'media', 'specs', 'advanced']]);
      expect(outline(root)).not.toContain('Intro');
    });

    it('T-21: controlled, the tree reports the change and shows only what is passed back in', () => {
      const { fixture, host, root } = setupTree((host) => host.expanded.set(['docs']));
      expect(outline(root)).toEqual(['Docs', 'Guides', 'Specs', 'Readme', 'Media']);

      click(nodeRow(root, 'Guides'));
      fixture.detectChanges();

      expect(host.of('expandedIdsChange')).toEqual([['docs', 'guides']]);
      expect(outline(root)).withContext('the application has not accepted it yet').not.toContain('Intro');

      host.expanded.set(host.of('expandedIdsChange')[0]);
      fixture.detectChanges();
      expect(outline(root)).toContain('Intro');
    });

    it('T-22: the initial expansion is a setting of the instance', () => {
      expect(outline(setupTree((host) => host.initialExpansion.set('none')).root)).toEqual(['Docs', 'Media']);
      TestBed.resetTestingModule();
      expect(outline(setupTree((host) => host.initialExpansion.set(1)).root)).toEqual([
        'Docs',
        'Guides',
        'Specs',
        'Readme',
        'Media',
      ]);
      TestBed.resetTestingModule();
      expect(outline(setupTree((host) => host.initialExpansion.set(['docs', 'specs'])).root)).toEqual([
        'Docs',
        'Guides',
        'Specs',
        'Window',
        'Tree',
        'Readme',
        'Media',
      ]);
    });

    it('config: a label that is undefined keeps the built-in text', () => {
      const { host } = setupTree(undefined, [
        provideMkiTreeConfig({ labels: { retry: undefined, empty: 'Nothing here' } }),
      ]);
      expect(host.tree().labels.retry).toBe('Retry');
      expect(host.tree().labels.empty).toBe('Nothing here');
    });

    it('T-22: the default is everything expanded, and the tree config can change the default', () => {
      expect(outline(setupTree().root).length).toBe(11);
      TestBed.resetTestingModule();

      const { root } = setupTree(undefined, [provideMkiTreeConfig({ initialExpansion: 'none' })]);
      expect(outline(root)).toEqual(['Docs', 'Media']);
    });

    it('T-23: expand all, collapse all and expand to a node are operations of the tree', () => {
      const { fixture, host, root } = setupTree((host) => host.initialExpansion.set('none'));

      host.tree().expandTo('tuning');
      fixture.detectChanges();
      expect(outline(root)).toEqual(['Docs', 'Guides', 'Advanced', 'Tuning', 'Intro', 'Setup', 'Specs', 'Readme', 'Media']);

      host.tree().expandAll();
      fixture.detectChanges();
      expect(outline(root).length).toBe(11);

      host.tree().collapseAll();
      fixture.detectChanges();
      expect(outline(root)).toEqual(['Docs', 'Media']);

      host.tree().expand('docs');
      host.tree().collapse('docs');
      fixture.detectChanges();
      expect(host.of('expandedIdsChange').length).toBe(5);
    });

    it('T-24: descendants keep their state while an ancestor is collapsed', () => {
      const { fixture, root } = setupTree();
      click(nodeRow(root, 'Advanced'));
      fixture.detectChanges();
      const before = outline(root);

      click(nodeRow(root, 'Docs'));
      fixture.detectChanges();
      expect(outline(root)).toEqual(['Docs', 'Media']);
      click(nodeRow(root, 'Docs'));
      fixture.detectChanges();

      expect(outline(root)).toEqual(before);
      expect(nodeRow(root, 'Advanced').getAttribute('aria-expanded')).toBe('false');
    });

    it('T-25: new data keeps the expansion of the folders that still exist', () => {
      const { fixture, host, root } = setupTree();
      click(nodeRow(root, 'Guides'));
      fixture.detectChanges();
      const specs = nodeRow(root, 'Specs');

      const next = sample();
      (next[0].folders![1]!.items as Doc[]).push({ id: 'dock', name: 'Dock' });
      next.push({ id: 'new', name: 'New', items: [{ id: 'n1', name: 'First' }] });
      host.nodes.set(next);
      fixture.detectChanges();

      expect(nodeRow(root, 'Guides').getAttribute('aria-expanded')).toBe('false');
      expect(outline(root)).toEqual(['Docs', 'Guides', 'Specs', 'Window', 'Tree', 'Dock', 'Readme', 'Media', 'New', 'First']);
      // Rows are tracked by identifier: the element of an unchanged folder is reused.
      expect(nodeRow(root, 'Specs')).toBe(specs);
    });

    it('T-26: rows revealed by an expansion are marked until their animation ends', () => {
      const { fixture, root } = setupTree((host) => host.initialExpansion.set(1));

      click(nodeRow(root, 'Guides'));
      fixture.detectChanges();

      expect(all(root, '[data-entering]').map((row) => text(row.querySelector('.mki-tree-label')))).toEqual([
        'Advanced',
        'Intro',
        'Setup',
      ]);

      nodeRow(root, 'Intro').dispatchEvent(new Event('animationend', { bubbles: true }));
      fixture.detectChanges();
      expect(all(root, '[data-entering]')).toEqual([]);
    });

    it('T-26: the stylesheet animates revealed rows, and not when the user prefers reduced motion', () => {
      const { fixture, root } = setupTree((host) => host.initialExpansion.set(1));
      click(nodeRow(root, 'Guides'));
      fixture.detectChanges();

      expect(getComputedStyle(nodeRow(root, 'Intro')).animationName).toBe('mki-tree-in');

      // Rules sit inside `@layer mki`, and the reduced-motion ones inside a media rule in it.
      const flatten = (rules: CSSRuleList): CSSRule[] =>
        [...rules].flatMap((rule) => [rule, ...('cssRules' in rule ? flatten(rule.cssRules as CSSRuleList) : [])]);
      const reduced = [...document.styleSheets]
        .flatMap((sheet) => {
          try {
            return flatten(sheet.cssRules);
          } catch {
            return [];
          }
        })
        .filter((rule): rule is CSSMediaRule => rule instanceof CSSMediaRule)
        .filter((rule) => rule.conditionText.includes('prefers-reduced-motion'))
        .flatMap((rule) => [...rule.cssRules])
        .filter((rule): rule is CSSStyleRule => rule instanceof CSSStyleRule)
        .filter((rule) => rule.selectorText.includes('.mki-tree-node[data-entering]'));
      expect(reduced.length).toBe(1);
      expect(reduced[0].style.animationName).toBe('none');
    });
  });

  describe('lazy children', () => {
    const lazy = (): MkiTreeFolder[] => [
      { id: 'local', name: 'Local', items: [{ id: 'a', name: 'A' }] },
      { id: 'remote', name: 'Remote', lazy: true },
    ];

    it('T-30: a lazy folder starts collapsed, and its first expansion asks for its children', () => {
      const { fixture, host, root } = setupTree((host) => host.nodes.set(lazy()));
      const remote = nodeRow(root, 'Remote');

      expect(remote.getAttribute('aria-expanded')).toBe('false');
      expect(host.of('loadChildren')).toEqual([]);

      click(remote);
      fixture.detectChanges();

      const requests = host.of('loadChildren') as MkiTreeLoadChildrenEvent[];
      expect(requests.length).toBe(1);
      expect(requests[0].node).toEqual(jasmine.objectContaining({ id: 'remote', name: 'Remote', level: 0 }));
    });

    it('T-30: a lazy folder expanded from the start asks for its children once it is shown', async () => {
      const { fixture, host } = setupTree((host) => {
        host.nodes.set(lazy());
        host.expanded.set(['remote']);
      });
      // The request is not made in the middle of rendering.
      expect(host.of('loadChildren')).toEqual([]);

      await fixture.whenStable();

      expect(host.of('loadChildren').length).toBe(1);
    });

    it('T-31: loading shows a state; a failure shows an error that can be retried', () => {
      const { fixture, host, root } = setupTree((host) => host.nodes.set(lazy()));
      click(nodeRow(root, 'Remote'));
      fixture.detectChanges();

      const remote = nodeRow(root, 'Remote');
      expect(remote.hasAttribute('data-loading')).toBeTrue();
      expect(remote.getAttribute('aria-busy')).toBe('true');
      expect(outline(root)).toEqual(['Local', 'A', 'Remote', 'Loading…']);
      expect(root.querySelector('.mki-tree-loading')!.getAttribute('aria-level')).toBe('2');

      (host.of('loadChildren')[0] as MkiTreeLoadChildrenEvent).fail();
      fixture.detectChanges();

      expect(remote.hasAttribute('data-error')).toBeTrue();
      expect(remote.hasAttribute('data-loading')).toBeFalse();
      const error = root.querySelector<HTMLElement>('.mki-tree-error')!;
      expect(text(error.querySelector('.mki-tree-label'))).toBe('Could not load.');

      click(error.querySelector('.mki-tree-retry')!);
      fixture.detectChanges();

      expect(host.of('loadChildren').length).toBe(2);
      expect(root.querySelector('.mki-tree-error')).toBeNull();
      expect(root.querySelector('.mki-tree-loading')).not.toBeNull();

      host.nodes.set([lazy()[0], { id: 'remote', name: 'Remote', items: [{ id: 'r1', name: 'Fetched' }] }]);
      fixture.detectChanges();
      expect(outline(root)).toEqual(['Local', 'A', 'Remote', 'Fetched']);
      expect(nodeRow(root, 'Remote').hasAttribute('aria-busy')).toBeFalse();
    });

    it('T-32: collapsing and expanding while loading does not ask again', () => {
      const { fixture, host, root } = setupTree((host) => host.nodes.set(lazy()));

      for (let times = 0; times < 5; times++) {
        click(nodeRow(root, 'Remote'));
        fixture.detectChanges();
      }
      host.nodes.set(lazy());
      fixture.detectChanges();

      expect(host.of('loadChildren').length).toBe(1);
      expect(root.querySelector('.mki-tree-loading')).not.toBeNull();
    });
  });

  describe('selection', () => {
    it('T-40: without a selection mode nothing is selectable', () => {
      const { fixture, host, root } = setupTree();

      click(nodeRow(root, 'Intro'));
      fixture.detectChanges();

      expect(host.of('selectedIdsChange')).toEqual([]);
      expect(root.querySelector('[data-selected]')).toBeNull();
      expect(nodeRow(root, 'Intro').hasAttribute('aria-selected')).toBeFalse();
      expect(root.querySelector('.mki-tree-list')!.hasAttribute('aria-multiselectable')).toBeFalse();
    });

    it('T-40: single selection keeps one node', () => {
      const { fixture, host, root } = setupTree((host) => host.selectionMode.set('single'));

      click(nodeRow(root, 'Intro'));
      click(nodeRow(root, 'Setup'), { ctrlKey: true });
      fixture.detectChanges();

      expect(host.of('selectedIdsChange')).toEqual([['intro'], ['setup']]);
      expect(all(root, '[data-selected]').map((row) => text(row))).toEqual(['Setup']);
      expect(nodeRow(root, 'Setup').getAttribute('aria-selected')).toBe('true');
      expect(nodeRow(root, 'Intro').getAttribute('aria-selected')).toBe('false');
    });

    it('T-40: multiple selection adds with Ctrl or Command, and spans a range with Shift', () => {
      const { fixture, host, root } = setupTree((host) => host.selectionMode.set('multiple'));
      expect(root.querySelector('.mki-tree-list')!.getAttribute('aria-multiselectable')).toBe('true');

      click(nodeRow(root, 'Tuning'));
      click(nodeRow(root, 'Window'), { metaKey: true });
      fixture.detectChanges();
      expect(host.of('selectedIdsChange').at(-1)).toEqual(['tuning', 'window']);

      click(nodeRow(root, 'Tuning'));
      click(nodeRow(root, 'Setup'), { shiftKey: true });
      fixture.detectChanges();
      expect(all(root, '[data-selected]').map((row) => text(row))).toEqual(['Tuning', 'Intro', 'Setup']);
    });

    it('T-40: a folder that clicking selects expands with its control or a double click', () => {
      const { fixture, host, root } = setupTree((host) => host.selectionMode.set('single'));

      click(nodeRow(root, 'Guides'));
      fixture.detectChanges();
      expect(nodeRow(root, 'Guides').hasAttribute('data-selected')).toBeTrue();
      expect(nodeRow(root, 'Guides').getAttribute('aria-expanded')).toBe('true');

      click(nodeRow(root, 'Guides').querySelector('.mki-tree-toggle')!);
      fixture.detectChanges();
      expect(nodeRow(root, 'Guides').getAttribute('aria-expanded')).toBe('false');
      expect(host.of('selectedIdsChange').length).withContext('the control does not select').toBe(1);

      nodeRow(root, 'Guides').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
      fixture.detectChanges();
      expect(nodeRow(root, 'Guides').getAttribute('aria-expanded')).toBe('true');
    });

    it('T-41: a controlled selection shows what the application passes in', () => {
      const { fixture, host, root } = setupTree((host) => {
        host.selectionMode.set('single');
        host.selected.set(['intro']);
      });
      expect(nodeRow(root, 'Intro').hasAttribute('data-selected')).toBeTrue();

      click(nodeRow(root, 'Setup'));
      fixture.detectChanges();

      expect(host.of('selectedIdsChange')).toEqual([['setup']]);
      expect(nodeRow(root, 'Intro').hasAttribute('data-selected')).toBeTrue();
      expect(nodeRow(root, 'Setup').hasAttribute('data-selected')).toBeFalse();

      host.selected.set(['setup']);
      fixture.detectChanges();
      expect(nodeRow(root, 'Setup').hasAttribute('data-selected')).toBeTrue();
    });

    it('T-42: with items only, a folder is not selectable and a click expands it instead', () => {
      const { fixture, host, root } = setupTree((host) => {
        host.selectionMode.set('single');
        host.selectable.set('items');
      });
      expect(nodeRow(root, 'Guides').hasAttribute('aria-selected')).toBeFalse();
      expect(nodeRow(root, 'Intro').getAttribute('aria-selected')).toBe('false');

      click(nodeRow(root, 'Guides'));
      click(nodeRow(root, 'Readme'));
      fixture.detectChanges();

      expect(host.of('selectedIdsChange')).toEqual([['readme']]);
      expect(nodeRow(root, 'Guides').getAttribute('aria-expanded')).toBe('false');
    });

    it('T-42: a function decides node by node', () => {
      const { fixture, host, root } = setupTree((host) => {
        host.selectionMode.set('multiple');
        host.selectable.set((node) => node.level === 1);
      });

      click(nodeRow(root, 'Readme'));
      click(nodeRow(root, 'Intro'), { ctrlKey: true });
      click(nodeRow(root, 'Specs'), { ctrlKey: true });
      fixture.detectChanges();

      expect(host.of('selectedIdsChange').at(-1)).toEqual(['readme', 'specs']);
    });

    it('T-40: items of the browser presentation are selected in their item area', () => {
      const { fixture, host, root } = setupTree((host) => {
        host.presentation.set('browser');
        host.selectionMode.set('multiple');
      });

      click(area(root, 'Guides').querySelectorAll('.mki-tree-item-button')[1]);
      click(area(root, 'Specs').querySelector('.mki-tree-item-button')!, { ctrlKey: true });
      fixture.detectChanges();

      expect(host.of('selectedIdsChange').at(-1)).toEqual(['setup', 'window']);
      expect(all(root, '.mki-tree-item[data-selected]').map(text)).toEqual(['Setup', 'Window']);
    });

    it('T-43: activating a node reports the node and the identifiers of its ancestors', () => {
      const { fixture, host, root } = setupTree();

      click(nodeRow(root, 'Tuning'));
      nodeRow(root, 'Advanced').focus();
      press(nodeRow(root, 'Advanced'), 'Enter');
      fixture.detectChanges();

      const [byClick, byKeyboard] = host.of('activate');
      expect(byClick.node).toEqual(
        jasmine.objectContaining({ id: 'tuning', kind: 'item', level: 3, parentId: 'advanced' }),
      );
      expect(byClick.node.path).toEqual(['docs', 'guides', 'advanced']);
      expect(byClick.node.data).toEqual({ id: 'tuning', name: 'Tuning' });
      expect(byKeyboard.node).toEqual(jasmine.objectContaining({ id: 'advanced', kind: 'folder' }));
      expect(byKeyboard.node.path).toEqual(['docs', 'guides']);
    });
  });

  describe('header row and actions', () => {
    it('T-50: a header row has an expand control, an icon, a name and an action area, in that order', () => {
      const { root } = setupTree((host) => host.actions.set(ACTIONS));
      const header = nodeRow(root, 'Docs');

      expect(header.classList.contains('mki-tree-header')).toBeTrue();
      expect(Array.from(header.children).map((part) => part.className)).toEqual([
        'mki-tree-toggle',
        'mki-tree-icon',
        'mki-tree-label',
        'mki-tree-actions',
      ]);
      expect(nodeRow(root, 'Intro').classList.contains('mki-tree-header')).toBeFalse();
    });

    it('T-50: a template can replace the whole header row', () => {
      const { fixture, root } = setup(SlotsHost, (host) => {
        host.slots.set({ header: true });
        host.actions.set(ACTIONS);
      });
      const header = all(root, '.mki-tree-header').find((row) => row.textContent!.includes('Guides'))!;

      expect(text(header.querySelector('.own-name'))).toBe('Guides (guides, level 1)');
      expect(header.querySelector('.mki-tree-toggle, .mki-tree-label, .mki-tree-actions-button')).toBeNull();
      expect(header.getAttribute('aria-expanded')).toBe('true');

      header.querySelector<HTMLElement>('.own-toggle')!.click();
      fixture.detectChanges();
      expect(header.getAttribute('aria-expanded')).toBe('false');
      expect(text(header.querySelector('.own-toggle'))).toBe('open');

      // The template opens the same action menu from its own control.
      header.querySelector<HTMLElement>('.own-actions')!.click();
      fixture.detectChanges();
      expect(menuItems().map(text)).toEqual(['+New subfolder', 'Rename', 'Archive', 'Delete']);
    });

    it('T-51: the menu lists the actions with their key, text, icon and variant', () => {
      const { fixture, root } = setupTree((host) => host.actions.set(ACTIONS));
      const button = nodeRow(root, 'Guides').querySelector<HTMLElement>('.mki-tree-actions-button')!;
      expect(button.getAttribute('aria-label')).toBe('Actions for Guides');
      expect(button.getAttribute('aria-haspopup')).toBe('menu');

      button.click();
      fixture.detectChanges();

      const menu = document.querySelector('.mki-tree-menu')!;
      expect(menu.getAttribute('role')).toBe('menu');
      expect(menu.getAttribute('aria-label')).toBe('Actions for Guides');
      expect(button.getAttribute('aria-expanded')).toBe('true');
      expect(menuItems().map((item) => item.getAttribute('data-key'))).toEqual(['add', 'rename', 'archive', 'delete']);
      expect(menuItems().every((item) => item.getAttribute('role') === 'menuitem')).toBeTrue();
      expect(text(menuItems()[0].querySelector('.mki-tree-icon'))).toBe('+');
      expect(text(menuItems()[0].querySelector('.mki-tree-label'))).toBe('New subfolder');
      expect(menuItems()[1].querySelector('.mki-tree-icon')).toBeNull();
      expect(menuItems()[3].getAttribute('data-variant')).toBe('danger');
    });

    it('T-52: an action decides from the node and the level whether it is shown or disabled', () => {
      const { fixture, host, root } = setupTree((host) => host.actions.set(ACTIONS));

      nodeRow(root, 'Docs').querySelector<HTMLElement>('.mki-tree-actions-button')!.click();
      fixture.detectChanges();
      // `share` only at the top level; `delete` not for this folder.
      expect(menuItems().map((item) => item.getAttribute('data-key'))).toEqual(['add', 'rename', 'share', 'archive']);
      press(document.activeElement!, 'Escape');
      fixture.detectChanges();

      nodeRow(root, 'Specs').querySelector<HTMLElement>('.mki-tree-actions-button')!.click();
      fixture.detectChanges();
      const archive = menuItems().find((item) => item.getAttribute('data-key') === 'archive')!;
      expect(archive.getAttribute('aria-disabled')).toBe('true');

      archive.click();
      fixture.detectChanges();
      expect(host.of('action')).withContext('a disabled action does nothing').toEqual([]);
      expect(document.querySelector('.mki-tree-menu')).not.toBeNull();
    });

    it('T-52: the tree has no rule for any action key: a key it never heard of works the same', () => {
      const { fixture, host, root } = setupTree((host) =>
        host.actions.set([{ key: 'x-9f3', label: 'Anything' }, { key: 'delete', label: 'Delete' }]),
      );

      nodeRow(root, 'Docs').querySelector<HTMLElement>('.mki-tree-actions-button')!.click();
      fixture.detectChanges();
      menuItems()[0].click();
      nodeRow(root, 'Docs').querySelector<HTMLElement>('.mki-tree-actions-button')!.click();
      fixture.detectChanges();
      menuItems()[1].click();
      fixture.detectChanges();

      expect(host.of('action').map((event) => event.key)).toEqual(['x-9f3', 'delete']);
      expect(host.events.map(([name]) => name)).toEqual(['action', 'action']);
      expect(outline(root).length).withContext('nothing is removed by the tree').toBe(11);
    });

    it('T-53: choosing an action reports it, closes the menu and returns focus to the opener', () => {
      const { fixture, host, root } = setupTree((host) => host.actions.set(ACTIONS));
      const button = nodeRow(root, 'Guides').querySelector<HTMLElement>('.mki-tree-actions-button')!;
      button.focus();
      button.click();
      fixture.detectChanges();
      expect(document.activeElement).toBe(menuItems()[0]);

      menuItems().find((item) => item.getAttribute('data-key') === 'delete')!.click();
      fixture.detectChanges();

      expect(host.of('action').length).toBe(1);
      expect(host.of('action')[0].key).toBe('delete');
      expect(host.of('action')[0].node).toEqual(jasmine.objectContaining({ id: 'guides', level: 1 }));
      expect(document.querySelector('.mki-tree-menu')).toBeNull();
      expect(button.getAttribute('aria-expanded')).toBe('false');
      expect(document.activeElement).toBe(button);
      expect(nodeRow(root, 'Guides').getAttribute('aria-expanded')).withContext('the row was not clicked').toBe('true');
    });

    it('T-53: Escape and a press outside close the menu without an event', () => {
      const { fixture, host, root } = setupTree((host) => host.actions.set(ACTIONS));
      const button = nodeRow(root, 'Guides').querySelector<HTMLElement>('.mki-tree-actions-button')!;

      button.click();
      fixture.detectChanges();
      press(document.activeElement!, 'Escape');
      fixture.detectChanges();
      expect(document.querySelector('.mki-tree-menu')).toBeNull();
      expect(document.activeElement).toBe(button);

      button.click();
      fixture.detectChanges();
      document.querySelector<HTMLElement>('.cdk-overlay-backdrop')!.click();
      fixture.detectChanges();
      expect(document.querySelector('.mki-tree-menu')).toBeNull();
      expect(host.of('action')).toEqual([]);
    });

    it('T-52, T-53: a menu in which no action can be chosen takes the focus itself, and Escape and Tab close it', () => {
      const { fixture, host, root } = setupTree((host) =>
        host.actions.set([
          { key: 'a', label: 'First', when: () => 'disabled' },
          { key: 'b', label: 'Second', when: () => 'disabled' },
        ]),
      );
      const row = nodeRow(root, 'Guides');
      const button = row.querySelector<HTMLElement>('.mki-tree-actions-button')!;
      const menu = (): HTMLElement | null => document.querySelector<HTMLElement>('.mki-tree-menu');
      // What holds the tree, a window that closes on Escape for example, must not hear the keys of the menu.
      const heard: string[] = [];
      root.addEventListener('keydown', (event) => heard.push(event.key));

      for (const name of ['Escape', 'Tab']) {
        button.focus();
        button.click();
        fixture.detectChanges();
        expect(menuItems().map((item) => item.getAttribute('aria-disabled'))).toEqual(['true', 'true']);
        expect(document.activeElement).withContext(`the menu has the focus before ${name}`).toBe(menu());

        const event = press(document.activeElement!, name);
        fixture.detectChanges();
        expect(menu()).withContext(name).toBeNull();
        expect(event.defaultPrevented).withContext(name).toBeTrue();
        expect(document.activeElement).withContext(name).toBe(button);
        expect(heard).withContext(name).toEqual([]);
      }

      // Opened from the row with the keyboard: the keys that move do not move the row below the menu.
      row.focus();
      press(row, 'F10', { shiftKey: true });
      fixture.detectChanges();
      heard.length = 0;
      for (const name of ['ArrowDown', 'ArrowUp', 'Home', 'End']) {
        press(document.activeElement!, name);
        fixture.detectChanges();
        expect(document.activeElement).withContext(name).toBe(menu());
      }
      press(document.activeElement!, 'Escape');
      fixture.detectChanges();
      expect(menu()).toBeNull();
      expect(document.activeElement).toBe(row);
      expect(heard).toEqual([]);
      expect(host.of('action')).toEqual([]);
    });

    it('T-52: the arrow keys pass over a disabled action, and start from it or from the menu itself at the ends', () => {
      const { fixture, root } = setupTree((host) =>
        host.actions.set([
          { key: 'a', label: 'First' },
          { key: 'b', label: 'Second' },
          { key: 'c', label: 'Third', when: () => 'disabled' },
          { key: 'd', label: 'Fourth' },
        ]),
      );
      nodeRow(root, 'Guides').querySelector<HTMLElement>('.mki-tree-actions-button')!.click();
      fixture.detectChanges();
      const [first, second, disabled, fourth] = menuItems();
      const menu = document.querySelector<HTMLElement>('.mki-tree-menu')!;
      const from = (element: HTMLElement, name: string): Element | null => {
        element.focus();
        expect(document.activeElement).toBe(element);
        press(element, name);
        return document.activeElement;
      };

      expect(document.activeElement).toBe(first);
      expect(from(first, 'ArrowDown')).toBe(second);
      expect(from(second, 'ArrowDown')).withContext('passes over the disabled one').toBe(fourth);
      expect(from(fourth, 'ArrowDown')).withContext('wraps around').toBe(first);
      expect(from(first, 'ArrowUp')).withContext('wraps around').toBe(fourth);
      expect(from(fourth, 'ArrowUp')).toBe(second);
      // A press with a pointer can leave the focus on the disabled entry, or on the menu around the entries.
      for (const outside of [disabled, menu]) {
        expect(from(outside, 'ArrowDown')).toBe(first);
        expect(from(outside, 'ArrowUp')).toBe(fourth);
      }
    });

    it('the action menu carries the theme of the tree, although it is drawn outside it', () => {
      const { fixture, root } = setupTree((host) => host.actions.set(ACTIONS));
      root.setAttribute('data-mki-theme', 'dark');

      nodeRow(root, 'Guides').querySelector<HTMLElement>('.mki-tree-actions-button')!.click();
      fixture.detectChanges();

      const pane = document.querySelector<HTMLElement>('.mki-tree-menu-pane')!;
      expect(root.contains(pane)).toBeFalse();
      expect(pane.getAttribute('data-mki-theme')).toBe('dark');
    });

    it('a theme set on an element that holds the action menu too is not repeated on the menu, so variables set there apply', () => {
      const style = document.createElement('style');
      // Not in a layer, as the override of an application: it wins over the theme rules for the root element.
      style.textContent = ':root { --mki-color-surface: rgb(1, 2, 3); }';
      document.head.appendChild(style);
      document.documentElement.setAttribute('data-mki-theme', 'dark');
      try {
        const { fixture, root } = setupTree((host) => host.actions.set(ACTIONS));
        nodeRow(root, 'Guides').querySelector<HTMLElement>('.mki-tree-actions-button')!.click();
        fixture.detectChanges();

        // The attribute on the menu would match the theme rule there, and declare the variable again.
        expect(document.querySelector('.mki-tree-menu-pane')!.hasAttribute('data-mki-theme')).toBeFalse();
        expect(getComputedStyle(document.querySelector('.mki-tree-menu')!).backgroundColor).toBe('rgb(1, 2, 3)');
      } finally {
        document.documentElement.removeAttribute('data-mki-theme');
        style.remove();
      }
    });

    it('T-54: a folder without an available action has no action entry point', () => {
      const { fixture, host, root } = setupTree((host) =>
        host.actions.set([{ key: 'share', label: 'Share', when: ({ level }) => level === 0 }]),
      );

      expect(nodeRow(root, 'Docs').querySelector('.mki-tree-actions-button')).not.toBeNull();
      expect(nodeRow(root, 'Guides').querySelector('.mki-tree-actions')).toBeNull();
      expect(nodeRow(root, 'Intro').querySelector('.mki-tree-actions')).withContext('items have no actions').toBeNull();

      host.actions.set([]);
      fixture.detectChanges();
      expect(root.querySelector('.mki-tree-actions')).toBeNull();
    });

    it('T-55: read-only turns off every action, creating and renaming included', () => {
      const { fixture, host, root } = setupTree((host) => {
        host.actions.set(ACTIONS);
        host.readonly.set(true);
        host.inlineRename.set(true);
      });

      expect(root.querySelector('.mki-tree-actions')).toBeNull();
      expect(root.querySelector('mki-tree')!.hasAttribute('data-readonly')).toBeTrue();

      host.tree().requestCreate('docs');
      host.tree().requestRename('docs');
      nodeRow(root, 'Docs').focus();
      press(nodeRow(root, 'Docs'), 'F2');
      press(nodeRow(root, 'Docs'), 'F10', { shiftKey: true });
      fixture.detectChanges();

      expect(host.tree().submitCreate('docs', 'Blocked').status).toBe('ok');
      expect(host.tree().submitRename('docs', 'Blocked').status).toBe('ok');
      expect(host.events).toEqual([]);
      expect(root.querySelector('.mki-tree-rename')).toBeNull();
      expect(document.querySelector('.mki-tree-menu')).toBeNull();

      host.readonly.set(false);
      fixture.detectChanges();
      expect(nodeRow(root, 'Docs').querySelector('.mki-tree-actions-button')).not.toBeNull();
    });
  });

  describe('creating and renaming', () => {
    it('T-60: creating and renaming are intents; the tree opens no dialog', () => {
      const { fixture, host, root } = setupTree((host) => host.actions.set(ACTIONS));

      nodeRow(root, 'Guides').querySelector<HTMLElement>('.mki-tree-actions-button')!.click();
      fixture.detectChanges();
      menuItems()[0].click();
      nodeRow(root, 'Guides').querySelector<HTMLElement>('.mki-tree-actions-button')!.click();
      fixture.detectChanges();
      menuItems()[1].click();
      fixture.detectChanges();

      expect(host.events.map(([name]) => name)).toEqual(['action', 'createRequest', 'action', 'renameRequest']);
      expect(host.of('createRequest')[0].parent).toEqual(jasmine.objectContaining({ id: 'guides' }));
      expect(host.of('renameRequest')[0].node).toEqual(jasmine.objectContaining({ id: 'guides' }));
      expect(document.querySelector('[role="dialog"], dialog, .mki-tree-dialog')).toBeNull();
    });

    it('T-60: the application can start both flows itself, at the top level too', () => {
      const { host } = setupTree();

      host.tree().requestCreate();
      host.tree().requestCreate('specs');
      host.tree().requestRename('specs');
      host.tree().requestCreate('intro');
      host.tree().requestRename('missing');

      expect(host.of('createRequest').map((event) => event.parent?.id ?? null)).toEqual([null, 'specs']);
      expect(host.of('renameRequest').map((event) => event.node.id)).toEqual(['specs']);
    });

    it('T-63: a refused name reports why and emits nothing', () => {
      const { host } = setupTree();

      expect(host.tree().submitCreate('docs', 'a/b')).toEqual(
        jasmine.objectContaining({ status: 'invalid', error: jasmine.stringContaining('cannot contain') }),
      );
      expect(host.tree().submitRename('docs', '   ')).toEqual(
        jasmine.objectContaining({ status: 'invalid', error: 'Enter a name.' }),
      );
      expect(host.tree().checkName('create', 'docs', 'x'.repeat(256)).status).toBe('invalid');
      expect(host.events).toEqual([]);
    });

    it('T-63: validators can be replaced for the whole application', () => {
      const { host } = setupTree(undefined, [
        provideMkiTreeConfig({ nameValidators: [(name) => (name.startsWith('tmp') ? 'No temporary folders.' : null)] }),
      ]);

      expect(host.tree().checkName('create', null, 'tmp-1')).toEqual({
        status: 'invalid',
        name: 'tmp-1',
        error: 'No temporary folders.',
      });
      // The built-in validators are replaced, not added to.
      expect(host.tree().checkName('create', null, 'a/b').status).toBe('ok');
    });

    it('T-64: the submitted name has no leading or trailing spaces', () => {
      const { host } = setupTree();

      host.tree().submitCreate('docs', '  Reports  ');
      host.tree().submitRename('specs', '\tSpecifications ');

      expect(host.of('folderCreate')[0]).toEqual(jasmine.objectContaining({ name: 'Reports' }));
      expect(host.of('folderCreate')[0].parent.id).toBe('docs');
      expect(host.of('folderRename')[0]).toEqual(jasmine.objectContaining({ name: 'Specifications' }));
    });

    it('T-65: creating without a name uses the default name, which is a setting', () => {
      const { host } = setupTree();
      host.tree().submitCreate(null, '');
      expect(host.of('folderCreate')[0]).toEqual({ parent: null, name: 'New folder' });
      TestBed.resetTestingModule();

      const configured = setupTree(undefined, [provideMkiTreeConfig({ defaultFolderName: 'Untitled' })]).host;
      configured.tree().submitCreate('docs', '  ');
      expect(configured.of('folderCreate')[0].name).toBe('Untitled');
    });

    it('T-66: duplicates are checked among the sibling folders, ignoring case by default', () => {
      const { host } = setupTree();

      // `Guides` and `Specs` are the folders in `Docs`; the item `Readme` is not a folder.
      expect(host.tree().submitRename('specs', 'GUIDES')).toEqual(
        jasmine.objectContaining({ status: 'invalid', error: '"GUIDES" already exists here.' }),
      );
      expect(host.tree().submitRename('specs', 'Readme').status).toBe('ok');
      // Another folder with that name elsewhere in the tree is no duplicate.
      expect(host.tree().submitRename('specs', 'Media').status).toBe('ok');
      expect(host.tree().submitCreate(null, 'media').name).toBe('media (2)');
    });

    it('T-66: the comparison can be set', () => {
      const { host } = setupTree(undefined, [provideMkiTreeConfig({ nameComparison: 'case-sensitive' })]);

      expect(host.tree().submitRename('specs', 'GUIDES').status).toBe('ok');
      expect(host.tree().submitRename('specs', 'Guides').status).toBe('invalid');
    });

    it('T-67: creating adds a sequence number, renaming refuses; either can be replaced', () => {
      const { host } = setupTree();
      expect(host.tree().submitCreate('docs', 'Guides')).toEqual({ status: 'ok', name: 'Guides (2)' });
      expect(host.tree().submitRename('specs', 'Guides').status).toBe('invalid');
      TestBed.resetTestingModule();

      // Replacing one case keeps the default of the other.
      const strict = setupTree(undefined, [
        provideMkiTreeConfig({ duplicateStrategy: { create: rejectDuplicate() } }),
      ]).host;
      expect(strict.tree().submitCreate('docs', 'Guides').status).toBe('invalid');
      expect(strict.tree().submitRename('specs', 'Guides').status).toBe('invalid');
      expect(strict.of('folderCreate')).toEqual([]);
    });

    it('T-68: renaming to the same name emits nothing', () => {
      const { host } = setupTree();

      expect(host.tree().submitRename('specs', ' Specs ')).toEqual({ status: 'unchanged', name: 'Specs' });
      expect(host.events).toEqual([]);
    });

    it('T-69: with inline renaming the name is edited in place', () => {
      const { fixture, host, root } = setupTree((host) => {
        host.actions.set(ACTIONS);
        host.inlineRename.set(true);
      });
      const row = nodeRow(root, 'Specs');
      row.focus();

      press(row, 'F2');
      fixture.detectChanges();

      const field = row.querySelector<HTMLInputElement>('.mki-tree-rename')!;
      expect(host.of('renameRequest')).withContext('no dialog is asked for').toEqual([]);
      expect(row.hasAttribute('data-editing')).toBeTrue();
      expect(row.querySelector('.mki-tree-label')).toBeNull();
      expect(field.value).toBe('Specs');
      expect(field.getAttribute('aria-label')).toBe('Rename Specs');
      expect(document.activeElement).toBe(field);
      expect([field.selectionStart, field.selectionEnd]).toEqual([0, 5]);

      // Keys typed into the field do not move through the tree.
      press(field, 'ArrowDown');
      press(field, ' ');
      expect(document.activeElement).toBe(field);

      field.value = '  Specifications ';
      press(field, 'Enter');
      fixture.detectChanges();

      expect(host.of('folderRename')).toEqual([jasmine.objectContaining({ name: 'Specifications' })]);
      expect(host.of('folderRename')[0].node.id).toBe('specs');
      expect(row.querySelector('.mki-tree-rename')).toBeNull();
      expect(document.activeElement).toBe(row);
    });

    it('T-69: a refused name keeps the field open and says why; Escape cancels', () => {
      const { fixture, host, root } = setupTree((host) => host.inlineRename.set(true));
      host.tree().requestRename('specs');
      fixture.detectChanges();
      const row = nodeRow(root, 'Docs').parentElement!.querySelector<HTMLElement>('[data-editing]')!;
      const field = row.querySelector<HTMLInputElement>('.mki-tree-rename')!;

      field.value = 'guides';
      press(field, 'Enter');
      fixture.detectChanges();

      expect(field.isConnected).toBeTrue();
      expect(field.getAttribute('aria-invalid')).toBe('true');
      expect(text(row.querySelector('.mki-tree-rename-error'))).toBe('"guides" already exists here.');
      expect(row.querySelector('.mki-tree-rename-error')!.getAttribute('role')).toBe('alert');
      expect(host.of('folderRename')).toEqual([]);

      press(field, 'Escape');
      fixture.detectChanges();

      expect(row.querySelector('.mki-tree-rename')).toBeNull();
      expect(text(row.querySelector('.mki-tree-label'))).toBe('Specs');
      expect(document.activeElement).toBe(row);
      expect(host.events).toEqual([]);
    });

    it('T-69: leaving the field submits a valid name and drops a refused one', () => {
      const { fixture, host, root } = setupTree((host) => host.inlineRename.set(true));

      host.tree().requestRename('specs');
      fixture.detectChanges();
      let field = root.querySelector<HTMLInputElement>('.mki-tree-rename')!;
      field.value = 'Reference';
      root.querySelector<HTMLElement>('.after')!.focus();
      fixture.detectChanges();
      expect(host.of('folderRename').map((event) => event.name)).toEqual(['Reference']);
      expect(root.querySelector('.mki-tree-rename')).toBeNull();

      host.tree().requestRename('specs');
      fixture.detectChanges();
      field = root.querySelector<HTMLInputElement>('.mki-tree-rename')!;
      field.value = 'a:b';
      root.querySelector<HTMLElement>('.after')!.focus();
      fixture.detectChanges();
      expect(host.of('folderRename').length).toBe(1);
      expect(root.querySelector('.mki-tree-rename')).toBeNull();
    });

    it('T-69: renaming a folder inside a collapsed folder shows it first', () => {
      const { fixture, host, root } = setupTree((host) => {
        host.inlineRename.set(true);
        host.initialExpansion.set('none');
      });

      host.tree().requestRename('advanced');
      fixture.detectChanges();

      expect(root.querySelector<HTMLInputElement>('.mki-tree-rename')!.value).toBe('Advanced');
    });
  });

  describe('items of the browser presentation', () => {
    it('T-70: without a template an item is a button with its name', () => {
      const { root } = setupTree((host) => host.presentation.set('browser'));

      expect(outline(root)).toEqual([
        'Docs',
        '[Readme]',
        'Guides',
        '[Intro, Setup]',
        'Advanced',
        '[Tuning]',
        'Specs',
        '[Window, Tree]',
        'Media',
        '[]',
      ]);
      const button = area(root, 'Guides').querySelector('.mki-tree-item-button')!;
      expect(button.tagName).toBe('BUTTON');
      expect(area(root, 'Guides').getAttribute('role')).toBe('group');
    });

    it('T-70: the item template receives the item, its folder and the identifiers of its ancestors', () => {
      const { fixture, host, root } = setup(SlotsHost, (host) => host.slots.set({ item: true }));

      const cards = all(area(root, 'Advanced'), '.card');
      expect(cards.map(text)).toEqual(['Tuning in Advanced at docs/guides/advanced']);
      expect(all(area(root, 'Guides'), '.card')[0].getAttribute('data-size')).toBe('3');
      expect(root.querySelector('.mki-tree-item-button')).toBeNull();

      cards[0].dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
      fixture.detectChanges();
      expect(host.of('activate')[0].node.id).toBe('tuning');
    });

    it('T-70: the navigator uses the same item template for the content of an item row', () => {
      const { root } = setup(SlotsHost, (host) => {
        host.slots.set({ item: true });
        host.presentation.set('nav');
      });

      const row = all(root, '.mki-tree-node[data-kind="item"]')[0];
      expect(text(row.querySelector('.card'))).toBe('Tuning in Advanced at docs/guides/advanced');
      expect(row.querySelector('.mki-tree-label')).toBeNull();
    });

    it('T-74: the default item is activated by a click on it', () => {
      const { fixture, host, root } = setupTree((host) => host.presentation.set('browser'));
      const button = area(root, 'Guides').querySelector<HTMLElement>('.mki-tree-item-button')!;

      click(button);
      click(button.querySelector('.mki-tree-label')!);
      fixture.detectChanges();
      expect(host.of('activate').map((event) => event.node.id)).toEqual(['intro', 'intro']);
    });

    it('T-74: a button next to other content keeps its own behavior and does not activate the item', () => {
      const { fixture, host, root } = setup(ItemControlsHost, (host) => {
        host.variant.set('siblings');
        host.selectionMode.set('single');
      });
      const item = all(area(root, 'Guides'), '.mki-tree-item')[0];
      // No wrapper: the name and the button are both direct children of the item.
      expect(item.childElementCount).toBe(2);

      click(item.querySelector('.star')!);
      fixture.detectChanges();
      expect(host.of('star')).toEqual(['intro']);
      expect(host.of('activate')).toEqual([]);
      expect(item.hasAttribute('data-selected')).toBeFalse();

      click(item.querySelector('.name')!);
      fixture.detectChanges();
      expect(host.of('activate').map((event) => event.node.id)).toEqual(['intro']);
      expect(item.hasAttribute('data-selected')).toBeTrue();
    });

    it('T-74: a button or a link that is the only element of the item is the item', () => {
      for (const variant of ['card', 'link'] as const) {
        TestBed.resetTestingModule();
        const { fixture, host, root } = setup(ItemControlsHost, (host) => host.variant.set(variant));
        const item = all(area(root, 'Guides'), '.mki-tree-item')[1];
        const card = item.querySelector<HTMLElement>('.card')!;
        expect(item.childElementCount).withContext(variant).toBe(1);

        click(card);
        click(card.querySelector('.name')!);
        fixture.detectChanges();
        expect(host.of('activate').map((event) => event.node.id))
          .withContext(variant)
          .toEqual(['setup', 'setup']);
      }
    });

    it('T-74: controls deeper inside an item keep their own behavior', () => {
      const { fixture, host, root } = setup(ItemControlsHost, (host) => host.variant.set('nested'));
      const item = all(area(root, 'Guides'), '.mki-tree-item')[0];

      click(item.querySelector('.star')!);
      click(item.querySelector('.link')!);
      click(item.querySelector('.field')!);
      fixture.detectChanges();
      expect(host.of('star')).toEqual(['intro']);
      expect(host.of('activate')).toEqual([]);

      click(item.querySelector('.name')!);
      click(item.querySelector('.wrap')!);
      fixture.detectChanges();
      expect(host.of('activate').length).toBe(2);
    });

    it('T-74: a form field that is the only element of the item is still a control of its own', () => {
      const { fixture, host, root } = setup(ItemControlsHost, (host) => host.variant.set('field'));
      const item = all(area(root, 'Guides'), '.mki-tree-item')[0];
      expect(item.childElementCount).toBe(1);

      click(item.querySelector('.field')!);
      fixture.detectChanges();
      expect(host.of('activate')).toEqual([]);
    });

    it('T-71: modifier classes arrange the item area as wrapping, a grid or a list', () => {
      const { fixture, host, root } = setupTree((host) => host.presentation.set('browser'));
      const list = area(root, 'Guides').querySelector<HTMLElement>('.mki-tree-items')!;

      expect(getComputedStyle(list).display).toBe('flex');
      expect(getComputedStyle(list).flexWrap).toBe('wrap');

      host.treeClass.set('mki-tree-items-grid');
      fixture.detectChanges();
      expect(getComputedStyle(list).display).toBe('grid');

      host.treeClass.set('mki-tree-items-list');
      fixture.detectChanges();
      expect(getComputedStyle(list).flexDirection).toBe('column');
      expect(root.querySelector('mki-tree')!.classList.contains('mki-tree-browser')).toBeTrue();
    });

    it('T-71: CSS variables tune the arrangement', () => {
      const { root } = setupTree((host) => {
        host.presentation.set('browser');
        host.treeClass.set('mki-tree-items-grid');
      });
      const tree = root.querySelector<HTMLElement>('mki-tree')!;
      const list = area(root, 'Guides').querySelector<HTMLElement>('.mki-tree-items')!;
      tree.style.width = '600px';

      tree.style.setProperty('--mki-tree-item-min-width', '250px');
      const wide = list.children[0].getBoundingClientRect().width;
      tree.style.setProperty('--mki-tree-item-min-width', '100px');
      const narrow = list.children[0].getBoundingClientRect().width;

      expect(wide).toBeGreaterThanOrEqual(250);
      expect(narrow).toBeLessThan(wide);

      tree.style.setProperty('--mki-tree-items-max-height', '40px');
      expect(getComputedStyle(list).maxHeight).toBe('40px');
    });

    it('T-72: the item area comes before the subfolders by default, or after them', () => {
      const { fixture, host, root } = setupTree((host) => host.presentation.set('browser'));
      expect(outline(root).slice(0, 4)).toEqual(['Docs', '[Readme]', 'Guides', '[Intro, Setup]']);

      host.itemsPlacement.set('last');
      fixture.detectChanges();

      expect(outline(root)).toEqual([
        'Docs',
        'Guides',
        'Advanced',
        '[Tuning]',
        '[Intro, Setup]',
        'Specs',
        '[Window, Tree]',
        '[Readme]',
        'Media',
        '[]',
      ]);
    });

    it('T-72: the placement is a setting of the tree config too', () => {
      const { root } = setupTree((host) => host.presentation.set('browser'), [
        provideMkiTreeConfig({ itemsPlacement: 'last' }),
      ]);

      expect(outline(root).slice(0, 2)).toEqual(['Docs', 'Guides']);
    });

    it('T-73: a folder without anything in it shows the default empty state', () => {
      const { root } = setupTree((host) => host.presentation.set('browser'));

      expect(text(area(root, 'Media').querySelector('.mki-tree-empty'))).toBe('This folder is empty.');
      expect(all(root, '.mki-tree-empty').length).toBe(1);
    });

    it('T-73: the empty-state template is shown for every folder without items', () => {
      const { root } = setup(SlotsHost, (host) => {
        host.slots.set({ empty: true });
        host.nodes.set([
          { id: 'a', name: 'Parent', folders: [{ id: 'b', name: 'Child', items: [{ id: 'i', name: 'I' }] }] },
          { id: 'c', name: 'Bare' },
        ]);
      });

      expect(all(root, '.own-empty').map(text)).toEqual(['Nothing in Parent yet', 'Nothing in Bare yet']);
    });
  });

  describe('paged loading', () => {
    const feed = (count: number, hasMore: boolean, loading = false): MkiTreeFolder[] => [
      { id: 'feed', name: 'Feed', items: items('Post', count), paging: { hasMore, loading } },
      { id: 'plain', name: 'Plain', items: items('Note', 2) },
    ];

    function setupFeed(count: number, configure?: (host: TreeHost) => void): Harness<TreeHost> {
      return setupTree((host) => {
        host.presentation.set('browser');
        host.treeClass.set('mki-tree-items-list');
        host.scrollerHeight.set('240px');
        host.nodes.set(feed(count, true));
        configure?.(host);
      });
    }

    it('T-80: a folder shows the paging state the application passes in, on its own', () => {
      const { fixture, host, root } = setupFeed(3, (host) => host.nodes.set(feed(3, true, true)));

      expect(text(area(root, 'Feed').querySelector('.mki-tree-loading'))).toBe('Loading…');
      expect(area(root, 'Feed').querySelector('.mki-tree-loading')!.getAttribute('role')).toBe('status');
      expect(area(root, 'Plain').querySelector('.mki-tree-loading, .mki-tree-sentinel')).toBeNull();

      host.nodes.set(feed(3, false));
      fixture.detectChanges();
      expect(area(root, 'Feed').querySelector('.mki-tree-loading, .mki-tree-sentinel')).toBeNull();
    });

    it('T-81: the end of the list coming into view asks for more', async () => {
      const { fixture, host, root } = setupFeed(40, (host) => host.loadMoreMargin.set(0));
      const scroller = root.querySelector<HTMLElement>('.scroller')!;
      await sleep(150);
      fixture.detectChanges();
      expect(host.of('loadMore')).withContext('the end is far below the visible range').toEqual([]);

      const sentinel = area(root, 'Feed').querySelector<HTMLElement>('.mki-tree-sentinel')!;
      scroller.scrollTop = offsetIn(scroller, sentinel) - scroller.clientHeight + 20;
      await waitFor(fixture, () => host.of('loadMore').length > 0);

      expect(host.of('loadMore').length).toBe(1);
      expect(host.of('loadMore')[0].node).toEqual(jasmine.objectContaining({ id: 'feed', kind: 'folder' }));
    });

    it('T-81: the margin asks before the end is reached', async () => {
      const { fixture, host, root } = setupFeed(40, (host) => host.loadMoreMargin.set(0));
      const scroller = root.querySelector<HTMLElement>('.scroller')!;
      const sentinel = area(root, 'Feed').querySelector<HTMLElement>('.mki-tree-sentinel')!;
      // The end is 120px below the visible range.
      scroller.scrollTop = offsetIn(scroller, sentinel) - scroller.clientHeight - 120;
      await sleep(150);
      fixture.detectChanges();
      expect(host.of('loadMore')).toEqual([]);

      host.loadMoreMargin.set(200);
      fixture.detectChanges();
      await waitFor(fixture, () => host.of('loadMore').length > 0);

      expect(host.of('loadMore').length).toBe(1);
    });

    it('T-81: the default margin is 200 pixels', async () => {
      const { fixture, host, root } = setupFeed(40);
      const scroller = root.querySelector<HTMLElement>('.scroller')!;
      const sentinel = area(root, 'Feed').querySelector<HTMLElement>('.mki-tree-sentinel')!;

      scroller.scrollTop = offsetIn(scroller, sentinel) - scroller.clientHeight - 260;
      await sleep(150);
      fixture.detectChanges();
      expect(host.of('loadMore')).toEqual([]);

      scroller.scrollTop = offsetIn(scroller, sentinel) - scroller.clientHeight - 150;
      await waitFor(fixture, () => host.of('loadMore').length > 0);
      expect(host.of('loadMore').length).toBe(1);
    });

    it('T-82: a list too short to scroll still asks for more', async () => {
      const { fixture, host, root } = setupFeed(1, (host) => host.scrollerHeight.set('600px'));
      const scroller = root.querySelector<HTMLElement>('.scroller')!;
      expect(scroller.scrollHeight).withContext('nothing to scroll').toBe(scroller.clientHeight);

      await waitFor(fixture, () => host.of('loadMore').length > 0);

      expect(host.of('loadMore').length).toBe(1);
    });

    it('T-82: it works when the page itself is what scrolls', async () => {
      const { fixture, host } = setupFeed(1, (host) => host.scrollerHeight.set(null));

      await waitFor(fixture, () => host.of('loadMore').length > 0);

      expect(host.of('loadMore').length).toBe(1);
    });

    it('T-83: one request at a time: nothing more is asked until loading has ended', async () => {
      const { fixture, host, root } = setupFeed(1, (host) => host.scrollerHeight.set('600px'));
      await waitFor(fixture, () => host.of('loadMore').length > 0);

      // The tree shows the request at once, before the application reacts.
      expect(area(root, 'Feed').querySelector('.mki-tree-loading')).not.toBeNull();
      expect(area(root, 'Feed').querySelector('.mki-tree-sentinel')).toBeNull();
      host.nodes.set(feed(1, true, true));
      fixture.detectChanges();
      await sleep(150);
      fixture.detectChanges();
      expect(host.of('loadMore').length).toBe(1);

      // The next page arrived and the end is still in view: the next request follows.
      host.nodes.set(feed(3, true));
      fixture.detectChanges();
      await waitFor(fixture, () => host.of('loadMore').length > 1);
      expect(host.of('loadMore').length).toBe(2);
    });

    it('T-84: the end notice appears after more than one page, not after a single one', async () => {
      const single = setupFeed(2, (host) => host.nodes.set(feed(2, false)));
      expect(single.root.querySelector('.mki-tree-end')).toBeNull();
      TestBed.resetTestingModule();

      const { fixture, host, root } = setupFeed(1, (host) => host.scrollerHeight.set('600px'));
      await waitFor(fixture, () => host.of('loadMore').length > 0);
      host.nodes.set(feed(1, true, true));
      fixture.detectChanges();
      expect(area(root, 'Feed').querySelector('.mki-tree-loading')).not.toBeNull();

      host.nodes.set(feed(4, false));
      fixture.detectChanges();

      expect(text(area(root, 'Feed').querySelector('.mki-tree-end'))).toBe('No more items.');
      expect(area(root, 'Feed').querySelector('.mki-tree-loading')).toBeNull();
      expect(text(root.querySelector('.mki-tree-live'))).toBe('No more items in Feed');
    });

    it('T-85: manual mode shows a control and never asks on its own', async () => {
      const { fixture, host, root } = setupFeed(1, (host) => {
        host.scrollerHeight.set('600px');
        host.loadMoreMode.set('manual');
      });
      await sleep(150);
      fixture.detectChanges();
      expect(host.of('loadMore')).toEqual([]);
      expect(root.querySelector('.mki-tree-sentinel')).toBeNull();

      const button = area(root, 'Feed').querySelector<HTMLElement>('.mki-tree-more-button')!;
      expect(text(button)).toBe('Load more');
      button.click();
      button.click();
      fixture.detectChanges();

      expect(host.of('loadMore').length).toBe(1);
      expect(area(root, 'Feed').querySelector('.mki-tree-more-button')).toBeNull();
      expect(area(root, 'Feed').querySelector('.mki-tree-loading')).not.toBeNull();
    });

    it('T-85: manual mode is a setting of the tree config too', () => {
      const { root } = setupTree(
        (host) => {
          host.presentation.set('browser');
          host.nodes.set(feed(1, true));
        },
        [provideMkiTreeConfig({ loadMoreMode: 'manual' })],
      );

      expect(root.querySelector('.mki-tree-more-button')).not.toBeNull();
    });

    it('T-85: a request that ended without new items is not repeated automatically', async () => {
      const { fixture, host, root } = setupFeed(1, (host) => host.scrollerHeight.set('600px'));
      await waitFor(fixture, () => host.of('loadMore').length > 0);
      host.nodes.set(feed(1, true, true));
      fixture.detectChanges();

      // The request failed: loading ended, nothing new.
      host.nodes.set(feed(1, true));
      fixture.detectChanges();
      await sleep(150);
      fixture.detectChanges();

      expect(host.of('loadMore').length).toBe(1);
      expect(area(root, 'Feed').querySelector('.mki-tree-more-button')).not.toBeNull();
    });

    it('T-80: the navigator pages a folder with a row at its end', async () => {
      const { fixture, host, root } = setupTree((host) => {
        host.nodes.set(feed(2, true));
        host.loadMoreMode.set('manual');
      });

      expect(outline(root)).toEqual(['Feed', 'Post 0', 'Post 1', 'Load more', 'Plain', 'Note 0', 'Note 1']);
      const more = root.querySelector<HTMLElement>('.mki-tree-node.mki-tree-more')!;
      expect(more.getAttribute('role')).toBe('treeitem');
      expect(more.getAttribute('aria-level')).toBe('2');

      more.focus();
      press(more, 'Enter');
      fixture.detectChanges();

      expect(host.of('loadMore').length).toBe(1);
      expect(root.querySelector('.mki-tree-node.mki-tree-loading')).not.toBeNull();
    });
  });

  describe('sticky headers', () => {
    const tall = (): MkiTreeFolder[] => [
      {
        id: 'a',
        name: 'Alpha',
        items: items('Alpha item', 3),
        folders: [
          {
            id: 'a1',
            name: 'Alpha one',
            items: items('One item', 30),
            folders: [{ id: 'a1x', name: 'Deep', items: items('Deep item', 30) }],
          },
          { id: 'a2', name: 'Alpha two', items: items('Two item', 30) },
        ],
      },
      { id: 'b', name: 'Beta', items: items('Beta item', 40) },
    ];

    async function setupSticky(depth: number | undefined): Promise<Harness<TreeHost> & { scroller: HTMLElement }> {
      const harness = setupTree((host) => {
        host.presentation.set('browser');
        host.treeClass.set('mki-tree-items-list');
        host.scrollerHeight.set('300px');
        host.nodes.set(tall());
        host.stickyDepth.set(depth);
      });
      await settle(harness.fixture);
      return { ...harness, scroller: harness.root.querySelector<HTMLElement>('.scroller')! };
    }

    const top = (element: Element): number => Math.round(element.getBoundingClientRect().top);
    const bottom = (element: Element): number => Math.round(element.getBoundingClientRect().bottom);

    async function scrollTo(harness: { fixture: ComponentFixture<unknown>; scroller: HTMLElement }, to: number): Promise<void> {
      harness.scroller.scrollTop = to;
      await settle(harness.fixture);
    }

    it('T-90: sticky headers are off by default', async () => {
      const harness = await setupSticky(undefined);
      await scrollTo(harness, 400);

      expect(harness.root.querySelector('[data-sticky]')).toBeNull();
      expect(bottom(nodeRow(harness.root, 'Alpha'))).toBeLessThan(top(harness.scroller));
    });

    it('T-90: the headers of the first levels stay in view, stacked level by level', async () => {
      const harness = await setupSticky(2);
      const { root, scroller } = harness;
      const alpha = nodeRow(root, 'Alpha');
      const one = nodeRow(root, 'Alpha one');
      expect(alpha.hasAttribute('data-sticky')).toBeTrue();
      expect(alpha.hasAttribute('data-stuck')).toBeFalse();

      await scrollTo(harness, offsetIn(harness.scroller, area(root, 'Alpha one')) + 200);

      expect(top(alpha)).toBe(top(scroller));
      expect(top(one)).toBe(bottom(alpha));
      expect(alpha.hasAttribute('data-stuck')).toBeTrue();
      expect(one.hasAttribute('data-stuck')).toBeTrue();
    });

    it('T-90: the next folder pushes a header out; a header does not stay beyond its folder', async () => {
      const harness = await setupSticky(2);
      const { root, scroller } = harness;
      const one = nodeRow(root, 'Alpha one');
      const two = nodeRow(root, 'Alpha two');
      const alpha = nodeRow(root, 'Alpha');

      // `Alpha two` is arriving below the stack: it pushes `Alpha one` up.
      await scrollTo(harness, offsetIn(harness.scroller, two) - alpha.offsetHeight - 10);
      expect(bottom(one)).toBeLessThanOrEqual(top(two));
      expect(top(one)).toBeLessThan(bottom(alpha));

      await scrollTo(harness, offsetIn(harness.scroller, area(root, 'Alpha two')) + 100);
      expect(top(two)).toBe(bottom(alpha));
      expect(bottom(one)).toBeLessThanOrEqual(top(two));

      // In `Beta`, nothing of `Alpha` is left.
      await scrollTo(harness, offsetIn(harness.scroller, area(root, 'Beta')) + 100);
      expect(top(nodeRow(root, 'Beta'))).toBe(top(scroller));
      expect(bottom(alpha)).toBeLessThanOrEqual(top(nodeRow(root, 'Beta')));
      expect(bottom(two)).toBeLessThanOrEqual(top(nodeRow(root, 'Beta')));
    });

    it('T-91: the offset comes from the real height of the headers above, and follows a change', async () => {
      const harness = await setupSticky(2);
      const { root } = harness;
      const alpha = nodeRow(root, 'Alpha');
      const one = nodeRow(root, 'Alpha one');
      await scrollTo(harness, offsetIn(harness.scroller, area(root, 'Alpha one')) + 200);
      const before = alpha.getBoundingClientRect().height;
      expect(one.style.top).toBe(`${before}px`);

      // The header above gets taller, as it would when its name wraps.
      alpha.style.height = `${before + 37}px`;
      await settle(harness.fixture, 4);

      expect(one.style.top).toBe(`${before + 37}px`);
      expect(top(one)).toBe(bottom(alpha));
    });

    it('T-91: the offsets are measured again when the container changes size', async () => {
      const harness = await setupSticky(2);
      const { root } = harness;
      const alpha = nodeRow(root, 'Alpha');
      const one = nodeRow(root, 'Alpha one');
      // A long name wraps once the container is narrow.
      alpha.querySelector<HTMLElement>('.mki-tree-label')!.style.whiteSpace = 'normal';
      harness.host.nodes.set([{ ...tall()[0], name: 'Alpha '.repeat(30).trim() }, tall()[1]]);
      harness.fixture.detectChanges();
      await settle(harness.fixture);
      const wide = alpha.getBoundingClientRect().height;

      harness.scroller.style.width = '160px';
      await settle(harness.fixture, 4);

      const narrow = alpha.getBoundingClientRect().height;
      expect(narrow).toBeGreaterThan(wide);
      await scrollTo(harness, offsetIn(harness.scroller, area(root, 'Alpha one')) + 200);
      expect(Math.round(parseFloat(one.style.top))).toBe(Math.round(narrow));
    });

    it('T-92: a header of a shallower level covers the headers of deeper levels', async () => {
      const harness = await setupSticky(2);
      const { root } = harness;

      const shallow = Number(getComputedStyle(nodeRow(root, 'Alpha')).zIndex);
      const deep = Number(getComputedStyle(nodeRow(root, 'Alpha one')).zIndex);

      expect(shallow).toBe(20);
      expect(deep).toBe(19);
      // The stacking level is a CSS variable.
      root.querySelector<HTMLElement>('mki-tree')!.style.setProperty('--mki-tree-sticky-z', '5');
      expect(Number(getComputedStyle(nodeRow(root, 'Alpha')).zIndex)).toBe(5);
    });

    it('T-93: headers beyond the configured levels scroll with the content', async () => {
      const harness = await setupSticky(2);
      const { root, scroller } = harness;
      const deep = nodeRow(root, 'Deep');
      expect(deep.hasAttribute('data-sticky')).toBeFalse();
      expect(deep.style.position).toBe('');

      await scrollTo(harness, offsetIn(harness.scroller, area(root, 'Deep')) + 200);

      expect(bottom(deep)).toBeLessThan(top(scroller));
      expect(top(nodeRow(root, 'Alpha one'))).toBe(bottom(nodeRow(root, 'Alpha')));
    });

    it('T-90: turning the setting off releases the headers', async () => {
      const harness = await setupSticky(1);
      const { root, host, fixture } = harness;
      const alpha = nodeRow(root, 'Alpha');
      expect(alpha.style.position).toBe('sticky');
      expect(nodeRow(root, 'Alpha one').style.position).toBe('');

      host.stickyDepth.set(0);
      fixture.detectChanges();

      expect(alpha.style.position).toBe('');
      expect(alpha.hasAttribute('data-sticky')).toBeFalse();
    });
  });

  describe('sorting', () => {
    const OPTIONS: MkiTreeSortOption[] = [
      { key: 'name', label: 'Name' },
      { key: 'date', label: 'Newest first' },
    ];
    const selects = (root: HTMLElement): HTMLSelectElement[] =>
      Array.from(root.querySelectorAll<HTMLSelectElement>('.mki-tree-sort'));

    it('T-100: the tree shows the data in the order it is given, whatever the sort value', () => {
      const { fixture, host, root } = setupTree((host) => {
        host.nodes.set([{ id: 'z', name: 'Zulu', items: [{ id: 'b', name: 'Bravo' }, { id: 'a', name: 'Alpha' }] }, { id: 'c', name: 'Charlie' }]);
        host.sortOptions.set(OPTIONS);
      });

      host.sortValue.set('name');
      fixture.detectChanges();

      expect(outline(root)).toEqual(['Zulu', 'Bravo', 'Alpha', 'Charlie']);
    });

    it('T-101: sort options show a control; choosing reports it and the application owns the value', () => {
      const { fixture, host, root } = setupTree((host) => host.sortOptions.set(OPTIONS));
      const select = selects(root)[0];
      expect(select.getAttribute('aria-label')).toBe('Sort');
      expect(Array.from(select.options).map((option) => option.text)).toEqual(['Default order', 'Name', 'Newest first']);

      select.value = 'date';
      select.dispatchEvent(new Event('change', { bubbles: true }));
      fixture.detectChanges();

      expect(host.of('sortChange').length).toBe(1);
      expect(host.of('sortChange')[0].key).toBe('date');
      expect(host.of('sortChange')[0].node.id).toBe('docs');
      expect(select.value).withContext('not shown until the application accepts it').toBe('');

      host.sortValue.set('date');
      fixture.detectChanges();
      expect(select.value).toBe('date');
      expect(nodeRow(root, 'Docs').getAttribute('aria-expanded')).withContext('using the control is not a click on the row').toBe('true');
    });

    it('T-101: the value can differ from folder to folder', () => {
      const { root } = setupTree((host) => {
        host.sortOptions.set(OPTIONS);
        host.sortScope.set('all');
        host.sortValue.set((folder) => (folder.id === 'specs' ? 'name' : null));
      });

      expect(nodeRow(root, 'Specs').querySelector<HTMLSelectElement>('.mki-tree-sort')!.value).toBe('name');
      expect(nodeRow(root, 'Guides').querySelector<HTMLSelectElement>('.mki-tree-sort')!.value).toBe('');
    });

    it('T-102: the control has a reset option, shown as the default text while nothing is chosen', () => {
      const { fixture, host, root } = setupTree((host) => {
        host.sortOptions.set(OPTIONS);
        host.sortValue.set('name');
      });
      const select = selects(root)[0];
      expect(select.value).toBe('name');

      select.value = '';
      select.dispatchEvent(new Event('change', { bubbles: true }));
      host.sortValue.set(null);
      fixture.detectChanges();

      expect(host.of('sortChange')[0].key).toBeNull();
      expect(select.selectedOptions[0].text).toBe('Default order');
    });

    it('T-103: the sort control depends on sort options only, not on actions', () => {
      const withActions = setupTree((host) => host.actions.set(ACTIONS));
      expect(selects(withActions.root)).toEqual([]);
      TestBed.resetTestingModule();

      const readonly = setupTree((host) => {
        host.sortOptions.set(OPTIONS);
        host.readonly.set(true);
      });
      expect(selects(readonly.root).length).toBe(2);
      expect(readonly.root.querySelector('.mki-tree-actions')).toBeNull();
    });

    it('T-104: by default only root folders show the control; the scope can be set', () => {
      const { fixture, host, root } = setupTree((host) => host.sortOptions.set(OPTIONS));
      const where = (): string[] =>
        selects(root).map((select) => text(select.closest('.mki-tree-node')!.querySelector('.mki-tree-label')));
      expect(where()).toEqual(['Docs', 'Media']);

      host.sortScope.set(2);
      fixture.detectChanges();
      expect(where()).toEqual(['Docs', 'Guides', 'Specs', 'Media']);

      host.sortScope.set('all');
      fixture.detectChanges();
      expect(where()).toEqual(['Docs', 'Guides', 'Advanced', 'Specs', 'Media']);

      host.sortScope.set((folder) => folder.id === 'advanced');
      fixture.detectChanges();
      expect(where()).toEqual(['Advanced']);
    });
  });

  describe('navigator presentation', () => {
    it('T-110: one row per node, each with its level for the indentation', () => {
      const { root } = setupTree();
      const tree = root.querySelector('mki-tree')!;

      expect(tree.classList.contains('mki-tree')).toBeTrue();
      expect(tree.classList.contains('mki-tree-nav')).toBeTrue();
      expect(all(root, '.mki-tree-node').map((row) => row.style.getPropertyValue('--mki-tree-level'))).toEqual(
        ['0', '1', '2', '3', '2', '2', '1', '2', '2', '1', '0'],
      );
      expect(nodeRow(root, 'Tuning').getAttribute('data-kind')).toBe('item');
      expect(nodeRow(root, 'Advanced').getAttribute('data-kind')).toBe('folder');
      expect(nodeRow(root, 'Advanced').getAttribute('data-level')).toBe('2');
    });

    it('T-110: the stylesheet indents a row by its level', () => {
      const { root } = setupTree();
      const tree = root.querySelector<HTMLElement>('mki-tree')!;
      tree.style.setProperty('--mki-tree-indent', '20px');
      tree.style.setProperty('--mki-tree-padding', '4px');

      const start = (name: string): number => parseFloat(getComputedStyle(nodeRow(root, name)).paddingLeft);
      expect(start('Docs')).toBe(4);
      expect(start('Guides')).toBe(24);
      expect(start('Tuning')).toBe(64);
    });

    it('T-110: folders and items have their own default icons, and a folder shows whether it is open', () => {
      const { fixture, root } = setupTree();
      const shape = (name: string): string =>
        nodeRow(root, name).querySelector('.mki-tree-icon path')!.getAttribute('d')!;
      const open = shape('Guides');

      expect(shape('Intro')).not.toBe(open);
      expect(nodeRow(root, 'Guides').querySelector('.mki-tree-icon')!.getAttribute('aria-hidden')).toBe('true');

      click(nodeRow(root, 'Guides'));
      fixture.detectChanges();
      expect(shape('Guides')).not.toBe(open);
    });

    it('T-110: a template replaces the icons', () => {
      const { fixture, root } = setup(SlotsHost, (host) => {
        host.slots.set({ icon: true });
        host.presentation.set('nav');
      });
      const icons = (): string[] => all(root, '.mki-tree-icon .own-icon').map(text);

      expect(icons().slice(0, 4)).toEqual(['folder:docs:true', 'folder:guides:true', 'folder:advanced:true', 'item:tuning:false']);
      expect(root.querySelector('.mki-tree-icon svg')).toBeNull();

      click(all(root, '.mki-tree-header')[1]);
      fixture.detectChanges();
      expect(icons()[1]).toBe('folder:guides:false');
    });

    it('T-110: the icon template also replaces the icon of the default item in an item area', () => {
      const { fixture, host, root } = setup(SlotsHost, (host) => host.slots.set({ icon: true }));
      const buttons = (): HTMLElement[] => all(area(root, 'Guides'), '.mki-tree-item-button');

      expect(buttons().map((button) => text(button.querySelector('.mki-tree-icon .own-icon')))).toEqual([
        'item:intro:false',
        'item:setup:false',
      ]);
      expect(buttons()[0].querySelector('svg')).toBeNull();
      expect(buttons()[0].querySelector('.mki-tree-icon')!.getAttribute('aria-hidden')).toBe('true');
      // The same template serves the folders of the same tree.
      expect(text(all(root, '.mki-tree-header .mki-tree-icon .own-icon')[0])).toBe('folder:docs:true');

      host.slots.set({});
      fixture.detectChanges();
      expect(buttons()[0].querySelector('.mki-tree-icon svg')).not.toBeNull();
      expect(root.querySelector('.own-icon')).toBeNull();
    });

    it('T-111: within a folder, subfolders come before items', () => {
      const { root } = setupTree((host) =>
        host.nodes.set([
          { id: 'm', name: 'Mixed', items: [{ id: 'i', name: 'Item' }], folders: [{ id: 's', name: 'Sub' }] },
        ]),
      );

      expect(outline(root)).toEqual(['Mixed', 'Sub', 'Item']);
    });

    it('T-112: names do not wrap; a name wider than its row is cut off by default', () => {
      const { root } = setupTree((host) =>
        host.nodes.set([{ id: 'long', name: 'A very long folder name that does not fit in a narrow tree at all' }]),
      );
      const tree = root.querySelector<HTMLElement>('mki-tree')!;
      tree.style.width = '160px';
      const row = all(root, '.mki-tree-node')[0];
      const label = row.querySelector<HTMLElement>('.mki-tree-label')!;

      expect(tree.getAttribute('data-overflow')).toBe('truncate');
      expect(getComputedStyle(label).whiteSpace).toBe('nowrap');
      expect(getComputedStyle(label).textOverflow).toBe('ellipsis');
      expect(label.scrollWidth).toBeGreaterThan(label.clientWidth);
      expect(row.getBoundingClientRect().width).toBe(160);
      expect(root.querySelector('.mki-tree-list')!.scrollWidth).toBe(160);
    });

    it('T-112: or the tree scrolls horizontally instead', () => {
      const { root } = setupTree((host) => {
        host.nodes.set([{ id: 'long', name: 'A very long folder name that does not fit in a narrow tree at all' }, { id: 's', name: 'Short' }]);
        host.overflow.set('scroll');
      });
      const tree = root.querySelector<HTMLElement>('mki-tree')!;
      tree.style.width = '160px';
      const list = root.querySelector<HTMLElement>('.mki-tree-list')!;
      const label = root.querySelector<HTMLElement>('.mki-tree-label')!;

      expect(tree.getAttribute('data-overflow')).toBe('scroll');
      expect(getComputedStyle(label).whiteSpace).toBe('nowrap');
      expect(label.scrollWidth).toBe(label.clientWidth);
      expect(list.scrollWidth).toBeGreaterThan(list.clientWidth);
      // Short rows are as wide as the list, so their background has no gap.
      expect(nodeRow(root, 'Short').getBoundingClientRect().width).toBeGreaterThanOrEqual(160);
    });

    it('T-112: the browser presentation has no overflow setting', () => {
      const { root } = setupTree((host) => host.presentation.set('browser'));

      expect(root.querySelector('mki-tree')!.hasAttribute('data-overflow')).toBeFalse();
    });

    it('T-113: indentation guide lines are a modifier class', () => {
      const { fixture, host, root } = setupTree();
      const line = (): string => getComputedStyle(nodeRow(root, 'Tuning'), '::before').content;
      expect(line()).toBe('none');

      host.treeClass.set('mki-tree-lines');
      fixture.detectChanges();

      expect(line()).not.toBe('none');
      const guide = getComputedStyle(nodeRow(root, 'Tuning'), '::before');
      // One line per level: the guide of a level-3 row is three indentations wide.
      expect(parseFloat(guide.width)).toBe(3 * 20);
      expect(parseFloat(getComputedStyle(nodeRow(root, 'Docs'), '::before').width)).toBe(0);
    });
  });

  describe('keyboard and accessibility', () => {
    const focused = (): string => text(document.activeElement?.querySelector('.mki-tree-label') ?? document.activeElement);
    const tabStops = (root: HTMLElement): string[] =>
      all(root, '.mki-tree-node[tabindex="0"]').map((row) => text(row.querySelector('.mki-tree-label')));

    it('has the roles and states of a tree', () => {
      const { root } = setupTree();
      const list = root.querySelector('.mki-tree-list')!;

      expect(list.getAttribute('role')).toBe('tree');
      expect(list.getAttribute('aria-label')).toBe('Files');
      const guides = nodeRow(root, 'Guides');
      expect(guides.getAttribute('role')).toBe('treeitem');
      expect(guides.getAttribute('aria-level')).toBe('2');
      expect(guides.getAttribute('aria-posinset')).toBe('1');
      expect(guides.getAttribute('aria-setsize')).toBe('3');
      expect(guides.getAttribute('aria-expanded')).toBe('true');
      expect(nodeRow(root, 'Readme').getAttribute('aria-posinset')).toBe('3');
      expect(nodeRow(root, 'Readme').hasAttribute('aria-expanded')).toBeFalse();
    });

    it('has one tab stop, which follows the focused node', () => {
      const { fixture, root } = setupTree();
      expect(tabStops(root)).toEqual(['Docs']);
      expect(all(root, '.mki-tree-node[tabindex="-1"]').length).toBe(10);

      nodeRow(root, 'Specs').focus();
      fixture.detectChanges();

      expect(tabStops(root)).toEqual(['Specs']);
    });

    it('T-20: keys that arrive before the tree is rendered again act on the current state', () => {
      const { fixture, root } = setupTree();
      const guides = nodeRow(root, 'Guides');
      guides.focus();

      // No change detection in between, as with coalesced or zoneless change detection.
      press(guides, 'ArrowLeft');
      press(guides, 'ArrowRight');
      press(guides, 'ArrowRight');
      fixture.detectChanges();

      expect(guides.getAttribute('aria-expanded')).toBe('true');
      expect(focused()).withContext('the second Right moves to the first child').toBe('Advanced');

      guides.focus();
      press(guides, 'ArrowLeft');
      press(guides, 'ArrowLeft');
      fixture.detectChanges();

      expect(guides.getAttribute('aria-expanded')).withContext('collapsed once, not toggled back').toBe('false');
      expect(focused()).withContext('the last Left goes to the parent').toBe('Docs');
    });

    it('moves with the arrow keys, Home and End', () => {
      const { fixture, root } = setupTree();
      nodeRow(root, 'Docs').focus();
      const key = (name: string): void => {
        const event = press(document.activeElement!, name);
        fixture.detectChanges();
        expect(event.defaultPrevented).withContext(name).toBeTrue();
      };

      key('ArrowDown');
      expect(focused()).toBe('Guides');
      key('ArrowDown');
      key('ArrowDown');
      expect(focused()).toBe('Tuning');
      key('ArrowUp');
      expect(focused()).toBe('Advanced');
      key('End');
      expect(focused()).toBe('Media');
      key('ArrowDown');
      expect(focused()).withContext('the last node stays').toBe('Media');
      key('Home');
      expect(focused()).toBe('Docs');
    });

    it('expands, collapses and moves between levels with the left and right arrows', () => {
      const { fixture, root } = setupTree((host) => host.initialExpansion.set(1));
      nodeRow(root, 'Guides').focus();
      const key = (name: string): void => {
        press(document.activeElement!, name);
        fixture.detectChanges();
      };

      key('ArrowRight');
      expect(nodeRow(root, 'Guides').getAttribute('aria-expanded')).toBe('true');
      expect(focused()).toBe('Guides');
      key('ArrowRight');
      expect(focused()).toBe('Advanced');
      key('ArrowLeft');
      expect(focused()).withContext('a collapsed folder moves to its parent').toBe('Guides');
      key('ArrowLeft');
      expect(nodeRow(root, 'Guides').getAttribute('aria-expanded')).toBe('false');
      key('ArrowLeft');
      expect(focused()).toBe('Docs');

      nodeRow(root, 'Readme').focus();
      key('ArrowLeft');
      expect(focused()).toBe('Docs');
    });

    it('finds a node by typing the start of its name', async () => {
      const { fixture, root } = setupTree();
      nodeRow(root, 'Docs').focus();

      press(document.activeElement!, 's');
      fixture.detectChanges();
      expect(focused()).toBe('Setup');
      press(document.activeElement!, 'p');
      fixture.detectChanges();
      expect(focused()).withContext('"sp"').toBe('Specs');

      await sleep(650);
      press(document.activeElement!, 's');
      fixture.detectChanges();
      expect(focused()).withContext('a new search starts after a pause, and wraps around').toBe('Setup');
    });

    it('selects with Space and activates with Enter', () => {
      const { fixture, host, root } = setupTree((host) => host.selectionMode.set('multiple'));
      nodeRow(root, 'Intro').focus();

      press(document.activeElement!, ' ');
      press(nodeRow(root, 'Setup'), ' ');
      press(nodeRow(root, 'Intro'), ' ');
      fixture.detectChanges();
      expect(host.of('selectedIdsChange')).toEqual([['intro'], ['intro', 'setup'], ['setup']]);
      expect(host.of('activate')).toEqual([]);

      press(nodeRow(root, 'Window'), 'Enter');
      fixture.detectChanges();
      expect(host.of('activate').length).toBe(1);
      expect(host.of('selectedIdsChange').at(-1)).toEqual(['window']);
    });

    it('opens the action menu with Shift+F10 or the menu key and works it with the keyboard', () => {
      const { fixture, host, root } = setupTree((host) => host.actions.set(ACTIONS));
      const row = nodeRow(root, 'Specs');
      row.focus();

      expect(press(row, 'F10').defaultPrevented).withContext('F10 alone is not ours').toBeFalse();
      press(row, 'F10', { shiftKey: true });
      fixture.detectChanges();

      const keys = (): (string | null)[] => menuItems().map((item) => item.getAttribute('data-key'));
      const current = (): string | null => document.activeElement!.getAttribute('data-key');
      expect(keys()).toEqual(['add', 'rename', 'archive', 'delete']);
      expect(current()).toBe('add');
      press(document.activeElement!, 'ArrowDown');
      expect(current()).toBe('rename');
      press(document.activeElement!, 'ArrowDown');
      expect(current()).withContext('a disabled entry is skipped').toBe('delete');
      press(document.activeElement!, 'ArrowDown');
      expect(current()).withContext('wraps around').toBe('add');
      press(document.activeElement!, 'End');
      expect(current()).toBe('delete');
      press(document.activeElement!, 'Home');
      expect(current()).toBe('add');

      press(document.activeElement!, 'Escape');
      fixture.detectChanges();
      expect(document.querySelector('.mki-tree-menu')).toBeNull();
      expect(document.activeElement).toBe(row);

      press(row, 'ContextMenu');
      fixture.detectChanges();
      press(document.activeElement!, 'Tab');
      fixture.detectChanges();
      expect(document.querySelector('.mki-tree-menu')).toBeNull();
      expect(host.of('action')).toEqual([]);
    });

    it('F2 starts the first available rename action', () => {
      const { fixture, host, root } = setupTree((host) => host.actions.set(ACTIONS));
      nodeRow(root, 'Guides').focus();

      press(nodeRow(root, 'Guides'), 'F2');
      expect(press(nodeRow(root, 'Intro'), 'F2').defaultPrevented).withContext('items are not renamed').toBeFalse();
      fixture.detectChanges();

      expect(host.events.map(([name]) => name)).toEqual(['action', 'renameRequest']);
      expect(host.of('action')[0].key).toBe('rename');
    });

    it('moves from a browser header into its item area with Tab, and back with Escape', () => {
      const { fixture, root } = setupTree((host) => {
        host.presentation.set('browser');
        host.itemsPlacement.set('last');
      });
      const guides = nodeRow(root, 'Guides');
      guides.focus();

      // The item area of `Guides` comes after the rows of `Advanced`.
      const tab = press(guides, 'Tab');
      fixture.detectChanges();
      expect(tab.defaultPrevented).toBeTrue();
      expect(text(document.activeElement)).toBe('Intro');

      const escape = press(document.activeElement!, 'Escape');
      fixture.detectChanges();
      expect(escape.defaultPrevented).toBeTrue();
      expect(document.activeElement).toBe(guides);

      // Without an item area Tab leaves the tree as usual, and so does Shift+Tab.
      expect(press(nodeRow(root, 'Guides'), 'Tab', { shiftKey: true }).defaultPrevented).toBeFalse();
    });

    it('arrow keys skip the item areas of the browser presentation', () => {
      const { fixture, root } = setupTree((host) => host.presentation.set('browser'));
      nodeRow(root, 'Docs').focus();

      press(document.activeElement!, 'ArrowDown');
      fixture.detectChanges();
      expect(focused()).toBe('Guides');
      press(document.activeElement!, 'End');
      fixture.detectChanges();
      expect(focused()).toBe('Media');
    });

    it('keeps a tab stop when the focused node disappears', () => {
      const { fixture, host, root } = setupTree();
      nodeRow(root, 'Tuning').focus();
      fixture.detectChanges();
      expect(tabStops(root)).toEqual(['Tuning']);

      host.tree().collapse('guides');
      fixture.detectChanges();
      expect(tabStops(root)).withContext('the nearest visible ancestor').toEqual(['Guides']);

      host.nodes.set([{ id: 'other', name: 'Other' }]);
      fixture.detectChanges();
      expect(tabStops(root)).toEqual(['Other']);
    });

    it('announces loading, failures and the end of a list', () => {
      const { fixture, host, root } = setupTree((host) => host.nodes.set([{ id: 'remote', name: 'Remote', lazy: true }]));
      const live = root.querySelector<HTMLElement>('.mki-tree-live')!;
      expect(live.getAttribute('aria-live')).toBe('polite');
      expect(text(live)).toBe('');

      click(nodeRow(root, 'Remote'));
      fixture.detectChanges();
      expect(text(live)).toBe('Loading Remote');

      (host.of('loadChildren')[0] as MkiTreeLoadChildrenEvent).fail();
      fixture.detectChanges();
      expect(text(live)).toBe('Could not load Remote');
      // Hidden from view, not from assistive technologies.
      expect(live.getBoundingClientRect().width).toBeLessThanOrEqual(1);
      expect(getComputedStyle(live).display).not.toBe('none');
    });

    it('retries a failed load from the keyboard', () => {
      const { fixture, host, root } = setupTree((host) => host.nodes.set([{ id: 'remote', name: 'Remote', lazy: true }]));
      nodeRow(root, 'Remote').focus();
      press(document.activeElement!, 'ArrowRight');
      fixture.detectChanges();
      (host.of('loadChildren')[0] as MkiTreeLoadChildrenEvent).fail();
      fixture.detectChanges();

      press(document.activeElement!, 'ArrowDown');
      fixture.detectChanges();
      expect(document.activeElement!.classList.contains('mki-tree-error')).toBeTrue();
      press(document.activeElement!, 'Enter');
      fixture.detectChanges();

      expect(host.of('loadChildren').length).toBe(2);
    });

    it('with virtual scrolling the list is the tab stop, and arrows reach rows that are not rendered', async () => {
      const { fixture, root } = setupTree((host) => {
        host.nodes.set([{ id: 'big', name: 'Big', items: items('Row', 500) }, { id: 'last', name: 'Last' }]);
        host.virtualScroll.set(true);
        host.treeHeight.set('200px');
      });
      await settle(fixture);
      const viewport = root.querySelector<HTMLElement>('.mki-tree-list')!;
      expect(viewport.getAttribute('tabindex')).toBe('0');
      expect(tabStops(root)).toEqual([]);

      viewport.focus();
      fixture.detectChanges();
      expect(focused()).toBe('Big');
      expect(viewport.getAttribute('tabindex')).toBe('-1');
      expect(tabStops(root)).toEqual(['Big']);

      press(document.activeElement!, 'End');
      await settle(fixture, 5);

      expect(focused()).toBe('Last');
      expect(viewport.scrollTop).toBeGreaterThan(400 * 32);
    });
  });

  describe('operations on data the tree has not rendered yet', () => {
    /** The sample plus a folder that has subfolders of its own. */
    const withInbox = (): MkiTreeFolder[] => [
      ...sample(),
      {
        id: 'inbox',
        name: 'Inbox',
        folders: [
          { id: 'today', name: 'Today', folders: [{ id: 'urgent', name: 'Urgent' }] },
          { id: 'later', name: 'Later' },
        ],
      },
    ];

    /** A tree created in code, all collapsed, with its events recorded. */
    function createTree() {
      TestBed.configureTestingModule({});
      const fixture = TestBed.createComponent(MkiTree);
      const tree = fixture.componentInstance;
      const events: [string, any][] = [];
      const record = (name: string) => (event: unknown) => events.push([name, event]);
      tree.expandedIdsChange.subscribe(record('expandedIdsChange'));
      tree.createRequest.subscribe(record('createRequest'));
      tree.renameRequest.subscribe(record('renameRequest'));
      tree.folderCreate.subscribe(record('folderCreate'));
      tree.folderRename.subscribe(record('folderRename'));
      fixture.componentRef.setInput('nodes', sample());
      fixture.componentRef.setInput('initialExpansion', 'none');
      fixture.detectChanges();
      return {
        fixture,
        tree,
        root: fixture.nativeElement as HTMLElement,
        of: (name: string): any[] => events.filter(([type]) => type === name).map(([, event]) => event),
      };
    }

    it('T-08: expandTo() works on data set a moment ago with setInput()', () => {
      const { fixture, tree, root, of } = createTree();
      expect(outline(root)).toEqual(['Docs', 'Media']);

      fixture.componentRef.setInput('nodes', withInbox());
      tree.expandTo('urgent');

      // No change detection has run: the tree took the new data when the method was called.
      expect(of('expandedIdsChange').length).toBe(1);
      expect(of('expandedIdsChange')[0]).toEqual(jasmine.arrayWithExactContents(['inbox', 'today']));
      fixture.detectChanges();
      expect(outline(root)).toEqual(['Docs', 'Media', 'Inbox', 'Today', 'Urgent', 'Later']);
    });

    it('T-08: expand() and expandAll() work on data set a moment ago', () => {
      const { fixture, tree, root, of } = createTree();

      fixture.componentRef.setInput('nodes', withInbox());
      tree.expand('inbox');
      expect(of('expandedIdsChange').at(-1)).toEqual(['inbox']);
      fixture.detectChanges();
      expect(outline(root)).toEqual(['Docs', 'Media', 'Inbox', 'Today', 'Later']);

      fixture.componentRef.setInput('nodes', [{ id: 'solo', name: 'Solo', folders: [{ id: 'part', name: 'Part' }] }]);
      tree.expandAll();
      expect(of('expandedIdsChange').at(-1)).toEqual(jasmine.arrayWithExactContents(['solo', 'part']));
      fixture.detectChanges();
      expect(outline(root)).toEqual(['Solo', 'Part']);
    });

    it('T-08: collapse() and collapseAll() work on the expansion set a moment ago', () => {
      const { fixture, tree, of } = createTree();
      // Nothing is expanded, so collapsing changes nothing.
      tree.collapse('docs');
      tree.collapseAll();
      expect(of('expandedIdsChange')).toEqual([]);

      fixture.componentRef.setInput('expandedIds', ['docs', 'specs']);
      tree.collapseAll();
      expect(of('expandedIdsChange')).toEqual([[]]);

      // The application expands other folders instead: one of them is collapsed again.
      fixture.componentRef.setInput('expandedIds', ['docs', 'guides']);
      tree.collapse('guides');
      expect(of('expandedIdsChange')).toEqual([[], ['docs']]);
    });

    it('T-08: requestCreate() and requestRename() find folders set a moment ago', () => {
      const { fixture, tree, of } = createTree();
      tree.requestCreate('inbox');
      tree.requestRename('today');
      expect(of('createRequest').length + of('renameRequest').length).toBe(0);

      fixture.componentRef.setInput('nodes', withInbox());
      tree.requestCreate('inbox');
      expect(of('createRequest').map((event) => event.parent.id)).toEqual(['inbox']);

      fixture.componentRef.setInput('nodes', [{ id: 'box', name: 'Box', folders: [{ id: 'one', name: 'One' }] }]);
      tree.requestRename('one');
      expect(of('renameRequest').map((event) => event.node.id)).toEqual(['one']);
    });

    it('T-08: requestRename() opens the field in place on a folder set a moment ago', () => {
      const { fixture, tree, root } = createTree();
      fixture.componentRef.setInput('inlineRename', true);

      fixture.componentRef.setInput('nodes', withInbox());
      tree.requestRename('urgent');
      fixture.detectChanges();

      // The ancestors were expanded for it, and its row shows the field instead of the name.
      expect(outline(root)).toEqual(['Docs', 'Media', 'Inbox', 'Today', '', 'Later']);
      const field = all(root, '.mki-tree-node')[4].querySelector<HTMLInputElement>('input');
      expect(field?.value).toBe('Urgent');
    });

    it('T-08: checkName(), submitCreate() and submitRename() each compare with siblings set a moment ago', () => {
      const { fixture, tree, of } = createTree();
      expect(tree.checkName('create', 'inbox', 'Today').status).toBe('invalid');

      // `Today` exists among the new siblings: creating numbers the name, renaming refuses it.
      fixture.componentRef.setInput('nodes', withInbox());
      expect(tree.checkName('create', 'inbox', 'Today')).toEqual({ status: 'ok', name: 'Today (2)' });
      fixture.componentRef.setInput('nodes', withInbox());
      expect(tree.checkName('rename', 'later', 'Today').status).toBe('invalid');

      // Below, each call is the first one after new data.
      fixture.componentRef.setInput('nodes', [{ id: 'box', name: 'Box', folders: [{ id: 'one', name: 'One' }] }]);
      expect(tree.submitCreate('box', 'One')).toEqual({ status: 'ok', name: 'One (2)' });

      fixture.componentRef.setInput('nodes', [
        {
          id: 'crate',
          name: 'Crate',
          folders: [
            { id: 'first', name: 'First' },
            { id: 'second', name: 'Second' },
          ],
        },
      ]);
      expect(tree.submitRename('first', 'Third')).toEqual({ status: 'ok', name: 'Third' });
      expect(tree.submitRename('first', 'Second').status).toBe('invalid');

      expect(of('folderCreate').map((event) => [event.parent.id, event.name])).toEqual([['box', 'One (2)']]);
      expect(of('folderRename').map((event) => [event.node.id, event.name])).toEqual([['first', 'Third']]);
    });

    it('T-08: a method works with settings set a moment ago as well', () => {
      const { fixture, tree, of } = createTree();

      // The application takes over the expansion and expands one more folder in the same step.
      fixture.componentRef.setInput('expandedIds', ['docs']);
      tree.expand('media');

      expect(of('expandedIdsChange')).toEqual([['docs', 'media']]);
    });

    it('T-08: a method called before the first rendering works on the data given so far', () => {
      TestBed.configureTestingModule({});
      const fixture = TestBed.createComponent(MkiTree);
      const tree = fixture.componentInstance;
      fixture.componentRef.setInput('nodes', sample());
      fixture.componentRef.setInput('initialExpansion', 'none');

      tree.expandTo('tuning');
      expect(tree.checkName('rename', 'specs', 'Guides').status).toBe('invalid');
      fixture.detectChanges();

      expect(outline(fixture.nativeElement)).toEqual(['Docs', 'Guides', 'Advanced', 'Tuning', 'Intro', 'Setup', 'Specs', 'Readme', 'Media']);
    });

    it('T-08: a method called from an effect does not make the effect depend on the inputs of the tree', () => {
      const { fixture, host, root } = setup(EffectHost);
      // The effect ran before the template handed the data to the tree: nothing to expand yet.
      expect(host.runs).toBe(1);
      expect(outline(root)).toEqual(['Docs', 'Media']);

      // Inputs the tree reads while it takes in its data and settings.
      host.selectionMode.set('single');
      host.nodes.set([...sample(), { id: 'extra', name: 'Extra' }]);
      fixture.detectChanges();
      fixture.detectChanges();
      expect(outline(root)).toEqual(['Docs', 'Media', 'Extra']);
      expect(host.runs).withContext('the inputs of the tree are not dependencies of the effect').toBe(1);

      // What the effect reads itself still runs it again.
      host.target.set('window');
      fixture.detectChanges();
      expect(host.runs).toBe(2);
      expect(outline(root)).toContain('Window');
    });
  });

  describe('without the stylesheet', () => {
    let restore: () => void;
    beforeEach(() => (restore = withoutStylesheet()));
    afterEach(() => restore());

    it('T-12: the tree is a block, rows are listed and expanding works', () => {
      const { fixture, root } = setupTree();
      const tree = root.querySelector<HTMLElement>('mki-tree')!;

      expect(getComputedStyle(tree).display).toBe('block');
      expect(getComputedStyle(nodeRow(root, 'Intro')).animationName).withContext('no appearance is embedded').toBe('none');
      expect(outline(root).length).toBe(11);

      click(nodeRow(root, 'Guides'));
      fixture.detectChanges();
      expect(outline(root)).not.toContain('Intro');
    });

    it('T-90, T-91: headers still stick and stack, because the behavior layer positions them', async () => {
      const { fixture, root } = setupTree((host) => {
        host.presentation.set('browser');
        host.scrollerHeight.set('300px');
        host.stickyDepth.set(2);
        host.nodes.set([
          {
            id: 'a',
            name: 'Alpha',
            folders: [{ id: 'a1', name: 'Alpha one', items: items('One item', 60) }],
          },
        ]);
      });
      await settle(fixture);
      const scroller = root.querySelector<HTMLElement>('.scroller')!;

      scroller.scrollTop = 600;
      await settle(fixture);

      const alpha = nodeRow(root, 'Alpha').getBoundingClientRect();
      const one = nodeRow(root, 'Alpha one').getBoundingClientRect();
      expect(Math.round(alpha.top)).toBe(Math.round(scroller.getBoundingClientRect().top));
      expect(Math.round(one.top)).toBe(Math.round(alpha.bottom));
    });

    it('T-81: paging still asks for more', async () => {
      const { fixture, host } = setupTree((host) => {
        host.presentation.set('browser');
        host.scrollerHeight.set('300px');
        host.nodes.set([{ id: 'feed', name: 'Feed', items: items('Post', 2), paging: { hasMore: true } }]);
      });

      await waitFor(fixture, () => host.of('loadMore').length > 0);

      expect(host.of('loadMore').length).toBe(1);
    });

    it('T-12: virtual scrolling still renders only the rows in view', async () => {
      const { fixture, root } = setupTree((host) => {
        host.nodes.set([{ id: 'big', name: 'Big', items: items('Row', 2000) }]);
        host.virtualScroll.set(true);
        host.treeHeight.set('320px');
      });
      await settle(fixture);

      const rendered = all(root, '.mki-tree-node');
      expect(rendered.length).toBeGreaterThan(9);
      expect(rendered.length).toBeLessThan(40);
      expect(rendered[1].getBoundingClientRect().top - rendered[0].getBoundingClientRect().top).toBe(32);
    });

    it('the announcements stay out of view', () => {
      const { root } = setupTree();
      const live = root.querySelector<HTMLElement>('.mki-tree-live')!.getBoundingClientRect();

      expect(live.width).toBeLessThanOrEqual(1);
      expect(live.height).toBeLessThanOrEqual(1);
    });
  });

  describe('without zone.js', () => {
    it('T-21, T-30: updates on its own when its state changes', async () => {
      const { fixture, host, root } = setupTree(
        (host) => host.nodes.set([...sample(), { id: 'remote', name: 'Remote', lazy: true }]),
        [provideExperimentalZonelessChangeDetection()],
      );
      await fixture.whenStable();

      click(nodeRow(root, 'Guides'));
      await fixture.whenStable();
      expect(outline(root)).not.toContain('Intro');

      host.tree().expandAll();
      await fixture.whenStable();
      expect(outline(root)).toContain('Intro');

      click(nodeRow(root, 'Remote'));
      await fixture.whenStable();
      expect(host.of('loadChildren').length).toBe(1);
      expect(root.querySelector('.mki-tree-loading')).not.toBeNull();

      (host.of('loadChildren')[0] as MkiTreeLoadChildrenEvent).fail();
      await fixture.whenStable();
      expect(root.querySelector('.mki-tree-error')).not.toBeNull();
    });

    it('zoneless: T-21, T-25, T-41: follows signal inputs the application changes, without manual change detection', async () => {
      const { fixture, host, root } = setupTree(undefined, [provideExperimentalZonelessChangeDetection()]);
      await fixture.whenStable();
      click(nodeRow(root, 'Guides'));
      await fixture.whenStable();
      expect(outline(root)).toEqual(['Docs', 'Guides', 'Specs', 'Window', 'Tree', 'Readme', 'Media']);

      // New data: nodes that still exist keep their expansion state.
      host.nodes.set([...sample(), { id: 'inbox', name: 'Inbox', items: [{ id: 'mail', name: 'Mail' }] }]);
      await fixture.whenStable();
      expect(outline(root)).toEqual(['Docs', 'Guides', 'Specs', 'Window', 'Tree', 'Readme', 'Media', 'Inbox', 'Mail']);

      // The application takes over the expansion and the selection.
      host.expanded.set(['inbox']);
      await fixture.whenStable();
      expect(outline(root)).toEqual(['Docs', 'Media', 'Inbox', 'Mail']);
      host.selectionMode.set('single');
      host.selected.set(['mail']);
      await fixture.whenStable();
      expect(nodeRow(root, 'Mail').getAttribute('aria-selected')).toBe('true');
      expect(nodeRow(root, 'Inbox').getAttribute('aria-selected')).toBe('false');

      // Another presentation, with settings of its own.
      host.presentation.set('browser');
      host.itemsPlacement.set('last');
      await fixture.whenStable();
      expect(root.querySelector('mki-tree')!.classList.contains('mki-tree-browser')).toBeTrue();
      expect(text(area(root, 'Inbox'))).toContain('Mail');

      host.nodes.set([]);
      await fixture.whenStable();
      expect(outline(root)).toEqual([]);
    });

    it('zoneless: T-08, T-25: a tree created in code follows setInput(), rows reused by virtual scrolling included', async () => {
      TestBed.configureTestingModule({ providers: [provideExperimentalZonelessChangeDetection()] });
      const fixture = TestBed.createComponent(MkiTree);
      const root = fixture.nativeElement as HTMLElement;
      root.style.height = '160px';
      fixture.componentRef.setInput('nodes', [{ id: 'big', name: 'Big', items: items('Row', 300) }]);
      fixture.componentRef.setInput('virtualScroll', true);
      await fixture.whenStable();
      await sleep(50);
      await fixture.whenStable();
      expect(outline(root).slice(0, 2)).toEqual(['Big', 'Row 0']);
      const rendered = all(root, '.mki-tree-node').length;
      expect(rendered).toBeLessThan(30);

      // Other data of the same length: every rendered row gets another node.
      fixture.componentRef.setInput('nodes', [{ id: 'other', name: 'Other', items: items('Entry', 300) }]);
      fixture.componentInstance.expandTo('Entry-5');
      await fixture.whenStable();
      expect(outline(root).slice(0, 3)).toEqual(['Other', 'Entry 0', 'Entry 1']);
      expect(all(root, '.mki-tree-node').length).toBe(rendered);

      nodeRow(root, 'Entry 0').focus();
      await fixture.whenStable();
      press(document.activeElement!, 'ArrowDown');
      await fixture.whenStable();
      expect(document.activeElement).toBe(nodeRow(root, 'Entry 1'));
    });
  });
});
