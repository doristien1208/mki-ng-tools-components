import {
  Choices,
  FacetTable,
  FacetViewRules,
  NO_VALUES,
  choicesOf,
  countChoices,
  evaluate,
  identicalChoices,
  limitOf,
  orderBy,
  readChoices,
  readFacets,
  readItems,
  readTable,
  readValues,
  sameChoices,
  sameItems,
  viewOptions,
  withChoice,
  writeChoices,
} from './facets';
import { MkiFacetFilterFacet, MkiFacetFilterValues } from './types';

interface Book {
  readonly name: string;
  readonly genre: MkiFacetFilterValues;
  readonly language: MkiFacetFilterValues;
}

/** The books of the acceptance scenarios. */
const BOOKS: readonly Book[] = [
  { name: 'A', genre: 'Crime', language: 'English' },
  { name: 'B', genre: 'Crime', language: 'German' },
  { name: 'C', genre: 'Poetry', language: 'German' },
  { name: 'D', genre: 'Travel', language: 'French' },
  { name: 'E', genre: 'Travel', language: 'English' },
];

const FACETS: readonly MkiFacetFilterFacet<Book>[] = [
  { id: 'genre', label: 'Genre', value: (book) => book.genre },
  { id: 'language', label: 'Language', value: (book) => book.language },
];

const ORDER = orderBy('en');

const RULES: FacetViewRules = {
  chosen: NO_VALUES,
  kept: NO_VALUES,
  unavailable: 'hide',
  limit: Infinity,
  expanded: false,
  order: ORDER,
};

const names = (books: readonly Book[]): string => books.map((book) => book.name).join('');

/** What a facet shows, as a text: `!` marks a chosen option, `-` a disabled one. */
function shown<T>(table: FacetTable<T>, choices: Choices, column: number, rules: Partial<FacetViewRules> = {}): string {
  const { facet } = table.columns[column];
  const { options, beyond } = viewOptions(table.columns[column], evaluate(table, choices).counts[column], {
    ...RULES,
    chosen: choices.get(facet.id) ?? NO_VALUES,
    ...rules,
  });
  return [
    ...options.map(({ label, count, chosen, disabled }) => `${disabled ? '-' : ''}${label}${chosen ? '!' : ''} ${count}`),
    ...(beyond ? [`+${beyond}`] : []),
  ].join(', ');
}

const books = (list: readonly Book[] = BOOKS): FacetTable<Book> => readTable(list, FACETS, ORDER);

/** A table with one facet that reads the given values. */
const single = (
  values: readonly MkiFacetFilterValues[],
  facet: Partial<MkiFacetFilterFacet<MkiFacetFilterValues>> = {},
): FacetTable<MkiFacetFilterValues> =>
  readTable(values, [{ id: 'one', label: 'One', value: (value) => value, ...facet }], ORDER);

const NONE = readChoices({});

describe('facet filter: items, facets and values', () => {
  it('FF-02: a value is a string, a number or a boolean, and an item can have several', () => {
    expect([...readValues('a').values()]).toEqual(['a']);
    expect([...readValues(0).values()]).toEqual([0]);
    expect([...readValues(false).values()]).toEqual([false]);
    expect([...readValues(['b', 2, true]).values()]).toEqual(['b', 2, true]);
  });

  it('FF-02: null, undefined, an empty text, NaN and an empty list are no value', () => {
    for (const nothing of [null, undefined, '', NaN, [], [null, undefined, '', NaN]]) {
      expect(readValues(nothing).size).withContext(JSON.stringify(nothing) ?? 'undefined').toBe(0);
    }
    expect([...readValues(['a', null, 'b']).values()]).toEqual(['a', 'b']);
  });

  it('FF-02: an item without a value is in no option, and it does not match while there is a choice', () => {
    const table = books([...BOOKS, { name: 'F', genre: 'Crime', language: null }]);

    expect(shown(table, NONE, 0)).toBe('Crime 3, Poetry 1, Travel 2');
    expect(shown(table, NONE, 1)).toBe('English 2, French 1, German 2');
    expect(names(evaluate(table, NONE).matches)).toBe('ABCDEF');
    expect(names(evaluate(table, readChoices({ language: ['English', 'French', 'German'] })).matches)).toBe('ABCDE');
  });

  it('FF-03: values are compared as text', () => {
    expect([...readValues([2024, '2024', 7]).values()]).toEqual([2024, 7]);
    const table = single([2024, '2024', 2025, true, 'true']);

    expect(shown(table, NONE, 0)).toBe('2024 2, 2025 1, true 2');
    expect(evaluate(table, readChoices({ one: ['2024'] })).matches).toEqual([2024, '2024']);
    expect(evaluate(table, readChoices({ one: ['true'] })).matches).toEqual([true, 'true']);
  });

  it('FF-04: empty entries of both lists are skipped, and of two facets with the same identifier the first counts', () => {
    expect(readItems([null, 'a', undefined, 0, ''])).toEqual(['a', 0, '']);
    const second = { ...FACETS[0], label: 'Again' };
    const { facets, duplicates } = readFacets([null, FACETS[0], undefined, second, FACETS[1], second]);

    expect(facets).toEqual([FACETS[0], FACETS[1]]);
    expect(duplicates).toEqual(['genre']);
    expect(readFacets(null).facets).toEqual([]);
    expect(readFacets(undefined).facets).toEqual([]);
  });

  it('FF-05: the lists of the application are not changed', () => {
    const values = Object.freeze(['b', 'a', null]);
    const items = Object.freeze([values, null, Object.freeze(['c'])]) as readonly MkiFacetFilterValues[];
    const options = Object.freeze([Object.freeze({ value: 'c' })]);
    const table = single(readItems(items)!, Object.freeze({ options }));

    expect(shown(table, NONE, 0)).toBe('c 1, a 1, b 1');
    expect(evaluate(table, NONE).matches).toEqual([values, ['c']] as unknown as MkiFacetFilterValues[]);
  });

  it('FF-07: a list that is not there yet differs from an empty one', () => {
    expect(readItems(null)).toBeNull();
    expect(readItems(undefined)).toBeNull();
    expect(readItems([])).toEqual([]);
  });
});

describe('facet filter: options', () => {
  it('FF-10: the options are the values of the items, each of them once, as text', () => {
    expect(shown(single(['b', 'a', 'b', ['a', 'c'], 7, false]), NONE, 0)).toBe('7 1, a 2, b 2, c 1, false 1');
  });

  it('FF-10: an item with the same value twice counts once', () => {
    expect(shown(single([['a', 'a'], [1, '1']]), NONE, 0)).toBe('1 1, a 1');
  });

  it('FF-11: a list sets the order and the labels, and other values follow after it', () => {
    const table = single(['L', 'S', 'M', 'one size', 'extra', 'S'], {
      options: [{ value: 'S', label: 'Small' }, null, { value: 'M', label: 'Medium' }, { value: 'L' }, undefined],
    });

    expect(shown(table, NONE, 0)).toBe('Small 2, Medium 1, L 1, extra 1, one size 1');
  });

  it('FF-11: an entry of the list that no item has is an option with the number 0', () => {
    const table = single(['S'], { options: [{ value: 'S' }, { value: 'M', label: 'Medium' }] });

    expect(shown(table, NONE, 0, { unavailable: 'disable' })).toBe('S 1, -Medium 0');
    expect(shown(table, NONE, 0)).toBe('S 1');
  });

  it('FF-11: an entry without a value or with the same value again is skipped, and the first one counts', () => {
    const table = single([1], {
      options: [{ value: '' }, { value: '1', label: 'First' }, { value: 1, label: 'Second' }, { value: 2, label: '' }],
    });

    expect(shown(table, NONE, 0, { unavailable: 'disable' })).toBe('First 1, -2 0');
  });

  it('FF-12: labels are ordered by the rules of the language, without regard to case, and numbers by their size', () => {
    expect(shown(single(['apple', 'Zebra', 'banana', '10', '9']), NONE, 0)).toBe('9 1, 10 1, apple 1, banana 1, Zebra 1');
    expect(shown(single(['size 10', 'size 9', 'Size 2']), NONE, 0)).toBe('Size 2 1, size 9 1, size 10 1');
    for (const locale of ['sv', 'sv-SE', 'sv_SE']) {
      const swedish = readTable(['z', '\u00e4', 'a'], [{ id: 'one', label: 'One', value: (value: string) => value }], orderBy(locale));
      expect(shown(swedish, NONE, 0)).withContext(locale).toBe('a 1, z 1, \u00e4 1');
    }
    expect(shown(single(['z', '\u00e4', 'a']), NONE, 0)).toBe('a 1, \u00e4 1, z 1');
  });

  it('FF-12: labels that hardly differ keep one order, whatever the order of the items', () => {
    expect(shown(single(['NOTE', 'note', 'Note']), NONE, 0)).toBe(shown(single(['Note', 'note', 'NOTE']), NONE, 0));
    // As numbers these are equal.
    expect(shown(single(['7', '007', '07']), NONE, 0)).toBe('007 1, 07 1, 7 1');
    expect(shown(single(['07', '7', '007']), NONE, 0)).toBe('007 1, 07 1, 7 1');
  });

  it('FF-12: a locale the browser does not know falls back to another order instead of failing', () => {
    for (const locale of ['de_DE', 'x', '', 'not a locale']) {
      const table = readTable(['10', '9'], [{ id: 'one', label: 'One', value: (value: string) => value }], orderBy(locale));
      expect(shown(table, NONE, 0)).withContext(locale).toBe('9 1, 10 1');
    }
  });

  it('FF-13: neither choices nor numbers change the order', () => {
    const table = books();
    const order = (choices: Choices, column: number): string[] =>
      viewOptions(table.columns[column], evaluate(table, choices).counts[column], { ...RULES, unavailable: 'disable' }).options.map(
        ({ label }) => label,
      );

    for (const choices of [{}, { genre: ['Travel'] }, { language: ['German'] }, { genre: ['Poetry'], language: ['French'] }]) {
      expect(order(readChoices(choices), 0)).toEqual(['Crime', 'Poetry', 'Travel']);
      expect(order(readChoices(choices), 1)).toEqual(['English', 'French', 'German']);
    }
  });
});

describe('facet filter: choices', () => {
  it('FF-21: an item needs one of the chosen values of every facet that has a choice', () => {
    const matches = (choices: object): string => names(evaluate(books(), readChoices(choices)).matches);

    expect(matches({})).toBe('ABCDE');
    expect(matches({ genre: ['Crime'] })).toBe('AB');
    expect(matches({ genre: ['Crime', 'Poetry'] })).toBe('ABC');
    expect(matches({ genre: ['Crime', 'Poetry'], language: ['German'] })).toBe('BC');
    expect(matches({ genre: ['Crime', 'Poetry'], language: ['French'] })).toBe('');
  });

  it('FF-21: an item with several values is in the result once and counts for each of them', () => {
    const table = single([['Ann', 'Ben'], ['Ann'], ['Cleo']]);

    expect(shown(table, NONE, 0)).toBe('Ann 2, Ben 1, Cleo 1');
    expect(evaluate(table, readChoices({ one: ['Ann', 'Ben'] })).matches).toEqual([['Ann', 'Ben'], ['Ann']]);
  });

  it('FF-24: the reported choices leave out facets without a choice, and values nobody touched keep their order', () => {
    const [genre] = books().columns;
    const [crime, poetry] = genre.options;
    let choices = readChoices({ language: ['German', 'English'], genre: [] });
    choices = withChoice(choices, 'genre', poetry, true);
    choices = withChoice(choices, 'genre', crime, true);

    expect(writeChoices(choices)).toEqual({ language: ['German', 'English'], genre: ['Poetry', 'Crime'] });
    choices = withChoice(withChoice(choices, 'genre', poetry, false), 'genre', crime, false);
    expect(writeChoices(choices)).toEqual({ language: ['German', 'English'] });
  });

  it('FF-24: the reported choices are frozen, and the given ones are not changed', () => {
    const given = { genre: ['Crime'] };
    const choices = readChoices(given);
    const [, poetry] = books().columns[0].options;
    const changed = writeChoices(withChoice(choices, 'genre', poetry, true));

    expect(Object.isFrozen(changed) && Object.isFrozen(changed['genre'])).toBeTrue();
    expect(given).toEqual({ genre: ['Crime'] });
    expect(writeChoices(choices)).toEqual({ genre: ['Crime'] });
  });

  it('FF-24: a provided value stays as it was given, and a new one is the value of the option', () => {
    const table = single([2024, 2025]);
    const choices = withChoice(readChoices({ one: ['2024'] }), 'one', table.columns[0].options[1], true);

    expect(writeChoices(choices)).toEqual({ one: ['2024', 2025] });
  });

  it('FF-24: choices are read from what a router provides: a single value, repeated and empty ones', () => {
    expect(writeChoices(readChoices({ genre: 'Crime', language: ['German', '', 'German', null], year: undefined }))).toEqual({
      genre: ['Crime'],
      language: ['German'],
    });
    expect(readChoices(null).size).toBe(0);
    expect(readChoices(undefined).size).toBe(0);
  });

  it('FF-24: names that every object has are ordinary identifiers and values', () => {
    const facet = { id: 'constructor', label: 'One', value: (value: string) => value };
    const table = readTable(['toString', '__proto__'], [facet], ORDER);

    expect(evaluate(table, readChoices({})).matches.length).toBe(2);
    const choices = withChoice(readChoices({}), 'constructor', table.columns[0].options[0], true);
    expect(evaluate(table, choices).matches).toEqual(['__proto__']);
    expect(Object.entries(writeChoices(choices))).toEqual([['constructor', ['__proto__']]]);
  });

  it('FF-25: a choice that no item has is an option with the number 0 in its place', () => {
    const table = books();
    const choices = readChoices({ genre: ['Drama'] });

    expect(shown(table, choices, 0)).toBe('Crime 2, Drama! 0, Poetry 1, Travel 2');
    expect(shown(table, choices, 1)).toBe('');
    expect(evaluate(table, choices).matches).toEqual([]);
  });

  it('FF-25: next to a list such a choice follows after the list, among the other values', () => {
    const table = single(['S', 'b', 'd'], { options: [{ value: 'S', label: 'Small' }] });

    expect(shown(table, readChoices({ one: ['c'] }), 0)).toBe('Small 1, b 1, c! 0, d 1');
  });

  it('FF-26: choices of other facets have no effect, are not counted and stay', () => {
    const choices = readChoices({ year: [1999], genre: ['Crime'] });
    const ids = new Set(['genre', 'language']);

    expect(names(evaluate(books(), choices).matches)).toBe('AB');
    expect(countChoices(choicesOf(choices, ids, true))).toBe(1);
    expect(writeChoices(choicesOf(choices, ids, false))).toEqual({ year: [1999] });
  });

  it('FF-61: the number of choices counts every chosen option', () => {
    expect(countChoices(readChoices({}))).toBe(0);
    expect(countChoices(readChoices({ genre: ['Crime', 'Poetry'], language: ['German'] }))).toBe(3);
  });

  it('choices are the same when they have the same effect', () => {
    const one = readChoices({ a: [1, 'x'], b: ['y'] });

    expect(sameChoices(one, readChoices({ b: ['y'], a: ['x', '1'] }))).toBeTrue();
    expect(sameChoices(one, readChoices({ a: [1, 'x'] }))).toBeFalse();
    expect(sameChoices(one, readChoices({ a: [1], b: ['y'] }))).toBeFalse();
    expect(sameChoices(one, readChoices({ a: [1, 'z'], b: ['y'] }))).toBeFalse();
    expect(sameChoices(one, readChoices({ a: [1, 'x'], c: ['y'] }))).toBeFalse();
    expect(sameChoices(one, readChoices({ a: [1, 'x', 'z'], b: ['y'] }))).toBeFalse();
    expect(sameChoices(one, readChoices({ a: [1, 'x'], b: ['y'], c: ['z'] }))).toBeFalse();
  });

  it('FF-24: provided choices count as new ones when their order or the type of a value is another one', () => {
    const one = readChoices({ a: [1, 'x'], b: ['y'] });

    expect(identicalChoices(one, readChoices({ a: [1, 'x'], b: ['y'] }))).toBeTrue();
    expect(identicalChoices(one, readChoices({ a: ['1', 'x'], b: ['y'] }))).toBeFalse();
    expect(identicalChoices(one, readChoices({ a: ['x', 1], b: ['y'] }))).toBeFalse();
    expect(identicalChoices(one, readChoices({ b: ['y'], a: [1, 'x'] }))).toBeFalse();
    expect(identicalChoices(one, readChoices({ a: [1, 'x'], c: ['y'] }))).toBeFalse();
    expect(identicalChoices(one, readChoices({ a: [1, 'x'] }))).toBeFalse();
    expect(identicalChoices(readChoices({ a: [1] }), readChoices({ a: [1], b: ['y'] }))).toBeFalse();
  });

  it('lists are the same when they hold the same items in the same order', () => {
    const [a, b] = [{}, {}];

    expect(sameItems([a, b, NaN], [a, b, NaN])).toBeTrue();
    expect(sameItems([a, b], [b, a])).toBeFalse();
    expect(sameItems([a], [a, b])).toBeFalse();
    expect(sameItems<object>(null, null)).toBeTrue();
    expect(sameItems([], null)).toBeFalse();
  });
});

describe('facet filter: narrowing each other', () => {
  it('FF-30: the number of an option leaves out the choices of its own facet', () => {
    const table = books();

    expect(shown(table, readChoices({ language: ['German'] }), 0)).toBe('Crime 1, Poetry 1');
    expect(shown(table, readChoices({ language: ['German'] }), 1)).toBe('English 2, French 1, German! 2');
    expect(shown(table, readChoices({ language: ['German', 'English'] }), 0)).toBe('Crime 2, Poetry 1, Travel 1');
  });

  it('FF-31: an option with the number 0 is left out, or disabled in its place', () => {
    const german = readChoices({ language: ['German'] });

    expect(shown(books(), german, 0)).toBe('Crime 1, Poetry 1');
    expect(shown(books(), german, 0, { unavailable: 'disable' })).toBe('Crime 1, Poetry 1, -Travel 0');
  });

  it('FF-32: the order of the choices makes no difference', () => {
    const table = books();
    const forwards = readChoices({ genre: ['Poetry'], language: ['German'] });
    const backwards = readChoices({ language: ['German'], genre: ['Poetry'] });

    for (const column of [0, 1]) {
      expect(shown(table, forwards, column)).toBe(shown(table, backwards, column));
    }
    expect(names(evaluate(table, forwards).matches)).toBe('C');
    expect(names(evaluate(table, backwards).matches)).toBe('C');
  });

  it('FF-33: a chosen option is shown and can be removed, whatever its number', () => {
    const table = books();
    const dead = readChoices({ genre: ['Crime'], language: ['French'] });

    expect(shown(table, dead, 0)).toBe('Crime! 0, Travel 1');
    expect(shown(table, dead, 1)).toBe('English 1, French! 0, German 1');
    expect(shown(table, dead, 0, { unavailable: 'disable' })).toBe('Crime! 0, -Poetry 0, Travel 1');
  });

  it('FF-30, FF-21: the single pass gives what the definitions say, for many lists and choices', () => {
    // A small generator of its own, so that a failure can be repeated.
    let seed = 7;
    const random = (below: number): number => {
      seed = (seed * 48271) % 2147483647;
      return seed % below;
    };
    const some = (most: number): string[] => Array.from({ length: random(most + 1) }, () => 'abcd'[random(4)]);
    const facets = [0, 1, 2].map((place) => ({
      id: String(place),
      label: '',
      value: (item: readonly string[][]) => item[place],
    }));

    for (let round = 0; round < 300; round++) {
      const items = Array.from({ length: random(9) }, () => [some(2), some(2), some(1)]);
      const table = readTable(items, facets, ORDER);
      const choices = readChoices({ 0: some(2), 1: some(2), 2: some(1) });
      const passes = (item: readonly string[][], place: number): boolean => {
        const chosen = choices.get(String(place));
        return !chosen || item[place].some((value) => chosen.has(value));
      };
      const { matches, counts } = evaluate(table, choices);

      expect(matches).toEqual(items.filter((item) => [0, 1, 2].every((place) => passes(item, place))));
      table.columns.forEach(({ options }, place) => {
        const others = [0, 1, 2].filter((other) => other !== place);
        expect(counts[place]).toEqual(
          options.map(({ key }) => items.filter((item) => item[place].includes(key) && others.every((other) => passes(item, other))).length),
        );
      });
    }
  });

  it('FF-42: an option that is kept stays in its place and is not disabled', () => {
    const table = books();
    const german = readChoices({ language: ['German'] });
    const kept = readValues('Travel');

    expect(shown(table, german, 0, { kept })).toBe('Crime 1, Poetry 1, Travel 0');
    expect(shown(table, german, 0, { kept, unavailable: 'disable' })).toBe('Crime 1, Poetry 1, Travel 0');
    expect(shown(table, NONE, 0, { kept: readValues('Drama') })).toBe('Crime 2, Drama 0, Poetry 1, Travel 2');
  });
});

describe('facet filter: long facets', () => {
  const twenty = single(Array.from({ length: 20 }, (_, index) => index + 1));

  it('FF-50: a facet shows its first options up to the limit, or all of them', () => {
    expect(shown(twenty, NONE, 0, { limit: 3 })).toBe('1 1, 2 1, 3 1, +17');
    expect(shown(twenty, NONE, 0, { limit: 19, expanded: true })).toContain('20 1, +1');
    expect(shown(twenty, NONE, 0, { limit: 20 })).not.toContain('+');
    expect(shown(twenty, NONE, 0, { limit: Infinity, expanded: true })).not.toContain('+');
  });

  it('FF-50: only options that are shown count for the limit', () => {
    const table = readTable(
      Array.from({ length: 20 }, (_, index) => index + 1),
      [
        { id: 'number', label: 'Number', value: (item: number) => item },
        { id: 'big', label: 'Big', value: (item: number) => item > 15 },
      ],
      ORDER,
    );
    const big = readChoices({ big: [true] });

    expect(shown(table, big, 0, { limit: 8 })).toBe('16 1, 17 1, 18 1, 19 1, 20 1');
    expect(shown(table, big, 0, { limit: 3 })).toBe('16 1, 17 1, 18 1, +2');
    expect(shown(table, big, 0, { limit: 3, unavailable: 'disable' })).toBe('-1 0, -2 0, -3 0, +17');
  });

  it('FF-51: choices beyond the limit follow in their order and are not counted as hidden', () => {
    const choices = readChoices({ one: [15, 2, 12] });

    expect(shown(twenty, choices, 0, { limit: 8 })).toBe('1 1, 2! 1, 3 1, 4 1, 5 1, 6 1, 7 1, 8 1, 12! 1, 15! 1, +10');
    expect(shown(twenty, readChoices({ one: [2] }), 0, { limit: 8 })).toContain('8 1, +12');
  });

  it('FF-51: there is no button when every option beyond the limit is a choice', () => {
    expect(shown(single(['a', 'b', 'c']), readChoices({ one: ['c'] }), 0, { limit: 2 })).toBe('a 1, b 1, c! 1');
    expect(shown(single(['a', 'b', 'c']), readChoices({ one: ['c'] }), 0, { limit: 2, expanded: true })).toBe('a 1, b 1, c! 1');
  });

  it('FF-50: a limit that is no whole number from 1 counts as the closest one below, 1 at least', () => {
    expect([8, 2.9, 0, -3, NaN, 'unlimited' as const].map((limit) => limitOf(limit))).toEqual([8, 2, 1, 1, 1, Infinity]);
  });
});
