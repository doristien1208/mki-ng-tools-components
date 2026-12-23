/*
 * Public API of the window entry point.
 *
 * Only what an application needs is exported: the providers and their settings, the window
 * manager and window reference, the parts used in templates, and the built-in strategies with
 * the types a custom strategy needs. Everything else is internal and may change at any time.
 * `npm test` compares the exports with the snapshots `public-api.golden.ts` (names) and
 * `public-api.api.md` (declarations).
 */

// Settings.
export { provideMkiWindowConfig } from './src/config';
export type {
  MkiWindowBoundary,
  MkiWindowConfig,
  MkiWindowDockPosition,
  MkiWindowLabels,
} from './src/config';
export { provideMkiWindowScope } from './src/providers';

// Opening and controlling windows.
export { MkiWindowLimitError, MkiWindowManager } from './src/window-manager';
export type { MkiWindowOpenOptions } from './src/window-manager';
export { MkiWindowRef } from './src/window-ref';
export type { MkiWindowEntry, MkiWindowIcon, MkiWindowInputs } from './src/window-ref';
export type {
  MkiWindowCloseGuard,
  MkiWindowInsets,
  MkiWindowPoint,
  MkiWindowRect,
  MkiWindowReopenBehavior,
  MkiWindowResizeEdge,
  MkiWindowSize,
  MkiWindowState,
} from './src/core/types';

// Used in templates.
export { MkiWindowHost } from './src/window-host';
export { MkiWindowDockItemTemplate, MkiWindowDockTemplate } from './src/window-dock';
export type { MkiWindowDockContext, MkiWindowDockItemContext } from './src/window-dock';
export { MkiWindowDragHandle } from './src/drag-handle';

// Strategies.
export {
  cascadePlacement,
  centerPlacement,
  edgePlacement,
  evictOldestUnpinned,
  rejectWhenFull,
} from './src/strategies';
export type {
  MkiWindowEvictionContext,
  MkiWindowEvictionStrategy,
  MkiWindowPlacementContext,
  MkiWindowPlacementStrategy,
} from './src/strategies';
export type { MkiCascadePlacementOptions, MkiEdgePlacementOptions } from './src/core/placement';
export type { MkiWindowEvictionDecision } from './src/core/eviction';
