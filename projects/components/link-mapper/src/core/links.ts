import {
  MkiLinkMapperCanLink,
  MkiLinkMapperDifference,
  MkiLinkMapperId,
  MkiLinkMapperItem,
  MkiLinkMapperLimit,
  MkiLinkMapperLink,
  MkiLinkMapperSide,
} from './types';

/** @internal An item as the component works with it. */
export interface LinkItem {
  readonly id: MkiLinkMapperId;
  /** The place in the list. */
  readonly index: number;
  /** The item as given in the input. */
  readonly item: MkiLinkMapperItem;
  readonly label: string;
  readonly detail: string | null;
  readonly disabled: boolean;
}

/** @internal The items of one list. */
export interface LinkItemList {
  readonly items: readonly LinkItem[];
  readonly byId: ReadonlyMap<MkiLinkMapperId, LinkItem>;
  /** Identifiers that were given more than once. Only the first item of each counts. */
  readonly duplicates: readonly MkiLinkMapperId[];
}

/** @internal What restricts the links the user can make. */
export interface LinkRules {
  /** The most links a source item can have. `Infinity`: no limit. */
  readonly perSource: number;
  /** The most links a target item can have. `Infinity`: no limit. */
  readonly perTarget: number;
  /** Decides which pairs can be linked. `null`: every pair. */
  readonly canLink: MkiLinkMapperCanLink | null;
}

/** @internal What linking two items comes to. */
export type LinkPlan =
  /** They can be linked. The links in `removed` give way. */
  | { readonly kind: 'link'; readonly removed: readonly MkiLinkMapperLink[] }
  /** They are linked already. */
  | { readonly kind: 'linked'; readonly link: MkiLinkMapperLink }
  /** They cannot be linked. */
  | { readonly kind: 'refused' };

const NO_LINKS: readonly MkiLinkMapperLink[] = Object.freeze([]);
const REFUSED: LinkPlan = Object.freeze({ kind: 'refused' });

/** @internal The two lists, in the reading direction. */
export const SIDES: readonly MkiLinkMapperSide[] = Object.freeze(['source', 'target']);

/** @internal */
export const otherSide = (side: MkiLinkMapperSide): MkiLinkMapperSide => (side === 'source' ? 'target' : 'source');

const isId = (value: unknown): value is MkiLinkMapperId =>
  typeof value === 'string' || (typeof value === 'number' && !Number.isNaN(value));

const text = (value: unknown): string => (value === null || value === undefined ? '' : String(value));

/**
 * @internal
 * Reads the items of a list without changing them. Entries that are empty or have no identifier
 * are skipped; of two items with the same identifier the first one counts.
 */
export function readLinkItems(input: unknown): LinkItemList {
  const byId = new Map<MkiLinkMapperId, LinkItem>();
  const duplicates = new Set<MkiLinkMapperId>();
  for (const entry of Array.isArray(input) ? (input as readonly unknown[]) : []) {
    if (!entry || typeof entry !== 'object') {
      continue;
    }
    const item = entry as MkiLinkMapperItem;
    const id: unknown = item.id;
    if (!isId(id)) {
      continue;
    }
    if (byId.has(id)) {
      duplicates.add(id);
      continue;
    }
    byId.set(
      id,
      Object.freeze({
        id,
        index: byId.size,
        item,
        label: text(item.label),
        detail: text(item.detail) || null,
        disabled: !!item.disabled,
      }),
    );
  }
  return Object.freeze({ items: Object.freeze([...byId.values()]), byId, duplicates: Object.freeze([...duplicates]) });
}

/** @internal Whether two lists have the same items with the same labels, whatever their order and their other fields. */
export const haveSameLabels = (one: LinkItemList, other: LinkItemList): boolean =>
  one.items.length === other.items.length && one.items.every(({ id, label }) => other.byId.get(id)?.label === label);

/** @internal A text that stands for the two ends of a link. `1` and `'1'` give different texts. */
export const pairKey = (source: MkiLinkMapperId, target: MkiLinkMapperId): string => JSON.stringify([source, target]);

const keyOf = (link: MkiLinkMapperLink): string => pairKey(link.source, link.target);

/**
 * @internal
 * Reads a list of links without changing it. The links are the objects from the input. Entries
 * that are empty or lack an end are skipped; of two links with the same ends the first one counts.
 */
export function readLinks(input: unknown): readonly MkiLinkMapperLink[] {
  const seen = new Set<string>();
  const links: MkiLinkMapperLink[] = [];
  for (const entry of Array.isArray(input) ? (input as readonly unknown[]) : []) {
    if (!entry || typeof entry !== 'object') {
      continue;
    }
    const link = entry as MkiLinkMapperLink;
    if (!isId(link.source) || !isId(link.target)) {
      continue;
    }
    const key = keyOf(link);
    if (!seen.has(key)) {
      seen.add(key);
      links.push(link);
    }
  }
  return links.length ? Object.freeze(links) : NO_LINKS;
}

/** @internal A text that is the same for two lists of links with the same pairs, whatever their order. */
export const pairsOf = (links: readonly MkiLinkMapperLink[]): string => links.map(keyOf).sort().join();

/** @internal The links `now` has more than `before`, and the ones it no longer has. */
export function compareLinks(
  before: readonly MkiLinkMapperLink[],
  now: readonly MkiLinkMapperLink[],
): MkiLinkMapperDifference {
  const missingIn = (links: readonly MkiLinkMapperLink[]): ((link: MkiLinkMapperLink) => boolean) => {
    const keys = new Set(links.map(keyOf));
    return (link) => !keys.has(keyOf(link));
  };
  return Object.freeze({
    added: Object.freeze(now.filter(missingIn(before))),
    removed: Object.freeze(before.filter(missingIn(now))),
  });
}

/** @internal A limit as a number. Whatever is not a number from 1 counts as 1, the least there is. */
export const limitOf = (limit: MkiLinkMapperLimit): number =>
  limit === 'unlimited' ? Infinity : Math.max(1, Math.floor(limit) || 1);

/**
 * @internal
 * The links together with the two lists: who is linked with whom, and what linking two items
 * would change. Immutable.
 *
 * A link can name an item that is not in its list. Such a link is kept in `links` and nowhere
 * counted as a link of the item that does exist, except where a limit is about to be exceeded:
 * it is then the first to give way.
 */
export class LinkTable {
  /** The links whose two items exist, by the identifier of the item. */
  readonly #shown: Readonly<Record<MkiLinkMapperSide, ReadonlyMap<MkiLinkMapperId, readonly MkiLinkMapperLink[]>>>;
  /** The links that name a missing item, by the identifier of the item that exists. */
  readonly #stray: Readonly<Record<MkiLinkMapperSide, ReadonlyMap<MkiLinkMapperId, readonly MkiLinkMapperLink[]>>>;

  constructor(
    readonly sources: LinkItemList,
    readonly targets: LinkItemList,
    /** Every link in its order, the ones that name a missing item included. */
    readonly links: readonly MkiLinkMapperLink[],
  ) {
    const index = (): Record<MkiLinkMapperSide, Map<MkiLinkMapperId, MkiLinkMapperLink[]>> => ({
      source: new Map(),
      target: new Map(),
    });
    const shown = index();
    const stray = index();
    for (const link of links) {
      const into = this.isWhole(link) ? shown : stray;
      for (const side of SIDES) {
        const list = into[side].get(link[side]);
        if (list) {
          list.push(link);
        } else {
          into[side].set(link[side], [link]);
        }
      }
    }
    this.#shown = shown;
    this.#stray = stray;
  }

  itemsOf(side: MkiLinkMapperSide): LinkItemList {
    return side === 'source' ? this.sources : this.targets;
  }

  /** Whether both items of a link exist. */
  isWhole(link: MkiLinkMapperLink): boolean {
    return this.sources.byId.has(link.source) && this.targets.byId.has(link.target);
  }

  /** The links of an item whose other item exists, in the order of the links. */
  linksOf(side: MkiLinkMapperSide, id: MkiLinkMapperId): readonly MkiLinkMapperLink[] {
    return this.#shown[side].get(id) ?? NO_LINKS;
  }

  /** The items an item is linked with, in the order of their list. */
  partnersOf(side: MkiLinkMapperSide, id: MkiLinkMapperId): readonly LinkItem[] {
    const other = otherSide(side);
    const { byId } = this.itemsOf(other);
    return this.linksOf(side, id)
      .map((link) => byId.get(link[other])!)
      .sort((a, b) => a.index - b.index);
  }

  /** The link between two items that exist, if there is one. */
  find(source: MkiLinkMapperId, target: MkiLinkMapperId): MkiLinkMapperLink | undefined {
    return this.linksOf('source', source).find((link) => link.target === target);
  }

  /** Whether the user can remove a link: neither of its items is disabled. */
  isRemovable(link: MkiLinkMapperLink): boolean {
    return !this.sources.byId.get(link.source)?.disabled && !this.targets.byId.get(link.target)?.disabled;
  }

  /** The links of an item that the user can see and remove. */
  removableOf(side: MkiLinkMapperSide, id: MkiLinkMapperId): readonly MkiLinkMapperLink[] {
    return this.linksOf(side, id).filter((link) => this.isRemovable(link));
  }

  /** What it comes to when the user links two items. */
  plan(source: MkiLinkMapperId, target: MkiLinkMapperId, rules: LinkRules): LinkPlan {
    const link = this.find(source, target);
    if (link) {
      return { kind: 'linked', link };
    }
    const from = this.sources.byId.get(source);
    const to = this.targets.byId.get(target);
    if (!from || !to || from.disabled || to.disabled) {
      return REFUSED;
    }
    const ofSource = this.#leaving('source', source, rules.perSource);
    const ofTarget = this.#leaving('target', target, rules.perTarget);
    if (!ofSource || !ofTarget) {
      return REFUSED;
    }
    const leaving = new Set([...ofSource, ...ofTarget]);
    if (![...leaving].every((old) => this.isRemovable(old))) {
      // A disabled item would lose a link on the way.
      return REFUSED;
    }
    // Asked last: the function of the application only sees pairs that everything else allows.
    if (rules.canLink && !rules.canLink(Object.freeze({ source: from.item, target: to.item, links: this.links }))) {
      return REFUSED;
    }
    return { kind: 'link', removed: this.links.filter((old) => leaving.has(old)) };
  }

  /**
   * The list of links after a change: without `removed`, and with `added` at the end. The links
   * that stay are the same objects in the same order.
   */
  change(added: MkiLinkMapperLink | null, removed: readonly MkiLinkMapperLink[]): readonly MkiLinkMapperLink[] {
    const gone = new Set(removed);
    const links = this.links.filter((link) => !gone.has(link));
    if (added) {
      links.push(added);
    }
    return Object.freeze(links);
  }

  /** The links of an item that have to go when it gets one more, or `null` when it cannot get one. */
  #leaving(side: MkiLinkMapperSide, id: MkiLinkMapperId, limit: number): readonly MkiLinkMapperLink[] | null {
    const shown = this.linksOf(side, id);
    const stray = this.#stray[side].get(id) ?? NO_LINKS;
    if (limit === 1) {
      return [...shown, ...stray];
    }
    const excess = shown.length + stray.length + 1 - limit;
    if (excess <= 0) {
      return NO_LINKS;
    }
    // Links to items that do not exist give way first. Which of the others should go is not known.
    return stray.length >= excess ? stray.slice(0, excess) : null;
  }
}
