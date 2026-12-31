import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { MkiTree, MkiTreeFolder } from '@mki-ng/components/tree';
import {
  MkiWindowHost,
  MkiWindowManager,
  centerPlacement,
  provideMkiWindowScope,
} from '@mki-ng/components/window';

import { SiteTocService } from '../services/site-toc.service';
import { ApiRow, ApiTableComponent } from '../shared/api-table.component';
import { CodeBlockComponent } from '../shared/code-block.component';
import { DocHeaderComponent } from '../shared/doc-header.component';
import { DocPagerComponent } from '../shared/doc-pager.component';

@Component({
  selector: 'site-mixer-win',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<p style="margin: 0; font-size: 13px">Adjust CSS tokens above to restyle me live.</p>`,
})
class MixerSampleWindowComponent {}

@Component({
  selector: 'site-theme-mixer',
  imports: [MkiWindowHost, MkiTree, CodeBlockComponent],
  providers: [provideMkiWindowScope({ defaultSize: { width: 300, height: 136 }, minSize: { width: 220, height: 110 } })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mixer">
      <div class="mixer-controls">
        <div class="ctrl">
          <span class="ctrl-label">ACCENT COLOR</span>
          <div class="swatches">
            @for (swatch of swatches; track swatch.value) {
              <button
                type="button"
                class="swatch"
                [style.background]="swatch.value"
                [attr.aria-label]="swatch.name"
                [attr.aria-pressed]="accent() === swatch.value"
                (click)="accent.set(swatch.value)"
              ></button>
            }
          </div>
        </div>

        <label class="ctrl">
          <span class="ctrl-label">RADIUS: {{ radius() }}px</span>
          <input
            type="range"
            min="0"
            max="16"
            step="2"
            [value]="radius()"
            (input)="radius.set(num($event))"
          />
        </label>

        <label class="ctrl">
          <span class="ctrl-label">TREE INDENT: {{ indent() }}px</span>
          <input
            type="range"
            min="12"
            max="32"
            step="2"
            [value]="indent()"
            (input)="indent.set(num($event))"
          />
        </label>

        <label class="ctrl">
          <span class="ctrl-label">HEADER HEIGHT: {{ headerHeight() }}px</span>
          <input
            type="range"
            min="28"
            max="48"
            step="2"
            [value]="headerHeight()"
            (input)="headerHeight.set(num($event))"
          />
        </label>
      </div>

      <div
        class="mixer-stage px-dots"
        [style.--mki-color-accent]="accent()"
        [style.--mki-window-accent]="accent()"
        [style.--mki-tree-accent]="accent()"
        [style.--mki-radius]="radius() + 'px'"
        [style.--mki-window-radius]="radius() + 'px'"
        [style.--mki-window-header-height]="headerHeight() + 'px'"
        [style.--mki-tree-indent]="indent() + 'px'"
      >
        <div class="mixer-tree">
          <mki-tree
            label="Theme preview tree"
            class="mki-tree-lines"
            selectionMode="single"
            [selectedIds]="['tokens']"
            [nodes]="folders"
          />
        </div>
        <div class="mixer-win-box">
          <mki-window-host boundary="parent" />
        </div>
      </div>

      <div class="mixer-code">
        <site-code-block filename="your-theme.css" lang="css" [code]="generatedCss()" />
      </div>
    </div>
  `,
  styles: `
    .mixer {
      margin: 1.25rem 0 2rem;
      background: var(--site-surface);
      border: 2px solid var(--site-border);
      box-shadow: var(--site-shadow);
    }

    .mixer-controls {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 1rem;
      padding: 1rem;
      background: var(--site-surface-muted);
      border-bottom: 2px solid var(--site-border);
    }

    .ctrl {
      display: flex;
      flex-direction: column;
      gap: 0.45rem;
    }

    .ctrl-label {
      font: 700 10px / 1 var(--site-font-pixel);
      color: var(--site-muted);
    }

    .swatches {
      display: flex;
      gap: 0.4rem;
      flex-wrap: wrap;
    }

    .swatch {
      width: 24px;
      height: 24px;
      border: 2px solid var(--site-border);
      cursor: pointer;
    }

    .swatch[aria-pressed='true'] {
      outline: 2px solid var(--site-ink);
      outline-offset: 2px;
    }

    .mixer-stage {
      display: grid;
      grid-template-columns: 220px minmax(0, 1fr);
      min-height: 210px;
      border-bottom: 2px solid var(--site-border);
    }

    .mixer-tree {
      padding: 0.5rem;
      background: var(--site-surface);
      border-right: 2px solid var(--site-border);
    }

    .mixer-win-box {
      position: relative;
      min-height: 210px;
      overflow: hidden;
      isolation: isolate;
      z-index: 0;
    }

    .mixer-code :is(.code-shell) {
      border: 0;
    }

    @media (max-width: 760px) {
      .mixer-controls {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }

      .mixer-stage {
        grid-template-columns: 1fr;
      }

      .mixer-tree {
        border-right: 0;
        border-bottom: 2px solid var(--site-border);
      }
    }
  `,
})
class ThemeMixerComponent implements AfterViewInit {
  readonly #windows = inject(MkiWindowManager);

  protected readonly swatches = [
    { name: 'Arcade Vermilion', value: '#ff4d2e' },
    { name: 'Cobalt Blue', value: '#2563eb' },
    { name: 'Phosphor Mint', value: '#10b981' },
    { name: 'Amber Gold', value: '#d97706' },
    { name: 'Ink Black', value: '#18181b' },
  ];

  protected readonly accent = signal('#ff4d2e');
  protected readonly radius = signal(0);
  protected readonly indent = signal(20);
  protected readonly headerHeight = signal(36);

  protected readonly folders: readonly MkiTreeFolder[] = [
    {
      id: 'theme',
      name: 'styles',
      items: [
        { id: 'tokens', name: 'theme.css' },
        { id: 'win', name: 'window.css' },
        { id: 'tree', name: 'tree.css' },
        { id: 'tabs', name: 'overflow-tab.css' },
        { id: 'mapper', name: 'link-mapper.css' },
        { id: 'facet', name: 'facet-filter.css' },
      ],
    },
  ];

  protected readonly generatedCss = computed(
    () => `:root {
  --mki-color-accent: ${this.accent()};
  --mki-radius: ${this.radius()}px;
  --mki-window-header-height: ${this.headerHeight()}px;
  --mki-tree-indent: ${this.indent()}px;
}`,
  );

  ngAfterViewInit(): void {
    this.#windows.open(MixerSampleWindowComponent, {
      id: 'mixer-demo',
      title: 'Live Token Preview',
      pinned: true,
      placement: centerPlacement(),
    });
  }

  protected num(event: Event): number {
    return Number((event.target as HTMLInputElement).value);
  }
}

@Component({
  selector: 'site-styling-doc',
  imports: [DocHeaderComponent, ApiTableComponent, CodeBlockComponent, ThemeMixerComponent, DocPagerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <site-doc-header
      kicker="GETTING STARTED"
      title="Styling & Themes"
      summary="Every component separates behavior, stylesheet, and theme tokens. Restyle with CSS variables, override any @layer mki rule, or drop the stylesheet completely."
      [extraBadges]="['@layer mki', 'Light & Dark', 'Zero Specificity War']"
    />

    <section class="doc-section" id="three-layers">
      <h2>Three-Layer Architecture</h2>
      <p>
        Try toggling <strong>PIXEL / DEF / RAW</strong> on any component page. The site itself
        uses the stock library and applies its pixel look purely through unlayered CSS overrides.
      </p>
      <site-api-table
        nameLabel="LAYER"
        typeLabel="MECHANISM"
        [showDefault]="false"
        [rows]="layerRows"
      />
    </section>

    <section class="doc-section" id="mixer">
      <h2>Live Theme Mixer</h2>
      <p>Tweak CSS custom properties on a live scoped Window and Tree, then copy the generated CSS.</p>
      <site-theme-mixer />
    </section>

    <section class="doc-section" id="dark-mode">
      <h2>Light &amp; Dark Themes</h2>
      <p>
        By default, <code>theme.css</code> follows <code>prefers-color-scheme</code>. Pin a theme
        globally or on any container with <code>data-mki-theme</code>:
      </p>
      <site-code-block lang="html" [code]="themeAttrCode" />
    </section>

    <section class="doc-section" id="tokens">
      <h2>Global Theme Tokens</h2>
      <p>Component colors, fonts, radii and shadows fall back to these shared tokens in <code>styles/theme.css</code>.</p>
      <site-api-table
        nameLabel="VARIABLE"
        typeLabel="PURPOSE"
        [rows]="tokenRows"
      />
    </section>

    <site-doc-pager currentPath="/docs/styling" />
  `,
})
export class StylingDocComponent implements OnInit, OnDestroy {
  readonly #toc = inject(SiteTocService);

  protected readonly layerRows: readonly ApiRow[] = [
    {
      name: '1. Behavior Layer',
      type: 'Angular components & directives',
      description: 'Manages state, keyboard navigation, ARIA attributes, and inline geometry. Zero embedded appearance CSS.',
    },
    {
      name: '2. Style Layer',
      type: '@layer mki plain CSS',
      description: 'Reads only mki-* classes and data-* attributes. Any unlayered app rule wins automatically.',
    },
    {
      name: '3. Theme Layer',
      type: '--mki-* CSS custom properties',
      description: 'Colors, fonts, radii, shadows, spacing, and timings. Override on :root or any ancestor element.',
    },
  ];

  protected readonly tokenRows: readonly ApiRow[] = [
    { name: '--mki-font', type: 'Font stack', defaultValue: 'system-ui, ...', description: 'Base font family for windows, trees, tab strips, link mappers, facet filters, menus, and dialogs.' },
    { name: '--mki-font-size', type: 'Length', defaultValue: '0.875rem', description: 'Base text size shared across components.' },
    { name: '--mki-radius', type: 'Length', defaultValue: '8px', description: 'Primary corner radius. Set to 0px for crisp pixel edges.' },
    { name: '--mki-radius-small', type: 'Length', defaultValue: '5px', description: 'Small corner radius for buttons, rows, badges, and inputs.' },
    { name: '--mki-duration', type: 'Time', defaultValue: '140ms', description: 'Default transition and animation duration.' },
    { name: '--mki-easing', type: 'Timing function', defaultValue: 'cubic-bezier(0.2, 0, 0, 1)', description: 'Default motion curve.' },
    { name: '--mki-color-surface', type: 'Color', defaultValue: '#ffffff', description: 'Primary surface background (windows, lists, menus, dialogs).' },
    { name: '--mki-color-surface-muted', type: 'Color', defaultValue: '#f4f5f7', description: 'Secondary surface (window title bars, muted headers, filter tracks).' },
    { name: '--mki-color-on-surface', type: 'Color', defaultValue: '#1b1d21', description: 'Primary foreground text color.' },
    { name: '--mki-color-muted', type: 'Color', defaultValue: '#626873', description: 'Secondary text, counts, hints, and inactive icons.' },
    { name: '--mki-color-border', type: 'Color', defaultValue: '#d4d7dd', description: 'Borders, dividers, and tree indentation guide lines.' },
    { name: '--mki-color-hover', type: 'Color', defaultValue: 'rgb(15 23 42 / 0.08)', description: 'Subtle hover background for rows, tabs, and options.' },
    { name: '--mki-color-accent', type: 'Color', defaultValue: '#2f6fed', description: 'Focus ring, selection tint, pinned indicator, and confirm buttons.' },
    { name: '--mki-color-on-accent', type: 'Color', defaultValue: '#ffffff', description: 'Foreground text and icons drawn over --mki-color-accent.' },
    { name: '--mki-color-danger', type: 'Color', defaultValue: '#d3362d', description: 'Destructive actions and line remove buttons.' },
    { name: '--mki-color-on-danger', type: 'Color', defaultValue: '#ffffff', description: 'Foreground text and icons drawn over --mki-color-danger.' },
    { name: '--mki-shadow / -raised', type: 'Box shadow', defaultValue: 'soft shadow', description: 'Regular and focused elevation. Replace with offset pixel shadows.' },
  ];

  protected readonly themeAttrCode = `<!-- Fix the whole document to dark -->
<html data-mki-theme="dark">

<!-- Or theme a single section -->
<section data-mki-theme="light">
  <mki-tree [nodes]="folders" />
</section>`;

  ngOnInit(): void {
    this.#toc.setHeadings([
      { id: 'three-layers', label: 'Three-Layer Architecture' },
      { id: 'mixer', label: 'Live Theme Mixer' },
      { id: 'dark-mode', label: 'Light & Dark Themes' },
      { id: 'tokens', label: 'Global Theme Tokens' },
    ]);
  }

  ngOnDestroy(): void {
    this.#toc.clear();
  }
}
