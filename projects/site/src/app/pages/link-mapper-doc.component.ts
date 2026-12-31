import { ChangeDetectionStrategy, Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import {
  MkiLinkMapper,
  MkiLinkMapperCanLink,
  MkiLinkMapperEdit,
  MkiLinkMapperItem,
  MkiLinkMapperItemTemplate,
  MkiLinkMapperLimit,
  MkiLinkMapperLink,
  MkiLinkMapperSelection,
} from '@mki-ng/components/link-mapper';

import { SiteTocService } from '../services/site-toc.service';
import { ApiRow, ApiTableComponent } from '../shared/api-table.component';
import { DocHeaderComponent } from '../shared/doc-header.component';
import { DocPagerComponent } from '../shared/doc-pager.component';
import { ExampleCardComponent, ExampleCodeTab } from '../shared/example-card.component';

interface TypedItem extends MkiLinkMapperItem {
  readonly kind: 'text' | 'number' | 'date';
}

const IMPORT_COLUMNS: readonly MkiLinkMapperItem[] = [
  { id: 'c-name', label: 'Full Name', detail: 'Ada Lovelace' },
  { id: 'c-email', label: 'Email', detail: 'ada@example.com' },
  { id: 'c-work', label: 'Work Phone', detail: '+44 20 7946 0100' },
  { id: 'c-mobile', label: 'Mobile Phone', detail: '+44 7700 900123' },
  { id: 'c-region', label: 'Country', detail: 'United Kingdom' },
  { id: 'c-legacy', label: 'Legacy ID', detail: 'Locked field', disabled: true },
];

const SCHEMA_FIELDS: readonly MkiLinkMapperItem[] = [
  { id: 'f-name', label: 'contact_name', detail: 'Primary display name' },
  { id: 'f-email', label: 'email_address', detail: 'Unique login email' },
  { id: 'f-phones', label: 'phone_numbers', detail: 'Accepts multiple columns' },
  { id: 'f-region', label: 'country_code', detail: 'ISO-3166 region' },
  { id: 'f-ext', label: 'external_key', detail: 'Immutable sync key' },
];

const INITIAL_SAVED: readonly MkiLinkMapperLink[] = [
  { source: 'c-name', target: 'f-name' },
  { source: 'c-work', target: 'f-phones' },
  { source: 'c-legacy', target: 'f-ext' },
];

const TYPED_SOURCES: readonly TypedItem[] = [
  { id: 's-title', label: 'order_title', detail: 'Sample: Arcade Kit', kind: 'text' },
  { id: 's-sku', label: 'sku_code', detail: 'Sample: PIX-042', kind: 'text' },
  { id: 's-qty', label: 'quantity', detail: 'Sample: 12', kind: 'number' },
  { id: 's-price', label: 'unit_price', detail: 'Sample: 49.00', kind: 'number' },
  { id: 's-created', label: 'created_at', detail: 'Sample: 2026-12-30', kind: 'date' },
];

const TYPED_TARGETS: readonly TypedItem[] = [
  { id: 't-name', label: 'Name', kind: 'text' },
  { id: 't-code', label: 'Reference Code', kind: 'text' },
  { id: 't-amount', label: 'Numeric Value', kind: 'number' },
  { id: 't-date', label: 'Timestamp', kind: 'date' },
];

const COMPACT_SOURCES: readonly MkiLinkMapperItem[] = [
  { id: 'src-1', label: 'Source Alpha', detail: 'Origin A' },
  { id: 'src-2', label: 'Source Beta', detail: 'Origin B' },
  { id: 'src-3', label: 'Source Gamma', detail: 'Origin C' },
];

const COMPACT_TARGETS: readonly MkiLinkMapperItem[] = [
  { id: 'tgt-1', label: 'Target One', detail: 'Slot 1' },
  { id: 'tgt-2', label: 'Target Two', detail: 'Slot 2' },
  { id: 'tgt-3', label: 'Target Three', detail: 'Slot 3' },
];

@Component({
  selector: 'site-link-mapper-doc',
  imports: [
    MkiLinkMapper,
    MkiLinkMapperItemTemplate,
    DocHeaderComponent,
    ExampleCardComponent,
    ApiTableComponent,
    DocPagerComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <site-doc-header
      kicker="COMPONENT"
      title="Link Mapper"
      entryPoint="@mki-ng/components/link-mapper"
      summary="Two side-by-side lists whose items users connect with SVG bezier lines via clicking, dragging, or keyboard navigation, with cardinality limits, diff tracking, and RTL support."
      [extraBadges]="['Press & Drag', 'Original Diff', 'WAI-ARIA Grid', 'Zoneless Ready']"
    />

    <!-- Example 1: Interactive Mapping & Original Diff -->
    <site-example-card
      sectionId="mapping"
      title="Field Mapping & Diff Tracking"
      description="Click two items or drag a line between them in either direction. Compare against saved original links to mark changes with dashed lines and rotated anchors, or filter to unlinked items."
      [codeTabs]="mappingCode"
    >
      <div cardControls class="demo-bar">
        <button type="button" class="px-btn px-btn-sm px-btn-primary" (click)="saveOriginal()">
          SAVE AS ORIGINAL
        </button>
        <button type="button" class="px-btn px-btn-sm" (click)="resetLinks()">
          RESET
        </button>
        <span class="px-badge">
          DIFF: +{{ mapper.difference().added.length }} / -{{ mapper.difference().removed.length }}
        </span>
        @if (lastEdit()) {
          <span class="px-badge">{{ lastEdit() }}</span>
        }
        @if (selectionLabel()) {
          <span class="px-badge">SEL: {{ selectionLabel() }}</span>
        }
      </div>

      <div class="mapper-shell">
        <mki-link-mapper
          #mapper="mkiLinkMapper"
          style="height: 296px"
          label="CSV columns to schema fields"
          sourcesLabel="CSV Columns"
          targetsLabel="Schema Fields"
          [sources]="importColumns"
          [targets]="schemaFields"
          [original]="savedLinks()"
          [(links)]="currentLinks"
          (edit)="onEdit($event)"
          (selectionChange)="onSelect($event)"
        />
      </div>
    </site-example-card>

    <!-- Example 2: Limits, canLink Guard & Custom Item Template -->
    <site-example-card
      sectionId="rules"
      title="Cardinality Limits, canLink Guard & Item Template"
      description="Configure linksPerSource and linksPerTarget independently, restrict valid pairs with a pure canLink predicate (incompatible items dim automatically), and customize row content via mkiLinkMapperItem."
      [codeTabs]="rulesCode"
    >
      <div cardControls class="demo-bar">
        <button
          type="button"
          class="px-btn px-btn-sm"
          [attr.aria-pressed]="limitMode() === 'many-to-one'"
          (click)="limitMode.set('many-to-one')"
        >
          N:1 (DEFAULT)
        </button>
        <button
          type="button"
          class="px-btn px-btn-sm"
          [attr.aria-pressed]="limitMode() === 'one-to-one'"
          (click)="limitMode.set('one-to-one')"
        >
          1:1 PAIRING
        </button>
        <button
          type="button"
          class="px-btn px-btn-sm"
          [attr.aria-pressed]="limitMode() === 'max-two'"
          (click)="limitMode.set('max-two')"
        >
          MAX 2 / TARGET
        </button>
        <button
          type="button"
          class="px-btn px-btn-sm"
          [attr.aria-pressed]="typeGuard()"
          (click)="typeGuard.set(!typeGuard())"
        >
          TYPE GUARD: {{ typeGuard() ? 'ON' : 'OFF' }}
        </button>
      </div>

      <div class="mapper-shell">
        <mki-link-mapper
          style="height: 274px"
          label="Typed field mapper"
          sourcesLabel="Payload Keys"
          targetsLabel="Model Fields"
          [sources]="typedSources"
          [targets]="typedTargets"
          [linksPerSource]="1"
          [linksPerTarget]="linksPerTarget()"
          [canLink]="activeCanLink()"
          [(links)]="typedLinks"
        >
          <ng-template mkiLinkMapperItem let-item let-partners="partners">
            <div class="typed-row">
              <span class="typed-label">{{ item.label }}</span>
              <span class="typed-chip" [attr.data-kind]="item.kind">{{ item.kind.toUpperCase() }}</span>
              @if (partners.length) {
                <span class="typed-count">{{ partners.length }}</span>
              }
            </div>
          </ng-template>
        </mki-link-mapper>
      </div>
    </site-example-card>

    <!-- Example 3: Read-only, Small Density, Bar Controls & RTL -->
    <site-example-card
      sectionId="modes"
      title="Read-Only, Density & Right-to-Left"
      description="Read-only preserves selection so users can inspect connections without editing. Toggle compact density, hint/filter visibility, or flip to RTL."
      [codeTabs]="modesCode"
    >
      <div cardControls class="demo-bar">
        <button
          type="button"
          class="px-btn px-btn-sm"
          [attr.aria-pressed]="isReadonly()"
          (click)="isReadonly.set(!isReadonly())"
        >
          READONLY: {{ isReadonly() ? 'ON' : 'OFF' }}
        </button>
        <button
          type="button"
          class="px-btn px-btn-sm"
          [attr.aria-pressed]="small()"
          (click)="small.set(!small())"
        >
          SMALL (.MKI-LINK-MAPPER-SM)
        </button>
        <button
          type="button"
          class="px-btn px-btn-sm"
          [attr.aria-pressed]="rtl()"
          (click)="rtl.set(!rtl())"
        >
          DIR: {{ rtl() ? 'RTL' : 'LTR' }}
        </button>
        <button
          type="button"
          class="px-btn px-btn-sm"
          [attr.aria-pressed]="showBar()"
          (click)="showBar.set(!showBar())"
        >
          HINT &amp; FILTER: {{ showBar() ? 'ON' : 'OFF' }}
        </button>
      </div>

      <div class="mapper-shell" [attr.dir]="rtl() ? 'rtl' : 'ltr'">
        <mki-link-mapper
          style="height: 224px"
          label="Compact mapper"
          [class.mki-link-mapper-sm]="small()"
          [sources]="compactSources"
          [targets]="compactTargets"
          [readonly]="isReadonly()"
          [hint]="showBar()"
          [filterControl]="showBar()"
          [(links)]="compactLinks"
        />
      </div>
    </site-example-card>

    <!-- API Reference -->
    <section class="doc-section" id="api">
      <h2>API Reference</h2>
      <p>
        Import standalone symbols from <code>&#64;mki-ng/components/link-mapper</code>. Every input
        array is read-only and compared by reference; untouched link objects keep their identity and
        extra properties across edits.
      </p>

      <h3 class="doc-h3">&lt;mki-link-mapper&gt; Inputs</h3>
      <site-api-table [rows]="inputRows" />

      <h3 class="doc-h3">Outputs, Signals, Templates &amp; Config</h3>
      <site-api-table nameLabel="SYMBOL" [showDefault]="false" [rows]="outputRows" />
    </section>

    <!-- Style Contract -->
    <section class="doc-section" id="styling">
      <h2>Style Contract</h2>
      <p>
        All rules live in <code>&#64;layer mki</code>. The component measures anchor coordinates
        live, so anchors can have any size or placement — or be omitted completely.
      </p>

      <div class="px-callout">
        <strong>STYLESHEET RULES:</strong> Keep <code>.mki-link-mapper-item-remove</code> hidden
        with <code>visibility: hidden</code> (never opacity-only) when inactive so touch taps cannot
        delete links accidentally, keep linked/unlinked/changed distinguishable by shape as well as
        color, and keep interactive targets at least 24 &times; 24 px.
      </div>

      <site-api-table nameLabel="CLASS / ATTR / TOKEN" typeLabel="KIND" [showDefault]="false" [rows]="styleRows" />
    </section>

    <site-doc-pager currentPath="/components/link-mapper" />
  `,
  styles: `
    .demo-bar {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      flex-wrap: wrap;
      width: 100%;
    }

    .mapper-shell {
      width: 100%;
      padding: 0.85rem;
      background: var(--site-surface);
      border: 2px solid var(--site-border);
      box-shadow: var(--site-shadow-sm);
    }

    .typed-row {
      display: flex;
      align-items: center;
      gap: 0.45rem;
      min-width: 0;
    }

    .typed-label {
      flex: 1 1 auto;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-weight: 600;
    }

    .typed-chip {
      flex: none;
      padding: 0.08rem 0.35rem;
      font: 700 9px / 1.2 var(--site-font-pixel);
      border: 1.5px solid var(--site-border);
      background: var(--site-surface-muted);
    }

    .typed-chip[data-kind='number'] {
      border-color: var(--site-accent);
      color: var(--site-accent);
    }

    .typed-count {
      flex: none;
      font: 600 11px / 1 var(--site-font-mono);
      color: var(--site-muted);
    }
  `,
})
export class LinkMapperDocComponent implements OnInit, OnDestroy {
  readonly #toc = inject(SiteTocService);

  // Example 1
  protected readonly importColumns = IMPORT_COLUMNS;
  protected readonly schemaFields = SCHEMA_FIELDS;
  protected readonly savedLinks = signal<readonly MkiLinkMapperLink[]>(INITIAL_SAVED);
  protected readonly currentLinks = signal<readonly MkiLinkMapperLink[]>([
    ...INITIAL_SAVED,
    { source: 'c-mobile', target: 'f-phones' },
  ]);
  protected readonly lastEdit = signal('');
  protected readonly selectionLabel = signal('');

  // Example 2
  protected readonly typedSources = TYPED_SOURCES;
  protected readonly typedTargets = TYPED_TARGETS;
  protected readonly typedLinks = signal<readonly MkiLinkMapperLink[]>([
    { source: 's-title', target: 't-name' },
    { source: 's-qty', target: 't-amount' },
  ]);
  protected readonly limitMode = signal<'many-to-one' | 'one-to-one' | 'max-two'>('many-to-one');
  protected readonly typeGuard = signal(true);

  readonly #matchKind: MkiLinkMapperCanLink<TypedItem, TypedItem> = ({ source, target }) =>
    source.kind === target.kind;

  protected readonly linksPerTarget = computed<MkiLinkMapperLimit>(() => {
    const mode = this.limitMode();
    return mode === 'one-to-one' ? 1 : mode === 'max-two' ? 2 : 'unlimited';
  });

  protected readonly activeCanLink = computed<MkiLinkMapperCanLink<TypedItem, TypedItem> | undefined>(() =>
    this.typeGuard() ? this.#matchKind : undefined,
  );

  // Example 3
  protected readonly compactSources = COMPACT_SOURCES;
  protected readonly compactTargets = COMPACT_TARGETS;
  protected readonly compactLinks = signal<readonly MkiLinkMapperLink[]>([
    { source: 'src-1', target: 'tgt-1' },
    { source: 'src-2', target: 'tgt-3' },
  ]);
  protected readonly isReadonly = signal(true);
  protected readonly small = signal(false);
  protected readonly rtl = signal(false);
  protected readonly showBar = signal(true);

  protected readonly mappingCode: readonly ExampleCodeTab[] = [
    {
      label: 'TS',
      lang: 'ts',
      code: `import { Component, signal } from '@angular/core';
import {
  MkiLinkMapper,
  MkiLinkMapperItem,
  MkiLinkMapperLink,
} from '@mki-ng/components/link-mapper';

@Component({
  imports: [MkiLinkMapper],
  templateUrl: './import-mapper.component.html',
})
export class ImportMapperComponent {
  readonly columns: MkiLinkMapperItem[] = [
    { id: 'c-name', label: 'Full Name', detail: 'Ada Lovelace' },
    { id: 'c-work', label: 'Work Phone', detail: '+44 20 7946 0100' },
    { id: 'c-mobile', label: 'Mobile Phone', detail: '+44 7700 900123' },
  ];

  readonly fields: MkiLinkMapperItem[] = [
    { id: 'f-name', label: 'contact_name' },
    { id: 'f-phones', label: 'phone_numbers', detail: 'Accepts multiple columns' },
  ];

  readonly saved = signal<readonly MkiLinkMapperLink[]>([
    { source: 'c-name', target: 'f-name' },
  ]);
  readonly links = signal<readonly MkiLinkMapperLink[]>([
    { source: 'c-name', target: 'f-name' },
    { source: 'c-work', target: 'f-phones' },
  ]);
}`,
    },
    {
      label: 'HTML',
      lang: 'html',
      code: `<mki-link-mapper
  #mapper="mkiLinkMapper"
  style="height: 20rem"
  label="CSV columns to schema fields"
  sourcesLabel="CSV Columns"
  targetsLabel="Schema Fields"
  [sources]="columns"
  [targets]="fields"
  [original]="saved()"
  [(links)]="links"
/>

<p>
  Added: {{ mapper.difference().added.length }},
  Removed: {{ mapper.difference().removed.length }}
</p>`,
    },
  ];

  protected readonly rulesCode: readonly ExampleCodeTab[] = [
    {
      label: 'LIMITS',
      lang: 'html',
      code: `<!-- Strict 1-to-1 pairing: new link replaces existing links on both ends -->
<mki-link-mapper
  [sources]="sources"
  [targets]="targets"
  [linksPerSource]="1"
  [linksPerTarget]="1"
  [(links)]="links"
/>

<!-- Target cap above 1: refuses further links once 2 are reached -->
<mki-link-mapper
  [sources]="sources"
  [targets]="targets"
  [linksPerSource]="1"
  [linksPerTarget]="2"
  [(links)]="links"
/>`,
    },
    {
      label: 'CANLINK',
      lang: 'ts',
      code: `import { MkiLinkMapperCanLink, MkiLinkMapperItem } from '@mki-ng/components/link-mapper';

interface TypedItem extends MkiLinkMapperItem {
  readonly kind: 'text' | 'number' | 'date';
}

// Asked for every item of the other list while linking: keep it pure and fast.
const matchKind: MkiLinkMapperCanLink<TypedItem, TypedItem> = ({ source, target }) =>
  source.kind === target.kind;`,
    },
    {
      label: 'TEMPLATE',
      lang: 'html',
      code: `<mki-link-mapper [sources]="sources" [targets]="targets" [(links)]="links">
  <ng-template mkiLinkMapperItem let-item let-side="side" let-partners="partners">
    <span>{{ item.label }}</span>
    <span class="badge">{{ item.kind }}</span>
  </ng-template>
</mki-link-mapper>`,
    },
  ];

  protected readonly modesCode: readonly ExampleCodeTab[] = [
    {
      label: 'OPTIONS',
      lang: 'html',
      code: `<div dir="rtl">
  <mki-link-mapper
    class="mki-link-mapper-sm"
    style="height: 16rem"
    [sources]="sources"
    [targets]="targets"
    [readonly]="true"
    [hint]="false"
    [filterControl]="false"
    [(links)]="links"
  />
</div>`,
    },
    {
      label: 'CONFIG',
      lang: 'ts',
      code: `import { provideMkiLinkMapperConfig } from '@mki-ng/components/link-mapper';

export const appConfig = {
  providers: [
    provideMkiLinkMapperConfig({
      linksPerSource: 1,
      linksPerTarget: 'unlimited',
      filterControl: true,
      hint: true,
      labels: {
        sources: 'Columns',
        targets: 'Fields',
      },
    }),
  ],
};`,
    },
  ];

  protected readonly inputRows: readonly ApiRow[] = [
    { name: 'sources, targets', type: 'MkiLinkMapperItems<S | T>', defaultValue: 'undefined', description: 'Flat item lists (id, label, detail?, disabled?). Generic fields carry into templates and canLink.' },
    { name: 'links', type: 'MkiLinkMapperLinks | null', defaultValue: 'undefined', description: 'Omit for uncontrolled state; pass an array or null for controlled state. Supports [(links)].' },
    { name: 'original', type: 'MkiLinkMapperLinks | null', defaultValue: 'undefined', description: 'Saved baseline links for diff highlighting and difference() signal.' },
    { name: 'linksPerSource', type: "number | 'unlimited'", defaultValue: '1', description: 'Max links per source item. Limit 1 replaces old links; limits > 1 refuse once full.' },
    { name: 'linksPerTarget', type: "number | 'unlimited'", defaultValue: "'unlimited'", description: 'Max links per target item.' },
    { name: 'canLink', type: 'MkiLinkMapperCanLink<S, T>', defaultValue: 'undefined', description: 'Pure predicate ({ source, target, links }) => boolean restricting new user links.' },
    { name: 'filter', type: "'all' | 'unlinked'", defaultValue: 'undefined', description: 'Controlled filter mode. Supports [(filter)]. Changed items remain visible until re-filtered.' },
    { name: 'filterControl, hint', type: 'boolean', defaultValue: 'true', description: 'Show or hide the filter toggle buttons and contextual hint line.' },
    { name: 'readonly', type: 'boolean', defaultValue: 'false', description: 'Disables creating and removing links while keeping selection, scrolling, and filtering active.' },
    { name: 'sourcesLabel, targetsLabel', type: 'string', defaultValue: 'from labels', description: 'List headings shown above the source and target lists.' },
    { name: 'label', type: 'string', defaultValue: 'undefined', description: 'Accessible name of the component group.' },
  ];

  protected readonly outputRows: readonly ApiRow[] = [
    { name: 'linksChange', type: 'OutputEmitterRef<readonly MkiLinkMapperLink[]>', description: 'Emitted with the full updated link list on every user edit.' },
    { name: 'edit', type: 'OutputEmitterRef<MkiLinkMapperEdit>', description: 'Emitted right after linksChange with { links, added, removed }.' },
    { name: 'filterChange', type: 'OutputEmitterRef<MkiLinkMapperFilter>', description: 'Emitted when the user switches the filter.' },
    { name: 'selectionChange', type: 'OutputEmitterRef<MkiLinkMapperSelection<S, T> | null>', description: 'Emitted when an item or link is selected or cleared.' },
    { name: 'difference', type: 'Signal<MkiLinkMapperDifference>', description: 'Readonly signal exposing { added, removed } relative to [original].' },
    { name: 'mkiLinkMapperItem / Empty', type: 'Template directives', description: 'Customize item row content ({ $implicit, side, partners, changed }) or empty list states.' },
    { name: 'provideMkiLinkMapperConfig()', type: '(config: MkiLinkMapperConfig) => Provider', description: 'Sets hierarchical defaults and localized labels at app, route, or component level.' },
  ];

  protected readonly styleRows: readonly ApiRow[] = [
    { name: '.mki-link-mapper, -bar, -body, -list, -item, -anchor', type: 'Layout & item parts', description: 'Core flex/grid container, headings, scrollable lists, rows, and gutter-side anchors. Add .mki-link-mapper-sm for compact density.' },
    { name: '.mki-link-mapper-gutter, -lines, -line, -line-remove, -item-remove', type: 'Gutter & controls', description: 'SVG curve canvas, individual link paths, floating line remove button, and per-item remove button.' },
    { name: 'data-filter, data-readonly, data-linking, data-dragging', type: 'Host states', description: 'Runtime states on <mki-link-mapper> for cursor and layout styling.' },
    { name: 'data-side, data-linked, data-changed, data-selected, data-partner, data-unavailable, data-drop, data-disabled, data-near, data-temporary', type: 'Item & line states', description: 'Drive selection highlights, partner emphasis, disabled and unavailable items, drop targets, hovered lines, drag previews, and dashed changed lines.' },
    { name: '--mki-link-mapper-gutter / -item-height / -padding / -gap / -anchor-size / -line-size', type: 'Sizing tokens', description: 'Control gutter width (default 6rem), row height, anchor geometry, and stroke thickness.' },
    { name: '--mki-link-mapper-linked / -unlinked / -changed / -line / -selected-bg / -remove-bg', type: 'Color tokens', description: 'State colors for anchors, lines, partner fills, and line remove buttons.' },
  ];

  ngOnInit(): void {
    this.#toc.setHeadings([
      { id: 'mapping', label: 'Field Mapping & Diff' },
      { id: 'rules', label: 'Limits & canLink' },
      { id: 'modes', label: 'Read-Only & RTL' },
      { id: 'api', label: 'API Reference' },
      { id: 'styling', label: 'Style Contract' },
    ]);
  }

  ngOnDestroy(): void {
    this.#toc.clear();
  }

  protected saveOriginal(): void {
    this.savedLinks.set([...this.currentLinks()]);
    this.lastEdit.set('SAVED BASELINE');
  }

  protected resetLinks(): void {
    this.currentLinks.set([...this.savedLinks()]);
    this.lastEdit.set('RESTORED');
  }

  protected onEdit(edit: MkiLinkMapperEdit): void {
    this.lastEdit.set(`EDIT: +${edit.added.length} / -${edit.removed.length}`);
  }

  protected onSelect(selection: MkiLinkMapperSelection | null): void {
    if (!selection) {
      this.selectionLabel.set('');
      return;
    }
    this.selectionLabel.set(
      selection.kind === 'link'
        ? `${selection.source.label} -> ${selection.target.label}`
        : selection.item.label,
    );
  }
}
