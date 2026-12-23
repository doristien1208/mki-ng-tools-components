/*
 * Public API of the tree entry point.
 *
 * Only what an application needs is exported: the tree and its template slots, the settings,
 * the data and event types, and the built-in naming strategies with the types a custom one
 * needs. The state core, the row component and everything else is internal and may change at
 * any time. `npm test` compares the exports with the snapshots `public-api.golden.ts` (names)
 * and `public-api.api.md` (declarations).
 */

// Settings.
export { provideMkiTreeConfig } from './src/config';
export type { MkiTreeConfig, MkiTreeItemsPlacement, MkiTreeLoadMoreMode } from './src/config';
export type { MkiTreeLabels } from './src/core/labels';

// The tree and its data.
export { MkiTree } from './src/tree';
export type {
  MkiTreeFlatNode,
  MkiTreeFolder,
  MkiTreeId,
  MkiTreeInitialExpansion,
  MkiTreeItem,
  MkiTreeNode,
  MkiTreeNodes,
  MkiTreePaging,
  MkiTreeSelectionMode,
} from './src/core/types';
export type {
  MkiTreeAction,
  MkiTreeActionContext,
  MkiTreeOverflow,
  MkiTreePresentation,
  MkiTreeSelectable,
  MkiTreeSortOption,
  MkiTreeSortScope,
  MkiTreeSortValue,
} from './src/tree-types';

// Events.
export type {
  MkiTreeActionEvent,
  MkiTreeCreateEvent,
  MkiTreeCreateRequest,
  MkiTreeLoadChildrenEvent,
  MkiTreeNodeEvent,
  MkiTreeRenameEvent,
  MkiTreeSortEvent,
} from './src/tree-types';

// Template slots.
export {
  MkiTreeEmptyTemplate,
  MkiTreeHeaderTemplate,
  MkiTreeIconTemplate,
  MkiTreeItemTemplate,
} from './src/templates';
export type {
  MkiTreeEmptyContext,
  MkiTreeHeaderContext,
  MkiTreeIconContext,
  MkiTreeItemContext,
} from './src/templates';

// Naming strategies.
export {
  appendSequence,
  nameForbiddenCharacters,
  nameMaxLength,
  nameRequired,
  rejectDuplicate,
} from './src/core/naming';
export type {
  MkiAppendSequenceOptions,
  MkiTreeDuplicateContext,
  MkiTreeDuplicateResult,
  MkiTreeDuplicateSetting,
  MkiTreeDuplicateStrategy,
  MkiTreeNameComparison,
  MkiTreeNameContext,
  MkiTreeNameResult,
  MkiTreeNameValidator,
} from './src/core/naming';
