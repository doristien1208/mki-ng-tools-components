# Window (floating window manager) behavior specification

> Status: Implemented, pre-1.0 (see `projects/components/window`) | Requirement ID prefix: `W`

## 1. Purpose and scope

Open several movable, resizable, minimizable non-modal windows on one screen at the same time. Every window holds any content component.

Suited to: tool panels, property inspectors, helper windows to compare side by side.
Not suited to: modal dialogs that block the background (use CDK Dialog).

## 2. Terms

| Term | Definition |
|---|---|
| Window | The frame (title bar, controls, resize handles) plus the content |
| Content | Any component provided by the application, shown inside the window |
| Host layer | The layer every window is drawn in, covering the given boundary |
| Boundary | The rectangle windows may move in; the viewport by default |
| Dock | The list that holds minimized windows |
| Manager | The single source that holds the state of every window |
| Window reference | The control object returned by opening, which the content component can also inject |
| Stacking order | Which window is in front of which; the last one is on top |

## 3. Requirements

### 3.1 State model

- **W-01** A window has only two living states: open and minimized. Closing removes it from the manager; there is no "closed" state.
- **W-02** Every window has an identifier, a title, content, input data, a position, a size, a state, a pinned flag and an icon (optional).
- **W-03** The state of the manager must be observable, with derived information: the list of open windows, the list of minimized windows, the currently focused window.
- **W-04** A manager can be global or belong to a scope. When a scope is destroyed, every window in it is destroyed too.

### 3.2 Opening

- **W-10** Opening takes the content component, a title, input data and options (identifier, position, size, icon, whether it can be resized and so on). It returns a window reference.
- **W-11** The input data must be type-checked against the inputs of the content component.
- **W-12** When no identifier is given, a unique one is generated.
- **W-13** When the given identifier already exists, no new instance is created: a minimized window is restored first, the window moves to the top, and the existing window reference is returned.
- **W-14** In the case of W-13, the input data is not changed by default. An option makes it replace the input data of the existing window. (Setting: `reopenBehavior`, default `focus`)
- **W-15** When no size is given, the default size is used. (Setting: `defaultSize`, default 400×300)
- **W-16** When no position is given, the placement strategy decides. The default is a cascade: starting at an origin, every window is shifted right and down by a fixed distance, and the first cascade slot not taken by another window is used.
- **W-17** A new window must be on top and receive focus.
- **W-18** The title can be changed after opening, and the screen updates with it.
- **W-19** A window opened while the boundary is not known (no host layer has reported a boundary, or the reported boundary has no size) gets a provisional position and size. As soon as the boundary is known, the window is placed as if it had been opened then: its size is limited to the boundary and the placement strategy decides its position again, in opening order. A window whose position was given when opening, or set since, keeps that position; its size and its position are only limited to the boundary.

### 3.3 Window limit

- **W-20** By default the number of windows is not limited. (Setting: `maxWindows`, default none)
- **W-21** Once a limit is set, minimized windows count too.
- **W-22** When another window is opened at the limit, the eviction strategy decides what happens. Built-in strategies: close the oldest window that is not pinned; refuse to open. (Setting: `evictionStrategy`)
- **W-23** With the "close the oldest" strategy and every window pinned, the limit may be exceeded.
- **W-24** An open request that hits W-13 (an existing window) does not trigger eviction.
- **W-25** Opening returns a window reference whenever a window opens or an existing one is focused. When the eviction strategy refuses, opening fails with a named error and no window opens.
- **W-26** A variant of opening behaves the same, but returns `null` instead of failing when the eviction strategy refuses.

### 3.4 Focus and stacking

- **W-30** Pressing the pointer anywhere inside a window moves it to the top. This applies to open windows only.
- **W-31** The focused window is the open window on top.
- **W-32** When the top window is closed or minimized, focus goes to the topmost of the remaining open windows.
- **W-33** Stacking is expressed by list order. Focusing the window that is already on top again must not change any state.
- **W-34** The focused window must have a recognizable visual state and a matching state attribute.

### 3.5 Moving

- **W-40** Windows can only be dragged by a drag handle (the title bar by default). Interacting with the controls does not start a drag.
- **W-41** Movement is limited to the boundary.
- **W-42** During a drag the window is only displaced visually; the final position is written to the state on release.
- **W-43** When the boundary size changes, every window is limited to the boundary again, keeping at least the grab area of the drag handle reachable.
- **W-44** Mouse, touch and pen are supported.
- **W-45** While the drag handle has keyboard focus, the arrow keys move the window; with a modifier key the step is larger. (Settings: `keyboardStep` default 10, `keyboardStepLarge` default 50; the modifier is Shift)
- **W-46** A window can be made immovable.
- **W-47** While a window is dragged, moving the pointer does not make the application check for changes. The displacement is still shown at once. Only the start and the end of a drag change state.

### 3.6 Resizing

- **W-50** Resize handles are provided in eight directions. Which directions are enabled can be set.
- **W-51** The size is limited by a minimum and a maximum, which can be set per window. (Settings: `minSize` default 200×150; `maxSize` defaults to the boundary size)
- **W-52** Resizing must not go beyond the boundary.
- **W-53** The appearance follows the resize live; the final size is written to the state on release.
- **W-54** While resizing, the cursor of the whole document keeps the resize style, and neither a window drag nor text selection in the content is triggered.
- **W-55** Mouse, touch and pen are supported, and there is a keyboard way to resize. (While the drag handle has keyboard focus, Alt + arrow keys move the right and bottom edges; steps as in W-45)
- **W-56** A window can be made non-resizable.
- **W-57** While a window is resized with the pointer, moving the pointer does not make the application check for changes either. The live size is still shown at once.

### 3.7 Pinning

- **W-60** A pinned window cannot be closed or moved.
- **W-61** Pinning does not affect resizing or minimizing. Resizing is controlled separately by W-56.
- **W-62** While pinned, the close control is disabled and offers an explanation; a close requested by code is not carried out and is reported as not closed.
- **W-63** The pinned state must have a recognizable visual marker and a matching state attribute.
- **W-64** The content component can read the pinned state of its own window, to decide whether to close automatically after an action.

### 3.8 Minimizing and the dock

- **W-70** After minimizing, the content component instance must be kept, only hidden. After restoring, the internal state of the content (scroll position, form input, expanded parts) is unchanged.
- **W-71** A minimized window must not receive keyboard focus and does not appear in the reading order of assistive technologies.
- **W-72** After restoring, the window is open again and on top, with its position and size unchanged.
- **W-73** The dock lists every minimized window. Without minimized windows the dock is not shown.
- **W-74** The dock shows the number of minimized windows. Its list can be collapsed and is expanded by default. A list taller than the maximum height scrolls.
- **W-75** Every dock row shows the icon (if any), the title and the pinned marker. A long title is truncated, and the full title remains available.
- **W-76** Activating a row restores that window.
- **W-77** Every row has a close control, a focusable element separate from the restore control. The close control of a pinned window is disabled.
- **W-78** The position of the dock can be set. The whole dock and every row can be replaced with templates.

### 3.9 Closing and operations on all windows

- **W-80** Closing can carry a result value. The window reference offers a "closed" notification that contains the result.
- **W-81** Close guards can be registered. When a guard does not agree, closing is cancelled.
- **W-82** "Close all" closes only the windows that are not pinned.
- **W-83** "Force close all" closes every window, pinned and minimized ones included, and skips the close guards.
- **W-84** "Minimize all" minimizes every open window.

### 3.10 Host layer

- **W-90** The host layer itself does not catch pointer events, so the content below it stays usable; the windows receive events as usual.
- **W-91** The host layer exposes a single stacking setting. The order between windows is resolved inside the host layer.
- **W-92** The boundary can be any element, not only the viewport.
- **W-93** A reserved area inside the boundary (top, right, bottom, left) can be set; windows must not enter it.
- **W-94** While the global manager has windows and no host layer renders them, it adds a host layer over the viewport by itself: after opening a window, and when the last host layer placed by the application goes away. The automatic layer uses the global settings and works without the stylesheet.
- **W-95** A host layer placed by the application takes over from the automatic one, which is then removed; its windows move to the placed layer. The check waits until the current task has finished, so a host layer placed in the same task prevents the automatic one.
- **W-96** A scope never adds a host layer by itself. A window opened in a scope without a host layer stays in the scope, hidden until a host layer is placed, and the missing host layer is reported as an error in development mode. A scope whose host layer goes away keeps its windows hidden without an error.
- **W-97** Outside the browser no host layer and no other DOM is created. Opening a window still records it and returns its reference; nothing is drawn.
- **W-98** The automatic host layer is removed when the application is destroyed.

### 3.11 Placement strategies

- **W-100** Placement is expressed as a strategy. Its input is the window size, the boundary, the reserved area and the existing windows; its output is a position.
- **W-101** Built-in strategies: cascade, center, and docking against a given edge with a margin.
- **W-102** Custom strategies from the user are accepted.
- **W-103** The output of every strategy must go through the boundary limits afterwards.

### 3.12 Window reference

- **W-110** The content component can inject the reference of its own window without agreeing on an identifier beforehand.
- **W-111** The window reference offers: close (with an optional result value), minimize, restore, focus, toggle pin, change the title, change the position and size, and read-only signals of the current state.

### 3.13 Public scope

- **W-120** Applications can rely only on: the settings and the options of each open, the style contract (classes, state attributes, CSS variables), template slots, the built-in strategies and the types a custom strategy needs. Everything else is internal: it is not exported and cannot be reached through deep paths.
- **W-121** The component builds the layer structure (host layer → frame → content, plus the dock). Applications influence it only through settings, options, CSS and template slots. They cannot insert or replace a layer in between, nor replace the window reference the content component receives.
- **W-122** Settings cannot change once resolved. Resolving copies the objects passed in by the application and leaves the originals untouched.
- **W-123** Public state signals are always read-only. State snapshots handed to the application and to strategy functions are immutable, so a strategy cannot change the internal state through them.
- **W-124** The public symbols have snapshots: their names, and their declarations as built. Exporting more or fewer symbols, or changing a declaration, makes the tests fail.

## 4. Settings

| Setting | Level | Default | Description |
|---|---|---|---|
| `maxWindows` | Global / scope | No limit | Maximum number of windows at the same time |
| `evictionStrategy` | Global / scope | Close the oldest unpinned | What happens at the limit |
| `reopenBehavior` | Global / scope / instance | `focus` | Whether opening the same identifier again replaces the input data |
| `defaultSize` | Global / scope | 400×300 | Used when no size is given |
| `minSize` / `maxSize` | Global / scope / instance | 200×150 / boundary size | Resize limits |
| `placement` | Global / scope / instance | Cascade | Placement strategy |
| `boundary` | Global / scope / host layer | viewport | Area windows may move in |
| `insets` | Global / scope / host layer | 0 on every side | Reserved area inside the boundary |
| `movable` / `resizable` | Global / scope / instance | Both yes | Whether the window can be moved, resized |
| `resizeEdges` | Global / scope / instance | All eight | Enabled resize directions |
| `keyboardStep` / `keyboardStepLarge` | Global / scope | 10 / 50 (px) | Step of keyboard moving and resizing; Shift uses the larger value |
| `cycleShortcut` | Global / scope | `F6` | Shortcut to cycle between windows; with Shift it goes backwards; `null` turns it off |
| `closeOnEscape` | Global / scope / instance | No | Whether Esc closes the window that has focus |
| `dockPosition` | Global / scope / host layer | Bottom right | Corner of the dock |
| `labels` | Global / scope | Built-in texts | Every displayed text and description |

## 5. Style contract

Classes (parts):

- Host layer and window: `mki-window-host`, `mki-window`, `mki-window-header`, `mki-window-icon`, `mki-window-title`, `mki-window-controls`, `mki-window-control`, `mki-window-body`, `mki-window-resize-handle`
- Dock: `mki-window-dock`, `mki-window-dock-header`, `mki-window-dock-label`, `mki-window-dock-count`, `mki-window-dock-list`, `mki-window-dock-item`, `mki-window-dock-restore`, `mki-window-dock-title`, `mki-window-dock-pin`, `mki-window-dock-close`

State attributes:

- Window: `data-state` (`open` / `minimized`), `data-focused`, `data-pinned`, `data-dragging`, `data-resizing`
- Resize handle: `data-edge` (one of the eight directions: `n`, `ne`, `e`, `se`, `s`, `sw`, `w`, `nw`)
- Control: `data-action` (`pin` / `minimize` / `close`); disabled is expressed with `aria-disabled="true"`, the pin control uses `aria-pressed`
- Host layer: `data-boundary` (`viewport` / `parent` / `element`)
- Dock: `data-expanded`, `data-position` (`top-left` / `top-right` / `bottom-left` / `bottom-right`); dock rows: `data-pinned`
- Document root element (only while an interaction is in progress): `data-mki-window-resizing` (its value is the resize direction), `data-mki-window-dragging`

Boolean states are always expressed by whether the attribute is present (`data-focused`, `data-pinned`, `data-dragging`, `data-resizing`, `data-expanded`), never with `true` / `false`.

CSS variables (all can be overridden on any ancestor element; when unset they fall back to the global theme variables):

| Variable | Default | Purpose |
|---|---|---|
| `--mki-window-host-z` | `1000` | Stacking level of the host layer (the only stacking setting exposed) |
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

Read-only variables the behavior layer writes on the host layer: `--mki-window-inset-top`, `-right`, `-bottom`, `-left` (the reserved area, used to position the dock).

Global theme variables (`styles/theme.css`): `--mki-font`, `--mki-font-size`, `--mki-radius`, `--mki-radius-small`, `--mki-duration`, `--mki-easing`, `--mki-color-surface`, `--mki-color-surface-muted`, `--mki-color-on-surface`, `--mki-color-muted`, `--mki-color-border`, `--mki-color-hover`, `--mki-color-accent`, `--mki-color-on-accent`, `--mki-color-danger`, `--mki-color-on-danger`, `--mki-shadow`, `--mki-shadow-raised`. Light and dark themes follow the system by default; setting `data-mki-theme="light"` or `"dark"` on any element fixes one.

Parts the behavior layer writes as inline styles, which are not appearance: the positioning of the host layer, its `pointer-events: none` and `z-index: var(--mki-window-host-z, 1000)`; the position, size, `z-index`, `transform` during a drag and `pointer-events` of windows (`auto` when open, `none` when minimized), and `visibility: hidden` when minimized; `pointer-events: auto` of the dock; `display: contents` and `pointer-events: auto` of the container around a custom dock template; `touch-action: none` of drag and resize handles.

## 6. Accessibility

- The window role is a non-modal dialog, named by its title.
- Opening and restoring move focus into the window; after closing, focus returns to the element that had it before opening, or to the next focused window when that element is gone.
- Every control is a native button with a readable name; disabled is expressed as state, not by appearance alone.
- The dock is a list; the restore and close controls of a row are two separate buttons.
- A keyboard way to cycle between windows is provided (the shortcut can be set).

Keyboard interaction:

| Key | Focus | Action |
|---|---|---|
| `F6` / `Shift`+`F6` (`cycleShortcut`) | Anywhere | Moves to the next / previous open window in opening order; when focus is outside every window, it enters the window on top |
| `Tab` / `Shift`+`Tab` | Inside a window | In order: drag handle (title bar), pin, minimize, close, content |
| Arrow keys | Drag handle | Move by `keyboardStep`; with `Shift` by `keyboardStepLarge` |
| `Alt`+arrow keys | Drag handle | Move the right and bottom edges by the same step; `Shift` uses the larger step |
| `Enter` / `Space` | Control, dock row | Activates the control |
| `Esc` | Inside a window | Closes the window when `closeOnEscape` is on |

## 7. Known pitfalls

- **Double displacement**: drag tools report an offset relative to the element's original place. When the window is also positioned absolutely, the offset must be folded into the position and reset on release, or the next drag jumps.
- **Ever-growing stacking values**: expressing order with increasing numbers makes the values grow with every focus. List order avoids that.
- **Stacking context**: the host layer forms its own stacking context, so the stacking values inside windows mean nothing outside. One stacking setting outside is enough.
- **Overlapping cascade slots**: deriving the cascade slot from the current number of windows overlaps existing windows after some are closed. Look for a free slot instead.
- **Boundary changes**: after the viewport shrinks, windows that are not limited again stay off screen and cannot be reached.
- **Scope leaks**: when the manager is a global singleton, windows do not disappear when the page or context changes, and the application must clear them by hand. Scopes avoid this at the root.
- **How to minimize**: to keep the content state, minimizing must not destroy the content component. While hidden, it must also be excluded from focus and assistive technologies.
- **Nested buttons**: when a list row is itself a button, it cannot contain another button. Restore and close must be two controls side by side.
- **Lost events while resizing**: moves stop arriving when the pointer leaves the window or enters an iframe. Use pointer capture.
- **Disabled by appearance only**: fading the close button of a pinned window is not enough; the action must be blocked and explained as well.
- **Change detection for every pointer move**: a gesture produces a move for about every pixel. Handled inside the Angular zone, each move checks the whole application. Writing a signal from outside the zone is no way out: with zone.js the scheduler then checks the whole application as well, once per frame, and an application that ignores changes from outside the zone shows nothing at all. Listen outside the zone, write the geometry of the gesture to the element, and change state only when the gesture ends.

## 8. Acceptance scenarios

1. Open Alpha, then Beta: Beta is on top. Click Alpha: Alpha is on top. Close Alpha: focus moves to Beta.
2. Open with the same identifier twice: only one instance exists and the second call only focuses it; `reopenBehavior` decides whether the input data is updated.
3. Type into the content and scroll it, minimize and restore: the input and the scroll position are unchanged, and so are the position and size of the window.
4. Limit set to 3, open a fourth window: the oldest unpinned window closes. With all three pinned: four windows coexist.
5. After pinning: dragging does nothing, closing does nothing and is explained, minimizing works.
6. After "close all" only pinned windows remain; after "force close all" the list is empty.
7. Resize to the limit: the size stops at the minimum or maximum and does not leave the boundary.
8. Shrink the viewport: the drag handle of every window stays in view.
9. Use the content below the host layer outside the windows: it works as usual.
10. Destroy a scope: all of its windows disappear; windows of other scopes are unaffected.
11. A close guard reports that the window cannot close: the window stays open.
12. Keyboard only: switch windows, move, resize, minimize, restore, close.
13. Open a window without placing a host layer: it appears over the viewport. Place a host layer: the windows move into it. Remove it again: an automatic layer shows them again.

## 9. Out of scope and follow-ups

Out of scope: modal dialogs, tabbed or docked layouts.

Possible later options: maximize and restore, snapping to edges, persisting position and size, tiling several windows.

## 10. Open questions

### 10.1 Decided (settled during implementation, may still change)

The three items listed originally:

- **Default keyboard steps**: `keyboardStep` 10 px, `keyboardStepLarge` 50 px; the modifier for the larger step is `Shift`. Moving and resizing share them.
- **Default shortcut to cycle between windows**: `F6` (next) and `Shift`+`F6` (previous), following the desktop convention for switching panes, and not clashing with common browser or text input shortcuts. The `cycleShortcut` setting changes it (written as `ctrl+F6`, `alt+w`); `null` turns it off. The cycle follows opening order, not stacking order, so pressing repeatedly goes through every window once.
- **Origin and offset of the cascade**: neither CSS variables nor separate settings, but parameters of the cascade strategy itself: `cascadePlacement({ origin, offset })`, default origin (24, 24), offset (28, 28). Reason: this is behavior (it affects whether a slot counts as taken), so following section 5 of the design principles it is a setting, not a CSS variable.

Decisions made during implementation:

- **Keyboard resizing (W-55)**: while the drag handle has focus, `Alt`+arrow keys move the right and bottom edges of the window. The eight resize handles are not focusable each, which would add eight Tab stops per window.
- **Close guards (W-81) can be asynchronous**: a guard returns `boolean` or `Promise<boolean>`, so a close request returns `Promise<boolean>` (the "reported as not closed" of W-62 is `false`). A guard that throws counts as not agreeing.
- **Lifetime of a scope (W-04)**: the scope follows the injector that provides it. In the providers of a component, destroying the component closes every window under it. In the providers of a route, Angular does not destroy the route injector when the user leaves the page, so the scope and its windows stay until the page is visited again (until the app ends). Both cases are tested.
- **Pointer events of a custom dock (W-78)**: the `pointer-events: none` of the host layer is inherited, so a custom dock template is wrapped in a `display: contents; pointer-events: auto` container, and applications need not set it themselves.
- **Cases that skip close guards**: eviction (W-22), force close all (W-83), destroying a scope (W-04). Eviction happens inside the synchronous open flow, which cannot wait for asynchronous guards.
- **Refusing to open (W-22, W-25, W-26)**: `open()` throws `MkiWindowLimitError` (the limit is in its `maxWindows`); `tryOpen()` returns `null` instead. Typing the return value by strategy was considered and dropped: the strategy comes from the settings of an injector, which the type of the call cannot see, so `open()` would have to keep `| null` for everyone. With the default strategy `open()` never throws.
- **Automatic host layer (W-94 to W-98)**: created with `createComponent()` in the environment injector of the global manager, appended to the end of `document.body` and attached to the application. The check runs in a microtask, so a host layer placed during the same rendering wins and nothing flashes. When a placed layer takes over, the automatic one is destroyed in a microtask too, not while Angular renders; the windows are rendered by the placed layer, so their content components are created again there and lose their internal state. Scopes get no automatic layer, because a scope usually has a boundary of its own that only the application knows.
- **Reopening with `reopenBehavior` set to `update` (W-14)**: the input data is replaced only when this call provides input data; otherwise nothing changes. Other options such as the title never change.
- **Type checking of input data (W-11)**: at compile time the type is derived from the signal inputs of the content component; at runtime every key is checked to be an input of that component, otherwise an error is thrown. Whether required inputs are provided cannot be checked at compile time.
- **Icon (W-02)**: text (an emoji or an icon font ligature) or a template.
- **How to minimize (W-70, W-71)**: `visibility: hidden` plus `inert` and `aria-hidden`, not `display: none`, because some browsers reset the scroll position under `display: none`.
- **Boundary size changes (W-43)**: positions are limited again, but windows are not shrunk automatically. A window larger than the boundary is anchored to its top-left corner, so the drag handle stays within reach.
- **Keyboard focus entering a window also brings it to the top**: W-30 only mentions pressing the pointer; to keep the "focused window" in line with keyboard focus, `focusin` triggers it too.
- **Opening and restoring put focus on the window itself** (not on its first focusable element).
- **Boolean state attributes** are expressed by presence, see section 5.
- **Public scope (W-120 to W-124)**: `MkiWindowRef` is an abstract class; its implementation stays internal and only the manager creates it. The `config`, `store` and `activate()` members of the manager became internal. The settings type `MkiWindowConfigInput` was renamed to `MkiWindowConfig`; the fully resolved settings are used internally only. Internal state uses ES `#private`; members that templates or other classes must reach are marked `@internal` and removed from the type declarations by `stripInternal` at build time. Freezing goes as far as the geometry of window snapshots; `data`, the content component and the icon belong to the application and are kept as given. The snapshots are `projects/components/window/public-api.golden.ts` (names and kinds) and `public-api.api.md` next to it (the declarations as built), both written by `npm run api:update`. The same check requires the type declarations of the package to compile, to name only types an application can import, and to declare nothing but the public symbols.
- **Opening before the boundary is known (W-19)**: the boundary is unknown until a host layer has measured it, which covers the first window of the automatic host layer and a window opened in the constructor or `ngOnInit` of the component whose template holds the host layer. Until then the placement strategy works with a provisional boundary of 1024 × 768 and the size is not limited by the boundary, so the position and size read from the window reference right after `open()` are provisional. The first measurement settles them, in the same change detection pass that renders the host layer, so the provisional place is never painted. A strategy can therefore run twice for one window. Each window that is placed again sees the windows opened before it, whatever the stacking order is by then.
- **A boundary without a size (W-19, W-43)**: a host layer that is not laid out (inside an element with `display: none`, for example) reports a boundary of 0 × 0. That counts as unknown, also after the boundary has been known: nothing is limited to it, so the windows keep their position and size while the layer is hidden, and a window opened meanwhile is placed when the layer has a size again.
- **Windows seen by a strategy (W-100, W-22)**: the placement and eviction contexts list the windows as `MkiWindowEntry`, the same snapshot type the manager lists. `MkiWindowEntry` is an interface of its own; the generic record of the state core is internal.
- **Pointer gestures and change detection (W-47, W-57)**: the listeners that follow a drag or a resize are added outside the Angular zone, and every move writes the inline geometry of the window frame itself: `transform` for a drag, position and size for a resize. A gesture has two signals only, whether a drag and whether a resize is in progress; they change when it starts and when it ends, and both steps run inside the zone. When the gesture ends the frame also writes the stored geometry to the element, so the element agrees with the state before change detection has run, after a cancel as well. Without zone.js the same holds: a move schedules nothing.
- **Without the stylesheet**: the positioning of the host layer, the position, size and stacking of windows, pointer pass-through and keyboard interaction keep working (tests check the host layer with the stylesheet disabled); but the resize handles have no geometry (width and height come from the stylesheet), so resizing with the pointer needs the application to position `.mki-window-resize-handle[data-edge]` itself.
- **Package name**: `@mki-ng/components`. The npm organization exists; nothing is published yet.

### 10.2 Not decided yet

- Whether windows that end up beyond a shrunken boundary should be shrunk into it automatically (currently they are only moved, not shrunk, see above).
- Whether to offer a template slot for the title bar (currently `mkiWindowDragHandle` makes custom drag handles inside the content possible, but the title bar itself is fixed).
- Whether to offer an option that puts focus on the first focusable element when opening.
- Server-side rendering is not verified yet (the code does not access global objects directly, and the server path of W-97 is tested by simulating the server platform, but SSR has never been run).
- Whether the content state should survive the move from the automatic host layer to a placed one (currently the content components are created again).
