import { ChangeDetectionStrategy, Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import {
  MkiFacetFilter,
  MkiFacetFilterFacet,
  MkiFacetFilterOptionTemplate,
  MkiFacetFilterSelection,
  MkiFacetFilterUnavailable,
} from '@mki-ng/components/facet-filter';

import { SiteTocService } from '../services/site-toc.service';
import { ApiRow, ApiTableComponent } from '../shared/api-table.component';
import { DocHeaderComponent } from '../shared/doc-header.component';
import { DocPagerComponent } from '../shared/doc-pager.component';
import { ExampleCardComponent, ExampleCodeTab } from '../shared/example-card.component';

interface Cartridge {
  readonly id: number;
  readonly title: string;
  readonly genre: string;
  readonly platforms: readonly string[];
  readonly era: string;
  readonly coop: boolean;
  readonly tags: readonly string[];
}

const CATALOG: readonly Cartridge[] = [
  { id: 1, title: 'Star Drifter DX', genre: 'Sci-Fi', platforms: ['Web', 'Handheld'], era: '1990s', coop: true, tags: ['pixel', 'space', 'synth', 'boss-rush'] },
  { id: 2, title: 'Dungeon Clerk', genre: 'RPG', platforms: ['Desktop', 'Handheld'], era: '2020s', coop: false, tags: ['pixel', 'turn-based', 'cozy', 'loot'] },
  { id: 3, title: 'Neon Rally 88', genre: 'Racing', platforms: ['Web', 'Desktop'], era: '1980s', coop: true, tags: ['arcade', 'synth', 'split-screen'] },
  { id: 4, title: 'Clockwork Harbor', genre: 'Puzzle', platforms: ['Web'], era: '2020s', coop: false, tags: ['cozy', 'isometric', 'minimal'] },
  { id: 5, title: 'Bit Blade Zero', genre: 'Action', platforms: ['Handheld', 'Console'], era: '1990s', coop: true, tags: ['pixel', 'boss-rush', 'retro'] },
  { id: 6, title: 'Orbital Post', genre: 'Sci-Fi', platforms: ['Desktop'], era: '2020s', coop: false, tags: ['space', 'cozy', 'narrative'] },
  { id: 7, title: 'Tactical Moss', genre: 'RPG', platforms: ['Web', 'Desktop'], era: '2010s', coop: true, tags: ['turn-based', 'isometric', 'pixel'] },
  { id: 8, title: 'Turbo Courier', genre: 'Racing', platforms: ['Handheld'], era: '1990s', coop: false, tags: ['arcade', 'retro', 'speedrun'] },
  { id: 9, title: 'Cipher Loom', genre: 'Puzzle', platforms: ['Desktop', 'Console'], era: '2010s', coop: true, tags: ['minimal', 'narrative', 'synth'] },
  { id: 10, title: 'Mecha Foundry', genre: 'Action', platforms: ['Desktop', 'Console'], era: '2020s', coop: true, tags: ['space', 'loot', 'split-screen'] },
  { id: 11, title: 'Cinder Keep', genre: 'RPG', platforms: ['Console'], era: '1990s', coop: false, tags: ['retro', 'boss-rush', 'loot'] },
  { id: 12, title: 'Glass Circuit', genre: 'Puzzle', platforms: ['Web', 'Handheld'], era: '2020s', coop: false, tags: ['minimal', 'speedrun', 'arcade'] },
];

const TAG_SWATCHES: Readonly<Record<string, string>> = {
  pixel: '#ff4d2e',
  space: '#3b82f6',
  synth: '#a855f7',
  cozy: '#10b981',
  arcade: '#f59e0b',
  retro: '#ec4899',
  minimal: '#64748b',
  loot: '#eab308',
  'boss-rush': '#ef4444',
  'turn-based': '#14b8a6',
  isometric: '#6366f1',
  narrative: '#0ea5e9',
  speedrun: '#f97316',
  'split-screen': '#84cc16',
};

@Component({
  selector: 'site-facet-filter-doc',
  imports: [
    MkiFacetFilter,
    MkiFacetFilterOptionTemplate,
    DocHeaderComponent,
    ExampleCardComponent,
    ApiTableComponent,
    DocPagerComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <site-doc-header
      kicker="COMPONENT"
      title="Facet Filter"
      entryPoint="@mki-ng/components/facet-filter"
      summary="Bidirectional multi-facet filter that extracts options from items, updates cross-facet counts in one pass, keeps checkboxes calm under the mouse pointer, and exposes reactive matches."
      [extraBadges]="['Cross-Narrowing', 'Calm Layout', 'Collapsible', 'Zoneless Ready']"
    />

    <!-- Example 1: Live Bidirectional Catalog -->
    <site-example-card
      sectionId="catalog"
      title="Bidirectional Facet Narrowing"
      description="Pick options in any order — each facet narrows every other facet in real time while leaving its own siblings selectable. Notice how upper facets hold their height while your mouse stays over the filter so checkboxes never jump."
      [codeTabs]="catalogCode"
    >
      <div cardControls class="demo-bar">
        <button
          type="button"
          class="px-btn px-btn-sm"
          [attr.aria-pressed]="unavailableMode() === 'disable'"
          (click)="unavailableMode.set(unavailableMode() === 'hide' ? 'disable' : 'hide')"
        >
          UNAVAILABLE: {{ unavailableMode().toUpperCase() }}
        </button>
        <button
          type="button"
          class="px-btn px-btn-sm"
          [attr.aria-pressed]="showCounts()"
          (click)="showCounts.set(!showCounts())"
        >
          COUNTS: {{ showCounts() ? 'ON' : 'OFF' }}
        </button>
        <button type="button" class="px-btn px-btn-sm" (click)="catalogFilter.clear()">
          CLEAR()
        </button>
        <span class="px-badge">MATCHES: {{ catalogFilter.matches().length }} / {{ catalog.length }}</span>
        <span class="px-badge">CHOSEN: {{ catalogFilter.choiceCount() }}</span>
      </div>

      <div class="catalog-grid">
        <div class="filter-pane">
          <mki-facet-filter
            #catalogFilter="mkiFacetFilter"
            style="height: 356px"
            label="Filter cartridges"
            [items]="catalog"
            [facets]="catalogFacets"
            [unavailable]="unavailableMode()"
            [counts]="showCounts()"
          />
        </div>
        <div class="results-pane">
          @if (catalogFilter.matches().length) {
            <div class="cards-grid">
              @for (item of catalogFilter.matches(); track item.id) {
                <article class="game-card">
                  <div class="game-head">
                    <span class="game-title">{{ item.title }}</span>
                    <span class="game-era">{{ item.era }}</span>
                  </div>
                  <div class="game-meta">
                    <span class="pill">{{ item.genre }}</span>
                    @for (p of item.platforms; track p) {
                      <span class="pill muted">{{ p }}</span>
                    }
                    @if (item.coop) {
                      <span class="pill accent">CO-OP</span>
                    }
                  </div>
                </article>
              }
            </div>
          } @else {
            <div class="empty-results">
              <strong>NO MATCHING CARTRIDGES</strong>
              <p>Uncheck an incompatible choice or click Clear.</p>
            </div>
          }
        </div>
      </div>
    </site-example-card>

    <!-- Example 2: Long Facets, Collapsible Panel, Controlled Selection & Custom Template -->
    <site-example-card
      sectionId="options"
      title="Long Facets, Collapsible Panel, Controlled State & Template"
      description="Test the option limit ('Show more'), collapsible toggle mode, custom option templates via mkiFacetFilterOption, stale URL values (shown with count 0 so users can clear them), compact density, and RTL."
      [codeTabs]="optionsCode"
    >
      <div cardControls class="demo-bar">
        <button
          type="button"
          class="px-btn px-btn-sm"
          [attr.aria-pressed]="collapsible()"
          (click)="toggleCollapsible()"
        >
          COLLAPSIBLE: {{ collapsible() ? 'ON' : 'OFF' }}
        </button>
        <button type="button" class="px-btn px-btn-sm" (click)="applyPreset()">
          PRESET: SCI-FI + 1990S
        </button>
        <button type="button" class="px-btn px-btn-sm" (click)="injectStale()">
          INJECT STALE CHOICE
        </button>
        <button
          type="button"
          class="px-btn px-btn-sm"
          [attr.aria-pressed]="small()"
          (click)="small.set(!small())"
        >
          SMALL (.MKI-FACET-FILTER-SM)
        </button>
        <button
          type="button"
          class="px-btn px-btn-sm"
          [attr.aria-pressed]="rtl()"
          (click)="rtl.set(!rtl())"
        >
          DIR: {{ rtl() ? 'RTL' : 'LTR' }}
        </button>
      </div>

      <div class="controlled-grid" [attr.dir]="rtl() ? 'rtl' : 'ltr'">
        <div class="filter-pane">
          <mki-facet-filter
            #controlledFilter="mkiFacetFilter"
            style="height: 310px"
            label="Catalog tags"
            [class.mki-facet-filter-sm]="small()"
            [items]="catalog"
            [facets]="tagFacets"
            [collapsible]="collapsible()"
            [(open)]="panelOpen"
            [(selection)]="controlledSelection"
          >
            <ng-template mkiFacetFilterOption let-value let-label="label" let-count="count" let-facet="facet">
              @if (facet.id === 'tags') {
                <span class="swatch-dot" [style.background]="swatchOf(value)"></span>
              }
              <span class="mki-facet-filter-label">{{ label }}</span>
              <span class="mki-facet-filter-count">{{ count }}</span>
            </ng-template>
          </mki-facet-filter>
        </div>

        <div class="state-pane">
          <div class="state-block">
            <div class="state-kicker">CONTROLLED SELECTION JSON</div>
            <pre class="state-pre">{{ selectionJson() }}</pre>
          </div>
          <div class="state-block">
            <div class="state-kicker">MATCHING ({{ controlledFilter.matches().length }})</div>
            <div class="match-list">
              @for (item of controlledFilter.matches(); track item.id) {
                <span class="match-chip">{{ item.title }}</span>
              } @empty {
                <span class="muted-note">No items match — notice stale/conflicting choices stay visible with count 0.</span>
              }
            </div>
          </div>
        </div>
      </div>
    </site-example-card>

    <!-- API Reference -->
    <section class="doc-section" id="api">
      <h2>API Reference</h2>
      <p>
        Import standalone symbols from <code>&#64;mki-ng/components/facet-filter</code>. Values are
        indexed once per <code>items</code> / <code>facets</code> change, not on every click.
      </p>

      <h3 class="doc-h3">&lt;mki-facet-filter&gt; Inputs</h3>
      <site-api-table [rows]="inputRows" />

      <h3 class="doc-h3">Outputs, Signals, Methods &amp; Config</h3>
      <site-api-table nameLabel="SYMBOL" [showDefault]="false" [rows]="outputRows" />
    </section>

    <!-- Style Contract -->
    <section class="doc-section" id="styling">
      <h2>Style Contract</h2>
      <p>
        All rules live in <code>&#64;layer mki</code>. The component animates height changes on
        <code>.mki-facet-filter-facet</code> while keeping the hovered checkbox anchored under the
        pointer.
      </p>

      <div class="px-callout">
        <strong>STYLESHEET RULES:</strong> Never override <code>.mki-facet-filter-panel[hidden]</code>
        with a higher-priority <code>display</code> rule, keep chosen/unchosen/unavailable distinct
        beyond color alone, keep options and buttons at least 24 &times; 24 px, and let
        <code>.mki-facet-filter-facets</code> scroll inside bounded heights so Clear stays visible.
      </div>

      <site-api-table nameLabel="CLASS / ATTR / TOKEN" typeLabel="KIND" [showDefault]="false" [rows]="styleRows" />
    </section>

    <site-doc-pager currentPath="/components/facet-filter" />
  `,
  styles: `
    .demo-bar {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      flex-wrap: wrap;
      width: 100%;
    }

    .catalog-grid,
    .controlled-grid {
      display: grid;
      grid-template-columns: 248px minmax(0, 1fr);
      gap: 1rem;
      width: 100%;
      align-items: start;
    }

    .filter-pane {
      padding: 0.75rem;
      background: var(--site-surface);
      border: 2px solid var(--site-border);
      box-shadow: var(--site-shadow-sm);
    }

    .results-pane,
    .state-pane {
      height: 384px;
      padding: 0.85rem;
      background: var(--site-surface);
      border: 2px solid var(--site-border);
      box-shadow: var(--site-shadow-sm);
      overflow-y: auto;
    }

    .state-pane {
      height: 338px;
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }

    .cards-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(190px, 1fr));
      gap: 0.65rem;
    }

    .game-card {
      padding: 0.65rem 0.75rem;
      background: var(--site-surface-muted);
      border: 1.5px solid var(--site-border);
    }

    .game-head {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 0.4rem;
      margin-bottom: 0.45rem;
    }

    .game-title {
      font: 700 11px / 1.3 var(--site-font-pixel);
    }

    .game-era {
      font: 600 10px / 1 var(--site-font-mono);
      color: var(--site-muted);
      flex: none;
    }

    .game-meta {
      display: flex;
      flex-wrap: wrap;
      gap: 0.3rem;
    }

    .pill {
      padding: 0.1rem 0.35rem;
      font: 600 10px / 1.2 var(--site-font-mono);
      background: var(--site-surface);
      border: 1px solid var(--site-border);
    }

    .pill.muted {
      color: var(--site-muted);
      border-color: var(--site-border-soft);
    }

    .pill.accent {
      color: var(--site-on-accent);
      background: var(--site-accent);
    }

    .empty-results {
      padding: 2rem 1rem;
      text-align: center;
      color: var(--site-muted);
    }

    .empty-results strong {
      display: block;
      margin-bottom: 0.35rem;
      font: 700 12px / 1.2 var(--site-font-pixel);
      color: var(--site-ink);
    }

    .empty-results p {
      margin: 0;
      font-size: 13px;
    }

    .swatch-dot {
      flex: none;
      width: 9px;
      height: 9px;
      margin-top: 0.3rem;
      border: 1.5px solid var(--site-border);
    }

    .state-kicker {
      font: 700 10px / 1 var(--site-font-pixel);
      color: var(--site-accent);
      margin-bottom: 0.45rem;
    }

    .state-pre {
      margin: 0;
      padding: 0.65rem 0.75rem;
      font: 12px / 1.5 var(--site-font-mono);
      color: var(--site-code-fg);
      background: var(--site-code-bg);
      border: 1.5px solid var(--site-border);
      overflow-x: auto;
    }

    .match-list {
      display: flex;
      flex-wrap: wrap;
      gap: 0.4rem;
    }

    .match-chip {
      padding: 0.2rem 0.45rem;
      font: 600 11px / 1.2 var(--site-font-mono);
      background: var(--site-surface-muted);
      border: 1.5px solid var(--site-border);
    }

    .muted-note {
      font-size: 13px;
      color: var(--site-muted);
    }

    @media (max-width: 780px) {
      .catalog-grid,
      .controlled-grid {
        grid-template-columns: 1fr;
      }

      .results-pane,
      .state-pane {
        height: auto;
        max-height: 320px;
      }
    }
  `,
})
export class FacetFilterDocComponent implements OnInit, OnDestroy {
  readonly #toc = inject(SiteTocService);

  protected readonly catalog = CATALOG;

  // Example 1
  protected readonly unavailableMode = signal<MkiFacetFilterUnavailable>('hide');
  protected readonly showCounts = signal(true);

  protected readonly catalogFacets: readonly MkiFacetFilterFacet<Cartridge>[] = [
    { id: 'genre', label: 'Genre', value: (item) => item.genre },
    { id: 'platform', label: 'Platform', value: (item) => item.platforms },
    { id: 'era', label: 'Era', value: (item) => item.era },
    {
      id: 'coop',
      label: 'Mode',
      value: (item) => item.coop,
      options: [
        { value: true, label: 'Co-op' },
        { value: false, label: 'Solo' },
      ],
    },
  ];

  // Example 2
  protected readonly tagFacets: readonly MkiFacetFilterFacet<Cartridge>[] = [
    { id: 'genre', label: 'Genre', value: (item) => item.genre },
    { id: 'era', label: 'Era', value: (item) => item.era },
    { id: 'tags', label: 'Tags', value: (item) => item.tags, limit: 5 },
  ];

  protected readonly collapsible = signal(false);
  protected readonly panelOpen = signal(true);
  protected readonly small = signal(false);
  protected readonly rtl = signal(false);
  protected readonly controlledSelection = signal<MkiFacetFilterSelection>({});

  protected readonly catalogCode: readonly ExampleCodeTab[] = [
    {
      label: 'TS',
      lang: 'ts',
      code: `import { Component } from '@angular/core';
import { MkiFacetFilter, MkiFacetFilterFacet } from '@mki-ng/components/facet-filter';

interface Cartridge {
  id: number;
  title: string;
  genre: string;
  platforms: readonly string[];
  coop: boolean;
}

@Component({
  imports: [MkiFacetFilter],
  templateUrl: './catalog.component.html',
})
export class CatalogComponent {
  readonly items: Cartridge[] = [ /* ... */ ];

  // Define facets once (not inline in the template) so values are indexed only when data changes.
  readonly facets: MkiFacetFilterFacet<Cartridge>[] = [
    { id: 'genre', label: 'Genre', value: (c) => c.genre },
    { id: 'platform', label: 'Platform', value: (c) => c.platforms },
    {
      id: 'coop',
      label: 'Mode',
      value: (c) => c.coop,
      options: [
        { value: true, label: 'Co-op' },
        { value: false, label: 'Solo' },
      ],
    },
  ];
}`,
    },
    {
      label: 'HTML',
      lang: 'html',
      code: `<mki-facet-filter
  #filter="mkiFacetFilter"
  style="height: 24rem"
  label="Filter catalog"
  [items]="items"
  [facets]="facets"
/>

<p>{{ filter.matches().length }} matching ({{ filter.choiceCount() }} active)</p>
@for (item of filter.matches(); track item.id) {
  <div>{{ item.title }}</div>
}`,
    },
  ];

  protected readonly optionsCode: readonly ExampleCodeTab[] = [
    {
      label: 'CONTROLLED',
      lang: 'html',
      code: `<!-- Collapsible automatically on small screens via a CSS media query -->
<mki-facet-filter
  class="mki-facet-filter-sm"
  [items]="items"
  [facets]="facets"
  collapsible="(max-width: 768px)"
  [(open)]="panelOpen"
  [(selection)]="selection"
/>`,
    },
    {
      label: 'TEMPLATE',
      lang: 'html',
      code: `<mki-facet-filter [items]="items" [facets]="facets">
  <ng-template mkiFacetFilterOption let-value let-label="label" let-count="count">
    <span class="dot" [style.background]="colorOf(value)"></span>
    <span class="mki-facet-filter-label">{{ label }}</span>
    <span class="mki-facet-filter-count">{{ count }}</span>
  </ng-template>
</mki-facet-filter>`,
    },
    {
      label: 'CONFIG',
      lang: 'ts',
      code: `import { provideMkiFacetFilterConfig } from '@mki-ng/components/facet-filter';

export const appConfig = {
  providers: [
    provideMkiFacetFilterConfig({
      unavailable: 'hide',
      limit: 8,
      counts: true,
      clearControl: true,
      collapsible: '(max-width: 768px)',
      labels: {
        filter: 'Filters',
        clear: 'Reset all',
      },
    }),
  ],
};`,
    },
  ];

  protected readonly inputRows: readonly ApiRow[] = [
    { name: 'items', type: 'readonly (T | null | undefined)[] | null', defaultValue: 'undefined', description: 'Client-side item list. Passing null/undefined enters data-loading while preserving choices.' },
    { name: 'facets', type: 'readonly MkiFacetFilterFacet<T>[]', defaultValue: 'undefined', description: 'Facet definitions (id, label, value extractor, optional options/limit/unavailable overrides).' },
    { name: 'selection', type: 'Record<string, MkiFacetFilterValues> | null', defaultValue: 'undefined', description: 'Omit for uncontrolled state; pass a map or null for controlled state. Supports [(selection)].' },
    { name: 'unavailable', type: "'hide' | 'disable'", defaultValue: "'hide'", description: 'Hide 0-count options or keep them in place disabled. Can be overridden per facet.' },
    { name: 'limit', type: "number | 'unlimited'", defaultValue: '8', description: 'Initial options shown per facet before the Show all toggle. Can be overridden per facet.' },
    { name: 'counts', type: 'boolean', defaultValue: 'true', description: 'Show cross-facet match count next to each option.' },
    { name: 'clearControl', type: 'boolean', defaultValue: 'true', description: 'Render the Clear button. It keeps its place and becomes visible once an option is chosen.' },
    { name: 'collapsible', type: 'boolean | string', defaultValue: 'false', description: 'Never (false), always (true), or a CSS media query string such as "(max-width: 768px)".' },
    { name: 'open', type: 'boolean', defaultValue: 'undefined', description: 'Controlled open state when collapsible is active. Supports [(open)].' },
    { name: 'label', type: 'string', defaultValue: 'from labels', description: 'Toggle button label and accessible name of the search landmark.' },
  ];

  protected readonly outputRows: readonly ApiRow[] = [
    { name: 'selectionChange', type: 'OutputEmitterRef<MkiFacetFilterSelection>', description: 'Plain serializable map of active facet ids to chosen values (ready for URL query params).' },
    { name: 'openChange', type: 'OutputEmitterRef<boolean>', description: 'Emitted when the user toggles a collapsible panel.' },
    { name: 'matches', type: 'Signal<readonly T[]>', description: 'Readonly signal returning matching items in original order, always in sync with choices.' },
    { name: 'choiceCount', type: 'Signal<number>', description: 'Total number of active choices across all facets.' },
    { name: 'clear()', type: '() => void', description: 'Removes every active choice in a single change.' },
    { name: 'mkiFacetFilterOption', type: 'Template directive', description: 'Customizes option content ({ $implicit, label, count, chosen, available, facet }). Checkbox stays.' },
    { name: 'provideMkiFacetFilterConfig()', type: '(config: MkiFacetFilterConfig) => Provider', description: 'Sets hierarchical defaults and localized labels at app, route, or component level.' },
  ];

  protected readonly styleRows: readonly ApiRow[] = [
    { name: '.mki-facet-filter, -toggle, -toggle-count, -panel, -facets, -clear', type: 'Shell & panel parts', description: 'Search landmark host, collapsible toggle button, scrollable facets wrapper, and clear control. Add .mki-facet-filter-sm for compact density.' },
    { name: '.mki-facet-filter-facet, -heading, -options, -more', type: 'Facet parts', description: 'Each facet group, heading, option stack, and show-more button.' },
    { name: '.mki-facet-filter-option, -checkbox, -content, -label, -count', type: 'Option parts', description: 'Native checkbox label row, custom-styled checkbox, label text, and tabular count.' },
    { name: 'data-active, data-collapsible, data-open, data-loading, data-expanded', type: 'Host & facet states', description: 'Reflect active filters, collapsible/open panel state, loading items, and expanded long facets.' },
    { name: 'data-chosen, data-unavailable', type: 'Option states', description: 'Active and 0-count states (a chosen 0-count option carries both attributes).' },
    { name: '--mki-facet-filter-gap / -option-height / -checkbox-size / -fg / -muted / -accent / -hover-bg / -border / -duration', type: 'CSS custom properties', description: 'Spacing, checkbox sizing, colors, and calm-layout height transition duration.' },
  ];

  ngOnInit(): void {
    this.#toc.setHeadings([
      { id: 'catalog', label: 'Bidirectional Narrowing' },
      { id: 'options', label: 'Limits & Controlled' },
      { id: 'api', label: 'API Reference' },
      { id: 'styling', label: 'Style Contract' },
    ]);
  }

  ngOnDestroy(): void {
    this.#toc.clear();
  }

  protected toggleCollapsible(): void {
    const next = !this.collapsible();
    this.collapsible.set(next);
    if (next) {
      this.panelOpen.set(true);
    }
  }

  protected applyPreset(): void {
    this.controlledSelection.set({ genre: ['Sci-Fi'], era: ['1990s'] });
  }

  protected injectStale(): void {
    this.controlledSelection.set({ genre: ['Mystery'], tags: ['pixel'] });
  }

  protected selectionJson(): string {
    return JSON.stringify(this.controlledSelection(), null, 2);
  }

  protected swatchOf(value: unknown): string {
    return TAG_SWATCHES[String(value)] ?? '#888888';
  }
}
