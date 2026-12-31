import { ChangeDetectionStrategy, Component, OnDestroy, OnInit, inject } from '@angular/core';

import { SiteTocService } from '../services/site-toc.service';
import { ApiRow, ApiTableComponent } from '../shared/api-table.component';
import { CodeBlockComponent } from '../shared/code-block.component';
import { DocHeaderComponent } from '../shared/doc-header.component';
import { DocPagerComponent } from '../shared/doc-pager.component';

@Component({
  selector: 'site-installation-doc',
  imports: [DocHeaderComponent, CodeBlockComponent, ApiTableComponent, DocPagerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <site-doc-header
      kicker="GETTING STARTED"
      title="Installation"
      summary="Install the package with Angular CDK, include the plain CSS stylesheet, and start using standalone components with zero required setup."
      [extraBadges]="['Angular 19 to 22', 'Standalone', 'Zoneless Ready']"
    />

    <section class="doc-section" id="install">
      <h2>Install Package</h2>
      <p>
        Add <code>&#64;mki-ng/components</code> alongside its peer dependency
        <code>&#64;angular/cdk</code>. No CSS framework is required.
      </p>
      <site-code-block lang="bash" [code]="installCode" />
    </section>

    <section class="doc-section" id="requirements">
      <h2>Peer Dependencies &amp; Entry Points</h2>
      <p>Each component lives in its own secondary entry point so applications bundle only what they import.</p>
      <site-api-table
        nameLabel="PACKAGE / ENTRY"
        typeLabel="VERSION / ROLE"
        [showDefault]="false"
        [rows]="entryRows"
      />
    </section>

    <section class="doc-section" id="styles">
      <h2>Add Stylesheet</h2>
      <p>
        Import the full stylesheet in your global CSS. Every rule sits inside
        <code>&#64;layer mki</code> so your own unlayered styles always take precedence.
      </p>
      <site-code-block filename="styles.css" lang="css" [code]="allStylesCode" />

      <h3 class="doc-h3">Single-Component Stylesheet</h3>
      <p>
        Include only the component you use in <code>angular.json</code> (<code>window.css</code>,
        <code>tree.css</code>, <code>overflow-tab.css</code>, <code>link-mapper.css</code>, or
        <code>facet-filter.css</code>; each imports <code>theme.css</code>):
      </p>
      <site-code-block filename="angular.json" lang="json" [code]="singleStyleCode" />
    </section>

    <section class="doc-section" id="tailwind">
      <h2>With Tailwind CSS v4</h2>
      <p>
        Tailwind v4 places its Preflight reset in <code>&#64;layer base</code> and utilities in
        <code>&#64;layer utilities</code>. Declare the cascade layer order first so
        <code>mki</code> sits after <code>base</code> and before <code>utilities</code>:
      </p>
      <site-code-block filename="styles.css" lang="css" [code]="tailwindCode" />
    </section>

    <section class="doc-section" id="quick-start">
      <h2>Quick Start</h2>
      <h3 class="doc-h3">Open a Floating Window</h3>
      <site-code-block filename="app.component.ts" lang="ts" [code]="windowQuickCode" />

      <h3 class="doc-h3">Render a Folder Tree</h3>
      <site-code-block filename="files.component.ts" lang="ts" [code]="treeQuickCode" />

      <h3 class="doc-h3">Render an Adaptive Tab Strip</h3>
      <site-code-block filename="side-panel.component.ts" lang="ts" [code]="tabQuickCode" />

      <h3 class="doc-h3">Link Two Lists</h3>
      <site-code-block filename="import.component.ts" lang="ts" [code]="linkMapperQuickCode" />

      <h3 class="doc-h3">Filter with Facets</h3>
      <site-code-block filename="books.component.ts" lang="ts" [code]="facetFilterQuickCode" />
    </section>

    <site-doc-pager currentPath="/docs/installation" />
  `,
})
export class InstallationDocComponent implements OnInit, OnDestroy {
  readonly #toc = inject(SiteTocService);

  protected readonly entryRows: readonly ApiRow[] = [
    {
      name: '@angular/core, common, cdk',
      type: '>=19.0.0 <23.0.0',
      description: 'Required peer dependencies. Overlay structural styles are auto-loaded by CDK 19 and later.',
    },
    {
      name: '@mki-ng/components/window',
      type: 'Secondary entry point',
      description: 'MkiWindowManager, MkiWindowHost, MkiWindowRef, drag handles, placement & eviction strategies.',
    },
    {
      name: '@mki-ng/components/tree',
      type: 'Secondary entry point',
      description: 'MkiTree, template slots, config provider, and naming validators/duplicate strategies.',
    },
    {
      name: '@mki-ng/components/tree/dialogs',
      type: 'Optional entry point',
      description: 'MkiTreeDialogs directive built on @angular/cdk/dialog. Adds zero bytes if not imported.',
    },
    {
      name: '@mki-ng/components/overflow-tab',
      type: 'Secondary entry point',
      description: 'MkiOverflowTab, MkiOverflowTabPanel, icon template, config provider, and compact/slide/menu strategies.',
    },
    {
      name: '@mki-ng/components/link-mapper',
      type: 'Secondary entry point',
      description: 'MkiLinkMapper, item/empty template slots, config provider, cardinality limits, and diff tracking.',
    },
    {
      name: '@mki-ng/components/facet-filter',
      type: 'Secondary entry point',
      description: 'MkiFacetFilter, option template slot, config provider, cross-narrowing counts, and reactive matches.',
    },
  ];

  protected readonly installCode = `ng add @angular/cdk
npm install @mki-ng/components`;

  protected readonly allStylesCode = `@import '@mki-ng/components/styles/mki.css';`;

  protected readonly singleStyleCode = `"styles": [
  "node_modules/@mki-ng/components/styles/window.css",
  "src/styles.css"
]`;

  protected readonly tailwindCode = `@layer theme, base, mki, components, utilities;

@import 'tailwindcss';
@import '@mki-ng/components/styles/mki.css';`;

  protected readonly windowQuickCode = `import { Component, inject } from '@angular/core';
import { MkiWindowManager } from '@mki-ng/components/window';
import { NotesComponent } from './notes.component';

@Component({
  selector: 'app-root',
  template: \`<button type="button" (click)="open()">Open Notes</button>\`,
})
export class AppComponent {
  private readonly windows = inject(MkiWindowManager);

  open(): void {
    const ref = this.windows.open<NotesComponent, string>(NotesComponent, {
      title: 'Notes',
      data: { text: 'Hello from mki-ng!' },
    });
    ref.closed.then((result) => console.log('Closed with:', result));
  }
}`;

  protected readonly treeQuickCode = `import { Component } from '@angular/core';
import { MkiTree, MkiTreeFolder } from '@mki-ng/components/tree';

@Component({
  selector: 'app-files',
  imports: [MkiTree],
  template: \`<mki-tree label="Files" [nodes]="folders" />\`,
})
export class FilesComponent {
  readonly folders: MkiTreeFolder[] = [
    {
      id: 'docs',
      name: 'Documents',
      items: [{ id: 'readme', name: 'README.md' }],
    },
    { id: 'media', name: 'Media' },
  ];
}`;

  protected readonly tabQuickCode = `import { Component, signal } from '@angular/core';
import {
  MkiOverflowTab,
  MkiOverflowTabId,
  MkiOverflowTabItem,
} from '@mki-ng/components/overflow-tab';

@Component({
  selector: 'app-side-panel',
  imports: [MkiOverflowTab],
  template: \`<mki-overflow-tab label="Sections" [tabs]="tabs" [(selected)]="view" />\`,
})
export class SidePanelComponent {
  readonly tabs: MkiOverflowTabItem[] = [
    { id: 'details', label: 'Details', icon: 'D' },
    { id: 'changes', label: 'Changes', icon: 'C', badge: 25 },
  ];
  readonly view = signal<MkiOverflowTabId | null | undefined>(undefined);
}`;

  protected readonly linkMapperQuickCode = `import { Component, signal } from '@angular/core';
import {
  MkiLinkMapper,
  MkiLinkMapperItem,
  MkiLinkMapperLink,
} from '@mki-ng/components/link-mapper';

@Component({
  selector: 'app-import',
  imports: [MkiLinkMapper],
  template: \`<mki-link-mapper [sources]="columns" [targets]="fields" [(links)]="links" />\`,
})
export class ImportComponent {
  readonly columns: MkiLinkMapperItem[] = [
    { id: 1, label: 'Full name', detail: 'Ada Lovelace' },
    { id: 2, label: 'Phone', detail: '+44 20 7946 0100' },
  ];
  readonly fields: MkiLinkMapperItem[] = [
    { id: 'name', label: 'Name' },
    { id: 'phone', label: 'Phone numbers' },
  ];
  readonly links = signal<readonly MkiLinkMapperLink[]>([{ source: 1, target: 'name' }]);
}`;

  protected readonly facetFilterQuickCode = `import { Component } from '@angular/core';
import { MkiFacetFilter, MkiFacetFilterFacet } from '@mki-ng/components/facet-filter';

interface Book { id: number; title: string; genre: string; language: string; }

@Component({
  selector: 'app-books',
  imports: [MkiFacetFilter],
  template: \`
    <mki-facet-filter #filter="mkiFacetFilter" [items]="books" [facets]="facets" />
    <p>{{ filter.matches().length }} matching</p>
  \`,
})
export class BooksComponent {
  readonly books: Book[] = [
    { id: 1, title: 'Cold Harbor', genre: 'Crime', language: 'English' },
    { id: 2, title: 'Feldwege', genre: 'Poetry', language: 'German' },
  ];
  readonly facets: MkiFacetFilterFacet<Book>[] = [
    { id: 'genre', label: 'Genre', value: (b) => b.genre },
    { id: 'language', label: 'Language', value: (b) => b.language },
  ];
}`;

  ngOnInit(): void {
    this.#toc.setHeadings([
      { id: 'install', label: 'Install Package' },
      { id: 'requirements', label: 'Peer Dependencies' },
      { id: 'styles', label: 'Add Stylesheet' },
      { id: 'tailwind', label: 'With Tailwind CSS v4' },
      { id: 'quick-start', label: 'Quick Start' },
    ]);
  }

  ngOnDestroy(): void {
    this.#toc.clear();
  }
}
