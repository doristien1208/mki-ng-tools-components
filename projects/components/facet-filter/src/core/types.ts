/** What an item can have for a facet. Values are compared as text: `2024` and `'2024'` are the same value. */
export type MkiFacetFilterValue = string | number | boolean;

/**
 * One value, several values, or none. Empty entries count as none: `null`, `undefined`, an
 * empty text and `NaN`.
 */
export type MkiFacetFilterValues =
  | MkiFacetFilterValue
  | readonly (MkiFacetFilterValue | null | undefined)[]
  | null
  | undefined;

/** An option as an application describes it, to set the order and the texts of a facet. */
export interface MkiFacetFilterOption {
  readonly value: MkiFacetFilterValue;
  /** The text of the option. Default: the value as text. */
  readonly label?: string;
}

/**
 * What happens to an option that leads to no item: it is left out (`'hide'`), or it stays in
 * its place and cannot be chosen (`'disable'`).
 */
export type MkiFacetFilterUnavailable = 'hide' | 'disable';

/** How many options a facet shows at first: a whole number from 1, or no limit. */
export type MkiFacetFilterLimit = number | 'unlimited';

/** A property the items are filtered by. */
// The items of the application are typed `any` by default, so a function can read their fields directly.
export interface MkiFacetFilterFacet<T = any> {
  /** Names the facet in the choices. Of two facets with the same identifier the first one counts. */
  readonly id: string;
  /** The heading of the facet. */
  readonly label: string;
  /**
   * Reads what an item has for the facet: one value, several values, or none. It is called once
   * for every item when the items or the facets change, and must not change anything.
   */
  readonly value: (item: T) => MkiFacetFilterValues;
  /**
   * Options in the wanted order, with their texts. Values of the items that are not on the list
   * follow after it, in the order of their texts. Default: no list.
   */
  readonly options?: readonly (MkiFacetFilterOption | null | undefined)[];
  /** What happens to options that lead to no item. Default: the setting of the component. */
  readonly unavailable?: MkiFacetFilterUnavailable;
  /** How many options are shown at first. Default: the setting of the component. */
  readonly limit?: MkiFacetFilterLimit;
}

/**
 * The choices as plain data: the chosen values under the identifier of their facet. Facets
 * without a choice are left out.
 */
export type MkiFacetFilterSelection = Readonly<Record<string, readonly MkiFacetFilterValue[]>>;
