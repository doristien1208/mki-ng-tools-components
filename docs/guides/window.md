# Window usage guide

Floating window manager: open windows on the page that can be moved, resized, minimized and pinned, with any Angular component as content.

This document is for developers who use the component. The full definition of the behavior (every requirement, the acceptance scenarios, the design trade-offs) is in the [specification](../specs/window.md).

- [1. Installation](#1-installation)
- [2. Adding the stylesheet](#2-adding-the-stylesheet)
- [3. Quick start](#3-quick-start)
- [4. Open options](#4-open-options)
- [5. Window reference](#5-window-reference)
- [6. Window manager](#6-window-manager)
- [7. Host layer](#7-host-layer)
- [8. Three levels of settings](#8-three-levels-of-settings)
- [9. Placement and eviction strategies](#9-placement-and-eviction-strategies)
- [10. Dock](#10-dock)
- [11. Custom drag handles](#11-custom-drag-handles)
- [12. Styling](#12-styling)
- [13. Keyboard and accessibility](#13-keyboard-and-accessibility)
- [14. Recipes](#14-recipes)
- [15. Supported scope](#15-supported-scope)
- [16. Known limitations](#16-known-limitations)

## 1. Installation

```bash
ng add @angular/cdk
```

```bash
npm install @mki-ng/components
```

The first command adds the Angular CDK in the version that fits your Angular; skip it if your project has the CDK already. `npm install @angular/cdk` would take the newest version, which only fits the newest Angular.

| Peer dependency | Version | Purpose |
|---|---|---|
| `@angular/core` | `>=19.0.0 <23.0.0` | |
| `@angular/common` | `>=19.0.0 <23.0.0` | |
| `@angular/cdk` | `>=19.0.0 <23.0.0` | Window currently uses only `@angular/cdk/platform`, to tell whether it runs in a browser |

The range covers Angular 19 to 22. A later major version is added once the library has been tested with it; until then npm reports a peer dependency conflict there.

Every API is imported from the secondary entry point `@mki-ng/components/window`. Components and directives are standalone; put the ones you use into the `imports` of your component.

> The package `@mki-ng/components` is not published to npm yet. Until it is, run `npm run build` in this repository and install the build output with `npm install <repository path>/dist/components`.

## 2. Adding the stylesheet

The Angular components carry no appearance; they only write classes and `data-*` attributes. The appearance comes from the plain CSS shipped with the package, entirely inside `@layer mki`.

| File | Contents |
|---|---|
| `styles/mki.css` | Everything: theme variables plus every component |
| `styles/theme.css` | Theme variables (`--mki-*`) only |
| `styles/window.css` | The Window rules; the file starts with `@import './theme.css'` |

**Option 1: everything.** Add one line to your global CSS:

```css
@import '@mki-ng/components/styles/mki.css';
```

**Option 2: Window only.** List the files you need in `styles` in `angular.json`:

```json
"styles": [
  "node_modules/@mki-ng/components/styles/theme.css",
  "node_modules/@mki-ng/components/styles/window.css",
  "src/styles.css"
]
```

`window.css` already imports `theme.css`, so listing `window.css` alone works too; listing both does not duplicate the output (the Angular build merges identical files). The same file can also be imported from your global CSS with `@import '@mki-ng/components/styles/window.css'`.

### With Tailwind CSS v4

Tailwind v4 keeps its styles in cascade layers, and `@import 'tailwindcss'` declares their order: `theme`, `base`, `components`, `utilities`. Between layers, the one declared later wins, whatever the specificity of the rules. So the place of `mki` in that order matters. Declare the order yourself, before both imports:

```css
@layer theme, base, mki, components, utilities;

@import 'tailwindcss';
@import '@mki-ng/components/styles/mki.css';
```

With `mki` after `base` and before `utilities`, the reset of Tailwind (Preflight, which sits in `base`) leaves the component styles alone, and utility classes still win over them.

Without that first line, the order of the two imports decides:

| Order of the imports | Result |
|---|---|
| `mki.css` before `tailwindcss` | `mki` is the lowest layer, and Preflight removes the padding, margins and borders of the components. Do not use this order |
| `mki.css` after `tailwindcss` | The components look as intended, but `mki` is above `utilities`: a utility class cannot override what a component rule sets on the same element |

When the stylesheet is listed in `angular.json` (option 2), list it after the file that imports Tailwind, and keep the `@layer` line at the top of that file.

Preflight still applies to what you put into a window yourself, as it does on the rest of the page. Your own CSS outside any layer wins over both.

### Without the stylesheet

The component writes the following as inline styles, so they do not depend on the stylesheet: the host layer covering the boundary; the position, size and stacking order of windows; pointer events passing through the host layer; hiding when minimized; moving by dragging the title bar; all keyboard interaction.

What is missing is the appearance and the geometry of the resize handles: the handles are empty `div` elements without position or size, so windows cannot be resized with the pointer. When you write your own appearance, add at least these rules:

```css
.mki-window {
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  background: Canvas;
  border: 1px solid GrayText;
}
.mki-window-body {
  flex: 1;
  min-height: 0;
  overflow: auto;
}
.mki-window-resize-handle {
  position: absolute;
}
.mki-window-resize-handle[data-edge='n'] { top: -4px; left: 8px; right: 8px; height: 8px; cursor: ns-resize; }
.mki-window-resize-handle[data-edge='s'] { bottom: -4px; left: 8px; right: 8px; height: 8px; cursor: ns-resize; }
.mki-window-resize-handle[data-edge='e'] { right: -4px; top: 8px; bottom: 8px; width: 8px; cursor: ew-resize; }
.mki-window-resize-handle[data-edge='w'] { left: -4px; top: 8px; bottom: 8px; width: 8px; cursor: ew-resize; }
.mki-window-resize-handle[data-edge='ne'] { top: -4px; right: -4px; width: 12px; height: 12px; cursor: nesw-resize; }
.mki-window-resize-handle[data-edge='se'] { bottom: -4px; right: -4px; width: 12px; height: 12px; cursor: nwse-resize; }
.mki-window-resize-handle[data-edge='sw'] { bottom: -4px; left: -4px; width: 12px; height: 12px; cursor: nesw-resize; }
.mki-window-resize-handle[data-edge='nw'] { top: -4px; left: -4px; width: 12px; height: 12px; cursor: nwse-resize; }
.mki-window-dock {
  position: absolute;
  right: 16px;
  bottom: 16px;
  background: Canvas;
}
```

The three `.mki-window-body` rules let the content scroll inside the window; the last block puts the dock in the bottom-right corner (without it the dock appears in the top-left corner of the host layer and still works).

## 3. Quick start

**Step 1: open a window.** Inject `MkiWindowManager` and call `open()`. The global window manager is provided by the root injector, so no provider or setting is needed. When it opens a window and no host layer renders it, it adds one over the viewport by itself. The host layer does not catch pointer events, so the content below stays usable. To choose the boundary, reserved insets or dock position, place the host layer yourself, see [host layer](#7-host-layer).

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

**Step 2: write the content component.** The content is a regular component. Every key of `data` matches one of its inputs, and the compiler checks names and types. The content component can inject `MkiWindowRef`, the reference of the window it is in, without knowing the identifier.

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

The second type parameter of `open()` (`string` here) is the type of the close result. Pressing "Done" makes `ref.closed` on the opening side receive `'done'`; closing with the close button of the title bar gives `undefined`.

## 4. Open options

Every field of `options` in `MkiWindowManager.open(component, options)` is optional. Defaults marked "setting" come from the [three levels of settings](#8-three-levels-of-settings); the built-in default is in parentheses.

| Option | Type | Default | Description |
|---|---|---|---|
| `id` | `string` | Generated (`mki-window-1`, `mki-window-2`, …) | Window identifier. Opening again with an existing id does not create a second instance, see "Opening again" below |
| `title` | `string` | `''` | Title bar text, also the accessible name of the window |
| `data` | Part of the inputs of the content component | Not passed | Passed to the inputs of the content component. A key that is not an input throws an error at runtime |
| `icon` | `string \| TemplateRef<unknown>` | None | Icon of the title bar and the dock: text (an emoji, an icon font ligature) or a template |
| `position` | `{ x: number; y: number }` | Decided by `placement` | Top-left corner inside the boundary, limited to the boundary |
| `size` | `{ width: number; height: number }` | Setting `defaultSize` (400×300) | Limited by `minSize`, `maxSize` and the boundary |
| `pinned` | `boolean` | `false` | Pinned from the start |
| `movable` | `boolean` | Setting `movable` (`true`) | Whether the window can be moved |
| `resizable` | `boolean` | Setting `resizable` (`true`) | Whether the window can be resized |
| `resizeEdges` | `readonly MkiWindowResizeEdge[]` | Setting `resizeEdges` (all eight) | Enabled resize directions: `'n'`, `'ne'`, `'e'`, `'se'`, `'s'`, `'sw'`, `'w'`, `'nw'` |
| `minSize` | `{ width; height }` | Setting `minSize` (200×150) | Minimum size. Wins when it conflicts with the boundary |
| `maxSize` | `{ width; height } \| null` | Setting `maxSize` (`null`) | Maximum size; `null` means the boundary is the limit |
| `placement` | `MkiWindowPlacementStrategy` | Setting `placement` (`cascadePlacement()`) | Decides the position when no `position` is given |
| `reopenBehavior` | `'focus' \| 'update'` | Setting `reopenBehavior` (`'focus'`) | Whether opening again swaps in the `data` of this call |
| `closeOnEscape` | `boolean` | Setting `closeOnEscape` (`false`) | Whether `Esc` closes the window while focus is inside it |
| `injector` | `Injector` | The injector of the window frame | Parent injector of the content component, see below |

**Return value.** The window reference `MkiWindowRef<C, R>`, never `null`.

**Errors.** When the first argument is not a component, or `data` has a key that is not an input, `open()` throws an `Error` and no window opens. When `maxWindows` is reached and the eviction strategy refuses the window, `open()` throws `MkiWindowLimitError` (its `maxWindows` holds the limit). That only happens with a strategy that can refuse, such as `rejectWhenFull()`; with the default strategy it never does. `tryOpen()` takes the same arguments and returns `null` instead of throwing `MkiWindowLimitError`.

**Opening again.** Calling `open()` with an existing `id`: a minimized window is restored, the window moves to the top and receives focus, and the same reference is returned. Only when `reopenBehavior` is `'update'` and this call passes `data` is the data replaced; the title, size and other options never change.

**`injector`.** By default the content component looks up services from where `<mki-window-host>` is, not from the component that calls `open()`. To give the content component the providers of the opening side, pass the injector of the opening side; `MkiWindowRef` can still be injected.

```ts
private readonly injector = inject(Injector);

openWithMyProviders(): void {
  // The content now looks up services from this component's injector
  this.windows.open(NotesComponent, { title: 'Notes', injector: this.injector });
}
```

**Type of `data`.** Derived from the content component: signal inputs declared with `input()` and `model()` are checked against their write type; other public members that are not signals, outputs or methods (such as `@Input()` fields) are also accepted at compile time and checked to be inputs when opening. Whether required inputs (`input.required()`) are passed cannot be checked at compile time.

## 5. Window reference

`MkiWindowRef<C, R>` is the control interface of one window. `C` is the content component, `R` the type of the close result. There are three ways to get one:

- On the opening side: the return value of `open()`.
- Inside the content component: `inject(MkiWindowRef)`. With types: `inject<MkiWindowRef<MyContent, MyResult>>(MkiWindowRef)`. Keep the member `private` or `protected`, as in the examples. With TypeScript 6 (Angular 22), a public member needs its type written out, because that type refers to the component the member belongs to: `readonly windowRef: MkiWindowRef<MyContent, MyResult> = inject(MkiWindowRef);`.
- Anywhere: `MkiWindowManager.get(id)`.

`MkiWindowRef` is an abstract class. Only the manager creates references; you cannot create one with `new`.

### Read-only state (signals)

| Member | Type | Description |
|---|---|---|
| `id` | `string` | Identifier (a plain property, not a signal) |
| `title` | `Signal<string>` | Title |
| `state` | `Signal<'open' \| 'minimized'>` | Open or minimized. A closed window no longer exists, so there is no "closed" state |
| `pinned` | `Signal<boolean>` | Whether the window is pinned |
| `position` | `Signal<{ x; y }>` | Top-left corner |
| `size` | `Signal<{ width; height }>` | Size |
| `data` | `Signal<…>` | The data currently passed to the content component |
| `focused` | `Signal<boolean>` | Whether this is the open window on top |
| `isClosed` | `Signal<boolean>` | Whether the window is closed |
| `record` | `Signal<MkiWindowEntry>` | The full window record; keeps its last value after closing |
| `closed` | `Promise<R \| undefined>` | Resolves once the window is gone, with the result passed to `close()` |

> **`position` and `size` right after `open()` can be provisional.** A window gets its real place once the boundary is known, and the boundary is known only after a host layer has measured it. That is not yet the case for the first window of the automatic host layer, nor for a window opened in the constructor or `ngOnInit` of the component whose template holds `<mki-window-host>`. Until then the placement strategy works with a boundary of 1024 × 768 and the size is not limited by the boundary. The real values arrive before the window is painted, so nothing jumps on screen; both members are signals, so a template or a `computed()` that reads them follows. Only code that reads them once, in the same task as `open()`, sees the provisional values. A `position` given in the open options is kept, limited to the boundary.

> **`position` and `size` change when a drag or a resize ends, not during it.** While the pointer moves, the window follows on screen, but both signals keep their value until the pointer is released; a cancelled gesture changes nothing. The moves run no change detection in your application, with or without zone.js: a drag or a resize costs one pass when it starts and one when it ends.

### Methods

| Method | Description |
|---|---|
| `close(result?: R): Promise<boolean>` | Requests closing. Resolves `false` and keeps the window when it is pinned or a close guard does not agree |
| `minimize()` | Minimizes to the dock |
| `restore()` | Restores from the dock, keeping position, size, scroll position and content state |
| `focus()` | Moves to the top and takes focus; a minimized window is restored first |
| `setPinned(pinned: boolean)`, `togglePin()` | Sets or toggles pinning |
| `setTitle(title: string)` | Changes the title |
| `setPosition({ x, y })` | Moves, limited to the boundary |
| `setSize({ width, height })` | Resizes from the top-left corner, applying the size limits and the boundary |
| `setData(data)` | Replaces the data passed to the content component |
| `addCloseGuard(guard): () => void` | Adds a close guard and returns a function that removes it |

### Usage on the opening side

```ts
async openAndWait(): Promise<void> {
  const ref = this.windows.open<NotesComponent, string>(NotesComponent, {
    id: 'notes',
    title: 'Notes',
  });

  ref.setTitle('Notes (editing)');
  ref.setPinned(true);
  console.log(ref.state(), ref.pinned(), ref.position(), ref.size());

  console.log(await ref.close('bye')); // false: a pinned window stays open
  ref.setPinned(false);
  console.log(await ref.close('bye')); // true
  console.log(await ref.closed); // 'bye'
}
```

### Usage inside the content component

See `NotesComponent` in the [quick start](#3-quick-start), and the close guard and automatic closing in the [recipes](#14-recipes).

### Close result

`closed` always resolves; its value depends on how the window was closed:

| Closed by | Value of `closed` |
|---|---|
| `ref.close(result)`, `manager.close(id, result)` | `result` |
| The close button of the title bar or the dock, `Esc`, `closeAll()` | `undefined` |
| Eviction, `forceCloseAll()`, destroying a scope | `undefined` |

### Close guards

The `guard` of `addCloseGuard(guard)` is `() => boolean | Promise<boolean>`. Returning `false`, resolving `false` or throwing keeps the window open. A window can have several guards; they run in the order they were added and stop at the first one that does not agree.

- Guards run for: `close()`, the close buttons of the title bar and the dock, `Esc`, `manager.close()`, `manager.closeAll()`.
- Guards do not run for: eviction, `forceCloseAll()`, destroying a scope.
- A pinned window does not run its guards; it reports not closed right away.
- The guards of a window are removed automatically when it closes, so the content component needs no cleanup.

## 6. Window manager

`MkiWindowManager` manages a set of windows. The root injector has one global instance; `provideMkiWindowScope()` creates another one in the injector it is provided in.

| Member | Description |
|---|---|
| `open(component, options?)` | Opens a window, see [open options](#4-open-options) |
| `tryOpen(component, options?)` | Same as `open()`, but returns `null` instead of throwing `MkiWindowLimitError` |
| `get(id)` | Returns the window reference, or `undefined` when it does not exist |
| `close(id, result?)` | Same as `ref.close()` |
| `minimize(id)`, `restore(id)`, `focus(id)` | Same as the methods of the window reference with these names |
| `setData(id, data)` | Same as `ref.setData()` (without compile-time type checking) |
| `minimizeAll()` | Minimizes every window |
| `closeAll(): Promise<void>` | Closes every window that is not pinned; close guards run as usual |
| `forceCloseAll()` | Closes everything, pinned and minimized windows included, skipping close guards |
| `cycle(direction?: 1 \| -1): boolean` | Moves focus to the next (`1`) or previous (`-1`) open window; returns `false` when there is no window |
| `windows`, `openWindows`, `minimizedWindows` | Window lists as `Signal`, in stacking order, the last one on top |
| `focusedWindow` | The open window on top, or `null` |

The lists and the window records in them (type `MkiWindowEntry`) are frozen; changing them throws a `TypeError`.

```ts
async tidyUp(): Promise<void> {
  this.windows.minimizeAll();
  await this.windows.closeAll(); // Pinned windows stay; close guards still run
  this.windows.forceCloseAll(); // Closes every window and skips close guards
}
```

## 7. Host layer

`<mki-window-host>` draws every window and the dock of one manager.

**Automatic host layer.** The global manager needs no host layer in your templates: while it has windows and no host layer renders them, it adds one over the viewport by itself.

- It is added after `open()`, once the current task has finished, as the last child of `document.body`. A host layer placed during the same task (for example in the template of a component that calls `open()` in its constructor) prevents it.
- It uses the global settings: `boundary`, `insets` and `dockPosition` from `provideMkiWindowConfig()` apply to it.
- It works without the stylesheet, like any host layer.
- A host layer you place takes over: the automatic one is removed and the windows move into yours. Their content components are created again there, so place your host layer in the root component when the content must keep its state. When your last host layer goes away while windows remain, the automatic one comes back.
- It is removed when the application is destroyed.
- Outside the browser (server-side rendering) no host layer and no other DOM is created. `open()` still records the window and returns its reference; nothing is drawn, and closing works as usual.

**Scopes.** A scope created with `provideMkiWindowScope()` never adds a host layer by itself; place one inside the scope. A window opened in a scope without a host layer stays in the scope, hidden until a host layer is placed, and development mode reports the missing host layer with `console.error`.

**Placing the host layer yourself.** Place `<mki-window-host>` when you need a boundary other than the viewport, reserved insets or a dock position for one layer, or the dock templates of [section 10](#10-dock). Use one per manager; when a manager has two placed host layers, development mode warns in the console.

| Input | Type | Default | Description |
|---|---|---|---|
| `boundary` | `'viewport' \| 'parent' \| HTMLElement \| ElementRef<HTMLElement> \| (() => HTMLElement \| ElementRef<HTMLElement> \| null \| undefined)` | Setting `boundary` (`'viewport'`) | Area windows may move in. `'parent'` fills the nearest positioned ancestor; an element makes it follow the padding box of that element |
| `insets` | `Partial<{ top; right; bottom; left }>` | Setting `insets` (all 0) | Reserved area inside the boundary that windows must not enter, merged side by side with the settings |
| `dockPosition` | `'top-left' \| 'top-right' \| 'bottom-left' \| 'bottom-right'` | Setting `dockPosition` (`'bottom-right'`) | Corner of the dock |

When the boundary or the reserved area changes (window resize, element size change, input change), every window is limited to the area again.

Using an element as the boundary and reserving 48px at the top for a toolbar:

```ts
import { Component } from '@angular/core';
import { MkiWindowHost } from '@mki-ng/components/window';

@Component({
  selector: 'app-workspace-layout',
  imports: [MkiWindowHost],
  template: `
    <div class="layout">
      <aside>Sidebar</aside>
      <main #workspace class="workspace">Workspace</main>
    </div>
    <mki-window-host [boundary]="workspace" [insets]="{ top: 48 }" />
  `,
})
export class WorkspaceLayoutComponent {}
```

The stacking level of the host layer is the CSS variable `--mki-window-host-z` (default `1000`). Every window is ordered inside this layer, so windows never compete with the `z-index` of other elements on the page.

## 8. Three levels of settings

Settings are merged from the outside in; inner levels win, and missing items are inherited from outer levels:

1. Built-in defaults (see the settings table below).
2. **Global**: `provideMkiWindowConfig()` in the application providers.
3. **Scope**: `provideMkiWindowScope()` in the providers of a component or a route (the two have different lifetimes, see the [recipes](#a-scope-tied-to-a-page-or-area)). Nested scopes inherit from the outer scope.
4. **Host layer inputs**: `boundary`, `insets` and `dockPosition` only.
5. **Options of one `open()` call**: only the items in the open options table.

`insets` and `labels` are merged key by key; every other item is replaced as a whole. The type of the settings object is `MkiWindowConfig`, and every item is optional.

Settings are read once, when the manager is created, and do not change afterwards. Resolving copies the objects passed in and freezes the result, so changing the original object later does not affect managers that already exist. Also, `provideMkiWindowConfig()` only affects managers created below it: in the providers of a regular component without a scope, the global manager does not see it. To give an area different settings, use `provideMkiWindowScope()`.

### Settings

| Setting | Type | Built-in default | Where it can be set |
|---|---|---|---|
| `maxWindows` | `number \| null` | `null` (no limit) | Global, scope |
| `evictionStrategy` | `MkiWindowEvictionStrategy` | `evictOldestUnpinned()` | Global, scope |
| `reopenBehavior` | `'focus' \| 'update'` | `'focus'` | Global, scope, one call |
| `defaultSize` | `{ width; height }` | 400×300 | Global, scope (one call uses `size`) |
| `minSize` | `{ width; height }` | 200×150 | Global, scope, one call |
| `maxSize` | `{ width; height } \| null` | `null` (the boundary is the limit) | Global, scope, one call |
| `placement` | `MkiWindowPlacementStrategy` | `cascadePlacement()` | Global, scope, one call |
| `boundary` | See [host layer](#7-host-layer) | `'viewport'` | Global, scope, host layer |
| `insets` | `Partial<{ top; right; bottom; left }>` | All 0 | Global, scope, host layer |
| `movable` | `boolean` | `true` | Global, scope, one call |
| `resizable` | `boolean` | `true` | Global, scope, one call |
| `resizeEdges` | `readonly MkiWindowResizeEdge[]` | All eight | Global, scope, one call |
| `keyboardStep` | `number` | `10` (px) | Global, scope |
| `keyboardStepLarge` | `number` | `50` (px) | Global, scope |
| `closeOnEscape` | `boolean` | `false` | Global, scope, one call |
| `cycleShortcut` | `string \| null` | `'F6'` | Global, scope |
| `dockPosition` | `'top-left' \| 'top-right' \| 'bottom-left' \| 'bottom-right'` | `'bottom-right'` | Global, scope, host layer |
| `labels` | `Partial<MkiWindowLabels>` | English, see the table below | Global, scope |

How to write `cycleShortcut`: the last part is the key (`KeyboardEvent.key`, case-insensitive), optionally preceded by `ctrl`, `alt` or `meta` (or `cmd`), joined with `+`, for example `'ctrl+F6'` or `'alt+w'`. Adding `Shift` always cycles backwards. `null` turns it off.

### Displayed texts (`labels`)

Every text the component shows or announces comes from `labels`; the built-in texts are English. To localize, provide `labels` in the global or scope settings, listing only the keys you change; the rest are inherited from the outer settings.

| Key | Built-in value | Purpose |
|---|---|---|
| `close` | `Close` | Name of the close button |
| `closeDisabled` | `Pinned windows cannot be closed. Unpin the window first.` | Explanation on the close button of a pinned window |
| `minimize` | `Minimize` | Name of the minimize button |
| `pin` / `unpin` | `Pin` / `Unpin` | Name and hint of the pin button |
| `pinned` | `Pinned` | Alternative text of the pinned marker in the dock |
| `moveHint` | `Arrow keys move the window. Hold Shift for larger steps. Hold Alt to resize instead.` | Keyboard hint of the drag handle |
| `dock` | `Minimized windows` | Name and heading of the dock |
| `restore` | `(title) => 'Restore ' + title` | Name of the restore button in the dock |
| `closeWindow` | `(title) => 'Close ' + title` | Name of the close button in the dock |

### Global

The example below sets a limit and a default size, and rewrites every displayed text. The built-in texts are English; `labels` is the setting for localization, and takes text in any language. To keep the example in English, it shows another English wording.

```ts
// app.config.ts
import { ApplicationConfig } from '@angular/core';
import { provideMkiWindowConfig } from '@mki-ng/components/window';

export const appConfig: ApplicationConfig = {
  providers: [
    provideMkiWindowConfig({
      maxWindows: 8,
      defaultSize: { width: 480, height: 360 },
      labels: {
        close: 'Close window',
        closeDisabled: 'This window is pinned. Unpin it to close it.',
        minimize: 'Minimize window',
        pin: 'Pin window',
        unpin: 'Unpin window',
        pinned: 'Pinned window',
        moveHint: 'Use the arrow keys to move the window, with Shift for bigger steps. Add Alt to resize it.',
        dock: 'Minimized',
        restore: (title) => `Show ${title}`,
        closeWindow: (title) => `Close ${title} window`,
      },
    }),
  ],
};
```

### Scope

`provideMkiWindowScope(config)` creates a new manager and can override settings at the same time. Injecting `MkiWindowManager` inside the scope gives this manager; put a host layer inside the scope to draw its windows. When the component of the scope is destroyed, its windows close too (without running close guards).

```ts
import { Component, inject } from '@angular/core';
import {
  MkiWindowHost,
  MkiWindowManager,
  centerPlacement,
  provideMkiWindowScope,
} from '@mki-ng/components/window';

import { NotesComponent } from './notes.component';

@Component({
  selector: 'app-editor-page',
  imports: [MkiWindowHost],
  providers: [provideMkiWindowScope({ maxWindows: 3, dockPosition: 'top-right' })],
  template: `
    <section class="editor-area">
      <button type="button" (click)="openNotes()">Open notes</button>
      <mki-window-host boundary="parent" />
    </section>
  `,
  styles: `
    .editor-area {
      position: relative; /* boundary="parent" fills the nearest positioned ancestor */
      height: 480px;
    }
  `,
})
export class EditorPageComponent {
  private readonly windows = inject(MkiWindowManager); // The manager of this scope

  openNotes(): void {
    this.windows.open(NotesComponent, {
      title: 'Notes',
      placement: centerPlacement(), // Options of one call win over the scope and the global config
      resizable: false,
    });
  }
}
```

### One call

In the example above, `placement` and `resizable` in `openNotes()` affect only that one window.

## 9. Placement and eviction strategies

Both are functions, and you can replace them with your own.

### Placement strategies

When no `position` is given, the placement strategy decides the top-left corner of a new window.

| Built-in | Parameters and defaults | Behavior |
|---|---|---|
| `cascadePlacement(options?)` | `origin`: `{ x: 24, y: 24 }`; `offset`: `{ x: 28, y: 28 }` | Cascade: starting at `origin`, every slot is shifted right and down by `offset`, and the first slot not taken is used; a slot becomes free again when its window closes |
| `centerPlacement()` | — | Centered |
| `edgePlacement(options)` | `edge`: `'top' \| 'right' \| 'bottom' \| 'left'` (required); `margin`: `16`; `align`: `'start' \| 'center' \| 'end'`, default `'center'` | Against one side of the usable area |

```ts
cascadePlacement({ origin: { x: 40, y: 40 }, offset: { x: 32, y: 32 } });
edgePlacement({ edge: 'right', margin: 24, align: 'start' });
```

The type of a custom strategy is `MkiWindowPlacementStrategy`: it receives a context and returns `{ x, y }`.

| Context field | Contents |
|---|---|
| `size` | Size of the new window (size limits already applied) |
| `bounds` | Size of the boundary |
| `insets` | Reserved area |
| `area` | Usable area (the boundary minus the reserved area), `{ x, y, width, height }`, with the top-left corner of the boundary as origin |
| `windows` | Existing windows as `MkiWindowEntry` snapshots (minimized ones included), in stacking order |

The context and the window records in it are frozen read-only snapshots, so a strategy cannot change the window state through them. The return value is rounded to integers and then limited to the boundary, so a strategy need not handle going out of range.

A strategy can run twice for the same window: a window opened before the boundary is known (see [section 5](#read-only-state-signals)) is placed again once it is, with the real `bounds` and `area`, and with the windows that were opened before it. Keep a strategy free of side effects.

```ts
import { MkiWindowPlacementStrategy } from '@mki-ng/components/window';

/** Stacks windows down the right edge of the usable area, 40px apart. */
export function rightColumnPlacement(gap = 16): MkiWindowPlacementStrategy {
  return ({ size, area, windows }) => ({
    x: area.x + area.width - size.width - gap,
    y: area.y + gap + windows.length * 40,
  });
}
```

### Eviction strategies

Called before a new window opens, only when `maxWindows` is set and the number of windows (minimized ones included) has reached it.

| Built-in | Behavior |
|---|---|
| `evictOldestUnpinned()` | Default. Closes the oldest unpinned windows in opening order until the new window fits. When every window is pinned, nothing can be closed and the limit may be exceeded |
| `rejectWhenFull()` | Refuses to open: `open()` throws `MkiWindowLimitError`, `tryOpen()` returns `null` |

The type of a custom strategy is `MkiWindowEvictionStrategy`: it receives `{ windows, maxWindows }` (a frozen read-only snapshot, `windows` being `MkiWindowEntry` snapshots; copy `windows` before sorting, for example with `filter()` or `[...windows]`) and returns one of these:

| Return | Result |
|---|---|
| `{ action: 'evict', ids: [...] }` | Closes these windows (without running close guards), then opens the new window |
| `{ action: 'reject' }` | Does not open: `open()` throws `MkiWindowLimitError`, `tryOpen()` returns `null` |
| `{ action: 'allow' }` | Opens anyway and lets the limit be exceeded |

```ts
import { MkiWindowEvictionStrategy } from '@mki-ng/components/window';

/** Evicts minimized windows first, then the oldest ones. Refuses when no room can be made. */
export function evictMinimizedFirst(): MkiWindowEvictionStrategy {
  return ({ windows, maxWindows }) => {
    const needed = windows.length - maxWindows + 1;
    const ids = windows
      .filter((record) => !record.pinned)
      .sort((a, b) =>
        a.state !== b.state ? (a.state === 'minimized' ? -1 : 1) : a.order - b.order,
      )
      .slice(0, needed)
      .map((record) => record.id);
    return ids.length >= needed ? { action: 'evict', ids } : { action: 'reject' };
  };
}
```

The `order` of a window record is its creation order (smaller is older), unrelated to the stacking order.

Both custom strategies are used through the settings:

```ts
provideMkiWindowConfig({
  maxWindows: 5,
  placement: rightColumnPlacement(),
  evictionStrategy: evictMinimizedFirst(),
});
```

## 10. Dock

While there are minimized windows, the host layer shows the dock: a collapsible list in which every row has a restore button and a close button; pinned windows have a marker and a disabled close button.

Set its position to one of the four corners with the `dockPosition` setting or the `dockPosition` input of the host layer. The dock stays out of the area reserved by `insets`.

### Replacing each row

Put `<ng-template mkiWindowDockItem let-window>` inside a host layer you place (see [section 7](#7-host-layer)). `window` is the `MkiWindowRef` of the window of that row. The component still provides the frame, heading and collapsing of the dock; the buttons in the row are yours.

```ts
import { Component } from '@angular/core';
import { MkiWindowDockItemTemplate, MkiWindowHost } from '@mki-ng/components/window';

@Component({
  selector: 'app-dock-rows',
  imports: [MkiWindowHost, MkiWindowDockItemTemplate],
  template: `
    <mki-window-host dockPosition="bottom-left">
      <ng-template mkiWindowDockItem let-window>
        <button type="button" class="mki-window-dock-restore" (click)="window.restore()">
          <span class="mki-window-dock-title">{{ window.title() }}</span>
        </button>
        <button type="button" [disabled]="window.pinned()" (click)="window.close()">Close</button>
      </ng-template>
    </mki-window-host>
  `,
})
export class DockRowsComponent {}
```

### Replacing the whole dock

Put `<ng-template mkiWindowDock let-windows let-position="position">`. `windows` is the array of `MkiWindowRef` of every minimized window, `position` the resolved `dockPosition`. Appearance, positioning and accessibility are yours.

The host layer itself does not receive pointer events, but the component renders a `display: contents; pointer-events: auto` container around the template, so a custom dock is clickable without extra settings; the container has no box and does not cover the content below.

```ts
import { Component } from '@angular/core';
import { MkiWindowDockTemplate, MkiWindowHost } from '@mki-ng/components/window';

@Component({
  selector: 'app-task-bar',
  imports: [MkiWindowHost, MkiWindowDockTemplate],
  template: `
    <mki-window-host [insets]="{ bottom: 40 }">
      <ng-template mkiWindowDock let-windows let-position="position">
        <nav class="task-bar" [attr.data-position]="position" aria-label="Minimized windows">
          @for (window of windows; track window.id) {
            <button type="button" (click)="window.restore()">{{ window.title() }}</button>
          }
        </nav>
      </ng-template>
    </mki-window-host>
  `,
  styles: `
    .task-bar {
      position: absolute;
      left: 0;
      right: 0;
      bottom: 0;
      height: var(--mki-window-inset-bottom); /* The space reserved with insets, which windows stay out of */
      display: flex;
      gap: 4px;
    }
  `,
})
export class TaskBarComponent {}
```

The host layer writes four variables, `--mki-window-inset-top`, `-right`, `-bottom` and `-left` (values in px), which a custom dock can use for positioning.

## 11. Custom drag handles

The title bar is a drag handle. To offer another one inside the content (for example a toolbar), add `mkiWindowDragHandle` to that element. It behaves like the title bar: dragging with the pointer moves the window; with focus, arrow keys move and `Alt`+arrow keys resize.

Buttons, links, input fields and `contenteditable` elements inside the handle do not start a drag; add `data-mki-no-drag` to exclude other elements.

```ts
import { Component } from '@angular/core';
import { MkiWindowDragHandle } from '@mki-ng/components/window';

@Component({
  selector: 'app-viewer',
  imports: [MkiWindowDragHandle],
  template: `
    <div class="toolbar" mkiWindowDragHandle>
      <span>Dragging the toolbar moves the window too</span>
      <button type="button">Buttons do not start a drag</button>
      <span data-mki-no-drag>Neither does an element marked data-mki-no-drag</span>
    </div>
  `,
})
export class ViewerComponent {}
```

This directive works only inside the content component of a window.

## 12. Styling

### Structure and classes

```
mki-window-host                  [data-boundary]
├─ mki-window                    [data-state] [data-focused] [data-pinned] [data-dragging] [data-resizing]
│  ├─ mki-window-header          drag handle
│  │  ├─ mki-window-icon
│  │  ├─ mki-window-title
│  │  └─ mki-window-controls
│  │     └─ mki-window-control   [data-action] (three)
│  ├─ mki-window-body            content component
│  └─ mki-window-resize-handle   [data-edge] (one per enabled edge)
└─ mki-window-dock               [data-expanded] [data-position]
   ├─ mki-window-dock-header
   │  ├─ mki-window-dock-label
   │  └─ mki-window-dock-count
   └─ mki-window-dock-list
      └─ mki-window-dock-item    [data-pinned]
         ├─ mki-window-dock-restore
         │  ├─ mki-window-icon
         │  └─ mki-window-dock-title
         ├─ mki-window-dock-pin
         └─ mki-window-dock-close
```

### State attributes

| Attribute | Element | Values |
|---|---|---|
| `data-state` | `.mki-window` | `open`, `minimized` |
| `data-focused` | `.mki-window` | Present on the open window on top |
| `data-pinned` | `.mki-window`, `.mki-window-dock-item` | Present when pinned |
| `data-dragging` | `.mki-window` | Present while dragged with the pointer |
| `data-resizing` | `.mki-window` | Present while resized with the pointer |
| `data-action` | `.mki-window-control` | `pin`, `minimize`, `close` |
| `data-edge` | `.mki-window-resize-handle` | `n`, `ne`, `e`, `se`, `s`, `sw`, `w`, `nw` |
| `data-boundary` | `.mki-window-host` | `viewport`, `parent`, `element` |
| `data-expanded` | `.mki-window-dock` | Present when the list is expanded |
| `data-position` | `.mki-window-dock` | `top-left`, `top-right`, `bottom-left`, `bottom-right` |
| `data-mki-window-resizing` | Document root element (`<html>`) | Present only while resizing; the value is the direction |
| `data-mki-window-dragging` | Document root element (`<html>`) | Present only while dragging |

Boolean states are expressed by whether the attribute is present: use `[data-pinned]`, not `[data-pinned='true']`. Disabled controls are expressed with `aria-disabled="true"`; the state of the pin button with `aria-pressed`.

### CSS variables

Window variables, which fall back to the theme variables when unset:

| Variable | Default | Purpose |
|---|---|---|
| `--mki-window-host-z` | `1000` | Stacking level of the host layer |
| `--mki-window-bg` / `--mki-window-fg` | `--mki-color-surface` / `--mki-color-on-surface` | Background and text color of windows and the dock |
| `--mki-window-border` | `--mki-color-border` | Borders and separators |
| `--mki-window-radius` | `--mki-radius` | Corner radius |
| `--mki-window-shadow` / `--mki-window-shadow-focused` | `--mki-shadow` / `--mki-shadow-raised` | Shadow of regular and focused windows |
| `--mki-window-accent` | `--mki-color-accent` | Focus and pinned markers |
| `--mki-window-header-height` | `2.25rem` | Title bar height |
| `--mki-window-header-bg` / `--mki-window-header-fg` | `--mki-color-surface-muted` / `--mki-color-muted` | Title bar background, text color when not focused |
| `--mki-window-body-padding` | `0.75rem` | Padding of the content area |
| `--mki-window-resize-handle-size` | `8px` | Sensitive width of the resize handles |
| `--mki-window-dock-width` / `--mki-window-dock-max-height` / `--mki-window-dock-offset` | `15rem` / `15rem` / `1rem` | Dock width, maximum list height, distance from the boundary |

Theme variables (`theme.css`, shared by every component): `--mki-font`, `--mki-font-size`, `--mki-radius`, `--mki-radius-small`, `--mki-duration`, `--mki-easing`, `--mki-color-surface`, `--mki-color-surface-muted`, `--mki-color-on-surface`, `--mki-color-muted`, `--mki-color-border`, `--mki-color-hover`, `--mki-color-accent`, `--mki-color-on-accent`, `--mki-color-danger`, `--mki-color-on-danger`, `--mki-shadow`, `--mki-shadow-raised`.

### Light and dark themes

By default the theme follows the system (`prefers-color-scheme`). To fix one, set `data-mki-theme` on any ancestor element of the host layer:

```html
<html data-mki-theme="dark">
```

The value is `light` or `dark`. Windows are drawn inside the host layer, so the attribute only works on an ancestor of the host layer.

When the user turns on reduced motion (`prefers-reduced-motion: reduce`), the opening animation and transitions are turned off.

### Overriding with your own CSS

Every rule is in `@layer mki`. Unlayered CSS always wins over layered CSS, so overrides need no higher specificity.

```css
/* Whole site: theme tokens and window variables */
:root {
  --mki-color-accent: #0d9488;
  --mki-window-radius: 4px;
}

/* Windows of one area only: set the variables on an ancestor of its host layer */
.editor-area {
  --mki-window-header-height: 2rem;
  --mki-window-body-padding: 0;
}

/* Change a rule directly */
.mki-window[data-pinned] .mki-window-title {
  font-style: italic;
}
```

Notes:

- Write overrides in a global stylesheet. The window frame belongs to the view of a package component, so CSS in the `styles` of your component (with the default emulated encapsulation) cannot reach `.mki-window-*`. The `styles` of a content component apply to its content as usual.
- If your CSS uses `@layer` too, the layer declared first has the lowest priority. Declare the order before any import. Put `mki` after a layer that resets the styles of every element, and before the layers that should override the components, for example `@layer reset, mki, components;`. For Tailwind v4, see [section 2](#with-tailwind-css-v4).

## 13. Keyboard and accessibility

| Key | Focus | Action |
|---|---|---|
| `F6` / `Shift`+`F6` (`cycleShortcut`) | Anywhere | Moves to the next / previous open window in opening order; when focus is outside every window, it enters the window on top |
| `Tab` / `Shift`+`Tab` | Inside a window | In order: drag handle (title bar), pin, minimize, close, content |
| Arrow keys | Drag handle | Move by `keyboardStep` (10px); with `Shift` by `keyboardStepLarge` (50px) |
| `Alt`+arrow keys | Drag handle | Move the right and bottom edges by the same step; `Shift` uses the larger step |
| `Enter` / `Space` | Control, dock row | Activates the control |
| `Esc` | Inside a window | Closes the window when `closeOnEscape` is `true` |

Accessibility:

- A window is `role="dialog"` with `aria-modal="false"`, named by its title (`aria-labelledby`).
- Opening and restoring move focus to the window itself. After closing, focus returns to the element that had it before opening; when that element is gone, it goes to the next window on top. Minimizing moves focus out as well.
- Every control is a native `<button>` named from `labels`. The close button of a pinned window, in the title bar and in the dock, is disabled through `aria-disabled` and explains why through `aria-describedby`.
- The keyboard hint of the drag handle is provided through `aria-describedby` (`labels.moveHint`).
- A minimized window is `inert` and `aria-hidden`, so neither Tab nor screen readers reach it.
- The dock is a list in a `role="region"`; the restore and close controls of every row are two separate buttons.
- When keyboard focus enters a window, that window also moves to the top.
- With several host layers, the cycle shortcut is handled by the host layer that holds focus, and cycles only through its own windows. When focus is in no window, the earliest created host layer with open windows handles it.

## 14. Recipes

### Single-instance windows

Give a fixed `id`. Opening again only focuses the existing window; add `reopenBehavior: 'update'` to swap in new data.

```ts
import { Component, inject, input } from '@angular/core';
import { MkiWindowManager } from '@mki-ng/components/window';

export interface Item {
  readonly id: string;
  readonly name: string;
}

@Component({ selector: 'app-inspector', template: `{{ item().name }}` })
export class InspectorComponent {
  readonly item = input.required<Item>();
}

@Component({ selector: 'app-item-list', template: '' })
export class ItemListComponent {
  private readonly windows = inject(MkiWindowManager);

  inspect(item: Item): void {
    this.windows.open(InspectorComponent, {
      id: 'inspector', // A fixed id: one inspector window for the whole app
      title: 'Properties',
      data: { item },
      reopenBehavior: 'update', // Swaps in the new item when open; the default 'focus' only focuses
    });
  }

  inspectEach(item: Item): void {
    this.windows.open(InspectorComponent, {
      id: `inspector-${item.id}`, // One window per item
      title: item.name,
      data: { item },
    });
  }
}
```

### Blocking close while there are unsaved changes

Add a close guard in the constructor of the content component. A guard can also return `Promise<boolean>`, for example to wait for your own confirmation dialog.

```ts
import { DOCUMENT } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { MkiWindowRef } from '@mki-ng/components/window';

@Component({
  selector: 'app-draft',
  template: `
    <textarea (input)="dirty.set(true)"></textarea>
    <button type="button" (click)="save()">Save</button>
  `,
})
export class DraftComponent {
  protected readonly dirty = signal(false);
  private readonly windowRef = inject(MkiWindowRef);
  private readonly document = inject(DOCUMENT);

  constructor() {
    // Close buttons (title bar and dock), close(), closeAll() and Esc all ask here first
    this.windowRef.addCloseGuard(
      () =>
        !this.dirty() ||
        (this.document.defaultView?.confirm('You have unsaved changes. Close anyway?') ?? false),
    );
  }

  save(): void {
    // ...write the data back...
    this.dirty.set(false);
  }
}
```

Eviction, `forceCloseAll()` and destroying a scope do not run this guard. For a window that must never be evicted, pin it or use `rejectWhenFull()`.

### Closing after an action, unless pinned

Pinning means the user wants the window to stay. `close()` already reports `false` for a pinned window, but checking `pinned()` explicitly makes the intent clearer.

```ts
import { Component, inject } from '@angular/core';
import { MkiWindowManager, MkiWindowRef } from '@mki-ng/components/window';

@Component({
  selector: 'app-color-picker',
  template: `
    @for (color of colors; track color) {
      <button type="button" (click)="pick(color)">{{ color }}</button>
    }
  `,
})
export class ColorPickerComponent {
  protected readonly colors = ['red', 'green', 'blue'];
  private readonly windowRef = inject<MkiWindowRef<ColorPickerComponent, string>>(MkiWindowRef);

  pick(color: string): void {
    // ...apply the color...
    // Close after picking. A pinned window means the user wants to keep picking.
    if (!this.windowRef.pinned()) {
      void this.windowRef.close(color);
    }
  }
}

@Component({ selector: 'app-toolbar', template: '' })
export class ToolbarComponent {
  private readonly windows = inject(MkiWindowManager);

  async chooseColor(): Promise<void> {
    const ref = this.windows.open<ColorPickerComponent, string>(ColorPickerComponent, {
      id: 'color-picker',
      title: 'Choose a color',
    });
    const color = await ref.closed; // undefined when closed from the title bar
    console.log(color);
  }
}
```

### A scope tied to a page or area

Put `provideMkiWindowScope()` in the `providers` of the page component and a host layer inside the page, see the [scope example in section 8](#scope). Leaving the page destroys the component, and the windows of this scope close with it; global windows are unaffected.

It can also go into the `providers` of a route, with a different lifetime: Angular does not destroy the route injector when the user leaves the page, so the windows stay in the manager and show up again when the page is visited again, until the app ends. Both ways are covered by tests (`W-04`).

| Provided in | Leaving the page | Coming back to the page |
|---|---|---|
| The `providers` of a component | The windows close (without running close guards); `closed` receives `undefined` | A new manager without windows |
| The `providers` of a route | The windows stay in the manager, not shown | The same manager; the windows show up again |

```ts
import { Component } from '@angular/core';
import { Routes } from '@angular/router';
import { MkiWindowHost, provideMkiWindowScope } from '@mki-ng/components/window';

import { EditorPageComponent } from '../editor-page.component';

@Component({
  selector: 'app-board-page',
  imports: [MkiWindowHost],
  template: `<mki-window-host />`,
})
export class BoardPageComponent {}

export const routes: Routes = [
  // Scope in the component providers: leaving the page destroys the component and its windows
  { path: 'editor', component: EditorPageComponent },
  // Scope in the route providers: Angular keeps the route injector after navigating away,
  // so the windows stay and show up again when the route is visited again
  { path: 'board', component: BoardPageComponent, providers: provideMkiWindowScope({ maxWindows: 5 }) },
];
```

## 15. Supported scope

Only these four kinds of API are supported and stay compatible across versions:

| Kind | Contents |
|---|---|
| Settings and options | `provideMkiWindowConfig()`, `provideMkiWindowScope()` and the settings object `MkiWindowConfig`; the options of `open()`; the inputs of the host layer; the public members of `MkiWindowManager` and `MkiWindowRef`, and the error class `MkiWindowLimitError` |
| Appearance | The classes, `data-*` attributes and CSS variables listed in [styling](#12-styling) |
| Template slots | `mkiWindowDock`, `mkiWindowDockItem`, `mkiWindowDragHandle` |
| Strategies | The built-in placement and eviction strategies, and the function and context types for custom strategies |

`@mki-ng/components/window` exports only the symbols these four kinds need. The full list is in `projects/components/window/public-api.golden.ts`, and the declarations of the symbols in `public-api.api.md` next to it. Everything else is internal and may change in any version:

- The state core, the geometry, the window frame and the dock component are not exported and cannot be imported through deep paths: the `exports` of the package only open the entry points and the stylesheets.
- The library builds the layer structure (host layer → frame → content, plus the dock). The host layer reads only the two dock template slots; any other content placed inside `<mki-window-host>` is not shown. The `injector` of `open()` cannot replace the `MkiWindowRef` the content component receives either.
- Public signals are read-only. The window lists, the window records, the contexts handed to strategies and the resolved settings are frozen; changing them throws a `TypeError`. `data`, the content component and the icon are stored as given and not frozen; objects passed in such as `size` and `position` are copied first, so the originals are unaffected.
- The type declarations contain no internal members (members marked `@internal` are removed by `stripInternal` at build time). Members starting with `_` that are still visible at runtime are internal; do not use them.

The public API has snapshot tests: `npm test` first compares the exported names and their built declarations with the snapshots, and exporting more or fewer symbols, or changing a declaration, fails. The same check makes sure the type declarations of the package contain the public symbols only.

## 16. Known limitations

- **A shrinking boundary moves windows but does not shrink them (W-43)**: windows are moved back inside the boundary; a window larger than the boundary is anchored to the top-left corner, so its right and bottom parts go beyond the boundary, but the title bar is always within reach.
- **Compile-time checking of `data` (W-11)**: only signal inputs are type-checked exactly; `@Input()` fields and other public members are accepted at compile time and checked to be inputs when opening. A missing required input is not caught at compile time.
- **Server-side rendering (SSR) is not verified yet**: the code does not access the global `window` / `document` directly, and `open()` outside the browser is tested by simulating the server platform, but SSR has never been run.
- **Moving off the automatic host layer re-creates the content (W-95)**: when a placed host layer takes over, or the automatic one comes back, the content components are created again and lose their internal state.
- **One host layer per manager**: to show separate windows in several areas, give each area its own `provideMkiWindowScope()`.
- **Settings are read only when the manager is created**: changing the provider values later has no effect; the three inputs of the host layer can change at any time.
- **The frame cannot be customized per window**: the open options have no class or title bar template, so a single window can only change its appearance through its content component.
- **Focus lands on the window itself**: opening does not focus the first field of the content; the content component handles that when needed.
- **Cases that skip close guards**: eviction, `forceCloseAll()`, destroying a scope.
- **Resizing with the pointer needs the stylesheet**: or your own handle geometry, see [section 2](#without-the-stylesheet).
- **Touch and pen**: tested with simulated Pointer Events, not yet on real devices.

Design questions still under discussion are listed in [section 10.2 of the specification](../specs/window.md#102-not-decided-yet).
