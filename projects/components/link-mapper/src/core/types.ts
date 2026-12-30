/** Identifier of an item. Unique within one list; `1` and `'1'` are different identifiers. */
export type MkiLinkMapperId = string | number;

/** One of the two lists. The source list comes first in the reading direction. */
export type MkiLinkMapperSide = 'source' | 'target';

/** Which items the lists show: every item, or only the items without a link. */
export type MkiLinkMapperFilter = 'all' | 'unlinked';

/** How many links one item can have: a whole number from 1, or no limit. */
export type MkiLinkMapperLimit = number | 'unlimited';

/** The least an item needs. Add your own fields by extending this interface. */
export interface MkiLinkMapperItem {
  readonly id: MkiLinkMapperId;
  /** The text of the item. */
  readonly label: string;
  /** A second line of text. */
  readonly detail?: string;
  /**
   * A disabled item is shown with its links. The user can neither select it nor make or remove
   * a link of it.
   */
  readonly disabled?: boolean;
}

/**
 * A link: one item of the source list and one item of the target list, named by their
 * identifiers. Add your own fields by extending this interface.
 */
export interface MkiLinkMapperLink {
  readonly source: MkiLinkMapperId;
  readonly target: MkiLinkMapperId;
}

/**
 * What the component accepts as the items of a list. At run time empty entries (`null`,
 * `undefined`) are skipped instead of failing, and of two items with the same identifier the
 * first one counts.
 */
export type MkiLinkMapperItems<D extends MkiLinkMapperItem = MkiLinkMapperItem> = readonly (
  | D
  | null
  | undefined
)[];

/**
 * What the component accepts as links. At run time empty entries are skipped, and of two links
 * with the same two ends the first one counts. A link that names an item its list does not
 * have is kept and not drawn.
 */
export type MkiLinkMapperLinks = readonly (MkiLinkMapperLink | null | undefined)[];

/** What a {@link MkiLinkMapperCanLink} function decides on. Frozen. */
// The items of the application are typed `any`, so a function can read their fields directly.
export interface MkiLinkMapperCanLinkContext<S = any, T = any> {
  /** The source item as given in the input. */
  readonly source: S;
  /** The target item as given in the input. */
  readonly target: T;
  /** The links as they are, before this one is made. */
  readonly links: readonly MkiLinkMapperLink[];
}

/**
 * Decides whether the user can link two items. It is asked for every item of the other list
 * while an item is selected, so it has to be quick and must not change anything.
 */
export type MkiLinkMapperCanLink<S = any, T = any> = (
  context: MkiLinkMapperCanLinkContext<S, T>,
) => boolean;

/** Two sets of links compared: what the later one has more, and what it no longer has. Frozen. */
export interface MkiLinkMapperDifference {
  readonly added: readonly MkiLinkMapperLink[];
  readonly removed: readonly MkiLinkMapperLink[];
}

/** One change the user made. Frozen. */
export interface MkiLinkMapperEdit extends MkiLinkMapperDifference {
  /** The complete list of links after the change. */
  readonly links: readonly MkiLinkMapperLink[];
}

/** What is selected: an item of one of the lists, or a link with its two items. Frozen. */
export type MkiLinkMapperSelection<
  S extends MkiLinkMapperItem = MkiLinkMapperItem,
  T extends MkiLinkMapperItem = MkiLinkMapperItem,
> =
  | { readonly kind: 'source'; readonly item: S }
  | { readonly kind: 'target'; readonly item: T }
  | { readonly kind: 'link'; readonly link: MkiLinkMapperLink; readonly source: S; readonly target: T };
