import {
  LinkPlan,
  LinkRules,
  LinkTable,
  compareLinks,
  haveSameLabels,
  limitOf,
  pairsOf,
  readLinkItems,
  readLinks,
} from './links';
import { MkiLinkMapperCanLinkContext, MkiLinkMapperItem, MkiLinkMapperLink } from './types';

const items = (...ids: (string | number)[]): MkiLinkMapperItem[] => ids.map((id) => ({ id, label: `Item ${id}` }));

/** `'a-x'` as a link. */
const link = (text: string): MkiLinkMapperLink => {
  const [source, target] = text.split('-');
  return { source, target };
};

const named = (links: readonly MkiLinkMapperLink[]): string => links.map(({ source, target }) => `${source}-${target}`).join(' ');

function table(links: readonly MkiLinkMapperLink[], sources = items('a', 'b', 'c'), targets = items('x', 'y', 'z')): LinkTable {
  return new LinkTable(readLinkItems(sources), readLinkItems(targets), readLinks(links));
}

const rules = (perSource: number, perTarget: number, canLink: LinkRules['canLink'] = null): LinkRules => ({
  perSource,
  perTarget,
  canLink,
});

/** The plan as a text: the links that give way, or why there is no new link. */
const outcome = (plan: LinkPlan): string => (plan.kind === 'link' ? `link, without [${named(plan.removed)}]` : plan.kind);

describe('link mapper: items and links', () => {
  it('LM-01: an item keeps the fields of the application, and its texts are read as texts', () => {
    const given = { id: 1, label: 'One', detail: 'First', disabled: true, unit: 'mm' };
    const [item] = readLinkItems([given]).items;

    expect(item.item).toBe(given);
    expect(item.label).toBe('One');
    expect(item.detail).toBe('First');
    expect(item.disabled).toBeTrue();
    const [bare] = readLinkItems([{ id: 2, label: undefined, detail: '' }]).items;
    expect([bare.label, bare.detail, bare.disabled]).toEqual(['', null, false]);
  });

  it('LM-02: 1 and "1" are two items', () => {
    const list = readLinkItems(items(1, '1'));

    expect(list.items.map((item) => item.id)).toEqual([1, '1']);
    const both = new LinkTable(list, readLinkItems(items('x')), readLinks([{ source: 1, target: 'x' }]));
    expect(both.linksOf('source', 1).length).toBe(1);
    expect(both.linksOf('source', '1').length).toBe(0);
  });

  it('LM-02: the same identifier in both lists means two items', () => {
    const both = new LinkTable(readLinkItems(items(1, 2)), readLinkItems(items(1, 2)), readLinks([{ source: 1, target: 2 }]));

    expect(both.linksOf('source', 1).length).toBe(1);
    expect(both.linksOf('target', 1).length).toBe(0);
    expect(both.partnersOf('source', 1).map((item) => item.id)).toEqual([2]);
    expect(both.partnersOf('target', 2).map((item) => item.id)).toEqual([1]);
  });

  it('LM-04: empty entries and entries without an identifier are skipped', () => {
    const list = readLinkItems([null, { id: 'a', label: 'A' }, undefined, {}, { id: null, label: 'N' }, { id: NaN, label: 'N' }, 7, 'text']);
    expect(list.items.map((item) => item.id)).toEqual(['a']);
    expect(readLinks([null, link('a-x'), undefined, {}, { source: 'a' }, { target: 'x' }, 7]).map((entry) => entry.source)).toEqual(['a']);

    for (const nothing of [null, undefined, 'text', {}]) {
      expect(readLinkItems(nothing).items).toEqual([]);
      expect(readLinks(nothing)).toEqual([]);
    }
  });

  it('LM-04: of two items or links that are the same, the first one counts', () => {
    const list = readLinkItems([{ id: 'a', label: 'First' }, { id: 'a', label: 'Second' }, { id: 'b', label: 'B' }, { id: 'a', label: 'Third' }]);
    expect(list.items.map((item) => item.label)).toEqual(['First', 'B']);
    expect(list.items.map((item) => item.index)).toEqual([0, 1]);
    expect(list.duplicates).toEqual(['a']);

    const first = { source: 'a', target: 'x', note: 1 };
    const links = readLinks([first, { source: 'a', target: 'x', note: 2 }, link('b-x')]);
    expect(links.length).toBe(2);
    expect(links[0]).toBe(first);
  });

  it('LM-12: only the identifiers and the labels count when two lists are compared, not the order', () => {
    const given = items('a', 'b', 1);
    const same = (...others: MkiLinkMapperItem[]): boolean => haveSameLabels(readLinkItems(given), readLinkItems(others));

    expect(same(...items('a', 'b', 1))).toBeTrue();
    expect(same(...items(1, 'a', 'b'))).toBeTrue();
    expect(same(...given.map((item) => ({ ...item, detail: 'More', disabled: true })))).toBeTrue();
    expect(same(...items('a', 'b'))).toBeFalse();
    expect(same(...items('a', 'b', 1, 'c'))).toBeFalse();
    expect(same(...items('a', 'b', '1'))).toBeFalse();
    expect(same(...items('a', 'b'), { id: 1, label: 'Another one' })).toBeFalse();
  });

  it('LM-05: a link that names a missing item is kept and counts for nobody', () => {
    const both = table([link('a-gone'), link('gone-x'), link('b-y')]);

    expect(named(both.links)).toBe('a-gone gone-x b-y');
    expect(both.links.map((entry) => both.isWhole(entry))).toEqual([false, false, true]);
    expect(both.linksOf('source', 'a')).toEqual([]);
    expect(both.linksOf('target', 'x')).toEqual([]);
    expect(both.partnersOf('source', 'a')).toEqual([]);
    expect(both.removableOf('source', 'a')).toEqual([]);
  });

  it('LM-06: a change keeps the other links as they are and puts the new one last', () => {
    const given = Object.freeze([link('a-x'), link('b-gone'), link('c-z')]);
    const both = table(given);
    const added = Object.freeze(link('b-y'));

    const next = both.change(added, [both.links[0]]);

    expect(named(next)).toBe('b-gone c-z b-y');
    expect(next[0]).toBe(given[1]);
    expect(next[1]).toBe(given[2]);
    expect(next[2]).toBe(added);
    expect(Object.isFrozen(next)).toBeTrue();
    expect(named(given)).toBe('a-x b-gone c-z');
  });

  it('LM-51: the partners of an item come in the order of their list', () => {
    const both = table([link('c-x'), link('a-x'), link('b-x')]);

    expect(both.partnersOf('target', 'x').map((item) => item.id)).toEqual(['a', 'b', 'c']);
  });
});

describe('link mapper: which links are possible', () => {
  it('LM-20: with the defaults, several source items share one target item', () => {
    const both = table([link('a-x')]);

    expect(outcome(both.plan('b', 'x', rules(1, Infinity)))).toBe('link, without []');
    expect(outcome(both.plan('b', 'y', rules(1, Infinity)))).toBe('link, without []');
  });

  it('LM-20: a limit is a whole number from 1, or none', () => {
    expect(limitOf('unlimited')).toBe(Infinity);
    expect(limitOf(Infinity)).toBe(Infinity);
    expect([1, 2, 2.9].map(limitOf)).toEqual([1, 2, 2]);
    // What makes no sense as a limit counts as the least there is.
    expect([0, -3, 0.5, NaN].map(limitOf)).toEqual([1, 1, 1, 1]);
  });

  it('LM-21: at a limit of 1 the new link replaces the old one', () => {
    const both = table([link('a-x'), link('b-x')]);

    expect(outcome(both.plan('a', 'y', rules(1, Infinity)))).toBe('link, without [a-x]');
  });

  it('LM-21: at a limit of 1 it replaces every link the item had', () => {
    const both = table([link('a-x'), link('a-y'), link('b-y')]);

    expect(outcome(both.plan('a', 'z', rules(1, Infinity)))).toBe('link, without [a-x a-y]');
  });

  it('LM-21: when both items have a limit of 1, both lose their old link', () => {
    const both = table([link('a-x'), link('b-y')]);

    expect(outcome(both.plan('a', 'y', rules(1, 1)))).toBe('link, without [a-x b-y]');
  });

  it('LM-22: at a higher limit that is reached, no further link is possible', () => {
    const both = table([link('a-x'), link('b-x')]);

    expect(outcome(both.plan('c', 'x', rules(1, 2)))).toBe('refused');
    expect(outcome(both.plan('c', 'x', rules(1, 3)))).toBe('link, without []');
    expect(outcome(table([link('a-x'), link('a-y')]).plan('a', 'z', rules(2, Infinity)))).toBe('refused');
  });

  it('LM-22: a link that would leave anyway does not make room at the other item', () => {
    // `a` gives up its link with `x`, but `y` is full and stays full.
    const both = table([link('a-x'), link('b-y'), link('c-y')]);

    expect(outcome(both.plan('a', 'y', rules(1, 2)))).toBe('refused');
  });

  it('LM-05: at a limit, a link to a missing item gives way first', () => {
    const one = table([link('a-gone')]);
    expect(outcome(one.plan('a', 'x', rules(1, Infinity)))).toBe('link, without [a-gone]');
    expect(outcome(one.plan('b', 'x', rules(1, Infinity)))).toBe('link, without []');

    const two = table([link('a-gone'), link('a-x'), link('a-lost')]);
    expect(outcome(two.plan('a', 'y', rules(4, Infinity)))).toBe('link, without []');
    expect(outcome(two.plan('a', 'y', rules(3, Infinity)))).toBe('link, without [a-gone]');
    expect(outcome(two.plan('a', 'y', rules(2, Infinity)))).toBe('link, without [a-gone a-lost]');
    expect(outcome(table([link('a-gone'), link('a-x'), link('a-y')]).plan('a', 'z', rules(2, Infinity)))).toBe('refused');
  });

  it('LM-23: the function of the application decides, and sees the items and the links as given', () => {
    const sources = items('a', 'b');
    const targets = items('x', 'y');
    const both = table([link('b-x')], sources, targets);
    const asked: MkiLinkMapperCanLinkContext[] = [];
    const canLink = (context: MkiLinkMapperCanLinkContext): boolean => {
      asked.push(context);
      return context.target.id !== 'y';
    };

    expect(outcome(both.plan('a', 'x', rules(1, Infinity, canLink)))).toBe('link, without []');
    expect(outcome(both.plan('a', 'y', rules(1, Infinity, canLink)))).toBe('refused');
    expect(asked[0].source).toBe(sources[0]);
    expect(asked[0].target).toBe(targets[0]);
    expect(named(asked[0].links)).toBe('b-x');
    expect(Object.isFrozen(asked[0])).toBeTrue();
    expect(Object.isFrozen(asked[0].links)).toBeTrue();
  });

  it('LM-23: the function is not asked about a pair that is linked, full or disabled', () => {
    const canLink = jasmine.createSpy('canLink').and.returnValue(true);
    const both = table(
      [link('a-x'), link('b-x')],
      [...items('a', 'b', 'c'), { id: 'off', label: 'Off', disabled: true }],
    );

    both.plan('a', 'x', rules(1, 2, canLink));
    both.plan('c', 'x', rules(1, 2, canLink));
    both.plan('off', 'y', rules(1, 2, canLink));
    expect(canLink).not.toHaveBeenCalled();
    both.plan('c', 'y', rules(1, 2, canLink));
    expect(canLink).toHaveBeenCalledTimes(1);
  });

  it('LM-24: a disabled item gets no link and loses none', () => {
    const targets = [...items('x', 'y'), { id: 'off', label: 'Off', disabled: true }];
    const both = table([link('a-off'), link('b-x')], undefined, targets);

    expect(outcome(both.plan('c', 'off', rules(1, Infinity)))).toBe('refused');
    // The link of `a` with the disabled item would have to go.
    expect(outcome(both.plan('a', 'x', rules(1, Infinity)))).toBe('refused');
    expect(outcome(both.plan('b', 'y', rules(1, Infinity)))).toBe('link, without [b-x]');
    expect(both.links.map((entry) => both.isRemovable(entry))).toEqual([false, true]);
    expect(both.removableOf('source', 'a')).toEqual([]);
    expect(named(both.removableOf('source', 'b'))).toBe('b-x');
  });

  it('LM-32: two items that are linked already need no new link, whatever the rules say', () => {
    const both = table([link('a-x')]);
    const plan = both.plan('a', 'x', rules(1, 1, () => false));

    expect(outcome(plan)).toBe('linked');
    expect(plan.kind === 'linked' && plan.link).toBe(both.links[0]);
  });
});

describe('link mapper: comparing links', () => {
  it('LM-91: only the pairs count, neither the order nor the objects', () => {
    expect(pairsOf([link('a-x'), link('b-y')])).toBe(pairsOf([{ ...link('b-y') }, link('a-x')]));
    expect(pairsOf([link('a-x')])).not.toBe(pairsOf([link('x-a')]));
    expect(pairsOf([{ source: 1, target: 2 }])).not.toBe(pairsOf([{ source: '1', target: 2 }]));
    // Identifiers with the characters that separate the parts of the text.
    expect(pairsOf([{ source: 'a","b', target: 'c' }])).not.toBe(pairsOf([{ source: 'a', target: 'b","c' }]));

    const same = compareLinks([link('a-x'), link('b-y')], [{ ...link('b-y') }, { ...link('a-x') }]);
    expect(same).toEqual({ added: [], removed: [] });
  });

  it('LM-92: the difference is what came and what went', () => {
    const before = [link('a-x'), link('b-y')];
    const now = [link('b-y'), link('a-z')];
    const difference = compareLinks(before, now);

    expect(named(difference.added)).toBe('a-z');
    expect(named(difference.removed)).toBe('a-x');
    expect(difference.added[0]).toBe(now[1]);
    expect(difference.removed[0]).toBe(before[0]);
    expect([difference, difference.added, difference.removed].every((part) => Object.isFrozen(part))).toBeTrue();
  });
});
