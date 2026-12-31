# @mki-ng/components

Utility UI components for Angular. The components handle behavior and accessibility only. Their appearance comes from a plain CSS stylesheet (everything inside `@layer mki`), which you can override with CSS variables or your own rules.

Live demos, code examples and API tables: <https://doristien1208.github.io/mki-ng-tools-components/>

| Component | Entry point |
|---|---|
| Window (floating window manager) | `@mki-ng/components/window` |
| Tree (folder tree) | `@mki-ng/components/tree`, optional dialogs in `@mki-ng/components/tree/dialogs` |
| Overflow tab (tab strip that adapts to its width) | `@mki-ng/components/overflow-tab` |
| Link mapper (two lists whose items are linked with lines) | `@mki-ng/components/link-mapper` |
| Facet filter (groups of options that narrow each other) | `@mki-ng/components/facet-filter` |

> Until version 1.0, breaking changes are possible; they come with a new minor version.

## Installation

```bash
ng add @angular/cdk
```

```bash
npm install @mki-ng/components
```

The first command adds the Angular CDK in the version that fits your Angular; skip it if your project has the CDK already. `npm install @angular/cdk` would take the newest version, which only fits the newest Angular.

Peer dependencies: `@angular/core`, `@angular/common`, `@angular/cdk`, all `>=19.0.0 <23.0.0`: Angular 19 to 22. A later major version of Angular is added to the range once the library has been tested with it.

## Quick start

Import the styles in your global CSS:

```css
@import '@mki-ng/components/styles/mki.css';
```

With Tailwind CSS v4, put `@layer theme, base, mki, components, utilities;` before `@import 'tailwindcss'`, so that the reset of Tailwind does not remove the component styles ([details](https://github.com/doristien1208/mki-ng-tools-components/blob/main/docs/guides/window.md#with-tailwind-css-v4)).

Inject the window manager and open a window. No provider, setting or extra element is needed; the manager adds a host layer over the viewport by itself:

```ts
import { Component, inject } from '@angular/core';
import { MkiWindowManager } from '@mki-ng/components/window';

import { NotesComponent } from './notes.component';

@Component({
  selector: 'app-root',
  template: `<button type="button" (click)="openNotes()">Open notes</button>`,
})
export class AppComponent {
  private readonly windows = inject(MkiWindowManager);

  openNotes(): void {
    const ref = this.windows.open<NotesComponent, string>(NotesComponent, {
      title: 'Notes',
      data: { text: 'hello' },
    });
    ref.closed.then((result) => console.log('closed with', result));
  }
}
```

`NotesComponent` is any component. `data` is type-checked against its inputs, and it can inject `MkiWindowRef` to close itself or read the state of its window.

Show a folder tree. Import `MkiTree` and give it folders; no provider or setting is needed:

```ts
import { Component } from '@angular/core';
import { MkiTree, MkiTreeFolder } from '@mki-ng/components/tree';

@Component({
  selector: 'app-files',
  imports: [MkiTree],
  template: `<mki-tree label="Files" [nodes]="folders" />`,
})
export class FilesComponent {
  readonly folders: MkiTreeFolder[] = [
    {
      id: 'docs',
      name: 'Documents',
      folders: [{ id: 'reports', name: 'Reports', items: [{ id: 'q1', name: 'Q1.pdf' }] }],
      items: [{ id: 'readme', name: 'Readme.md' }],
    },
    { id: 'media', name: 'Media' },
  ];
}
```

The tree never changes your data: it reports what the user does as events. `presentation="browser"` shows folders with an item area instead of the compact navigator.

Show a tab strip. Import `MkiOverflowTab`, give it tabs and bind the selected one:

```ts
import { Component, signal } from '@angular/core';
import { MkiOverflowTab, MkiOverflowTabId, MkiOverflowTabItem } from '@mki-ng/components/overflow-tab';

@Component({
  selector: 'app-side-panel',
  imports: [MkiOverflowTab],
  template: `<mki-overflow-tab label="Sections of the panel" [tabs]="tabs" [(selected)]="view" />`,
})
export class SidePanelComponent {
  readonly tabs: MkiOverflowTabItem[] = [
    { id: 'details', label: 'Details', icon: 'D' },
    { id: 'changes', label: 'Changes', icon: 'C', badge: 25 },
  ];
  readonly view = signal<MkiOverflowTabId | null | undefined>(undefined);
}
```

When the tabs do not fit, they give up their labels in steps and keep their icons, and a strip that is still too narrow slides. `slideOverflow()` and `menuOverflow()` are the other built-in strategies. The strip draws the tabs only: showing the view of the selected tab is up to you.

Link the items of two lists. Import `MkiLinkMapper`, give it the lists and bind the links:

```ts
import { Component, signal } from '@angular/core';
import { MkiLinkMapper, MkiLinkMapperItem, MkiLinkMapperLink } from '@mki-ng/components/link-mapper';

@Component({
  selector: 'app-import',
  imports: [MkiLinkMapper],
  template: `
    <mki-link-mapper label="Columns and fields" [sources]="columns" [targets]="fields" [(links)]="links" />
  `,
})
export class ImportComponent {
  readonly columns: MkiLinkMapperItem[] = [
    { id: 1, label: 'Full name', detail: 'Anna Meyer' },
    { id: 2, label: 'Phone', detail: '+49 30 5550100' },
    { id: 3, label: 'Mobile', detail: '+49 170 5550101' },
  ];
  readonly fields: MkiLinkMapperItem[] = [
    { id: 'name', label: 'Name' },
    { id: 'phone', label: 'Phone numbers' },
  ];
  readonly links = signal<readonly MkiLinkMapperLink[]>([{ source: 1, target: 'name' }]);
}
```

The user presses two items or drags a line between them. A source item has one link and a target item any number of them; `linksPerSource` and `linksPerTarget` change that. The component only reports: saving the links is up to you.

Filter a list by the properties of its items. Import `MkiFacetFilter`, give it the items and say which properties to filter by:

```ts
import { Component } from '@angular/core';
import { MkiFacetFilter, MkiFacetFilterFacet } from '@mki-ng/components/facet-filter';

interface Book {
  id: number;
  title: string;
  genre: string;
  language: string;
}

@Component({
  selector: 'app-books',
  imports: [MkiFacetFilter],
  template: `
    <mki-facet-filter #filter="mkiFacetFilter" [items]="books" [facets]="facets" />

    <p>{{ filter.matches().length }} books</p>
    <ul>
      @for (book of filter.matches(); track book.id) {
        <li>{{ book.title }}</li>
      }
    </ul>
  `,
})
export class BooksComponent {
  readonly books: Book[] = [
    { id: 1, title: 'Cold Harbor Road', genre: 'Crime', language: 'English' },
    { id: 2, title: 'Nebel im Hafen', genre: 'Crime', language: 'German' },
    { id: 3, title: 'Feldwege', genre: 'Poetry', language: 'German' },
  ];
  readonly facets: MkiFacetFilterFacet<Book>[] = [
    { id: 'genre', label: 'Genre', value: (book) => book.genre },
    { id: 'language', label: 'Language', value: (book) => book.language },
  ];
}
```

The component finds the options in the items and shows how many items each of them leads to. The groups narrow each other, whichever the user starts with. `matches()` holds the items that match the choices: showing them is up to you.

## Documentation

- [Window usage guide](https://github.com/doristien1208/mki-ng-tools-components/blob/main/docs/guides/window.md)
- [Window behavior specification](https://github.com/doristien1208/mki-ng-tools-components/blob/main/docs/specs/window.md)
- [Tree usage guide](https://github.com/doristien1208/mki-ng-tools-components/blob/main/docs/guides/tree.md)
- [Tree behavior specification](https://github.com/doristien1208/mki-ng-tools-components/blob/main/docs/specs/tree.md)
- [Overflow tab usage guide](https://github.com/doristien1208/mki-ng-tools-components/blob/main/docs/guides/overflow-tab.md)
- [Overflow tab behavior specification](https://github.com/doristien1208/mki-ng-tools-components/blob/main/docs/specs/overflow-tab.md)
- [Link mapper usage guide](https://github.com/doristien1208/mki-ng-tools-components/blob/main/docs/guides/link-mapper.md)
- [Link mapper behavior specification](https://github.com/doristien1208/mki-ng-tools-components/blob/main/docs/specs/link-mapper.md)
- [Facet filter usage guide](https://github.com/doristien1208/mki-ng-tools-components/blob/main/docs/guides/facet-filter.md)
- [Facet filter behavior specification](https://github.com/doristien1208/mki-ng-tools-components/blob/main/docs/specs/facet-filter.md)
- [Source code and all documentation](https://github.com/doristien1208/mki-ng-tools-components)

## License

MIT
