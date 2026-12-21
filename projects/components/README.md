# @mki-ng/components

Utility UI components for Angular. The components handle behavior and accessibility only. Their appearance comes from a plain CSS stylesheet (everything inside `@layer mki`), which you can override with CSS variables or your own rules.

| Component | Entry point |
|---|---|
| Window (floating window manager) | `@mki-ng/components/window` |

> The package name is provisional. The package is not published to npm yet.

## Installation

```bash
npm install @mki-ng/components @angular/cdk
```

Peer dependencies: `@angular/core`, `@angular/common`, `@angular/cdk`, all `>=19.0.0`.

## Quick start

Import the styles in your global CSS:

```css
@import '@mki-ng/components/styles/mki.css';
```

Put the host layer in the root component, then open a window (no provider or setting needed):

```ts
import { Component, inject } from '@angular/core';
import { MkiWindowHost, MkiWindowManager } from '@mki-ng/components/window';

import { NotesComponent } from './notes.component';

@Component({
  selector: 'app-root',
  imports: [MkiWindowHost],
  template: `
    <button type="button" (click)="openNotes()">Open notes</button>
    <mki-window-host />
  `,
})
export class AppComponent {
  private readonly windows = inject(MkiWindowManager);

  openNotes(): void {
    const ref = this.windows.open<NotesComponent, string>(NotesComponent, {
      title: 'Notes',
      data: { text: 'hello' },
    });
    ref?.closed.then((result) => console.log('closed with', result));
  }
}
```

`NotesComponent` is any component. `data` is type-checked against its inputs, and it can inject `MkiWindowRef` to close itself or read the state of its window.

## Documentation

- [Window usage guide](https://github.com/doristien1208/mki-ng-tools-components/blob/main/docs/guides/window.md)
- [Window behavior specification](https://github.com/doristien1208/mki-ng-tools-components/blob/main/docs/specs/window.md)
- [Source code and all documentation](https://github.com/doristien1208/mki-ng-tools-components)

## License

MIT
