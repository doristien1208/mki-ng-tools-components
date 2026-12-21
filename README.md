# mki-ng-tools-components

Utility UI components for Angular. Every component is designed and implemented anew from a behavior specification. The specifications are in [`docs/specs`](docs/specs); the conventions shared by all components are in [`docs/design-principles.md`](docs/design-principles.md).

| Component | Entry point | Status | Documentation |
|---|---|---|---|
| Window (floating window manager) | `@mki-ng/components/window` | Implemented, not published yet | [Usage guide](docs/guides/window.md), [specification](docs/specs/window.md) |
| Tree (folder tree) | — | Specification stage | [Specification](docs/specs/tree.md) |

> The package name `@mki-ng/components` is provisional and not published to npm yet. The prefix of classes, CSS variables and selectors is always `mki`, whatever the package name.

## Requirements

- Angular 19 or later (`@angular/core`, `@angular/common` and `@angular/cdk` are peer dependencies, `>=19`).
- No CSS framework needed. The styles are one plain CSS stylesheet, entirely inside `@layer mki`.

## Quick start

### 1. Install

```bash
npm install @mki-ng/components @angular/cdk
```

To try it in another project before it is published, build it in this repository and install the output folder:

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

For Window only, add `node_modules/@mki-ng/components/styles/window.css` to `styles` in `angular.json` instead (it includes the theme variables).

Every rule sits in `@layer mki`, so your own unlayered CSS always wins and overrides need no specificity tricks:

```css
:root {
  --mki-color-accent: #0d9488;
  --mki-window-radius: 4px;
}
```

Light and dark themes follow the system by default. Set `data-mki-theme="light"` or `"dark"` on an ancestor element to fix one.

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

### Next steps

The [Window usage guide](docs/guides/window.md) covers everything:

- The API of the open options and the window reference (close result, close guards, title, pinning)
- Placing the host layer yourself: boundary, reserved insets, dock position, scopes
- The three configuration levels: global `provideMkiWindowConfig()`, scope `provideMkiWindowScope()`, options of one call
- Placement and eviction strategies: the built-in ones and how to write your own
- Dock position and replacing the dock with templates
- Styling: classes, `data-*` attributes, CSS variables, light and dark themes, and the rules to add when the stylesheet is not loaded
- Keyboard interaction (`F6` switches windows, arrow keys move, `Alt` + arrow keys resize) and accessibility
- Recipes, supported scope (which API stays compatible) and known limitations

## Development

Requires Node 22.

```bash
npm install
```

```bash
npm start
```

`npm start` starts the demo app (`projects/demo`). It is also the manual acceptance page and walks through the 13 scenarios of section 8 of the specification.

```bash
npm test
```

```bash
npm run build
```

`npm test` first compares the public API with its snapshot, then runs the library tests in headless Chrome. `npm run build` builds the library into `dist/components`. The project structure and the steps to add a component are in [`docs/README.md`](docs/README.md).

## License

[MIT](LICENSE)
