import { Type } from '@angular/core';

export interface SiteDocPageMeta {
  readonly id: string;
  readonly path: string;
  readonly title: string;
  readonly group: 'Getting Started' | 'Components';
  readonly summary: string;
}

export interface SiteComponentMeta extends SiteDocPageMeta {
  readonly group: 'Components';
  readonly entryPoint: string;
  readonly optionalEntryPoints?: readonly string[];
  readonly status: 'ready' | 'beta';
  readonly tags: readonly string[];
  readonly loadComponent: () => Promise<Type<unknown>>;
}

export const GUIDE_PAGES: readonly SiteDocPageMeta[] = [
  {
    id: 'installation',
    path: '/docs/installation',
    title: 'Installation',
    group: 'Getting Started',
    summary: 'Install the package, include the @layer mki stylesheet, and configure Tailwind CSS v4.',
  },
  {
    id: 'styling',
    path: '/docs/styling',
    title: 'Styling & Themes',
    group: 'Getting Started',
    summary: 'Three-layer architecture, CSS custom properties, light/dark themes, and live theme mixer.',
  },
];

/**
 * Single source of truth for component pages.
 *
 * Adding a new component to this list automatically registers:
 * - its lazy-loaded route at `/components/<id>`
 * - its entry in the left sidebar under "Components"
 * - its card on the landing page showcase grid
 * - its Previous / Next pagination links
 */
export const COMPONENT_REGISTRY: readonly SiteComponentMeta[] = [
  {
    id: 'window',
    path: '/components/window',
    title: 'Window',
    group: 'Components',
    entryPoint: '@mki-ng/components/window',
    status: 'ready',
    summary: 'Movable, resizable, minimizable non-modal floating windows with zero-config auto host and scoped managers.',
    tags: ['Draggable', '8-Edge Resize', 'Dock', 'Scoped DI', 'Zoneless'],
    loadComponent: () => import('../pages/window-doc.component').then((m) => m.WindowDocComponent),
  },
  {
    id: 'tree',
    path: '/components/tree',
    title: 'Tree',
    group: 'Components',
    entryPoint: '@mki-ng/components/tree',
    optionalEntryPoints: ['@mki-ng/components/tree/dialogs'],
    status: 'ready',
    summary: 'Folder tree with Navigator and Browser presentations, sticky headers, paged loading, virtual scroll, and optional dialogs.',
    tags: ['Navigator & Browser', 'Sticky Headers', 'Virtual Scroll', 'Optional Dialogs'],
    loadComponent: () => import('../pages/tree-doc.component').then((m) => m.TreeDocComponent),
  },
  {
    id: 'overflow-tab',
    path: '/components/overflow-tab',
    title: 'Overflow Tab',
    group: 'Components',
    entryPoint: '@mki-ng/components/overflow-tab',
    status: 'ready',
    summary: 'Width-adaptive horizontal tab strip with compact, slide, and overlay menu strategies, RTL support, and touch-first scrolling.',
    tags: ['Compact / Slide / Menu', 'Touch & Wheel', 'RTL Ready', 'WAI-ARIA Tabs'],
    loadComponent: () =>
      import('../pages/overflow-tab-doc.component').then((m) => m.OverflowTabDocComponent),
  },
  {
    id: 'link-mapper',
    path: '/components/link-mapper',
    title: 'Link Mapper',
    group: 'Components',
    entryPoint: '@mki-ng/components/link-mapper',
    status: 'ready',
    summary: 'Two side-by-side lists connected by SVG bezier lines with click/drag linking, cardinality limits, original diff tracking, and RTL.',
    tags: ['Press & Drag', 'Original Diff', 'WAI-ARIA Grid', 'RTL Ready'],
    loadComponent: () =>
      import('../pages/link-mapper-doc.component').then((m) => m.LinkMapperDocComponent),
  },
  {
    id: 'facet-filter',
    path: '/components/facet-filter',
    title: 'Facet Filter',
    group: 'Components',
    entryPoint: '@mki-ng/components/facet-filter',
    status: 'ready',
    summary: 'Bidirectional multi-facet filter with single-pass cross-facet counts, calm hover layout, show-more limits, and collapsible panels.',
    tags: ['Cross-Narrowing', 'Calm Layout', 'Collapsible', 'Reactive Matches'],
    loadComponent: () =>
      import('../pages/facet-filter-doc.component').then((m) => m.FacetFilterDocComponent),
  },
];

export const ALL_DOC_PAGES: readonly SiteDocPageMeta[] = [...GUIDE_PAGES, ...COMPONENT_REGISTRY];

export function adjacentPages(currentPath: string): {
  readonly prev: SiteDocPageMeta | null;
  readonly next: SiteDocPageMeta | null;
} {
  const index = ALL_DOC_PAGES.findIndex((page) => page.path === currentPath);
  if (index < 0) {
    return { prev: null, next: null };
  }
  return {
    prev: index > 0 ? ALL_DOC_PAGES[index - 1] : null,
    next: index < ALL_DOC_PAGES.length - 1 ? ALL_DOC_PAGES[index + 1] : null,
  };
}
