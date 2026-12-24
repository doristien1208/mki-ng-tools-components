import { OverflowTab, firstSelectableTab, readOverflowTabs, selectableTab, takeOverTab } from './tabs';
import { MkiOverflowTabItem } from './types';

const tabs = (...entries: (string | [string, 'disabled'])[]): readonly OverflowTab[] =>
  readOverflowTabs(
    entries.map((entry) =>
      typeof entry === 'string' ? { id: entry, label: entry } : { id: entry[0], label: entry[0], disabled: true },
    ),
  ).tabs;

describe('overflow tab: reading the list of tabs', () => {
  it('OT-01: a tab needs an identifier and a label; the other parts are optional', () => {
    const [plain, rich] = readOverflowTabs([
      { id: 'a', label: 'Assets' },
      { id: 'b', label: 'Compare', icon: 'C', badge: 25, disabled: true, ariaLabel: 'Compare versions' },
    ]).tabs;

    expect(plain).toEqual(
      jasmine.objectContaining({ id: 'a', label: 'Assets', icon: undefined, badge: null, disabled: false, ariaLabel: null }),
    );
    expect(rich).toEqual(
      jasmine.objectContaining({ id: 'b', label: 'Compare', icon: 'C', badge: '25', disabled: true, ariaLabel: 'Compare versions' }),
    );
  });

  it('OT-01: a badge of zero is a badge, an empty one is none', () => {
    const [zero, empty] = readOverflowTabs([
      { id: 'a', label: 'A', badge: 0 },
      { id: 'b', label: 'B', badge: '' },
    ]).tabs;

    expect(zero.badge).toBe('0');
    expect(empty.badge).toBeNull();
  });

  it('OT-02: identifiers of different types are different identifiers', () => {
    const list = readOverflowTabs([
      { id: 1, label: 'Number' },
      { id: '1', label: 'Text' },
    ]);

    expect(list.tabs.map((tab) => tab.label)).toEqual(['Number', 'Text']);
    expect(list.duplicates).toEqual([]);
    expect(selectableTab(list.tabs, '1')?.label).toBe('Text');
    expect(selectableTab(list.tabs, 1)?.label).toBe('Number');
  });

  it('OT-03: empty entries and entries without an identifier are skipped', () => {
    const input = [null, { id: 'a', label: 'A' }, undefined, { label: 'No id' }, 'text', { id: 'b', label: 'B' }];

    expect(readOverflowTabs(input).tabs.map((tab) => tab.id)).toEqual(['a', 'b']);
  });

  it('OT-03: of two tabs with the same identifier the first one counts', () => {
    const list = readOverflowTabs([
      { id: 'a', label: 'First' },
      { id: 'b', label: 'B' },
      { id: 'a', label: 'Second' },
      { id: 'a', label: 'Third' },
    ]);

    expect(list.tabs.map((tab) => tab.label)).toEqual(['First', 'B']);
    expect(list.duplicates).toEqual(['a']);
  });

  it('OT-03: input that is not a list gives no tabs', () => {
    for (const input of [null, undefined, 'tabs', 3, { id: 'a', label: 'A' }]) {
      expect(readOverflowTabs(input).tabs).toEqual([]);
    }
  });

  it('OT-04: the input is read and not changed', () => {
    const first: MkiOverflowTabItem = Object.freeze({ id: 'a', label: 'A', badge: 3 });
    const input = Object.freeze([first, null, Object.freeze({ id: 'b', label: 'B', disabled: true })]);

    const list = readOverflowTabs(input);

    expect(list.tabs.length).toBe(2);
    // The tab as given is handed on untouched, to the icon template for example.
    expect(list.tabs[0].item).toBe(first);
    expect(input.length).toBe(3);
  });

  it('OT-05: the tabs keep the order of the list', () => {
    expect(tabs('c', 'a', 'b').map((tab) => tab.id)).toEqual(['c', 'a', 'b']);
  });
});

describe('overflow tab: the tab that takes over the selection', () => {
  it('OT-12: the first tab that is not disabled is the one to start with', () => {
    expect(firstSelectableTab(tabs(['a', 'disabled'], 'b', 'c'))).toBe('b');
    expect(firstSelectableTab(tabs(['a', 'disabled']))).toBeNull();
    expect(firstSelectableTab([])).toBeNull();
  });

  it('OT-12: the next tab takes over a tab that was removed', () => {
    expect(takeOverTab(tabs('a', 'b', 'c'), tabs('a', 'c'), 'b')).toBe('c');
  });

  it('OT-12: the previous tab takes over when there is none after it', () => {
    expect(takeOverTab(tabs('a', 'b', 'c'), tabs('a', 'b'), 'c')).toBe('b');
  });

  it('OT-12: a tab that became disabled is replaced from its place in the list', () => {
    expect(takeOverTab(tabs('a', 'b', 'c'), tabs('a', ['b', 'disabled'], 'c'), 'b')).toBe('c');
    expect(takeOverTab(tabs('a', 'b', 'c'), tabs('a', 'b', ['c', 'disabled']), 'c')).toBe('b');
    // The list was reordered as well: its new place counts.
    expect(takeOverTab(tabs('a', 'b', 'c'), tabs(['b', 'disabled'], 'c', 'a'), 'b')).toBe('c');
  });

  it('OT-12: tabs that cannot be selected are passed over', () => {
    expect(takeOverTab(tabs('a', 'b', 'c', 'd'), tabs('a', ['c', 'disabled'], 'd'), 'b')).toBe('d');
    expect(takeOverTab(tabs('a', 'b', 'c', 'd'), tabs('a', ['c', 'disabled'], ['d', 'disabled']), 'b')).toBe('a');
    // Removed together with its neighbours: the nearest tab that is left.
    expect(takeOverTab(tabs('a', 'b', 'c', 'd'), tabs('a'), 'b')).toBe('a');
  });

  it('OT-12: no tab takes over when none can be selected', () => {
    expect(takeOverTab(tabs('a', 'b'), tabs(['a', 'disabled']), 'b')).toBeNull();
    expect(takeOverTab(tabs('a', 'b'), [], 'b')).toBeNull();
  });

  it('OT-12: a list that was replaced starts with its first tab that can be selected', () => {
    expect(takeOverTab(tabs('a', 'b'), tabs(['x', 'disabled'], 'y', 'z'), 'b')).toBe('y');
    expect(takeOverTab(tabs('a', 'b'), tabs('x', 'y'), 'unknown')).toBe('x');
  });
});
