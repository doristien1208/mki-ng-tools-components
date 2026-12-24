import { MkiOverflowTabId, MkiOverflowTabItem } from './types';

/** @internal A tab as the strip works with it. */
export interface OverflowTab {
  readonly id: MkiOverflowTabId;
  /** The tab as given in the input. */
  readonly item: MkiOverflowTabItem;
  readonly label: string;
  /** The icon as given: a text, a template, or nothing. */
  readonly icon: unknown;
  readonly badge: string | null;
  readonly disabled: boolean;
  readonly ariaLabel: string | null;
}

/** @internal */
export interface OverflowTabList {
  readonly tabs: readonly OverflowTab[];
  /** Identifiers that were given more than once. Only the first tab of each counts. */
  readonly duplicates: readonly MkiOverflowTabId[];
}

const NO_TABS: OverflowTabList = Object.freeze({ tabs: Object.freeze([]), duplicates: Object.freeze([]) });

const isId = (value: unknown): value is MkiOverflowTabId =>
  typeof value === 'string' || (typeof value === 'number' && !Number.isNaN(value));

const text = (value: unknown): string => (value === null || value === undefined ? '' : String(value));

/**
 * @internal
 * Reads the list of tabs without changing it. Entries that are empty or have no identifier are
 * skipped; of two tabs with the same identifier the first one counts.
 */
export function readOverflowTabs(input: unknown): OverflowTabList {
  if (!Array.isArray(input) || !input.length) {
    return NO_TABS;
  }
  const seen = new Set<MkiOverflowTabId>();
  const duplicates = new Set<MkiOverflowTabId>();
  const tabs: OverflowTab[] = [];
  for (const entry of input as readonly unknown[]) {
    if (!entry || typeof entry !== 'object') {
      continue;
    }
    const item = entry as MkiOverflowTabItem;
    const id: unknown = item.id;
    if (!isId(id)) {
      continue;
    }
    if (seen.has(id)) {
      duplicates.add(id);
      continue;
    }
    seen.add(id);
    const badge = text(item.badge);
    const ariaLabel = text(item.ariaLabel);
    tabs.push(
      Object.freeze({
        id,
        item,
        label: text(item.label),
        icon: item.icon,
        badge: badge === '' ? null : badge,
        disabled: !!item.disabled,
        ariaLabel: ariaLabel === '' ? null : ariaLabel,
      }),
    );
  }
  return Object.freeze({ tabs: Object.freeze(tabs), duplicates: Object.freeze([...duplicates]) });
}

/** @internal The tab with this identifier, when the user could select it. */
export function selectableTab(
  tabs: readonly OverflowTab[],
  id: MkiOverflowTabId | null | undefined,
): OverflowTab | undefined {
  return id === null || id === undefined ? undefined : tabs.find((tab) => tab.id === id && !tab.disabled);
}

/** @internal The first tab that can be selected. */
export function firstSelectableTab(tabs: readonly OverflowTab[]): MkiOverflowTabId | null {
  return tabs.find((tab) => !tab.disabled)?.id ?? null;
}

/**
 * @internal
 * The tab that takes over when the selected tab can no longer be selected: the next tab that
 * can be selected, or the previous one when there is none after it. "Next" and "previous" are
 * counted from the place of the lost tab: its place in the new list when it is still there,
 * otherwise the place it had in the list before.
 */
export function takeOverTab(
  previous: readonly OverflowTab[],
  next: readonly OverflowTab[],
  lost: MkiOverflowTabId,
): MkiOverflowTabId | null {
  const here = next.findIndex((tab) => tab.id === lost);
  if (here >= 0) {
    return (
      next.slice(here + 1).find((tab) => !tab.disabled)?.id ??
      next
        .slice(0, here)
        .reverse()
        .find((tab) => !tab.disabled)?.id ??
      null
    );
  }
  const before = previous.findIndex((tab) => tab.id === lost);
  if (before < 0) {
    return firstSelectableTab(next);
  }
  const candidate = (tab: OverflowTab): MkiOverflowTabId | undefined => selectableTab(next, tab.id)?.id;
  for (let index = before + 1; index < previous.length; index++) {
    const id = candidate(previous[index]);
    if (id !== undefined) {
      return id;
    }
  }
  for (let index = before - 1; index >= 0; index--) {
    const id = candidate(previous[index]);
    if (id !== undefined) {
      return id;
    }
  }
  // None of the tabs of the list before is left: the list was replaced.
  return firstSelectableTab(next);
}
