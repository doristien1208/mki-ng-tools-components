/*
 * Public API of @mki-ng/components/link-mapper
 *
 * Only what applications need is exported: the component with its template slots, the settings,
 * and the types to write them in. How links are kept, measured and drawn is internal.
 */

// Component and template slots
export { MkiLinkMapper } from './src/link-mapper';
export { MkiLinkMapperEmptyTemplate, MkiLinkMapperItemTemplate } from './src/templates';
export type { MkiLinkMapperEmptyContext, MkiLinkMapperEmptyReason, MkiLinkMapperItemContext } from './src/templates';

// Settings
export { provideMkiLinkMapperConfig } from './src/config';
export type { MkiLinkMapperConfig } from './src/config';
export type { MkiLinkMapperLabels } from './src/core/labels';

// Data
export type {
  MkiLinkMapperCanLink,
  MkiLinkMapperCanLinkContext,
  MkiLinkMapperDifference,
  MkiLinkMapperEdit,
  MkiLinkMapperFilter,
  MkiLinkMapperId,
  MkiLinkMapperItem,
  MkiLinkMapperItems,
  MkiLinkMapperLimit,
  MkiLinkMapperLink,
  MkiLinkMapperLinks,
  MkiLinkMapperSelection,
  MkiLinkMapperSide,
} from './src/core/types';
