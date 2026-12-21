import { buildTreeIndex } from './tree-index';
import { TreeRow, TreeStore, TreeViewOptions } from './tree-store';
import { MkiTreeFlatNode, MkiTreeFolder, MkiTreeItem, MkiTreeNodes } from './types';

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

function createStore(data: MkiTreeNodes = sample(), options: Partial<TreeViewOptions> = {}): TreeStore {
  const store = new TreeStore();
  store.configure(options);
  store.setData(data);
  return store;
}

const keys = (rows: readonly TreeRow[]): string[] => rows.map((row) => row.key);
const row = (store: TreeStore, key: string): TreeRow => {
  const found = store.rows.find((candidate) => candidate.key === key);
  if (!found) {
    throw new Error(`No row ${key} in ${keys(store.rows).join(' ')}`);
  }
  return found;
};

describe('TreeStore (no rendering)', () => {
  describe('data model', () => {
    it('T-01: a folder has an identifier and a name, and may have subfolders, items, paging and a lazy flag', () => {
      const index = buildTreeIndex([
        { id: 'plain', name: 'Plain' },
        {
          id: 'full',
          name: 'Full',
          folders: [{ id: 'sub', name: 'Sub' }],
          items: [{ id: 'item', name: 'Item' }],
          paging: { hasMore: true, loading: false },
        },
        { id: 'later', name: 'Later', lazy: true },
      ]);

      const plain = index.byId.get('plain')!;
      expect(plain.node).toEqual(jasmine.objectContaining({ id: 'plain', name: 'Plain', kind: 'folder' }));
      expect([plain.folders.length, plain.items.length, plain.lazy, plain.paging]).toEqual([0, 0, false, null]);

      const full = index.byId.get('full')!;
      expect(full.folders.map((entry) => entry.node.id)).toEqual(['sub']);
      expect(full.items.map((entry) => entry.node.id)).toEqual(['item']);
      expect(full.paging).toEqual({ hasMore: true, loading: false });
      expect(index.byId.get('later')!.lazy).toBeTrue();
    });

    it('T-02: an item keeps the fields the application defined, reachable through its data', () => {
      const data = sample();
      const store = createStore(data);
      const intro = store.get('intro')!;

      expect(intro).toEqual(jasmine.objectContaining({ id: 'intro', name: 'Intro', kind: 'item' }));
      expect((intro.data as Doc).size).toBe(3);
      expect(intro.data).toBe(data[0].folders![0]!.items![0]);
    });

    it('T-03: nodes are found and tracked by identifier, and paths are made of identifiers', () => {
      const store = createStore([
        {
          id: 1,
          name: 'Same',
          folders: [{ id: '1', name: 'Same', items: [{ id: 'leaf', name: 'Same' }] }],
        },
      ]);

      // The number 1 and the text '1' are different identifiers, and equal names do not matter.
      expect(store.get(1)!.level).toBe(0);
      expect(store.get('1')!.level).toBe(1);
      expect(store.get('leaf')!.path).toEqual([1, '1']);
      expect(store.get('leaf')!.parentId).toBe('1');
    });

    it('T-03: a repeated identifier keeps the first node and reports the repetition', () => {
      const index = buildTreeIndex([
        { id: 'a', name: 'First', folders: [{ id: 'b', name: 'Child' }] },
        { id: 'a', name: 'Second', folders: [{ id: 'c', name: 'Lost with its parent' }] },
      ]);

      expect(index.byId.get('a')!.node.name).toBe('First');
      expect(index.byId.has('c')).toBeFalse();
      expect(index.duplicates).toEqual(['a']);
    });

    it('T-04: nested input and flat input with parent identifiers give the same tree', () => {
      const flat: MkiTreeFlatNode[] = [
        { id: 'docs', name: 'Docs', parentId: null },
        { id: 'media', name: 'Media', parentId: null },
        { id: 'guides', name: 'Guides', parentId: 'docs' },
        { id: 'specs', name: 'Specs', parentId: 'docs' },
        { id: 'readme', name: 'Readme', parentId: 'docs', kind: 'item' },
        { id: 'advanced', name: 'Advanced', parentId: 'guides' },
        { id: 'intro', name: 'Intro', parentId: 'guides', kind: 'item' },
        { id: 'setup', name: 'Setup', parentId: 'guides', kind: 'item' },
        { id: 'tuning', name: 'Tuning', parentId: 'advanced', kind: 'item' },
        { id: 'window', name: 'Window', parentId: 'specs', kind: 'item' },
        { id: 'tree', name: 'Tree', parentId: 'specs', kind: 'item' },
      ];

      const nested = createStore(sample());
      const fromFlat = createStore(flat);

      expect(keys(fromFlat.rows)).toEqual(keys(nested.rows));
      expect(fromFlat.get('tuning')!.path).toEqual(['docs', 'guides', 'advanced']);
      expect(fromFlat.get('tuning')!.level).toBe(3);
    });

    it('T-04: flat nodes without a reachable parent folder are left out', () => {
      const index = buildTreeIndex([
        { id: 'root', name: 'Root', parentId: null },
        { id: 'orphan', name: 'Orphan', parentId: 'missing' },
        { id: 'loose', name: 'Loose item', parentId: null, kind: 'item' },
      ]);

      expect([...index.byId.keys()]).toEqual(['root']);
      expect(index.ignored).toBe(2);
    });

    it('T-05: empty values and entries without an identifier are ignored without an error', () => {
      const data = [
        null,
        undefined,
        { id: 'a', name: 'A', folders: [null, { id: 'b', name: 'B' }, undefined], items: [null, { id: 'i', name: 'I' }] },
        { name: 'No identifier' },
        'text',
      ] as unknown as MkiTreeNodes;

      const store = createStore(data);

      expect(keys(store.rows)).toEqual(['f:a', 'f:b', 'i:i']);
      expect(store.index.ignored).toBe(7);
      expect(() => createStore(null as unknown as MkiTreeNodes).rows).not.toThrow();
    });

    it('T-06: an empty folder is part of the visible list like any other', () => {
      const store = createStore();

      expect(keys(store.rows)).toContain('f:media');
      expect(row(store, 'f:media')).toEqual(
        jasmine.objectContaining({ kind: 'folder', level: 0, expandable: false, posInSet: 2, setSize: 2 }),
      );
    });

    it('T-07: the input is never changed', () => {
      const data = sample();
      const before = JSON.stringify(data);
      const frozen = (value: unknown): void => {
        if (value && typeof value === 'object') {
          Object.values(value).forEach(frozen);
          Object.freeze(value);
        }
      };
      frozen(data);

      const store = createStore(data, { selectionMode: 'multiple' });
      store.collapse('docs');
      store.expandAll();
      store.select('intro');
      void store.rows;

      expect(JSON.stringify(data)).toBe(before);
      expect(Object.isFrozen(store.get('docs')!)).toBeTrue();
    });
  });

  describe('core', () => {
    it('T-10: the node index, the expanded set, the selected set and the visible list live in the core', () => {
      const store = createStore(sample(), { selectionMode: 'single' });

      expect(store.index.byId.size).toBe(11);
      expect(store.expandedIds).toEqual(['docs', 'media', 'guides', 'specs', 'advanced']);
      expect(store.select('setup')).toEqual(['setup']);
      expect(store.selectedIds).toEqual(['setup']);
      expect(keys(store.rows)).toEqual([
        'f:docs',
        'f:guides',
        'f:advanced',
        'i:tuning',
        'i:intro',
        'i:setup',
        'f:specs',
        'i:window',
        'i:tree',
        'i:readme',
        'f:media',
      ]);
    });

    it('T-11: every entry carries its level, expandability, expansion, position and sibling count', () => {
      const store = createStore();
      store.collapse('specs');

      expect(row(store, 'f:guides')).toEqual(
        jasmine.objectContaining({ level: 1, expandable: true, expanded: true, posInSet: 1, setSize: 3, span: 5 }),
      );
      expect(row(store, 'f:specs')).toEqual(
        jasmine.objectContaining({ level: 1, expandable: true, expanded: false, posInSet: 2, setSize: 3, span: 1 }),
      );
      // Items come after the subfolders of the same folder and count as siblings.
      expect(row(store, 'i:readme')).toEqual(
        jasmine.objectContaining({ kind: 'item', level: 1, expandable: false, posInSet: 3, setSize: 3 }),
      );
      expect(row(store, 'i:tuning')).toEqual(jasmine.objectContaining({ level: 3, posInSet: 1, setSize: 1 }));
    });

    it('T-12: the visible list is one flat sequence, and unchanged entries keep their identity', () => {
      const store = createStore();
      const before = store.rows;

      store.collapse('specs');
      const after = store.rows;

      expect(Array.isArray(after)).toBeTrue();
      expect(Object.isFrozen(after)).toBeTrue();
      expect(after.every((entry) => Object.isFrozen(entry))).toBeTrue();
      // Only the collapsed folder and its ancestor (whose span shrank) are new objects.
      const changed = after.filter((entry) => !before.includes(entry)).map((entry) => entry.key);
      expect(changed).toEqual(['f:docs', 'f:specs']);
    });

    it('T-13: depth has no limit: a chain of 5000 nested folders is indexed and listed', () => {
      let chain: MkiTreeFolder = { id: 4999, name: 'Folder 4999', items: [{ id: 'leaf', name: 'Leaf' }] };
      for (let id = 4998; id >= 0; id--) {
        chain = { id, name: `Folder ${id}`, folders: [chain] };
      }

      const store = createStore([chain]);

      expect(store.rows.length).toBe(5001);
      expect(store.rows[5000]).toEqual(jasmine.objectContaining({ key: 'i:leaf', level: 5000 }));
      expect(store.get('leaf')!.path.length).toBe(5000);
      expect(store.get('leaf')!.path[4999]).toBe(4999);
    });
  });

  describe('expanding and collapsing', () => {
    it('T-20: every folder expands and collapses on its own', () => {
      const store = createStore();

      store.collapse('guides');

      expect(store.isExpanded('guides')).toBeFalse();
      expect(store.isExpanded('specs')).toBeTrue();
      expect(keys(store.rows)).toEqual(['f:docs', 'f:guides', 'f:specs', 'i:window', 'i:tree', 'i:readme', 'f:media']);

      store.toggle('guides');
      expect(store.isExpanded('guides')).toBeTrue();
    });

    it('T-21: uncontrolled, the store applies a change and returns the new list', () => {
      const store = createStore();

      expect(store.collapse('guides')).toEqual(['docs', 'media', 'specs', 'advanced']);
      expect(store.isExpanded('guides')).toBeFalse();
      expect(store.collapse('guides')).withContext('nothing to change').toBeNull();
    });

    it('T-21: controlled, the store only reports the requested list and shows what it is given', () => {
      const store = createStore();
      store.setControlledExpansion(['docs']);
      expect(keys(store.rows)).toEqual(['f:docs', 'f:guides', 'f:specs', 'i:readme', 'f:media']);

      const requested = store.expand('guides');

      expect(requested).toEqual(['docs', 'guides']);
      expect(store.isExpanded('guides')).withContext('not applied until passed back in').toBeFalse();

      store.setControlledExpansion(requested!);
      expect(store.isExpanded('guides')).toBeTrue();
    });

    it('T-22: the initial state is all expanded, all collapsed, a number of levels, or a list', () => {
      const all = createStore();
      expect(all.expandedIds).toEqual(['docs', 'media', 'guides', 'specs', 'advanced']);

      const none = new TreeStore();
      none.setInitialExpansion('none');
      none.setData(sample());
      expect(none.expandedIds).toEqual([]);
      expect(keys(none.rows)).toEqual(['f:docs', 'f:media']);

      const levels = new TreeStore();
      levels.setInitialExpansion(1);
      levels.setData(sample());
      expect(levels.expandedIds).toEqual(['docs', 'media']);

      const listed = new TreeStore();
      listed.setInitialExpansion(['docs', 'specs']);
      listed.setData(sample());
      expect(listed.expandedIds).toEqual(['docs', 'specs']);
    });

    it('T-23: expand all, collapse all, and expand to a node with its ancestors', () => {
      const store = new TreeStore();
      store.setInitialExpansion('none');
      store.setData(sample());

      expect(store.expandTo('tuning')).toEqual(['docs', 'guides', 'advanced']);
      expect(keys(store.rows)).toContain('i:tuning');
      expect(store.isExpanded('specs')).toBeFalse();

      expect(store.expandAll()).toEqual(['docs', 'media', 'guides', 'specs', 'advanced']);
      expect(store.collapseAll()).toEqual([]);
      expect(keys(store.rows)).toEqual(['f:docs', 'f:media']);
    });

    it('T-24: collapsing a folder and expanding it again keeps the state of its descendants', () => {
      const store = createStore();
      store.collapse('advanced');
      const before = keys(store.rows);

      store.collapse('docs');
      expect(keys(store.rows)).toEqual(['f:docs', 'f:media']);
      store.expand('docs');

      expect(keys(store.rows)).toEqual(before);
      expect(store.isExpanded('advanced')).toBeFalse();
      expect(store.isExpanded('guides')).toBeTrue();
    });

    it('T-25: after a data update, nodes that still exist keep their expansion and selection', () => {
      const store = createStore(sample(), { selectionMode: 'multiple' });
      store.collapse('guides');
      store.select('window');
      store.select('readme', 'toggle');

      const next = sample();
      (next[0].folders![1]!.items as Doc[]).push({ id: 'dock', name: 'Dock' });
      (next[0].items as Doc[]).pop();
      store.setData(next);

      expect(store.isExpanded('guides')).toBeFalse();
      expect(store.isExpanded('specs')).toBeTrue();
      expect(keys(store.rows)).toContain('i:dock');
      // The removed item drops out of the selection, the other one stays.
      expect(store.selectedIds).toEqual(['window']);
      expect(row(store, 'i:window').selected).toBeTrue();
    });

    it('T-25: the snapshot of an unchanged node survives a data update', () => {
      const data = sample();
      const store = createStore(data);
      const guides = store.get('guides');
      const intro = store.get('intro');

      store.setData([{ ...data[0], name: 'Documents' }, data[1]]);

      expect(store.get('docs')!.name).toBe('Documents');
      expect(store.get('guides')).toBe(guides);
      expect(store.get('intro')).toBe(intro);
    });
  });

  describe('lazy children', () => {
    const lazyData = (): MkiTreeFolder[] => [{ id: 'remote', name: 'Remote', lazy: true }];

    it('T-30: a lazy folder starts collapsed, and its first expansion requests its children', () => {
      const store = createStore(lazyData());

      expect(store.isExpanded('remote')).toBeFalse();
      expect(store.takeChildRequests()).toEqual([]);

      store.expand('remote');

      expect(store.takeChildRequests().map((node) => node.id)).toEqual(['remote']);
    });

    it('T-31: while loading a status row says so; a failure shows an error that can be retried', () => {
      const store = createStore(lazyData());
      store.expand('remote');

      expect(row(store, 'f:remote').children).toBe('loading');
      expect(row(store, 's:remote')).toEqual(jasmine.objectContaining({ kind: 'status', children: 'loading', level: 1 }));
      store.takeChildRequests();

      store.failChildren('remote');
      expect(row(store, 's:remote').children).toBe('error');
      expect(store.takeChildRequests()).toEqual([]);

      store.retryChildren('remote');
      expect(store.takeChildRequests().map((node) => node.id)).toEqual(['remote']);
      expect(row(store, 's:remote').children).toBe('loading');

      store.setData([{ id: 'remote', name: 'Remote', items: [{ id: 'file', name: 'File' }] }]);
      expect(keys(store.rows)).toEqual(['f:remote', 'i:file']);
      expect(row(store, 'f:remote').children).toBeNull();
    });

    it('T-32: no second request while a load is in progress', () => {
      const store = createStore(lazyData());
      store.expand('remote');
      expect(store.takeChildRequests().length).toBe(1);

      store.collapse('remote');
      store.expand('remote');
      store.setData(lazyData());

      expect(store.takeChildRequests()).toEqual([]);
      expect(row(store, 's:remote').children).toBe('loading');
    });
  });

  describe('selection', () => {
    it('T-40: without a selection mode nothing can be selected', () => {
      const store = createStore();

      expect(store.select('intro')).toBeNull();
      expect(store.selectedIds).toEqual([]);
      expect(row(store, 'i:intro')).toEqual(jasmine.objectContaining({ selectable: false, selected: false }));
    });

    it('T-40: single selection keeps one node, multiple selection adds, removes and spans', () => {
      const single = createStore(sample(), { selectionMode: 'single' });
      single.select('intro');
      expect(single.select('setup')).toEqual(['setup']);
      expect(single.select('window', 'range')).withContext('a range is one node in single mode').toEqual(['window']);

      const multiple = createStore(sample(), { selectionMode: 'multiple' });
      multiple.select('intro');
      expect(multiple.select('window', 'toggle')).toEqual(['intro', 'window']);
      expect(multiple.select('intro', 'toggle')).toEqual(['window']);
      // A range follows the order on screen, from the node selected last.
      multiple.select('tuning');
      expect(multiple.select('setup', 'range')).toEqual(['tuning', 'intro', 'setup']);
    });

    it('T-41: a controlled selection is reported, not applied', () => {
      const store = createStore(sample(), { selectionMode: 'single' });
      store.setControlledSelection(['intro']);

      expect(store.select('setup')).toEqual(['setup']);
      expect(store.selectedIds).toEqual(['intro']);
      expect(row(store, 'i:intro').selected).toBeTrue();

      store.setControlledSelection(['setup']);
      expect(row(store, 'i:setup').selected).toBeTrue();
      expect(row(store, 'i:intro').selected).toBeFalse();
    });

    it('T-42: which nodes can be selected is a setting', () => {
      const store = createStore(sample(), {
        selectionMode: 'multiple',
        selectable: (node) => node.kind === 'item',
      });

      expect(store.select('guides')).toBeNull();
      expect(store.select('intro')).toEqual(['intro']);
      expect(row(store, 'f:guides').selectable).toBeFalse();
      expect(row(store, 'i:intro').selectable).toBeTrue();
      // Folders in between are skipped by a range.
      expect(store.select('window', 'range')).toEqual(['intro', 'setup', 'window']);
    });
  });

  describe('browser presentation', () => {
    it('T-72: the item area comes before the subfolders, or after them', () => {
      const first = createStore(sample(), { presentation: 'browser', itemsFirst: true });
      expect(keys(first.rows)).toEqual([
        'f:docs',
        'a:docs',
        'f:guides',
        'a:guides',
        'f:advanced',
        'a:advanced',
        'f:specs',
        'a:specs',
        'f:media',
        'a:media',
      ]);
      expect(row(first, 'a:guides').items.map((node) => node.id)).toEqual(['intro', 'setup']);

      const last = createStore(sample(), { presentation: 'browser', itemsFirst: false });
      expect(keys(last.rows).slice(0, 6)).toEqual([
        'f:docs',
        'f:guides',
        'f:advanced',
        'a:advanced',
        'a:guides',
        'f:specs',
      ]);
    });

    it('T-73: a folder without items has an empty state', () => {
      const data: MkiTreeFolder[] = [
        { id: 'empty', name: 'Empty' },
        { id: 'parent', name: 'Parent', folders: [{ id: 'child', name: 'Child', items: [{ id: 'i', name: 'I' }] }] },
      ];

      const store = createStore(data, { presentation: 'browser' });
      expect(row(store, 'a:empty')).toEqual(jasmine.objectContaining({ kind: 'items', empty: true, level: 1 }));
      // A folder that only holds subfolders is not empty.
      expect(keys(store.rows)).not.toContain('a:parent');
      expect(row(store, 'a:child').empty).toBeFalse();

      // With an empty-state template every folder without items shows it.
      store.configure({ emptyForAnyFolder: true });
      expect(row(store, 'a:parent').empty).toBeTrue();
    });
  });

  describe('navigator presentation', () => {
    it('T-111: within a folder, subfolders come before items', () => {
      const store = createStore([
        {
          id: 'mixed',
          name: 'Mixed',
          items: [{ id: 'item', name: 'Item' }],
          folders: [{ id: 'sub', name: 'Sub' }],
        },
      ]);

      expect(keys(store.rows)).toEqual(['f:mixed', 'f:sub', 'i:item']);
    });
  });

  describe('paged loading', () => {
    const paged = (count: number, hasMore: boolean, loading = false): MkiTreeFolder[] => [
      {
        id: 'feed',
        name: 'Feed',
        items: Array.from({ length: count }, (_unused, index) => ({ id: `post-${index}`, name: `Post ${index}` })),
        paging: { hasMore, loading },
      },
      { id: 'other', name: 'Other', items: [{ id: 'x', name: 'X' }], paging: { hasMore: true } },
    ];

    it('T-80: every folder is paged on its own, from the state the application passes in', () => {
      const store = createStore(paged(2, true), { presentation: 'browser' });

      expect(row(store, 'a:feed').paging).toBe('auto');
      expect(row(store, 'a:other').paging).toBe('auto');

      store.setData([paged(2, true, true)[0], { id: 'other', name: 'Other', items: [{ id: 'x', name: 'X' }] }]);
      expect(row(store, 'a:feed').paging).toBe('loading');
      expect(row(store, 'a:other').paging).toBe('none');
    });

    it('T-83: no second request before the application reports that loading has ended', () => {
      const store = createStore(paged(2, true), { presentation: 'browser' });

      expect(store.requestMore('feed')).toBeTrue();
      expect(store.requestMore('feed')).toBeFalse();
      expect(row(store, 'a:feed').paging).toBe('loading');
      // Another folder is not held back.
      expect(store.requestMore('other')).toBeTrue();

      store.setData(paged(2, true, true));
      expect(store.requestMore('feed')).toBeFalse();
      // An update that is not about this folder does not end its request either.
      store.setData(paged(2, true, true));
      expect(store.requestMore('feed')).toBeFalse();

      store.setData(paged(4, true));
      expect(row(store, 'a:feed').paging).toBe('auto');
      expect(store.requestMore('feed')).toBeTrue();
    });

    it('T-83: an application that never sets the loading flag still ends the request with new items', () => {
      const store = createStore(paged(2, true), { presentation: 'browser' });
      store.requestMore('feed');

      store.setData(paged(2, true));
      expect(store.requestMore('feed')).withContext('nothing about the folder changed').toBeFalse();

      store.setData(paged(4, true));
      expect(store.requestMore('feed')).toBeTrue();
    });

    it('T-84: the end notice needs more than one loaded page', () => {
      const single = createStore(paged(2, false), { presentation: 'browser' });
      expect(row(single, 'a:feed').paging).toBe('none');

      const store = createStore(paged(2, true), { presentation: 'browser' });
      store.requestMore('feed');
      store.setData(paged(2, true, true));
      expect(row(store, 'a:feed').paging).toBe('loading');
      store.setData(paged(4, false));

      expect(row(store, 'a:feed').paging).toBe('end');
      expect(store.takeNotices().map((notice) => notice.type)).toContain('end');
    });

    it('T-85: manual mode shows a control instead of loading automatically', () => {
      const store = createStore(paged(2, true), { presentation: 'browser', manualLoadMore: true });
      expect(row(store, 'a:feed').paging).toBe('manual');

      expect(store.requestMore('feed')).toBeTrue();
      expect(row(store, 'a:feed').paging).toBe('loading');
    });

    it('T-85: a request that ends without new items falls back to the manual control', () => {
      const store = createStore(paged(2, true), { presentation: 'browser' });
      store.requestMore('feed');
      store.setData(paged(2, true, true));
      store.setData(paged(2, true));

      // Loading automatically again would repeat a request that just failed, forever.
      expect(row(store, 'a:feed').paging).toBe('manual');

      store.requestMore('feed');
      store.setData(paged(4, true));
      expect(row(store, 'a:feed').paging).toBe('auto');
    });

    it('T-80: the navigator ends a paged folder with a status row', () => {
      const store = createStore(paged(1, true));

      expect(keys(store.rows)).toEqual(['f:feed', 'i:post-0', 's:feed', 'f:other', 'i:x', 's:other']);
      expect(row(store, 's:feed')).toEqual(jasmine.objectContaining({ kind: 'status', paging: 'auto', level: 1 }));
    });
  });
});
