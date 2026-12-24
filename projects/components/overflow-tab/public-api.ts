/*
 * Public API of the overflow tab entry point.
 *
 * Only what an application needs is exported: the strip, its icon template slot and the
 * directive for the element that holds the view, the settings, the data types, and the
 * built-in layout strategies with the types a custom one needs. The functions that read the
 * tabs and decide the plan, and everything else, are internal and may change at any time.
 * `npm test` compares the exports with the snapshots `public-api.golden.ts` (names) and
 * `public-api.api.md` (declarations).
 */

// Settings.
export { provideMkiOverflowTabConfig } from './src/config';
export type { MkiOverflowTabConfig } from './src/config';
export type { MkiOverflowTabLabels } from './src/core/labels';

// The strip and its data.
export { MkiOverflowTab } from './src/overflow-tab';
export { MkiOverflowTabPanel } from './src/panel';
export type {
  MkiOverflowTabActivation,
  MkiOverflowTabEdgeButtons,
  MkiOverflowTabId,
  MkiOverflowTabItem,
  MkiOverflowTabItems,
} from './src/core/types';

// Template slot.
export { MkiOverflowTabIconTemplate } from './src/templates';
export type { MkiOverflowTabIconContext } from './src/templates';

// Layout strategies.
export { compactOverflow, menuOverflow, slideOverflow } from './src/core/layout';
export type {
  MkiOverflowTabForm,
  MkiOverflowTabLayoutContext,
  MkiOverflowTabPlacement,
  MkiOverflowTabSize,
  MkiOverflowTabStrategy,
} from './src/core/layout';
