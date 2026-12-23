# @mki-ng/components

Utility UI components for Angular. The components handle behavior and accessibility only. Their appearance comes from a plain CSS stylesheet (everything inside `@layer mki`), which you can override with CSS variables or your own rules.

| Component | Entry point |
|---|---|
| Window (floating window manager) | `@mki-ng/components/window` |
| Tree (folder tree) | `@mki-ng/components/tree`, optional dialogs in `@mki-ng/components/tree/dialogs` |

> The package name is provisional. The package is not published to npm yet.

## Installation

```bash
npm install @mki-ng/components @angular/cdk
```

Peer dependencies: `@angular/core`, `@angular/common`, `@angular/cdk`, all `^19.0.0`. A later major version of Angular is added to the range once the library has been tested with it.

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

## Documentation

- [Window usage guide](https://github.com/doristien1208/mki-ng-tools-components/blob/main/docs/guides/window.md)
- [Window behavior specification](https://github.com/doristien1208/mki-ng-tools-components/blob/main/docs/specs/window.md)
- [Tree usage guide](https://github.com/doristien1208/mki-ng-tools-components/blob/main/docs/guides/tree.md)
- [Tree behavior specification](https://github.com/doristien1208/mki-ng-tools-components/blob/main/docs/specs/tree.md)
- [Source code and all documentation](https://github.com/doristien1208/mki-ng-tools-components)

## License

MIT
