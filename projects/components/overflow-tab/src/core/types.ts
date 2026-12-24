import { TemplateRef } from '@angular/core';

/** Identifier of a tab. Unique within one strip; `1` and `'1'` are different identifiers. */
export type MkiOverflowTabId = string | number;

/** One tab of the strip. Add your own fields by extending this interface. */
export interface MkiOverflowTabItem {
  readonly id: MkiOverflowTabId;
  /** The text of the tab. It stays the accessible name of the tab while the tab does not show it. */
  readonly label: string;
  /**
   * The symbol of the tab: a text (an emoji, an icon font ligature) or a template. Only a tab
   * with an icon has a compact form. A strip with an icon template draws the icon of every tab
   * with it, and this value is then data for that template.
   */
  readonly icon?: string | TemplateRef<unknown>;
  /** A small marker such as a count. It is shown in every form of the tab. */
  readonly badge?: string | number;
  /** A disabled tab is shown and cannot be selected. */
  readonly disabled?: boolean;
  /** Accessible name of the tab. Default: the label, followed by the badge. */
  readonly ariaLabel?: string;
}

/**
 * What the strip accepts as its tabs. At run time empty entries (`null`, `undefined`) are
 * skipped instead of failing, and of two tabs with the same identifier the first one counts.
 */
export type MkiOverflowTabItems = readonly (MkiOverflowTabItem | null | undefined)[];

/** When the edge buttons appear: on devices with a pointer that can hover, always or never. */
export type MkiOverflowTabEdgeButtons = 'auto' | 'always' | 'never';

/**
 * What moving to a tab with the keyboard does: `'auto'` selects the tab at once, `'manual'`
 * only moves the focus and leaves the selection to Enter or Space.
 */
export type MkiOverflowTabActivation = 'auto' | 'manual';
