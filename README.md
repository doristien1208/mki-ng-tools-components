# mki-ng-tools-components

Utility UI components for Angular. Every component is designed and implemented anew from a behavior specification. The specifications are in [`docs/specs`](docs/specs); the conventions shared by all components are in [`docs/design-principles.md`](docs/design-principles.md).

Live demos, code examples and API tables: <https://doristien1208.github.io/mki-ng-tools-components/>

| Component | Entry point | Status | Documentation |
|---|---|---|---|
| Window (floating window manager) | `@mki-ng/components/window` | Implemented, pre-1.0 | [Usage guide](docs/guides/window.md), [specification](docs/specs/window.md) |
| Tree (folder tree) | `@mki-ng/components/tree`, optional dialogs in `@mki-ng/components/tree/dialogs` | Implemented, pre-1.0 | [Usage guide](docs/guides/tree.md), [specification](docs/specs/tree.md) |
| Overflow tab (tab strip that adapts to its width) | `@mki-ng/components/overflow-tab` | Implemented, pre-1.0 | [Usage guide](docs/guides/overflow-tab.md), [specification](docs/specs/overflow-tab.md) |
| Link mapper (two lists whose items are linked with lines) | `@mki-ng/components/link-mapper` | Implemented, pre-1.0 | [Usage guide](docs/guides/link-mapper.md), [specification](docs/specs/link-mapper.md) |
| Facet filter (groups of options that narrow each other) | `@mki-ng/components/facet-filter` | Implemented, pre-1.0 | [Usage guide](docs/guides/facet-filter.md), [specification](docs/specs/facet-filter.md) |

> The library is on npm as [`@mki-ng/components`](https://www.npmjs.com/package/@mki-ng/components). Until version 1.0, breaking changes are possible; they come with a new minor version. The prefix of classes, CSS variables and selectors is always `mki`, whatever the package name.

## Requirements

- Angular 19 to 22 (`@angular/core`, `@angular/common` and `@angular/cdk` are peer dependencies, `>=19.0.0 <23.0.0`). A later major version is added to the range once the library has been tested with it.
- No CSS framework needed. The styles are one plain CSS stylesheet, entirely inside `@layer mki`.

## Quick start

### 1. Install

```bash
ng add @angular/cdk
```

```bash
npm install @mki-ng/components
```

The first command adds the Angular CDK in the version that fits your Angular; skip it if your project has the CDK already. `npm install @angular/cdk` would take the newest version, which only fits the newest Angular.

To try the current state of this repository in another project, build it here and install the output folder:

```bash
npm run build
```

```bash
npm install /path/to/mki-ng-tools-components/dist/components
```

### 2. Add the styles

Add one line to your global CSS (everything: theme variables and every component):

```css
@import '@mki-ng/components/styles/mki.css';
```

For one component only, add its file to `styles` in `angular.json` instead: `node_modules/@mki-ng/components/styles/window.css`, `tree.css`, `overflow-tab.css`, `link-mapper.css` or `facet-filter.css` in the same folder (each includes the theme variables).

Every rule sits in `@layer mki`, so your own unlayered CSS always wins and overrides need no specificity tricks:

```css
:root {
  --mki-color-accent: #0d9488;
  --mki-window-radius: 4px;
}
```

Light and dark themes follow the system by default. Set `data-mki-theme="light"` or `"dark"` on an ancestor element to fix one.

With Tailwind CSS v4, put `@layer theme, base, mki, components, utilities;` before `@import 'tailwindcss'`. Otherwise the order of the imports decides whether the reset of Tailwind removes the component styles; the [Window guide](docs/guides/window.md#with-tailwind-css-v4) has the details.

### 3. Open your first window

Inject `MkiWindowManager` and open a window. No provider, setting or extra element is needed: when the first window opens, the manager adds a host layer over the viewport by itself, which does not catch pointer events.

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

The content is any component. `data` is type-checked against its inputs, and the content can inject `MkiWindowRef`, the reference of its own window.

```ts
import { Component, inject, input } from '@angular/core';
import { MkiWindowRef } from '@mki-ng/components/window';

@Component({
  selector: 'app-notes',
  template: `
    <p>{{ text() }}</p>
    <button type="button" (click)="done()">Done</button>
  `,
})
export class NotesComponent {
  readonly text = input('');
  private readonly windowRef = inject<MkiWindowRef<NotesComponent, string>>(MkiWindowRef);

  done(): void {
    void this.windowRef.close('done');
  }
}
```

### 4. Show your first tree

Import `MkiTree` and give it folders. No provider or setting is needed.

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

This shows a navigator: one indented row per folder and item, every folder expanded, with keyboard navigation. Add `presentation="browser"` for folders with an item area. The tree never changes your data: it reports what the user does as events.

### 5. Show your first tab strip

Import `MkiOverflowTab`, give it tabs and bind the selected one. No provider or setting is needed.

```ts
import { Component, signal } from '@angular/core';
import { MkiOverflowTab, MkiOverflowTabId, MkiOverflowTabItem } from '@mki-ng/components/overflow-tab';

@Component({
  selector: 'app-side-panel',
  imports: [MkiOverflowTab],
  template: `
    <mki-overflow-tab label="Sections of the panel" [tabs]="tabs" [(selected)]="view" />

    @switch (view()) {
      @case ('details') { <p>The details.</p> }
      @case ('changes') { <p>The changes.</p> }
    }
  `,
})
export class SidePanelComponent {
  readonly tabs: MkiOverflowTabItem[] = [
    { id: 'details', label: 'Details', icon: 'D' },
    { id: 'changes', label: 'Changes', icon: 'C', badge: 25 },
  ];
  readonly view = signal<MkiOverflowTabId | null | undefined>(undefined);
}
```

The strip selects the first tab and keeps `view` in step. When the panel gets too narrow for both tabs, the tab that is not selected gives up its label and keeps its icon and its badge; narrower still, both do; and when not even that fits, the strip slides. The strip draws the tabs only: showing the view of the selected tab is up to you.

### 6. Link the items of two lists

Import `MkiLinkMapper`, give it two lists and bind the links. No provider or setting is needed.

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

The user presses a column and then a field, or drags a line from one to the other, and `links` holds the new list. A column has one link and a field any number of them; `linksPerSource` and `linksPerTarget` change that. The component only reports: saving the links is up to you.

### 7. Filter a list by its properties

Import `MkiFacetFilter`, give it the items and say which properties to filter by. No provider or setting is needed.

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

The component finds the options in the books and shows how many books each of them leads to. The groups narrow each other: after "Poetry", only the languages of the poetry books are left, and the user can start with either group. `filter.matches()` holds the books that match the choices. Showing them is up to you.

### Next steps

The [Window usage guide](docs/guides/window.md) covers everything about windows:

- The API of the open options and the window reference (close result, close guards, title, pinning)
- Placing the host layer yourself: boundary, reserved insets, dock position, scopes
- The three configuration levels: global `provideMkiWindowConfig()`, scope `provideMkiWindowScope()`, options of one call
- Placement and eviction strategies: the built-in ones and how to write your own
- Dock position and replacing the dock with templates
- Styling: classes, `data-*` attributes, CSS variables, light and dark themes, and the rules to add when the stylesheet is not loaded
- Keyboard interaction (`F6` switches windows, arrow keys move, `Alt` + arrow keys resize) and accessibility
- Recipes, supported scope (which API stays compatible) and known limitations

The [Tree usage guide](docs/guides/tree.md) covers everything about trees:

- Nested and flat data, your own fields, and what the tree keeps across data updates
- The two presentations: navigator and browser
- Every input, event and method; controlling expansion and selection yourself; lazy children
- Actions with their own conditions, and creating and renaming folders: the optional default dialogs, renaming in place, or your own user interface, with replaceable name rules
- Paged loading, sticky headers, sorting, virtual scrolling for large trees
- Template slots for items, headers, the empty state and icons
- Settings for the application or a part of it with `provideMkiTreeConfig()`, including every displayed text
- Styling: classes, `data-*` attributes, CSS variables, and the rules to add when the stylesheet is not loaded
- Keyboard interaction and accessibility, supported scope and known limitations

The [Overflow tab usage guide](docs/guides/overflow-tab.md) covers everything about tab strips:

- The tabs as data: labels, icons, badges, disabled tabs
- Selection that the strip manages or that you control, and the two-way binding
- What happens when the tabs do not fit: the compact, slide and menu strategies, and how the layout is worked out from measured sizes
- Sliding with a finger, a wheel and the edge buttons, and how the selected tab is kept in view
- Writing your own strategy
- Icons as text or templates, and tying the view of the selected tab to the strip
- Settings for the application or a part of it with `provideMkiOverflowTabConfig()`, including every displayed text
- Styling: classes, `data-*` attributes, CSS variables, the rules a replacement stylesheet must keep
- Keyboard interaction and accessibility, right-to-left, supported scope and known limitations

The [Link mapper usage guide](docs/guides/link-mapper.md) covers everything about linking two lists:

- Items and links as data, your own fields, and links that the component manages or that you control
- Making and removing links by pressing, by dragging and with the keyboard
- Which links are possible: limits for each list, your own rule, disabled items
- Marking what differs from the saved links, and saving or discarding the changes
- The filter for items without a link, the selection, and read-only use
- Template slots for the content of an item and for an empty list
- Settings for the application or a part of it with `provideMkiLinkMapperConfig()`, including every displayed text
- Styling: classes, `data-*` attributes, CSS variables, the rules a replacement stylesheet must keep
- Keyboard interaction and accessibility, right-to-left, supported scope and known limitations

The [Facet filter usage guide](docs/guides/facet-filter.md) covers everything about filtering a list:

- Items and the properties to filter by, items with several values, your own order and texts for the options
- Choices that the component manages or that you control, and keeping them in the address of the page
- How the groups narrow each other, and what happens to options that lead to no item
- What stays under the pointer while the groups change their height
- Long groups, a limited height, and a panel that can be closed on narrow screens
- A template slot for the content of an option
- Settings for the application or a part of it with `provideMkiFacetFilterConfig()`, including every displayed text
- Styling: classes, `data-*` attributes, CSS variables, the rules a replacement stylesheet must keep
- Keyboard interaction and accessibility, right-to-left, supported scope and known limitations

## Development

Requires Node 22.

```bash
npm install
```

```bash
npm start
```

`npm start` starts the demo app (`projects/demo`). It is also the manual acceptance page: it has one page per component, and each page walks through the scenarios of section 8 of that component's specification.

```bash
npm test
```

```bash
npm run build
```

`npm test` builds the library, compares the public API of the build with its snapshots, then runs the library tests in headless Chrome. `npm run test:unit` runs the tests alone, without building. `npm run build` builds the library into `dist/components`. The project structure and the steps to add a component are in [`docs/README.md`](docs/README.md).

## License

[MIT](LICENSE)
