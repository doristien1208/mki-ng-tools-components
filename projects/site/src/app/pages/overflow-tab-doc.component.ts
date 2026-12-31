import { ChangeDetectionStrategy, Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import {
  MkiOverflowTab,
  MkiOverflowTabActivation,
  MkiOverflowTabEdgeButtons,
  MkiOverflowTabIconTemplate,
  MkiOverflowTabId,
  MkiOverflowTabItem,
  MkiOverflowTabPanel,
  menuOverflow,
  slideOverflow,
} from '@mki-ng/components/overflow-tab';

import { SiteTocService } from '../services/site-toc.service';
import { ApiRow, ApiTableComponent } from '../shared/api-table.component';
import { DocHeaderComponent } from '../shared/doc-header.component';
import { DocPagerComponent } from '../shared/doc-pager.component';
import { ExampleCardComponent, ExampleCodeTab } from '../shared/example-card.component';

interface SiteTab extends MkiOverflowTabItem {
  readonly icon?: string;
  readonly copy: string;
}

const ICON_PATHS: Readonly<Record<string, string>> = {
  grid: 'M2 2h5v5H2zM9 2h5v5H9zM2 9h5v5H2zM9 9h5v5H9z',
  sliders: 'M3 4h10M3 8h10M3 12h10M6 2.5v3M10 6.5v3M7 10.5v3',
  diff: 'M3 5h9M9 2.5 12 5l-3 2.5M13 11H4M7 8.5 4 11l3 2.5',
  terminal: 'M2.5 3.5h11v9h-11zM5 6.5 7 8 5 9.5M8.5 9.5h2.5',
  layers: 'M8 2 14 5.5 8 9 2 5.5zM2 8.5 8 12l6-3.5M2 11.5 8 15l6-3.5',
  bell: 'M8 2.5a3.5 3.5 0 0 0-3.5 3.5v3L3 11h10l-1.5-2V6A3.5 3.5 0 0 0 8 2.5zM6.5 13h3',
  lock: 'M4.5 7V5a3.5 3.5 0 0 1 7 0v2M3.5 7h9v6.5h-9z',
  gear: 'M8 5.5a2.5 2.5 0 1 0 0 5a2.5 2.5 0 0 0 0-5zM8 1.5v2M8 12.5v2M1.5 8h2M12.5 8h2',
};

const COMPACT_BASE: readonly SiteTab[] = [
  {
    id: 'overview',
    label: 'Overview',
    icon: 'grid',
    copy: 'Compact strategy (the default) hides unselected labels first, then all labels, and falls back to sliding when even icons no longer fit.',
  },
  {
    id: 'changes',
    label: 'Changes',
    icon: 'diff',
    badge: 25,
    copy: 'Badges stay visible in every step. Toggle "BIG BADGE" to watch the strip re-measure live with zero flicker.',
  },
  {
    id: 'console',
    label: 'Console',
    icon: 'terminal',
    copy: 'Hidden labels stay in the DOM and clip via CSS grid-template-columns so transitions stay smooth and accessible names stay intact.',
  },
  {
    id: 'tokens',
    label: 'Tokens',
    icon: 'sliders',
    badge: 4,
    copy: 'This view panel is linked with [mkiOverflowTabPanel] so role="tabpanel", aria-labelledby, and aria-controls stay in sync.',
  },
];

const MANY_TABS: readonly SiteTab[] = [
  { id: 'overview', label: 'Overview', icon: 'grid', copy: 'Main summary view.' },
  { id: 'changes', label: 'Changes', icon: 'diff', badge: 12, copy: 'Pending file diffs.' },
  { id: 'layers', label: 'Layers', icon: 'layers', copy: 'CSS cascade layers.' },
  { id: 'alerts', label: 'Alerts', icon: 'bell', badge: 3, copy: 'Runtime notifications.' },
  { id: 'console', label: 'Console', icon: 'terminal', copy: 'Live output logs.' },
  { id: 'security', label: 'Locked', icon: 'lock', disabled: true, copy: 'Disabled tab.' },
  { id: 'settings', label: 'Settings', icon: 'gear', copy: 'Strip configuration.' },
];

const CONTROLLED_TABS: readonly SiteTab[] = [
  { id: 'general', label: 'General', icon: '#', copy: 'General preferences.' },
  { id: 'plain', label: 'Text Only', copy: 'Tabs without an icon have no compact form and always keep their label.' },
  { id: 'access', label: 'Access', icon: '*', badge: 2, copy: 'Keyboard activation and permissions.' },
  { id: 'advanced', label: 'Advanced', icon: '+', copy: 'Low-level strip behavior.' },
];

@Component({
  selector: 'site-overflow-tab-doc',
  imports: [
    MkiOverflowTab,
    MkiOverflowTabIconTemplate,
    MkiOverflowTabPanel,
    DocHeaderComponent,
    ExampleCardComponent,
    ApiTableComponent,
    DocPagerComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <site-doc-header
      kicker="COMPONENT"
      title="Overflow Tab"
      entryPoint="@mki-ng/components/overflow-tab"
      summary="Width-adaptive horizontal tab strip that compacts labels in steps, slides on touch/wheel, or moves overflow into a CDK overlay menu without fixed breakpoints."
      [extraBadges]="['3 Strategies', 'WAI-ARIA Tabs', 'RTL & Touch First', 'Zoneless Ready']"
    />

    <!-- Example 1: Compact Strategy -->
    <site-example-card
      sectionId="compact"
      title="Compact Strategy (Default) & Live Width"
      description="Drag the width slider to see the 3-step compact plan: all labels, selected label only, all compact icons, and finally smooth sliding. An 8 px hysteresis buffer prevents flicker near thresholds."
      [codeTabs]="compactCode"
    >
      <div cardControls class="demo-bar">
        <label class="range-ctrl">
          <span class="range-label">WIDTH: {{ compactWidth() }}PX</span>
          <input
            type="range"
            min="150"
            max="580"
            step="4"
            [value]="compactWidth()"
            (input)="compactWidth.set(num($event))"
          />
        </label>
        <button type="button" class="px-btn px-btn-sm" (click)="compactWidth.set(560)">WIDE</button>
        <button type="button" class="px-btn px-btn-sm" (click)="compactWidth.set(340)">SELECTED ONLY</button>
        <button type="button" class="px-btn px-btn-sm" (click)="compactWidth.set(260)">COMPACT</button>
        <button type="button" class="px-btn px-btn-sm" (click)="compactWidth.set(172)">SLIDE</button>
        <button
          type="button"
          class="px-btn px-btn-sm"
          [attr.aria-pressed]="bigBadge()"
          (click)="bigBadge.set(!bigBadge())"
        >
          BIG BADGE
        </button>
      </div>

      <div class="frame-stage">
        <div class="resizable-frame" [style.width.px]="compactWidth()">
          <div class="strip-bar">
            <mki-overflow-tab
              #compactStrip="mkiOverflowTab"
              label="Workspace panels"
              [tabs]="compactTabs()"
              [(selected)]="compactView"
            >
              <ng-template mkiOverflowTabIcon let-tab>
                <svg class="px-ico" viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
                  <path [attr.d]="iconPath(tab.icon)" />
                </svg>
              </ng-template>
            </mki-overflow-tab>
          </div>
          <div class="tab-panel" [mkiOverflowTabPanel]="compactStrip" tabindex="0">
            <div class="panel-kicker">PANEL / {{ activeCompactTab().label.toUpperCase() }}</div>
            <p class="panel-copy">{{ activeCompactTab().copy }}</p>
          </div>
        </div>
      </div>
    </site-example-card>

    <!-- Example 2: Slide & Menu Strategies -->
    <site-example-card
      sectionId="strategies"
      title="Slide & Menu Strategies"
      description="Compare slideOverflow() and menuOverflow() at the exact same width. Use a vertical mouse wheel over the sliding strip, click edge buttons, or open the +N menu (the selected tab always stays in the strip)."
      [codeTabs]="strategyCode"
    >
      <div cardControls class="demo-bar">
        <label class="range-ctrl">
          <span class="range-label">WIDTH: {{ strategyWidth() }}PX</span>
          <input
            type="range"
            min="200"
            max="580"
            step="4"
            [value]="strategyWidth()"
            (input)="strategyWidth.set(num($event))"
          />
        </label>
        <button type="button" class="px-btn px-btn-sm" (click)="cycleEdgeButtons()">
          EDGE BUTTONS: {{ edgeButtons().toUpperCase() }}
        </button>
        <span class="px-badge">SLIDE: {{ slideView() ?? 'none' }}</span>
        <span class="px-badge">MENU: {{ menuView() ?? 'none' }}</span>
      </div>

      <div class="frame-stage stack">
        <div class="strategy-block">
          <div class="strategy-tag">SLIDEOVERFLOW() · WHEEL / TOUCH / EDGE BUTTONS</div>
          <div class="resizable-frame" [style.width.px]="strategyWidth()">
            <div class="strip-bar">
              <mki-overflow-tab
                label="Sliding tabs"
                [tabs]="manyTabs"
                [overflow]="slideStrategy"
                [edgeButtons]="edgeButtons()"
                [(selected)]="slideView"
              >
                <ng-template mkiOverflowTabIcon let-tab>
                  <svg class="px-ico" viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
                    <path [attr.d]="iconPath(tab.icon)" />
                  </svg>
                </ng-template>
              </mki-overflow-tab>
            </div>
          </div>
        </div>

        <div class="strategy-block">
          <div class="strategy-tag">MENUOVERFLOW() · SELECTED TAB STAYS IN STRIP</div>
          <div class="resizable-frame" [style.width.px]="strategyWidth()">
            <div class="strip-bar">
              <mki-overflow-tab
                label="Menu overflow tabs"
                [tabs]="manyTabs"
                [overflow]="menuStrategy"
                [edgeButtons]="edgeButtons()"
                [(selected)]="menuView"
              >
                <ng-template mkiOverflowTabIcon let-tab>
                  <svg class="px-ico" viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
                    <path [attr.d]="iconPath(tab.icon)" />
                  </svg>
                </ng-template>
              </mki-overflow-tab>
            </div>
          </div>
        </div>
      </div>
    </site-example-card>

    <!-- Example 3: Controlled, Manual Activation, Small Density & RTL -->
    <site-example-card
      sectionId="options"
      title="Controlled Selection, Manual Activation & RTL"
      description="Lock selection with a guard, switch keyboard arrows between auto-select and manual Enter/Space confirmation, toggle small density, or flip text direction to RTL. Note 'Text Only' has no icon so it keeps its label."
      [codeTabs]="optionsCode"
    >
      <div cardControls class="demo-bar">
        <button
          type="button"
          class="px-btn px-btn-sm"
          [attr.aria-pressed]="locked()"
          (click)="locked.set(!locked())"
        >
          {{ locked() ? 'LOCKED (GUARD ON)' : 'UNLOCKED' }}
        </button>
        <button
          type="button"
          class="px-btn px-btn-sm"
          [attr.aria-pressed]="activation() === 'manual'"
          (click)="activation.set(activation() === 'auto' ? 'manual' : 'auto')"
        >
          ACTIVATION: {{ activation().toUpperCase() }}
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
          [attr.aria-pressed]="small()"
          (click)="small.set(!small())"
        >
          SMALL (.MKI-OVERFLOW-TAB-SM)
        </button>
        @if (statusNote()) {
          <span class="px-badge">{{ statusNote() }}</span>
        }
      </div>

      <div class="frame-stage fixed-stage">
        <div class="resizable-frame" style="width: 340px" [attr.dir]="rtl() ? 'rtl' : 'ltr'">
          <div class="strip-bar">
            <mki-overflow-tab
              label="Controlled strip"
              [class.mki-overflow-tab-sm]="small()"
              [tabs]="controlledTabs"
              [selected]="controlledView()"
              [activation]="activation()"
              (selectedChange)="onControlledSelect($event)"
            />
          </div>
          <div class="tab-panel">
            <div class="panel-kicker">SELECTED ID: {{ controlledView() }}</div>
            <p class="panel-copy">{{ activeControlledTab().copy }}</p>
          </div>
        </div>
      </div>
    </site-example-card>

    <!-- API Reference -->
    <section class="doc-section" id="api">
      <h2>API Reference</h2>
      <p>
        Import standalone symbols from <code>&#64;mki-ng/components/overflow-tab</code>. The strip has
        no public methods — all interaction flows through inputs, <code>selectedChange</code>, and
        pluggable layout strategies.
      </p>

      <h3 class="doc-h3">&lt;mki-overflow-tab&gt; Inputs &amp; Output</h3>
      <site-api-table [rows]="inputRows" />

      <h3 class="doc-h3">Directives, Strategies &amp; Config</h3>
      <site-api-table nameLabel="SYMBOL" [showDefault]="false" [rows]="symbolRows" />
    </section>

    <!-- Style Contract -->
    <section class="doc-section" id="styling">
      <h2>Style Contract</h2>
      <p>
        All rules live in <code>&#64;layer mki</code>. Override any CSS variable on the strip or an
        ancestor (and on <code>:root</code> or <code>.mki-overflow-tab-menu-pane</code> for the
        overlay menu).
      </p>

      <div class="px-callout">
        <strong>LAYOUT MEASUREMENT RULES:</strong> Because plans are computed from live DOM
        measurements, custom stylesheets should keep <code>.mki-overflow-tab-list</code> independent
        of content width (<code>minmax(0, 1fr)</code>), clip <code>.mki-overflow-tab-label</code>
        instead of using <code>display: none</code>, avoid changing tab padding or icon size on
        <code>[data-compact]</code>, and animate only once <code>[data-ready]</code> is present.
      </div>

      <site-api-table nameLabel="CLASS / ATTR / TOKEN" typeLabel="KIND" [showDefault]="false" [rows]="styleRows" />
    </section>

    <site-doc-pager currentPath="/components/overflow-tab" />
  `,
  styles: `
    .demo-bar {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      flex-wrap: wrap;
      width: 100%;
    }

    .range-ctrl {
      display: inline-flex;
      align-items: center;
      gap: 0.5rem;
      padding: 0.2rem 0.55rem;
      background: var(--site-surface-muted);
      border: 1.5px solid var(--site-border);
    }

    .range-label {
      font: 700 10px / 1 var(--site-font-pixel);
      white-space: nowrap;
    }

    .range-ctrl input[type='range'] {
      width: 120px;
      accent-color: var(--site-accent);
    }

    .frame-stage {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 1rem;
      width: 100%;
      overflow-x: auto;
    }

    .strategy-block {
      display: flex;
      flex-direction: column;
      gap: 0.35rem;
      max-width: 100%;
    }

    .strategy-tag {
      font: 700 10px / 1.2 var(--site-font-pixel);
      color: var(--site-muted);
    }

    .resizable-frame {
      max-width: 100%;
      background: var(--site-surface);
      border: 2px solid var(--site-border);
      box-shadow: var(--site-shadow-sm);
    }

    .strip-bar {
      padding: 0.35rem 0.45rem;
      background: var(--site-surface-muted);
      border-bottom: 2px solid var(--site-border);
    }

    .strategy-block .strip-bar {
      border-bottom: 0;
    }

    .fixed-stage {
      min-height: 178px;
    }

    .tab-panel {
      height: 118px;
      padding: 0.9rem 1rem;
      overflow-y: auto;
    }

    .tab-panel:focus-visible {
      outline: 2px solid var(--site-accent);
      outline-offset: -2px;
    }

    .panel-kicker {
      font: 700 10px / 1 var(--site-font-pixel);
      color: var(--site-accent);
      margin-bottom: 0.35rem;
    }

    .panel-copy {
      margin: 0;
      font-size: 13px;
      color: var(--site-muted);
      line-height: 1.55;
    }

    .px-ico {
      display: block;
    }
  `,
})
export class OverflowTabDocComponent implements OnInit, OnDestroy {
  readonly #toc = inject(SiteTocService);

  // Example 1: Compact
  protected readonly compactWidth = signal(340);
  protected readonly bigBadge = signal(false);
  protected readonly compactView = signal<MkiOverflowTabId | null | undefined>(undefined);

  protected readonly compactTabs = computed<readonly SiteTab[]>(() =>
    this.bigBadge()
      ? COMPACT_BASE.map((tab) => (tab.id === 'changes' ? { ...tab, badge: '1,250' } : tab))
      : COMPACT_BASE,
  );

  protected readonly activeCompactTab = computed(
    () => this.compactTabs().find((t) => t.id === this.compactView()) ?? COMPACT_BASE[0],
  );

  // Example 2: Slide & Menu
  protected readonly strategyWidth = signal(340);
  protected readonly edgeButtons = signal<MkiOverflowTabEdgeButtons>('auto');
  protected readonly manyTabs = MANY_TABS;
  protected readonly slideStrategy = slideOverflow();
  protected readonly menuStrategy = menuOverflow();
  protected readonly slideView = signal<MkiOverflowTabId | null | undefined>('overview');
  protected readonly menuView = signal<MkiOverflowTabId | null | undefined>('overview');

  // Example 3: Controlled, Manual, RTL, Small
  protected readonly controlledTabs = CONTROLLED_TABS;
  protected readonly controlledView = signal<MkiOverflowTabId | null>('general');
  protected readonly locked = signal(false);
  protected readonly activation = signal<MkiOverflowTabActivation>('auto');
  protected readonly rtl = signal(false);
  protected readonly small = signal(false);
  protected readonly statusNote = signal('');

  protected readonly activeControlledTab = computed(
    () => CONTROLLED_TABS.find((t) => t.id === this.controlledView()) ?? CONTROLLED_TABS[0],
  );

  protected readonly compactCode: readonly ExampleCodeTab[] = [
    {
      label: 'TS',
      lang: 'ts',
      code: `import { Component, signal } from '@angular/core';
import {
  MkiOverflowTab,
  MkiOverflowTabIconTemplate,
  MkiOverflowTabId,
  MkiOverflowTabItem,
  MkiOverflowTabPanel,
} from '@mki-ng/components/overflow-tab';

@Component({
  imports: [MkiOverflowTab, MkiOverflowTabIconTemplate, MkiOverflowTabPanel],
  templateUrl: './side-panel.component.html',
})
export class SidePanelComponent {
  readonly tabs: MkiOverflowTabItem[] = [
    { id: 'overview', label: 'Overview', icon: 'grid' },
    { id: 'changes', label: 'Changes', icon: 'diff', badge: 25 },
    { id: 'console', label: 'Console', icon: 'terminal' },
    { id: 'tokens', label: 'Tokens', icon: 'sliders', badge: 4 },
  ];

  // Start at undefined: the strip picks the first enabled tab and emits it.
  readonly view = signal<MkiOverflowTabId | null | undefined>(undefined);
}`,
    },
    {
      label: 'HTML',
      lang: 'html',
      code: `<mki-overflow-tab
  #strip="mkiOverflowTab"
  label="Workspace panels"
  [tabs]="tabs"
  [(selected)]="view"
>
  <ng-template mkiOverflowTabIcon let-tab let-selected="selected">
    <!-- Render your own icon component or symbol -->
    <span [attr.data-selected]="selected ? '' : null">{{ tab.icon }}</span>
  </ng-template>
</mki-overflow-tab>

<div [mkiOverflowTabPanel]="strip" tabindex="0">
  @switch (view()) {
    @case ('overview') { <p>Overview content</p> }
    @case ('changes') { <p>Changes content</p> }
    @case ('console') { <p>Console output</p> }
    @case ('tokens') { <p>Design tokens</p> }
  }
</div>`,
    },
  ];

  protected readonly strategyCode: readonly ExampleCodeTab[] = [
    {
      label: 'SLIDE',
      lang: 'ts',
      code: `import { Component, signal } from '@angular/core';
import {
  MkiOverflowTab,
  MkiOverflowTabId,
  MkiOverflowTabItem,
  slideOverflow,
} from '@mki-ng/components/overflow-tab';

@Component({
  imports: [MkiOverflowTab],
  template: \`
    <mki-overflow-tab
      label="Sections"
      [tabs]="tabs"
      [overflow]="slide"
      edgeButtons="auto"
      [(selected)]="view"
    />
  \`,
})
export class MobileStripComponent {
  protected readonly tabs: MkiOverflowTabItem[] = [
    { id: 'overview', label: 'Overview', icon: '#' },
    { id: 'changes', label: 'Changes', icon: '*', badge: 12 },
    { id: 'settings', label: 'Settings', icon: '+' },
  ];
  // Keep strategy instance stable instead of calling slideOverflow() in template.
  protected readonly slide = slideOverflow();
  protected readonly view = signal<MkiOverflowTabId | null>('overview');
}`,
    },
    {
      label: 'MENU',
      lang: 'ts',
      code: `import { Component, signal } from '@angular/core';
import {
  MkiOverflowTab,
  MkiOverflowTabId,
  MkiOverflowTabItem,
  menuOverflow,
} from '@mki-ng/components/overflow-tab';

@Component({
  imports: [MkiOverflowTab],
  template: \`
    <mki-overflow-tab
      label="Sections"
      [tabs]="tabs"
      [overflow]="menu"
      [(selected)]="view"
    />
  \`,
})
export class ToolbarTabsComponent {
  protected readonly tabs: MkiOverflowTabItem[] = [
    { id: 'overview', label: 'Overview', icon: '#' },
    { id: 'changes', label: 'Changes', icon: '*', badge: 12 },
    { id: 'settings', label: 'Settings', icon: '+' },
  ];
  protected readonly menu = menuOverflow();
  protected readonly view = signal<MkiOverflowTabId | null>('overview');
}`,
    },
    {
      label: 'CUSTOM',
      lang: 'ts',
      code: `import {
  MkiOverflowTabStrategy,
  compactOverflow,
  menuOverflow,
} from '@mki-ng/components/overflow-tab';

/** Compact labels first; only move tabs into a menu when even icons do not fit. */
export function compactThenMenu(): MkiOverflowTabStrategy {
  const compact = compactOverflow();
  const menu = menuOverflow();
  return (ctx) => {
    const plan = compact(ctx);
    const forms = new Map(plan.map((p) => [p.id, p.form]));
    const needed =
      ctx.tabs.reduce(
        (sum, tab) =>
          sum + (forms.get(tab.id) === 'compact' ? (tab.compactWidth ?? tab.fullWidth) : tab.fullWidth),
        0,
      ) +
      ctx.gap * Math.max(0, ctx.tabs.length - 1);
    return needed <= ctx.availableWidth ? plan : menu(ctx);
  };
}`,
    },
  ];

  protected readonly optionsCode: readonly ExampleCodeTab[] = [
    {
      label: 'HTML',
      lang: 'html',
      code: `<mki-overflow-tab
  class="mki-overflow-tab-sm"
  label="Settings"
  [tabs]="tabs"
  [selected]="selected()"
  activation="manual"
  (selectedChange)="onSelect($event)"
/>`,
    },
    {
      label: 'TS',
      lang: 'ts',
      code: `import { Component, signal } from '@angular/core';
import { MkiOverflowTab, MkiOverflowTabId, MkiOverflowTabItem } from '@mki-ng/components/overflow-tab';

@Component({
  imports: [MkiOverflowTab],
  templateUrl: './settings-tabs.component.html',
})
export class SettingsTabsComponent {
  readonly tabs: MkiOverflowTabItem[] = [
    { id: 'general', label: 'General', icon: '#' },
    { id: 'plain', label: 'Text Only' },
    { id: 'access', label: 'Access', icon: '*', badge: 2 },
  ];
  readonly selected = signal<MkiOverflowTabId | null>('general');
  readonly hasUnsavedChanges = signal(false);

  onSelect(id: MkiOverflowTabId | null): void {
    if (this.hasUnsavedChanges()) {
      return; // strip keeps showing the current selected() value
    }
    this.selected.set(id);
  }
}`,
    },
    {
      label: 'CONFIG',
      lang: 'ts',
      code: `import { provideMkiOverflowTabConfig, slideOverflow } from '@mki-ng/components/overflow-tab';

export const appConfig = {
  providers: [
    provideMkiOverflowTabConfig({
      overflow: slideOverflow(),
      edgeButtons: 'auto',
      activation: 'auto',
      labels: {
        more: (n) => (n === 1 ? '1 more section' : \`\${n} more sections\`),
        moreCount: (n) => \`+\${n}\`,
        menu: 'More sections',
      },
    }),
  ],
};`,
    },
  ];

  protected readonly inputRows: readonly ApiRow[] = [
    {
      name: 'tabs',
      type: 'MkiOverflowTabItems | null | undefined',
      defaultValue: 'undefined',
      description: 'Tab items compared by reference. Empty entries are skipped; duplicate ids keep the first.',
    },
    {
      name: 'selected',
      type: 'MkiOverflowTabId | null | undefined',
      defaultValue: 'undefined',
      description: 'Omit or leave undefined for uncontrolled selection; pass an id or null to control selection.',
    },
    {
      name: 'overflow',
      type: 'MkiOverflowTabStrategy',
      defaultValue: 'compactOverflow()',
      description: 'Pure layout strategy function (compactOverflow, slideOverflow, menuOverflow, or custom).',
    },
    {
      name: 'edgeButtons',
      type: "'auto' | 'always' | 'never'",
      defaultValue: "'auto'",
      description: 'When sliding edge buttons appear. Auto shows them only on devices with (any-hover: hover).',
    },
    {
      name: 'activation',
      type: "'auto' | 'manual'",
      defaultValue: "'auto'",
      description: 'Whether arrow keys select immediately or move focus only until Enter / Space is pressed.',
    },
    {
      name: 'label',
      type: 'string',
      defaultValue: 'undefined',
      description: 'Accessible name applied to the role="tablist" container.',
    },
    {
      name: 'selectedChange',
      type: 'OutputEmitterRef<MkiOverflowTabId | null>',
      defaultValue: '—',
      description: 'Emitted on selection change or user request in controlled mode. Supports [(selected)].',
    },
  ];

  protected readonly symbolRows: readonly ApiRow[] = [
    {
      name: 'MkiOverflowTabPanel',
      type: 'Directive [mkiOverflowTabPanel]',
      description: 'Links the view container to a strip (role="tabpanel", id, aria-labelledby, aria-controls).',
    },
    {
      name: 'MkiOverflowTabIconTemplate',
      type: 'Directive ng-template[mkiOverflowTabIcon]',
      description: 'Strip-wide icon template with { $implicit: item, selected }. Makes every tab compactable.',
    },
    {
      name: 'compactOverflow()',
      type: '() => MkiOverflowTabStrategy',
      description: 'Default 3-step strategy: all full -> selected full + others compact -> all compact (+ slide fallback).',
    },
    {
      name: 'slideOverflow()',
      type: '() => MkiOverflowTabStrategy',
      description: 'Keeps every tab in full form and slides horizontally via touch, wheel, keyboard, or edge buttons.',
    },
    {
      name: 'menuOverflow()',
      type: '() => MkiOverflowTabStrategy',
      description: 'Moves tabs that do not fit into a CDK overlay menu behind +N while keeping the selected tab visible.',
    },
    {
      name: 'provideMkiOverflowTabConfig()',
      type: '(config: MkiOverflowTabConfig) => Provider',
      description: 'Sets hierarchical defaults (overflow, edgeButtons, activation, labels) at app, route, or component level.',
    },
  ];

  protected readonly styleRows: readonly ApiRow[] = [
    {
      name: '.mki-overflow-tab, -list, -item, -icon, -label, -badge',
      type: 'Part classes',
      description: 'Core strip and tab structure. Add .mki-overflow-tab-sm on the host for compact height.',
    },
    {
      name: '.mki-overflow-tab-edge, -more, -more-count, -menu, -menu-item, -panel',
      type: 'Control & overlay classes',
      description: 'Edge buttons, +N trigger, CDK overlay menu (.mki-overflow-tab-menu-pane), and linked tab panel.',
    },
    {
      name: 'data-ready, data-sliding, data-overflow-start, data-overflow-end',
      type: 'Host state attributes',
      description: 'Enable transitions after first layout, drive edge fade masks, and track horizontal overflow.',
    },
    {
      name: 'data-selected, data-disabled, data-compact, data-open, data-edge',
      type: 'Part state attributes',
      description: 'Runtime state attributes on tabs, the more button, and start/end edge buttons.',
    },
    {
      name: '--mki-overflow-tab-height / -gap / -padding / -part-gap / -mark-size / -edge-size / -duration',
      type: 'Sizing & motion tokens',
      description: 'All dimensions and transition timings; component falls back to global --mki-* tokens.',
    },
    {
      name: '--mki-overflow-tab-fg / -muted / -accent / -hover-bg / -badge-bg / -badge-fg / -menu-bg / -menu-min-width',
      type: 'Color & menu tokens',
      description: 'Set menu/badge tokens on :root or .mki-overflow-tab-menu-pane since the menu renders in a CDK overlay.',
    },
  ];

  ngOnInit(): void {
    this.#toc.setHeadings([
      { id: 'compact', label: 'Compact Strategy' },
      { id: 'strategies', label: 'Slide & Menu' },
      { id: 'options', label: 'Controlled & RTL' },
      { id: 'api', label: 'API Reference' },
      { id: 'styling', label: 'Style Contract' },
    ]);
  }

  ngOnDestroy(): void {
    this.#toc.clear();
  }

  protected iconPath(name?: string): string {
    return (name && ICON_PATHS[name]) || ICON_PATHS['grid'];
  }

  protected num(event: Event): number {
    return Number((event.target as HTMLInputElement).value);
  }

  protected cycleEdgeButtons(): void {
    const order: readonly MkiOverflowTabEdgeButtons[] = ['auto', 'always', 'never'];
    this.edgeButtons.set(order[(order.indexOf(this.edgeButtons()) + 1) % order.length]);
  }

  protected onControlledSelect(id: MkiOverflowTabId | null): void {
    if (this.locked()) {
      this.statusNote.set(`BLOCKED -> ${String(id)}`);
      return;
    }
    this.controlledView.set(id);
    this.statusNote.set(`SELECTED -> ${String(id)}`);
  }
}
