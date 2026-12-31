# Overflow tab usage guide

Tab strip that adapts to its width: when the tabs do not fit, they give up their labels in steps, slide, or move into a menu. No tab is ever cut off.

This document is for developers who use the component. The full definition of the behavior (every requirement, the acceptance scenarios, the design trade-offs) is in the [specification](../specs/overflow-tab.md).

- [1. Installation](#1-installation)
- [2. Adding the stylesheet](#2-adding-the-stylesheet)
- [3. Quick start](#3-quick-start)
- [4. Tabs](#4-tabs)
- [5. Selection](#5-selection)
- [6. Inputs and events](#6-inputs-and-events)
- [7. When the tabs do not fit](#7-when-the-tabs-do-not-fit)
- [8. Sliding and the edges](#8-sliding-and-the-edges)
- [9. Your own strategy](#9-your-own-strategy)
- [10. Icons](#10-icons)
- [11. The view of the selected tab](#11-the-view-of-the-selected-tab)
- [12. Settings for the application or a part of it](#12-settings-for-the-application-or-a-part-of-it)
- [13. Styling](#13-styling)
- [14. Keyboard and accessibility](#14-keyboard-and-accessibility)
- [15. Right-to-left](#15-right-to-left)
- [16. Supported scope](#16-supported-scope)
- [17. Known limitations](#17-known-limitations)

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
| `@angular/cdk` | `>=19.0.0 <23.0.0` | `overlay` and `portal` for the menu of the more control, `layout` and `platform` |

The range covers Angular 19 to 22. A later major version is added once the library has been tested with it; until then npm reports a peer dependency conflict there.

| Entry point | Contents |
|---|---|
| `@mki-ng/components/overflow-tab` | The strip, the directive for the view, the icon template slot, the strategies, settings and types |

Components and directives are standalone; put the ones you use into the `imports` of your component.

> The package `@mki-ng/components` is not published to npm yet. Until it is, run `npm run build` in this repository and install the build output with `npm install <repository path>/dist/components`.

## 2. Adding the stylesheet

The Angular component carries no appearance; it only writes classes and `data-*` attributes. The appearance comes from the plain CSS shipped with the package, entirely inside `@layer mki`.

| File | Contents |
|---|---|
| `styles/mki.css` | Everything: theme variables plus every component |
| `styles/theme.css` | Theme variables (`--mki-*`) only |
| `styles/overflow-tab.css` | The rules of the strip, including the menu of the more control; the file starts with `@import './theme.css'` |

**Option 1: everything.** Add one line to your global CSS:

```css
@import '@mki-ng/components/styles/mki.css';
```

**Option 2: this component only.** List the file in `styles` in `angular.json`:

```json
"styles": [
  "node_modules/@mki-ng/components/styles/overflow-tab.css",
  "src/styles.css"
]
```

The menu of the more control is drawn in an overlay at the end of `<body>`, outside the strip, so the stylesheet has to be global: it does not work from the `styles` of a component. The structural styles of the CDK overlay are added by the CDK itself; you do not need to import them.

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

### Without the stylesheet

Everything that is behavior works without the stylesheet: selection, the keyboard, sliding, the edge reports, the menu. The component writes inline what sliding needs (the tabs stay on one row, and that row scrolls sideways), keeps the tabs that are in the menu out of sight, and shows an edge button only at an edge with more tabs.

What is missing is the appearance, and with it the compact form: without rules that clip the label part, a tab marked `data-compact` still shows its label, so a strip that is too narrow simply slides. When you write your own appearance, start from these rules, and read [the rules a stylesheet must keep](#rules-a-stylesheet-must-keep):

```css
/* The list takes the room that is left; the more control takes what it needs. */
.mki-overflow-tab {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
}
/* The list and the two edge buttons share one cell: each button lies over its end of the list. */
.mki-overflow-tab-list,
.mki-overflow-tab-edge {
  grid-area: 1 / 1;
}
.mki-overflow-tab-list {
  display: flex;
  scrollbar-width: none;
}
.mki-overflow-tab-edge {
  z-index: 1;
  align-self: center;
}
.mki-overflow-tab-edge[data-edge='start'] {
  justify-self: start;
}
.mki-overflow-tab-edge[data-edge='end'] {
  justify-self: end;
}
.mki-overflow-tab-more {
  grid-area: 1 / 2;
}
.mki-overflow-tab-item {
  display: flex;
  flex: none;
  align-items: center;
}
/* The label part: one column that closes in the compact form. The text is clipped, not removed. */
.mki-overflow-tab-item > .mki-overflow-tab-label {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  overflow: hidden;
}
.mki-overflow-tab-item[data-compact] > .mki-overflow-tab-label {
  grid-template-columns: minmax(0, 0fr);
}
/* Only once the first layout is in place. */
.mki-overflow-tab[data-ready] .mki-overflow-tab-item > .mki-overflow-tab-label {
  transition: grid-template-columns 140ms;
}
.mki-overflow-tab-item[data-selected] {
  box-shadow: inset 0 -2px 0 currentColor;
}
.mki-overflow-tab-menu {
  display: flex;
  flex-direction: column;
  background: Canvas;
  border: 1px solid GrayText;
}
```

## 3. Quick start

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

That is all the configuration there is. The strip selects the first tab, tells you so through `view`, and from then on shows the tab that `view` names. When the panel gets too narrow for both tabs, the tab that is not selected gives up its label and keeps its icon and its badge; narrower still, both do; and when not even that fits, the strip slides.

The strip draws the tabs only. Showing the view of the selected tab is up to you (the `@switch` above); [section 11](#11-the-view-of-the-selected-tab) ties that view to the strip for assistive technology.

## 4. Tabs

`tabs` is a list of plain objects. The strip reads them and never changes them.

| Field | Type | Meaning |
|---|---|---|
| `id` | `string \| number` | Identifies the tab. Unique within one strip. `1` and `'1'` are different tabs |
| `label` | `string` | The text of the tab |
| `icon` | `string \| TemplateRef` | Optional. A text (an emoji, an icon font ligature) or a template; see [section 10](#10-icons) |
| `badge` | `string \| number` | Optional. A small marker such as a count. `0` is shown; an empty text is not |
| `disabled` | `boolean` | Optional. The tab is shown and cannot be selected |
| `ariaLabel` | `string` | Optional. The accessible name of the tab, in place of its label and badge |

Your objects may carry more fields; an icon template receives the object as you gave it.

- Selection and events always use `id`, never the label or the position.
- Entries that are empty or have no `id` are skipped. Of two tabs with the same `id` the first one counts, and development mode logs a warning.
- **`tabs` is compared by reference.** To add, remove, reorder or change tabs, give the strip a new array. A tab that keeps its `id` keeps its state, and the layout is worked out again by itself.

```ts
// A badge that changes: a new array with a new object for that tab.
this.tabs = this.tabs.map((tab) => (tab.id === 'changes' ? { ...tab, badge: count } : tab));
```

## 5. Selection

A strip has at most one selected tab. There are two ways to run it.

**The strip manages the selection** when `selected` is left out, or is `undefined`:

- At the start the first tab that is not disabled is selected.
- When the selected tab is removed or becomes disabled, the next tab that can be selected takes over, or the previous one when there is none after it.
- Every change is reported through `selectedChange`, the first selection and a take-over included. When no tab is left to select, the event carries `null`.

```html
<mki-overflow-tab [tabs]="tabs" (selectedChange)="show($event)" />
```

**You control the selection** when `selected` has a value:

- The strip shows that tab as selected and nothing else.
- When the user asks for another tab, `selectedChange` carries its `id`, and nothing changes until you pass it back.
- `null`, an `id` that matches no tab, or the `id` of a disabled tab shows no tab as selected.

```html
<mki-overflow-tab [tabs]="tabs" [selected]="view()" (selectedChange)="request($event)" />
```

```ts
request(id: MkiOverflowTabId | null): void {
  if (id === 'changes' && !this.canLeave()) {
    return; // the strip keeps showing the tab that `view` names
  }
  this.view.set(id);
}
```

**A two-way binding** `[(selected)]="view"` is the short form of the second way with every request passed back. Start `view` at `undefined` and the strip picks the first tab for you, as in the quick start; start it at an `id` to choose the tab yourself.

Selecting the tab that is already selected reports nothing. A disabled tab cannot be selected by the user: not with a pointer, not with the keyboard, not from the menu.

Changes the strip makes by itself (the first selection, a take-over) are reported right after the change detection pass that caused them, so a handler can change the state of your component. A report that is out of date by then is not sent: you started to control the selection, or the selection changed again in the meantime.

## 6. Inputs and events

Selector: `mki-overflow-tab`. In a template the strip is available as `mkiOverflowTab` (`#strip="mkiOverflowTab"`).

| Input | Type | Default | Meaning |
|---|---|---|---|
| `tabs` | `readonly (MkiOverflowTabItem \| null \| undefined)[]` | None | The tabs, in the order they are shown |
| `selected` | `MkiOverflowTabId \| null \| undefined` | `undefined` | The `id` of the selected tab when you control the selection; see [section 5](#5-selection) |
| `overflow` | `MkiOverflowTabStrategy` | `compactOverflow()` | What happens when the tabs do not fit; see [section 7](#7-when-the-tabs-do-not-fit) |
| `edgeButtons` | `'auto' \| 'always' \| 'never'` | `'auto'` | When the edge buttons of a sliding strip appear; see [section 8](#8-sliding-and-the-edges) |
| `activation` | `'auto' \| 'manual'` | `'auto'` | Whether the arrow keys select a tab at once, or only move the focus and leave selecting to `Enter` or `Space` |
| `label` | `string` | None | The accessible name of the strip |

`overflow`, `edgeButtons` and `activation` can also be set for the application or a part of it ([section 12](#12-settings-for-the-application-or-a-part-of-it)). An input wins over those settings.

| Event | Payload | When |
|---|---|---|
| `selectedChange` | `MkiOverflowTabId \| null` | The selection changed, or the user asked for a change while you control the selection |

The strip has no public methods.

## 7. When the tabs do not fit

How the strip adapts is a strategy. Three are built in, each made by a function:

| Strategy | What it does | Choose it for |
|---|---|---|
| `compactOverflow()` (the default) | The tabs give up their labels in steps and keep their icons. No tab is hidden | A few tabs with icons, in a panel that can be resized |
| `slideOverflow()` | Every tab keeps its size and the strip slides sideways | Phone screens, tabs without icons, many tabs of equal weight |
| `menuOverflow()` | The tabs that do not fit move into a menu behind a "+3" control. The selected tab always stays in the strip | Many tabs where the names matter more than a quick scan of all of them |

```ts
import { MkiOverflowTab, menuOverflow } from '@mki-ng/components/overflow-tab';

@Component({
  imports: [MkiOverflowTab],
  template: `<mki-overflow-tab [tabs]="tabs" [overflow]="overflow" />`,
})
export class ToolbarComponent {
  // Made once. A strategy made in the template would be a new one on every pass.
  protected readonly overflow = menuOverflow();
}
```

Whatever the strategy, a strip whose tabs still do not fit slides. So every tab can always be reached.

**Compact.** The plan is the first of these steps that fits:

1. Every tab shows its label.
2. The selected tab shows its label, the others show their icon and badge only.
3. Every tab shows its icon and badge only.

A tab in its compact form keeps its badge and offers its label as a tooltip. Its label stays in the document, so its accessible name does not change. A tab without an icon has nothing else to show: it always keeps its label.

**Slide.** See [section 8](#8-sliding-and-the-edges).

**Menu.** The tabs stay in the strip in the order of the list as long as they fit; the room the selected tab and the more control need is set aside first. The more control shows how many tabs its menu holds. Choosing a tab in the menu selects it, closes the menu and moves the focus to that tab, which is now in the strip. The menu also closes on `Escape`, on `Tab`, on a press outside it and when the layout changes.

To switch the strategy with the width of the screen, bind `overflow` to a value that follows a media query, for example `slideOverflow()` on phones and `compactOverflow()` elsewhere.

### How the layout is worked out

- The strip measures its own width and every tab as it is really drawn. There are no breakpoints to set, and a longer translation or a bigger font simply moves the points at which the layout changes.
- It is worked out again by itself whenever one of these changes: the width of the strip, the list of tabs, the size of a tab (a label, an icon, a badge, a font that finished loading), the selected tab, the strategy, the text direction.
- A layout that shows more is taken only once it fits with 8 px to spare. Without that, the labels would flip on every pixel while a splitter is dragged across the point of change.
- Nothing is drawn just to be measured, and the first layout appears without animation. Later changes are animated, unless the user asks for reduced motion.

## 8. Sliding and the edges

A strip slides while its row of tabs is wider than it: always under `slideOverflow()`, and under the other strategies once nothing else is left to give up.

| How | What happens |
|---|---|
| A finger | The strip follows it and runs on with the momentum the platform gives. A touch that slides the strip selects nothing |
| A trackpad or a horizontal wheel | The strip slides |
| A vertical wheel over the strip | The strip slides. Once it cannot slide any further in that direction, the movement goes to the page |
| An edge button | One press slides the strip by a little less than its width |
| The keyboard | The arrow keys reach every tab, and the tab that takes the focus is brought into view |

- **Hints.** An edge that has tabs beyond it is reported through `data-overflow-start` and `data-overflow-end`. The built-in stylesheet lets the tabs fade out towards such an edge.
- **Edge buttons** appear at an edge that has tabs beyond it. With `edgeButtons` at `'auto'` they exist only on devices that have a pointer that can hover: on a touch-only device the finger slides the strip and the hints are enough. `'always'` and `'never'` do what they say.
- **The selected tab is brought completely into view** when the selection changes, by the user or by you, and when a change of layout would leave it cut off. The same holds for a tab that takes the keyboard focus. Only the strip moves: the page and other scrolling ancestors stay where they are, also when the strip itself is off screen. A tab that is brought into view does not end under an edge button.
- Sliding never changes the selection.
- Sliding that the strip starts itself is animated, unless the user asks for reduced motion.

## 9. Your own strategy

A strategy is a function. It receives the measured sizes and returns the form of every tab.

```ts
type MkiOverflowTabStrategy = (context: MkiOverflowTabLayoutContext) => readonly MkiOverflowTabPlacement[];
```

| Field of the context | Meaning |
|---|---|
| `availableWidth` | The room for the tabs and, when a tab is in the menu, the more control. CSS pixels, like every width here |
| `gap` | The space between two tabs |
| `moreWidth` | The room the more control takes when it is shown |
| `tabs` | Every tab in the order of the list: `id`, `selected`, `disabled`, `fullWidth`, and `compactWidth`, which is `null` for a tab without a compact form |

A placement is `{ id, form }`, with `form` one of `'full'`, `'compact'` and `'menu'`.

```ts
import { MkiOverflowTabStrategy, compactOverflow, menuOverflow } from '@mki-ng/components/overflow-tab';

/** Compact first. A menu only once not even the compact tabs fit. */
export function compactThenMenu(): MkiOverflowTabStrategy {
  const compact = compactOverflow();
  const menu = menuOverflow();
  return (context) => {
    const plan = compact(context);
    const forms = new Map(plan.map((placement) => [placement.id, placement.form]));
    const needed =
      context.tabs.reduce(
        (sum, tab) => sum + (forms.get(tab.id) === 'compact' ? (tab.compactWidth ?? tab.fullWidth) : tab.fullWidth),
        0,
      ) +
      context.gap * Math.max(0, context.tabs.length - 1);
    return needed <= context.availableWidth ? plan : menu(context);
  };
}
```

Rules for a strategy:

- **It must be pure**: the same context gives the same answer. It may be called more than once for one layout; for example the strip asks again for a strip that is 8 px narrower before it takes a layout that shows more.
- **It cannot change the context**: the context and its tabs are frozen.
- **Its answer is corrected, not trusted**: a tab it leaves out is shown in its full form; the selected tab is never put in the menu; a tab without a compact form that is asked to be compact is shown in its full form; an `id` that matches no tab is ignored.
- **It need not make everything fit**: when the tabs it keeps in the strip are wider than the strip, the strip slides.

## 10. Icons

An icon is what a tab keeps in its compact form, so the compact strategy needs icons to do anything.

**A text** on the tab: an emoji, or the ligature of an icon font that you apply to `.mki-overflow-tab-icon`.

```ts
{ id: 'details', label: 'Details', icon: 'D' }
```

**One template for the whole strip.** It receives each tab as you gave it, and `selected`. With such a template every tab counts as having an icon.

```html
<mki-overflow-tab [tabs]="tabs">
  <ng-template mkiOverflowTabIcon let-tab let-selected="selected">
    <app-icon [name]="tab.symbol" [filled]="selected" />
  </ng-template>
</mki-overflow-tab>
```

Import `MkiOverflowTabIconTemplate` next to `MkiOverflowTab` for it.

**A template on one tab**: set `icon` to a `TemplateRef`. It receives the same context and wins over the template of the strip, which in turn wins over a text.

The strip wraps every icon in `.mki-overflow-tab-icon` and hides it from assistive technology: the name of a tab is its label. The same icon is drawn in the menu of the more control. An icon must have the same size in both forms of its tab.

## 11. The view of the selected tab

The strip does not render views. Tie the element that holds the view to the strip, and assistive technology learns that the two belong together:

```html
<mki-overflow-tab #strip="mkiOverflowTab" [tabs]="tabs" [(selected)]="view" />

<div [mkiOverflowTabPanel]="strip" tabindex="0">
  @switch (view()) {
    @case ('details') { <p>The details.</p> }
    @case ('changes') { <p>The changes.</p> }
  }
</div>
```

Import `MkiOverflowTabPanel` for it. The element gets the `tabpanel` role and the class `mki-overflow-tab-panel`, is named by the selected tab, and the selected tab refers to it. An `id` of the element is kept; without one the directive gives it one.

The directive shows and hides nothing. It fits one element whose content you swap. `tabindex="0"` is advisable when the view may hold nothing that can take the focus, so keyboard users can reach it from the strip.

## 12. Settings for the application or a part of it

```ts
import { provideMkiOverflowTabConfig, slideOverflow } from '@mki-ng/components/overflow-tab';

export const appConfig: ApplicationConfig = {
  providers: [
    provideMkiOverflowTabConfig({
      overflow: slideOverflow(),
      labels: { menu: 'Other sections' },
    }),
  ],
};
```

`provideMkiOverflowTabConfig()` works at every injector level: the application, a route, a component. A setting that is left out, or is `undefined`, is inherited from the surrounding injector and in the end from the built-in defaults.

| Setting | Type | Default |
|---|---|---|
| `overflow` | `MkiOverflowTabStrategy` | `compactOverflow()` |
| `edgeButtons` | `'auto' \| 'always' \| 'never'` | `'auto'` |
| `activation` | `'auto' \| 'manual'` | `'auto'` |
| `labels` | `Partial<MkiOverflowTabLabels>` | The English texts below |

Priority: an input of a strip, then the nearest `provideMkiOverflowTabConfig()`, then the ones around it, then the defaults.

### Displayed texts (`labels`)

`labels` is merged key by key, so you only list the texts you replace.

| Key | Default | Used for |
|---|---|---|
| `more` | `(count) => '1 more tab'` / `` `${count} more tabs` `` | The accessible name of the more control |
| `moreCount` | `` (count) => `+${count}` `` | The text the more control shows |
| `menu` | `'More tabs'` | The accessible name of the menu |
| `edgeStart` | `'Show the tabs before'` | The accessible name of the edge button at the start |
| `edgeEnd` | `'Show the tabs after'` | The accessible name of the edge button at the end |

## 13. Styling

### Structure and classes

```html
<mki-overflow-tab class="mki-overflow-tab" data-ready>
  <button class="mki-overflow-tab-edge" data-edge="start">…</button>
  <div class="mki-overflow-tab-list" role="tablist">
    <button class="mki-overflow-tab-item" role="tab" data-selected>
      <span class="mki-overflow-tab-icon">…</span>
      <span class="mki-overflow-tab-label">Details</span>
      <span class="mki-overflow-tab-badge">25</span>
    </button>
    …
  </div>
  <button class="mki-overflow-tab-edge" data-edge="end">…</button>
  <button class="mki-overflow-tab-more">
    <span class="mki-overflow-tab-more-count">+3</span>
  </button>
</mki-overflow-tab>

<!-- In an overlay at the end of <body>, while the menu is open -->
<div class="mki-overflow-tab-menu-pane">
  <div class="mki-overflow-tab-menu" role="menu">
    <button class="mki-overflow-tab-menu-item" role="menuitem">
      <span class="mki-overflow-tab-icon">…</span>
      <span class="mki-overflow-tab-label">History</span>
      <span class="mki-overflow-tab-badge">4</span>
    </button>
  </div>
</div>
```

The tabs are direct children of the list, and the list is the box that slides. Every tab stays in the list, also while it is in the menu, and the more control and the edge buttons stay in the strip while they are not needed: the component keeps them out of sight so that it can measure them. `mki-overflow-tab-panel` is written on the element you tie to the strip ([section 11](#11-the-view-of-the-selected-tab)).

### Modifier classes

Set on `<mki-overflow-tab>`:

| Class | Effect |
|---|---|
| `mki-overflow-tab-sm` | A lower strip with smaller text and tighter spacing |

### State attributes

Boolean states are expressed by presence.

| Element | Attribute | Meaning |
|---|---|---|
| The strip | `data-ready` | The first layout is in place. Animate nothing before it |
| The strip | `data-sliding` | The row of tabs is wider than the strip |
| The strip | `data-overflow-start`, `data-overflow-end` | Tabs lie beyond that edge |
| A tab | `data-selected` | The selected tab |
| A tab | `data-disabled` | A disabled tab |
| A tab | `data-compact` | The tab is in its compact form |
| An edge button | `data-edge` | `start` or `end` |
| The more control | `data-open` | The menu is open |
| A menu entry | `aria-disabled` | A disabled tab |

### CSS variables

Set them on the strip or on any ancestor.

| Variable | Default | Meaning |
|---|---|---|
| `--mki-overflow-tab-height` | `2.25rem` (small: `1.75rem`) | Height of the strip |
| `--mki-overflow-tab-gap` | `0.125rem` | Space between tabs |
| `--mki-overflow-tab-padding` | `0.625rem` (small: `0.5rem`) | Space inside a tab, before its first and after its last part |
| `--mki-overflow-tab-part-gap` | `0.375rem` (small: `0.25rem`) | Space between the parts of a tab |
| `--mki-overflow-tab-fg` | `--mki-color-on-surface` | Text of the selected tab and of a tab under the pointer |
| `--mki-overflow-tab-muted` | `--mki-color-muted` | Text of the other tabs |
| `--mki-overflow-tab-accent` | `--mki-color-accent` | The mark of the selected tab, and the badge |
| `--mki-overflow-tab-hover-bg` | `--mki-color-hover` | Background of a tab under the pointer |
| `--mki-overflow-tab-mark-size` | `2px` | Thickness of the mark of the selected tab |
| `--mki-overflow-tab-badge-bg` | `--mki-overflow-tab-accent` | Background of a badge |
| `--mki-overflow-tab-badge-fg` | `--mki-color-on-accent` | Text of a badge |
| `--mki-overflow-tab-edge-size` | `1.75rem` | Width of the fade at an edge with more tabs |
| `--mki-overflow-tab-duration` | `--mki-duration` (`140ms`) | Length of the animations |
| `--mki-overflow-tab-menu-bg` | `--mki-color-surface` | Background of the menu |
| `--mki-overflow-tab-menu-min-width` | `10rem` | Smallest width of the menu |

The menu is drawn outside the strip, so a variable set on the strip, or on an ancestor that does not hold the menu too, does not reach it. Set the variables the menu reads on `:root` or on `.mki-overflow-tab-menu-pane`: the two menu variables, and `--mki-overflow-tab-accent`, `--mki-overflow-tab-badge-bg` and `--mki-overflow-tab-badge-fg` for the badges in it.

### Light and dark themes

By default the theme follows the system (`prefers-color-scheme`). To fix one, set `data-mki-theme` to `light` or `dark` on any ancestor of the strip. The strip copies the theme of its nearest ancestor with `data-mki-theme` onto the menu. It does not when that ancestor holds the menu too, as `<html>` and `<body>` do: the menu inherits the theme from there, together with the `--mki-*` variables you set on that element.

### Overriding with your own CSS

Every rule of the library is in `@layer mki`, so any rule of yours that is not in a layer wins, whatever its specificity:

```css
/* A taller strip with more room between the tabs. */
.side-panel .mki-overflow-tab {
  --mki-overflow-tab-height: 2.75rem;
  --mki-overflow-tab-gap: 0.5rem;
}

/* The selected tab as a pill, without the mark below it. */
.mki-overflow-tab-item[data-selected] {
  background: var(--mki-color-hover);
}
.mki-overflow-tab {
  --mki-overflow-tab-mark-size: 0px;
}
```

If your CSS uses `@layer` too, the layer declared first has the lowest priority. Declare the order before any import. For Tailwind v4, see [section 2](#with-tailwind-css-v4).

### Rules a stylesheet must keep

The layout is made from measured sizes, so a few things must stay true in your overrides and in a stylesheet that replaces the built-in one:

- **The width of the list does not depend on its tabs.** Give the list the room that is left over (a `minmax(0, 1fr)` grid column, or `flex: 1 1 0` with `min-width: 0`), never the width of its content. A list that grows and shrinks with its tabs has no width to plan for.
- **Between the full form and the compact form of a tab, only the label part changes size.** The space between the icon and the label belongs to the label part, so a compact tab is exactly its full form without the label part. Do not change the padding of a tab or the size of its icon with `data-compact`.
- **The label part ends with its text.** No padding and no margin after the text inside `.mki-overflow-tab-label`: its natural width is measured from its start edge to the end of the text.
- **The label part hides its text by clipping**, never with `display: none`: the label is the accessible name of the tab, and only a clipped label can be animated.
- **Nothing is animated before `data-ready` is present.**
- **A compact tab stays at least 24 by 24 CSS pixels.**

What the component writes inline, and a stylesheet should leave alone: `white-space: nowrap` and `overflow-x: auto` on the list; `position: fixed` and `visibility: hidden` on a tab that is in the menu and on the more control while no tab is in the menu; `visibility: hidden` on an edge button at an edge without more tabs. It writes no CSS variable.

## 14. Keyboard and accessibility

The strip follows the WAI-ARIA tabs pattern: the list has the `tablist` role and the name you give with `label`, every tab has the `tab` role with its selected state, and a disabled tab is marked as disabled. Only one tab is in the Tab order: the selected one, or the first tab that can be selected when none is.

| Key | Effect |
|---|---|
| `→` / `←` | Next or previous tab; wraps around at the ends. Swapped in a right-to-left context |
| `Home` / `End` | First or last tab |
| `Enter` / `Space` | Selects the focused tab (needed with `activation` at `'manual'`) |
| `Tab` | Leaves the strip: to the more control when it is shown, then on to the page |

With `activation` at `'auto'` the arrow keys select the tab they move to. With `'manual'` they only move the focus. Disabled tabs and tabs that are in the menu are passed over.

The more control is a button with its own place in the Tab order. Its name says how many tabs it holds, and it states that it opens a menu and whether the menu is open. In the menu: `↓` / `↑` move and wrap around, `Home` / `End` go to the ends, `Enter` or `Space` chooses, `Escape` and `Tab` close. Closing without a choice returns the focus to the more control. The entries of disabled tabs are passed over. When every entry is disabled, the menu itself has the focus, and `Escape` and `Tab` close it all the same.

- Give the strip an accessible name with `label`.
- The accessible name of a tab is its label followed by its badge, or `ariaLabel` when you set it. It is the same in the full form and in the compact form.
- The edge buttons have names and are not in the Tab order: the keyboard reaches every tab without them.
- Sliding with a finger is never the only way to reach a tab: pressing a tab that is partly in view brings it into view, and the keyboard and the edge buttons reach the rest.
- A change of layout is not announced: the tabs, their names and their order are the same before and after it.
- With `prefers-reduced-motion: reduce` nothing is animated.

## 15. Right-to-left

The strip follows the text direction it is in: the first tab is on the right, the start edge is the right edge, and the left and right arrow keys swap their meaning.

Set the direction with the `dir` attribute, on the strip or on an ancestor, as for any other content. A `dir` that changes while the page is open is followed at the next change detection pass that reaches the strip. A direction that only CSS sets (`direction: rtl` without a `dir` attribute) is not supported: the built-in stylesheet reads the attribute.

The text of a badge and of the more control is isolated from the direction around it, so digits with a sign keep their order: `+3` and `99+` read the same in both directions.

## 16. Supported scope

Only these kinds of API are supported and stay compatible across versions:

| Kind | Contents |
|---|---|
| Settings and options | The inputs and the event of `<mki-overflow-tab>` listed in [section 6](#6-inputs-and-events); the `mkiOverflowTabPanel` directive; `provideMkiOverflowTabConfig()` and `MkiOverflowTabConfig` |
| Appearance | The classes, `data-*` attributes and CSS variables listed in [styling](#13-styling) |
| Template slots | `mkiOverflowTabIcon` and its context |
| Strategies | `compactOverflow()`, `slideOverflow()`, `menuOverflow()`, and the function and context types for custom ones |

`@mki-ng/components/overflow-tab` exports only the symbols these kinds need. The full list is in `projects/components/overflow-tab/public-api.golden.ts`, and the declarations of the symbols in `public-api.api.md` next to it. Everything else is internal and may change in any version:

- The layout core (reading the tabs, correcting the answer of a strategy, the room to spare) and the config token are not exported and cannot be imported through deep paths: the `exports` of the package only open the entry points and the stylesheets.
- The context of a strategy and the resolved config are frozen; changing them throws a `TypeError`. Your own tab objects are passed through as given and not frozen.
- The type declarations contain no internal members (members marked `@internal` are removed by `stripInternal` at build time). Members starting with `_` that are still visible at runtime are internal; do not use them.
- The elements inside the strip that are not listed in [styling](#13-styling), such as the arrows of the edge buttons, may change.

The public API has snapshot tests: `npm test` first compares the exported names and their built declarations with the snapshots, and exporting more or fewer symbols, or changing a declaration, fails.

## 17. Known limitations

- **`tabs` is compared by reference**: changing an array in place does not update the strip.
- **The compact form needs icons and the stylesheet**: a tab without an icon keeps its label, and without rules that clip the label part every tab does.
- **One view element**: the `mkiOverflowTabPanel` directive fits one element whose content you swap, not several views that all stay in the document.
- **A mouse cannot drag the strip**: a mouse slides it with the wheel, the edge buttons or the keyboard.
- **The view does not slide**: swiping the view to go to the next tab is not part of this component.
- **Tooltips of compact tabs are the browser's**: a touch-only device shows none. There, selecting the tab shows its label in the second step of the compact strategy.
- **The stylesheet must be global**: the menu is drawn outside the strip.
- **No tabs that close, reorder or link to pages**, and no vertical strip.
- **A strategy made in a template** is a new function on every change detection pass, and the layout is then worked out on every pass. Make it once and keep it in a field.
- **Server-side rendering (SSR) is not verified yet**: the code does not access the global `window` / `document` directly, and outside a browser nothing is measured and every tab is rendered in its full form, but SSR has never been run.
- **Touch is verified with simulated input only**: sliding with a finger is the scrolling of the browser, and has not been tried on a real device.
