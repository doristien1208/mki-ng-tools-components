import {
  MkiFacetFilterFacet,
  MkiFacetFilterLimit,
  MkiFacetFilterSelection,
  MkiFacetFilterUnavailable,
  MkiFacetFilterValue,
} from './types';

/** @internal Values under their text, in the order they were given. */
export type ValueMap = ReadonlyMap<string, MkiFacetFilterValue>;

/** @internal The chosen values under the identifier of their facet. No facet has an empty map. */
export type Choices = ReadonlyMap<string, ValueMap>;

/** @internal An option without what depends on the choices. */
export interface FacetOption {
  /** The value as text. Two values with the same key are the same value. */
  readonly key: string;
  readonly value: MkiFacetFilterValue;
  readonly label: string;
}

/** @internal Which option comes first. */
export type OptionOrder = (a: FacetOption, b: FacetOption) => number;

/** @internal A facet with its options, and which of them every item has. */
export interface FacetColumn<T> {
  readonly facet: MkiFacetFilterFacet<T>;
  /** First the options the application listed, in its order, then the others by their labels. */
  readonly options: readonly FacetOption[];
  /** How many of the options the application listed. */
  readonly listed: number;
  /** The places of the options by their keys. */
  readonly places: ReadonlyMap<string, number>;
  /** For every item, the places of the options it has. */
  readonly rows: readonly (readonly number[])[];
}

/** @internal Everything that is read from the items. It does not depend on the choices. */
export interface FacetTable<T> {
  readonly items: readonly T[];
  readonly columns: readonly FacetColumn<T>[];
}

/** @internal What the choices lead to. */
export interface FacetResult<T> {
  /** The items that match, in the order of the list. */
  readonly matches: readonly T[];
  /** For every facet and every place, the number of the option. */
  readonly counts: readonly (readonly number[])[];
}

/** @internal An option as it is shown. */
export interface OptionView extends FacetOption {
  readonly count: number;
  readonly chosen: boolean;
  /** Whether it leads to an item. */
  readonly available: boolean;
  readonly disabled: boolean;
}

/** @internal What decides which options a facet shows. */
export interface FacetViewRules {
  readonly chosen: ValueMap;
  /** Options whose choice was just removed. They stay, whatever their number and their place. */
  readonly kept: ValueMap;
  readonly unavailable: MkiFacetFilterUnavailable;
  /** `Infinity`: no limit. */
  readonly limit: number;
  /** Whether the facet shows all of its options. */
  readonly expanded: boolean;
  readonly order: OptionOrder;
}

/** @internal What a facet shows. */
export interface FacetOptionsView {
  readonly options: readonly OptionView[];
  /** How many options are there because the facet shows all of them, or would be then. */
  readonly beyond: number;
}

/** @internal */
export const NO_VALUES: ValueMap = new Map();

const isValue = (value: unknown): value is MkiFacetFilterValue =>
  typeof value === 'boolean' ||
  (typeof value === 'string' && value !== '') ||
  (typeof value === 'number' && !Number.isNaN(value));

/** @internal A limit as a number. Whatever is not a number from 1 counts as 1, the least there is. */
export const limitOf = (limit: MkiFacetFilterLimit): number =>
  limit === 'unlimited' ? Infinity : Math.max(1, Math.floor(limit) || 1);

/** @internal One or several values, each of them once. Empty entries are skipped. */
export function readValues(input: unknown): ValueMap {
  const values = new Map<string, MkiFacetFilterValue>();
  for (const value of Array.isArray(input) ? (input as readonly unknown[]) : [input]) {
    if (isValue(value) && !values.has(String(value))) {
      values.set(String(value), value);
    }
  }
  return values;
}

/** @internal The items without the empty entries. `null`: there is no list yet. */
export function readItems<T>(input: readonly (T | null | undefined)[] | null | undefined): readonly T[] | null {
  return Array.isArray(input)
    ? (input as readonly (T | null | undefined)[]).filter((item): item is T => item !== null && item !== undefined)
    : null;
}

/** @internal The facets without the empty entries. Of two with the same identifier the first one counts. */
export function readFacets<T>(input: readonly (MkiFacetFilterFacet<T> | null | undefined)[] | null | undefined): {
  readonly facets: readonly MkiFacetFilterFacet<T>[];
  /** Identifiers that were given more than once. */
  readonly duplicates: readonly string[];
} {
  const facets = new Map<string, MkiFacetFilterFacet<T>>();
  const duplicates = new Set<string>();
  for (const facet of input ?? []) {
    if (facet && facets.has(facet.id)) {
      duplicates.add(facet.id);
    } else if (facet) {
      facets.set(facet.id, facet);
    }
  }
  return { facets: [...facets.values()], duplicates: [...duplicates] };
}

/** @internal The order of labels by the rules of a language: letters before their case, numbers by their size. */
export function orderBy(locale: string): OptionOrder {
  let collator: Intl.Collator;
  try {
    collator = new Intl.Collator(locale.replace(/_/g, '-'), { numeric: true });
  } catch {
    // Not a name of a language. The order of the environment is better than none.
    collator = new Intl.Collator(undefined, { numeric: true });
  }
  return (a, b) => collator.compare(a.label, b.label) || (a.key < b.key ? -1 : 1);
}

function readColumn<T>(facet: MkiFacetFilterFacet<T>, items: readonly T[], order: OptionOrder): FacetColumn<T> {
  const listed = new Map<string, FacetOption>();
  for (const entry of facet.options ?? []) {
    const value: unknown = entry?.value;
    if (isValue(value) && !listed.has(String(value))) {
      listed.set(String(value), { key: String(value), value, label: entry!.label || String(value) });
    }
  }
  const others = new Map<string, FacetOption>();
  const found = items.map((item) => {
    const values = readValues(facet.value(item));
    for (const [key, value] of values) {
      if (!listed.has(key) && !others.has(key)) {
        others.set(key, { key, value, label: key });
      }
    }
    return [...values.keys()];
  });
  const options = [...listed.values(), ...[...others.values()].sort(order)];
  const places = new Map(options.map(({ key }, place) => [key, place]));
  return { facet, options, listed: listed.size, places, rows: found.map((keys) => keys.map((key) => places.get(key)!)) };
}

/** @internal Reads the values of all items, once for every facet. */
export function readTable<T>(
  items: readonly T[],
  facets: readonly MkiFacetFilterFacet<T>[],
  order: OptionOrder,
): FacetTable<T> {
  return { items, columns: facets.map((facet) => readColumn(facet, items, order)) };
}

/**
 * @internal
 * Works out the matching items and the number of every option in one pass over the items.
 *
 * The number of an option counts the items that match the choices of all other facets. So an
 * item that fails in no facet counts in every facet, an item that fails in exactly one counts
 * there only, and any other item counts nowhere.
 */
export function evaluate<T>({ items, columns }: FacetTable<T>, choices: Choices): FacetResult<T> {
  /** The chosen places of every facet. `null`: no choice, so no item fails there. */
  const chosen = columns.map(({ facet, places }) => {
    const values = choices.get(facet.id);
    return values ? new Set([...values.keys()].map((key) => places.get(key))) : null;
  });
  const counts = columns.map(({ options }) => new Array<number>(options.length).fill(0));
  const count = (column: number, row: number): void => {
    for (const place of columns[column].rows[row]) {
      counts[column][place]++;
    }
  };
  const matches = items.filter((_, row) => {
    let failed = -1;
    for (let column = 0; column < columns.length; column++) {
      const places = chosen[column];
      if (places && !columns[column].rows[row].some((place) => places.has(place))) {
        if (failed !== -1) {
          return false;
        }
        failed = column;
      }
    }
    if (failed !== -1) {
      count(failed, row);
      return false;
    }
    columns.forEach((_column, column) => count(column, row));
    return true;
  });
  return { matches: Object.freeze(matches), counts };
}

/** @internal Which options a facet shows, and in which state. */
export function viewOptions<T>(column: FacetColumn<T>, counts: readonly number[], rules: FacetViewRules): FacetOptionsView {
  const { chosen, kept, unavailable, limit, expanded, order } = rules;
  // A chosen value that no item has is an option like any other: otherwise the filter would be
  // in effect while nothing on the screen shows it.
  const missing = new Map<string, FacetOption>();
  for (const [key, value] of [...chosen, ...kept]) {
    if (!column.places.has(key) && !missing.has(key)) {
      missing.set(key, { key, value, label: key });
    }
  }
  const { options, listed, places } = column;
  const all = missing.size
    ? [...options.slice(0, listed), ...[...options.slice(listed), ...missing.values()].sort(order)]
    : options;

  const stays = ({ key }: FacetOption): boolean => chosen.has(key) || kept.has(key);
  const candidates = all
    .map((option): OptionView => {
      const place = places.get(option.key);
      const count = place === undefined ? 0 : counts[place];
      return {
        ...option,
        count,
        chosen: chosen.has(option.key),
        available: count > 0,
        disabled: count === 0 && !stays(option),
      };
    })
    .filter((option) => !option.disabled || unavailable === 'disable');
  const beyond = candidates.filter((option, place) => place >= limit && !stays(option)).length;
  return {
    options: expanded ? candidates : candidates.filter((option, place) => place < limit || stays(option)),
    beyond,
  };
}

/** @internal Reads choices without changing them. Facets without a choice are left out. */
export function readChoices(input: unknown): Choices {
  const choices = new Map<string, ValueMap>();
  for (const [id, given] of input && typeof input === 'object' ? Object.entries(input) : []) {
    const values = readValues(given);
    if (values.size) {
      choices.set(id, values);
    }
  }
  return choices;
}

/** @internal The choices as plain data. Frozen. */
export function writeChoices(choices: Choices): MkiFacetFilterSelection {
  return Object.freeze(
    Object.fromEntries([...choices].map(([id, values]) => [id, Object.freeze([...values.values()])] as const)),
  );
}

/** @internal The choices with one more or without one. The others keep their order, and a new one comes last. */
export function withChoice(choices: Choices, id: string, { key, value }: FacetOption, chosen: boolean): Choices {
  const values = new Map(choices.get(id));
  if (chosen) {
    values.set(key, value);
  } else {
    values.delete(key);
  }
  const changed = new Map(choices);
  if (values.size) {
    changed.set(id, values);
  } else {
    changed.delete(id);
  }
  return changed;
}

/** @internal The choices of the given facets, or the ones of all others. */
export function choicesOf(choices: Choices, ids: ReadonlySet<string>, included: boolean): Choices {
  return new Map([...choices].filter(([id]) => ids.has(id) === included));
}

/** @internal How many options are chosen. */
export const countChoices = (choices: Choices): number => [...choices.values()].reduce((sum, { size }) => sum + size, 0);

/** @internal Whether two sets of choices have the same effect. The order makes no difference. */
export function sameChoices(a: Choices, b: Choices): boolean {
  return (
    a === b ||
    (a.size === b.size &&
      [...a].every(([id, values]) => {
        const others = b.get(id);
        return others?.size === values.size && [...values.keys()].every((key) => others.has(key));
      }))
  );
}

/** @internal Whether two sets of choices are the same down to the order and the type of the values. */
export function identicalChoices(a: Choices, b: Choices): boolean {
  const entries = [...a];
  const others = [...b];
  return (
    entries.length === others.length &&
    entries.every(([id, values], index) => id === others[index][0] && sameItems([...values.values()], [...others[index][1].values()]))
  );
}

/** @internal Whether two lists hold the same items in the same order. */
export const sameItems = <T>(a: readonly T[] | null, b: readonly T[] | null): boolean =>
  a === b || (!!a && !!b && a.length === b.length && a.every((item, index) => Object.is(item, b[index])));
