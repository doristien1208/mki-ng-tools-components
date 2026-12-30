/*
 * Public API of @mki-ng/components/facet-filter
 *
 * Only what applications need is exported: the component with its template slot, the settings,
 * and the types to write them in. How values are read, counted and laid out is internal.
 */

// Component and template slot
export { MkiFacetFilter } from './src/facet-filter';
export { MkiFacetFilterOptionTemplate } from './src/templates';
export type { MkiFacetFilterOptionContext } from './src/templates';

// Settings
export { provideMkiFacetFilterConfig } from './src/config';
export type { MkiFacetFilterConfig } from './src/config';
export type { MkiFacetFilterLabels } from './src/core/labels';

// Data
export type {
  MkiFacetFilterFacet,
  MkiFacetFilterLimit,
  MkiFacetFilterOption,
  MkiFacetFilterSelection,
  MkiFacetFilterUnavailable,
  MkiFacetFilterValue,
  MkiFacetFilterValues,
} from './src/core/types';
