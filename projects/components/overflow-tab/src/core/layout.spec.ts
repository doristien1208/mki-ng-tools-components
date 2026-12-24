import {
  MkiOverflowTabForm,
  MkiOverflowTabLayoutContext,
  MkiOverflowTabPlacement,
  MkiOverflowTabSize,
  MkiOverflowTabStrategy,
  OVERFLOW_TAB_SPARE,
  compactOverflow,
  decideForms,
  menuOverflow,
  plannedWidth,
  resolveForms,
  slideOverflow,
} from './layout';
import { MkiOverflowTabId } from './types';

/** `[id, full width, compact width or null, flags]`; `*` marks the selected tab, `-` a disabled one. */
type TabSpec = readonly [string, number, number | null, string?];

function context(
  availableWidth: number,
  specs: readonly TabSpec[],
  options: { readonly gap?: number; readonly moreWidth?: number } = {},
): MkiOverflowTabLayoutContext {
  return Object.freeze({
    availableWidth,
    gap: options.gap ?? 0,
    moreWidth: options.moreWidth ?? 0,
    tabs: Object.freeze(
      specs.map(
        ([id, fullWidth, compactWidth, flags = '']): MkiOverflowTabSize =>
          Object.freeze({ id, fullWidth, compactWidth, selected: flags.includes('*'), disabled: flags.includes('-') }),
      ),
    ),
  });
}

const formsOf = (placements: readonly MkiOverflowTabPlacement[]): MkiOverflowTabForm[] =>
  placements.map((placement) => placement.form);

const inUse = (
  given: MkiOverflowTabLayoutContext,
  forms: readonly MkiOverflowTabForm[],
): ReadonlyMap<MkiOverflowTabId, MkiOverflowTabForm> => new Map(given.tabs.map((tab, index) => [tab.id, forms[index]]));

// Two tabs with icons: 100 and 120 wide, 40 without their labels.
const PAIR: readonly TabSpec[] = [
  ['a', 100, 40, '*'],
  ['b', 120, 40],
];

describe('overflow tab: compact strategy', () => {
  const compact = compactOverflow();

  it('OT-31: every tab keeps its full form while they fit', () => {
    expect(formsOf(compact(context(220, PAIR)))).toEqual(['full', 'full']);
  });

  it('OT-31: then the selected tab keeps its full form and the others become compact', () => {
    expect(formsOf(compact(context(219, PAIR)))).toEqual(['full', 'compact']);
    expect(formsOf(compact(context(140, PAIR)))).toEqual(['full', 'compact']);
  });

  it('OT-31: then every tab becomes compact, and stays so when not even that fits', () => {
    expect(formsOf(compact(context(139, PAIR)))).toEqual(['compact', 'compact']);
    expect(formsOf(compact(context(80, PAIR)))).toEqual(['compact', 'compact']);
    expect(formsOf(compact(context(10, PAIR)))).toEqual(['compact', 'compact']);
  });

  it('OT-31: the space between the tabs counts', () => {
    expect(formsOf(compact(context(225, PAIR, { gap: 6 })))).toEqual(['full', 'compact']);
    expect(formsOf(compact(context(226, PAIR, { gap: 6 })))).toEqual(['full', 'full']);
  });

  it('OT-31: without a selected tab the second step is the third', () => {
    const tabs: readonly TabSpec[] = [
      ['a', 100, 40],
      ['b', 120, 40],
    ];

    expect(formsOf(compact(context(220, tabs)))).toEqual(['full', 'full']);
    expect(formsOf(compact(context(219, tabs)))).toEqual(['compact', 'compact']);
  });

  it('OT-30: a tab without an icon has no compact form and always shows its label', () => {
    const tabs: readonly TabSpec[] = [
      ['a', 100, 40, '*'],
      ['b', 120, null],
      ['c', 90, 30],
    ];

    expect(formsOf(compact(context(260, tabs)))).toEqual(['full', 'full', 'compact']);
    expect(formsOf(compact(context(200, tabs)))).toEqual(['compact', 'full', 'compact']);
    expect(formsOf(compact(context(20, tabs)))).toEqual(['compact', 'full', 'compact']);
  });

  it('OT-31: widths are fractions of a pixel and a sum that fits exactly fits', () => {
    const tabs: readonly TabSpec[] = [
      ['a', 0.1, 0, '*'],
      ['b', 0.2, 0],
    ];

    // 0.1 + 0.2 is not exactly 0.3 in floating point.
    expect(formsOf(compact(context(0.3, tabs)))).toEqual(['full', 'full']);
  });
});

describe('overflow tab: slide strategy', () => {
  it('OT-40: every tab keeps its full form at every width', () => {
    const slide = slideOverflow();

    for (const width of [1000, 220, 100, 0]) {
      expect(formsOf(slide(context(width, PAIR)))).toEqual(['full', 'full']);
    }
  });
});

describe('overflow tab: menu strategy', () => {
  const menu = menuOverflow();
  // Six tabs of 50; the more control takes 30.
  const six = (selected: string): readonly TabSpec[] =>
    ['a', 'b', 'c', 'd', 'e', 'f'].map((id): TabSpec => [id, 50, null, id === selected ? '*' : '']);

  it('OT-60: every tab stays in the strip while they all fit', () => {
    expect(formsOf(menu(context(300, six('a'), { moreWidth: 30 })))).toEqual(['full', 'full', 'full', 'full', 'full', 'full']);
  });

  it('OT-60: the tabs that fit stay in the order of the list and the others go to the menu', () => {
    expect(formsOf(menu(context(180, six('a'), { moreWidth: 30 })))).toEqual(['full', 'full', 'full', 'menu', 'menu', 'menu']);
  });

  it('OT-62: the width of the more control counts once a tab is in the menu', () => {
    // 299 is one short of all six. Five tabs are 250, but the more control needs 30 of the 299.
    expect(formsOf(menu(context(299, six('a'), { moreWidth: 30 })))).toEqual(['full', 'full', 'full', 'full', 'full', 'menu']);
    expect(formsOf(menu(context(279, six('a'), { moreWidth: 30 })))).toEqual(['full', 'full', 'full', 'full', 'menu', 'menu']);
  });

  it('OT-60: the space between the tabs counts', () => {
    // Three tabs and two spaces are 166; with the more control 196.
    expect(formsOf(menu(context(196, six('a'), { gap: 8, moreWidth: 30 })))).toEqual(['full', 'full', 'full', 'menu', 'menu', 'menu']);
    expect(formsOf(menu(context(195, six('a'), { gap: 8, moreWidth: 30 })))).toEqual(['full', 'full', 'menu', 'menu', 'menu', 'menu']);
  });

  it('OT-61: the selected tab is always in the strip and the room that is left goes to the others in order', () => {
    expect(formsOf(menu(context(180, six('f'), { moreWidth: 30 })))).toEqual(['full', 'full', 'menu', 'menu', 'menu', 'full']);
    expect(formsOf(menu(context(180, six('d'), { moreWidth: 30 })))).toEqual(['full', 'full', 'menu', 'full', 'menu', 'menu']);
  });

  it('OT-60: nothing after the first tab that does not fit stays in the strip', () => {
    const tabs: readonly TabSpec[] = [
      ['a', 50, null, '*'],
      ['b', 200, null],
      ['c', 20, null],
    ];

    // The small third tab would fit, but the strip shows the tabs in order.
    expect(formsOf(menu(context(120, tabs, { moreWidth: 30 })))).toEqual(['full', 'menu', 'menu']);
  });

  it('OT-67: the selected tab stays even when it does not fit beside the more control', () => {
    expect(formsOf(menu(context(60, six('c'), { moreWidth: 30 })))).toEqual(['menu', 'menu', 'full', 'menu', 'menu', 'menu']);
    expect(formsOf(menu(context(0, six('c'), { moreWidth: 30 })))).toEqual(['menu', 'menu', 'full', 'menu', 'menu', 'menu']);
  });

  it('OT-64: a disabled tab goes to the menu like any other', () => {
    const tabs: readonly TabSpec[] = [
      ['a', 50, null, '*'],
      ['b', 50, null, '-'],
      ['c', 50, null],
    ];

    expect(formsOf(menu(context(90, tabs, { moreWidth: 30 })))).toEqual(['full', 'menu', 'menu']);
  });
});

describe('overflow tab: custom strategies', () => {
  it('OT-70: a strategy receives the measured sizes and returns the form of every tab', () => {
    const seen: MkiOverflowTabLayoutContext[] = [];
    const strategy: MkiOverflowTabStrategy = (given) => {
      seen.push(given);
      return given.tabs.map((tab) => ({ id: tab.id, form: tab.selected ? 'full' : 'compact' }));
    };
    const given = context(200, [['a', 100, 40, '*'], ['b', 120, 40, '-'], ['c', 80, null]], { gap: 4, moreWidth: 30 });

    expect(resolveForms(strategy, given)).toEqual(['full', 'compact', 'full']);
    expect(seen[0].availableWidth).toBe(200);
    expect(seen[0].gap).toBe(4);
    expect(seen[0].moreWidth).toBe(30);
    expect(seen[0].tabs).toEqual([
      { id: 'a', selected: true, disabled: false, fullWidth: 100, compactWidth: 40 },
      { id: 'b', selected: false, disabled: true, fullWidth: 120, compactWidth: 40 },
      { id: 'c', selected: false, disabled: false, fullWidth: 80, compactWidth: null },
    ]);
  });

  it('OT-71: the built-in strategies are created by functions', () => {
    for (const create of [compactOverflow, slideOverflow, menuOverflow]) {
      const strategy = create();

      expect(typeof strategy).toBe('function');
      expect(resolveForms(strategy, context(1000, PAIR))).toEqual(['full', 'full']);
    }
  });

  it('OT-72: a tab the strategy leaves out is shown in its full form', () => {
    const strategy: MkiOverflowTabStrategy = () => [{ id: 'b', form: 'compact' }];

    expect(resolveForms(strategy, context(100, PAIR))).toEqual(['full', 'compact']);
  });

  it('OT-72: the selected tab is never put in the menu', () => {
    const strategy: MkiOverflowTabStrategy = (given) => given.tabs.map((tab) => ({ id: tab.id, form: 'menu' }));

    expect(resolveForms(strategy, context(100, PAIR))).toEqual(['full', 'menu']);
  });

  it('OT-72: a tab without a compact form that is asked to be compact is shown in its full form', () => {
    const strategy: MkiOverflowTabStrategy = (given) => given.tabs.map((tab) => ({ id: tab.id, form: 'compact' }));

    expect(resolveForms(strategy, context(100, [['a', 100, 40], ['b', 120, null]]))).toEqual(['compact', 'full']);
  });

  it('OT-72: identifiers that match no tab, unknown forms and repeated answers are ignored', () => {
    const strategy = ((): unknown => [
      { id: 'zz', form: 'menu' },
      null,
      { id: 'a', form: 'huge' },
      { id: 'b', form: 'compact' },
      { id: 'b', form: 'menu' },
    ]) as MkiOverflowTabStrategy;

    expect(resolveForms(strategy, context(100, [['a', 100, 40], ['b', 120, 40]]))).toEqual(['full', 'compact']);
  });

  it('OT-72: an answer that is not a list leaves every tab in its full form', () => {
    for (const answer of [undefined, null, 'menu', { a: 'menu' }]) {
      expect(resolveForms((() => answer) as unknown as MkiOverflowTabStrategy, context(100, PAIR))).toEqual(['full', 'full']);
    }
  });

  it('OT-73: a strategy may be called more than once for one layout and always sees frozen input', () => {
    const seen: MkiOverflowTabLayoutContext[] = [];
    const compact = compactOverflow();
    const strategy: MkiOverflowTabStrategy = (given) => {
      seen.push(given);
      return compact(given);
    };
    const given = context(222, PAIR);

    decideForms(strategy, given, inUse(given, ['full', 'compact']));

    expect(seen.length).toBe(2);
    expect(seen.map((entry) => entry.availableWidth)).toEqual([222, 222 - OVERFLOW_TAB_SPARE]);
    expect(seen.every((entry) => Object.isFrozen(entry))).toBeTrue();
    // The tabs are the same frozen objects both times.
    expect(seen[1].tabs).toBe(given.tabs);
  });
});

describe('overflow tab: choosing the plan', () => {
  const compact = compactOverflow();

  it('OT-22: without a plan in use the answer of the strategy is the plan', () => {
    expect(decideForms(compact, context(220, PAIR), null)).toEqual(['full', 'full']);
    expect(decideForms(compact, context(150, PAIR), null)).toEqual(['full', 'compact']);
  });

  it('OT-24: a plan that shows less is taken at once', () => {
    const given = context(219, PAIR);

    expect(decideForms(compact, given, inUse(given, ['full', 'full']))).toEqual(['full', 'compact']);
  });

  it('OT-24: a plan that shows more is taken only when it fits with room to spare', () => {
    const before = inUse(context(0, PAIR), ['full', 'compact']);

    // Both full forms need 220.
    expect(decideForms(compact, context(220, PAIR), before)).toEqual(['full', 'compact']);
    expect(decideForms(compact, context(220 + OVERFLOW_TAB_SPARE - 1, PAIR), before)).toEqual(['full', 'compact']);
    expect(decideForms(compact, context(220 + OVERFLOW_TAB_SPARE, PAIR), before)).toEqual(['full', 'full']);
  });

  it('OT-24: one pixel back and forth across the point of change changes the plan once at most', () => {
    let plan = inUse(context(0, PAIR), ['full', 'full']);
    const plans: string[] = [];
    for (const width of [220, 219, 220, 219, 220, 221, 219, 220]) {
      const given = context(width, PAIR);
      const forms = decideForms(compact, given, plan);
      plan = inUse(given, forms);
      plans.push(forms.join(' '));
    }

    expect(plans).toEqual([
      'full full',
      'full compact',
      'full compact',
      'full compact',
      'full compact',
      'full compact',
      'full compact',
      'full compact',
    ]);
  });

  it('OT-24: a strip that grows a lot at once goes straight to the plan that fits with room to spare', () => {
    const before = inUse(context(0, PAIR), ['compact', 'compact']);

    expect(decideForms(compact, context(400, PAIR), before)).toEqual(['full', 'full']);
    // Room for the first step exactly, room to spare only for the second.
    expect(decideForms(compact, context(222, PAIR), before)).toEqual(['full', 'compact']);
  });

  it('OT-24: a change of selection at the same width is not held back', () => {
    const given = context(170, [['a', 100, 40], ['b', 120, 40, '*']]);

    // "a" was the selected tab when the plan in use was made.
    expect(decideForms(compact, given, inUse(given, ['full', 'compact']))).toEqual(['compact', 'full']);
  });

  it('OT-24: the menu strategy takes a tab back only with room to spare', () => {
    const menu = menuOverflow();
    const tabs: readonly TabSpec[] = ['a', 'b', 'c', 'd'].map((id): TabSpec => [id, 50, null, id === 'a' ? '*' : '']);
    const before = inUse(context(0, tabs), ['full', 'full', 'menu', 'menu']);
    const at = (width: number): MkiOverflowTabForm[] => decideForms(menu, context(width, tabs, { moreWidth: 30 }), before);

    // Three tabs and the more control need 180.
    expect(at(180)).toEqual(['full', 'full', 'menu', 'menu']);
    expect(at(180 + OVERFLOW_TAB_SPARE - 1)).toEqual(['full', 'full', 'menu', 'menu']);
    expect(at(180 + OVERFLOW_TAB_SPARE)).toEqual(['full', 'full', 'full', 'menu']);
  });

  it('OT-61: a tab that was chosen in the menu takes its place in the strip at once', () => {
    const menu = menuOverflow();
    // "d" was in the menu and is the selected tab now.
    const tabs: readonly TabSpec[] = ['a', 'b', 'c', 'd'].map((id): TabSpec => [id, 50, null, id === 'd' ? '*' : '']);
    const given = context(135, tabs, { moreWidth: 30 });

    const forms = decideForms(menu, given, inUse(given, ['full', 'full', 'menu', 'menu']));

    expect(forms).toEqual(['full', 'menu', 'menu', 'full']);
    expect(plannedWidth(given, forms)).toBeLessThanOrEqual(135);
  });

  it('OT-24: a plan in use that no longer fits gives way to the plan that fits with room to spare', () => {
    // A strategy that asks for more than fits near its point of change.
    const eager: MkiOverflowTabStrategy = (given) =>
      given.tabs.map((tab) => ({ id: tab.id, form: given.availableWidth >= 240 ? 'full' : 'compact' }));
    const tabs: readonly TabSpec[] = [['a', 200, 50], ['b', 200, 50]];

    // In use: 250 wide. It fits in 260 and stays; it does not fit in 245.
    expect(decideForms(eager, context(260, tabs), inUse(context(0, tabs), ['full', 'compact']))).toEqual(['full', 'full']);
    expect(decideForms(eager, context(247, tabs), inUse(context(0, tabs), ['full', 'compact']))).toEqual(['compact', 'compact']);
    expect(decideForms(eager, context(251, tabs), inUse(context(0, tabs), ['full', 'compact']))).toEqual(['full', 'full']);
  });

  it('OT-06: a tab that is new takes the form of the plan and the others keep theirs', () => {
    const tabs: readonly TabSpec[] = [['a', 100, 40, '*'], ['b', 120, 40], ['c', 60, 30]];
    const given = context(400, tabs);

    // The plan in use knows "a" and "b" only, and showing more needs room to spare: here it has it.
    expect(decideForms(compact, given, new Map<MkiOverflowTabId, MkiOverflowTabForm>([['a', 'full'], ['b', 'compact']]))).toEqual(['full', 'full', 'full']);
    expect(decideForms(compact, context(282, tabs), new Map<MkiOverflowTabId, MkiOverflowTabForm>([['a', 'full'], ['b', 'compact']]))).toEqual(['full', 'compact', 'full']);
  });
});
