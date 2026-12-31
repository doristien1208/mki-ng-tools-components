# Link mapper usage guide

Two lists side by side whose items the user links with lines: the columns of a file and the fields they fill, old categories and new ones, words and their translations.

This document is for developers who use the component. The full definition of the behavior (every requirement, the acceptance scenarios, the design trade-offs) is in the [specification](../specs/link-mapper.md).

- [1. Installation](#1-installation)
- [2. Adding the stylesheet](#2-adding-the-stylesheet)
- [3. Quick start](#3-quick-start)
- [4. Items](#4-items)
- [5. Links](#5-links)
- [6. Inputs, events and state](#6-inputs-events-and-state)
- [7. What the user can do](#7-what-the-user-can-do)
- [8. Which links are possible](#8-which-links-are-possible)
- [9. Showing and saving changes](#9-showing-and-saving-changes)
- [10. The filter](#10-the-filter)
- [11. Selection](#11-selection)
- [12. Read-only](#12-read-only)
- [13. Templates](#13-templates)
- [14. Settings for the application or a part of it](#14-settings-for-the-application-or-a-part-of-it)
- [15. Styling](#15-styling)
- [16. Keyboard and accessibility](#16-keyboard-and-accessibility)
- [17. Right-to-left](#17-right-to-left)
- [18. Supported scope](#18-supported-scope)
- [19. Known limitations](#19-known-limitations)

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
| `@angular/cdk` | `>=19.0.0 <23.0.0` | `layout` and `platform` |

The range covers Angular 19 to 22. A later major version is added once the library has been tested with it; until then npm reports a peer dependency conflict there.

| Entry point | Contents |
|---|---|
| `@mki-ng/components/link-mapper` | The component, its two template slots, settings and types |

The component and the template directives are standalone; put the ones you use into the `imports` of your component.

> The package `@mki-ng/components` is not published to npm yet. Until it is, run `npm run build` in this repository and install the build output with `npm install <repository path>/dist/components`.

## 2. Adding the stylesheet

The Angular component carries no appearance; it only writes classes and `data-*` attributes. The appearance comes from the plain CSS shipped with the package, entirely inside `@layer mki`.

| File | Contents |
|---|---|
| `styles/mki.css` | Everything: theme variables plus every component |
| `styles/theme.css` | Theme variables (`--mki-*`) only |
| `styles/link-mapper.css` | The rules of this component; the file starts with `@import './theme.css'` |

**Option 1: everything.** Add one line to your global CSS:

```css
@import '@mki-ng/components/styles/mki.css';
```

**Option 2: this component only.** List the file in `styles` in `angular.json`:

```json
"styles": [
  "node_modules/@mki-ng/components/styles/link-mapper.css",
  "src/styles.css"
]
```

The stylesheet has to be global. Angular limits the `styles` of a component to the elements of its own template, and the lists and lines are not among them.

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

Everything that is behavior works without the stylesheet: pressing, dragging, the lines, the keyboard, removing links, the filter. The component writes inline what these need: the three columns, the scrolling of the lists, and the place of the lines and of the remove control on a line.

What is missing is the appearance. When you write your own, start from these rules, and read [the rules a stylesheet must keep](#rules-a-stylesheet-must-keep):

```css
/* Needed for a height to work: the lists take what the bar leaves over. */
.mki-link-mapper {
  display: flex;
  flex-direction: column;
}
.mki-link-mapper-filter-option[aria-pressed='true'] {
  font-weight: bold;
}
.mki-link-mapper-heading {
  display: flex;
  justify-content: space-between;
  gap: 1rem;
}
.mki-link-mapper-list {
  border: 1px solid GrayText;
}
.mki-link-mapper-item {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  min-height: 2.25rem;
  padding: 0 0.5rem;
  user-select: none;
}
.mki-link-mapper-content {
  flex: 1 1 auto;
  min-width: 0;
}
/* The mark the lines end at. In both lists it is on the side of the gutter. */
.mki-link-mapper-anchor {
  flex: none;
  box-sizing: border-box;
  width: 10px;
  height: 10px;
  border: 2px solid currentColor;
  border-radius: 50%;
}
.mki-link-mapper-item[data-side='target'] > .mki-link-mapper-anchor {
  order: -1;
}
.mki-link-mapper-item[data-linked] > .mki-link-mapper-anchor {
  border-width: 5px;
}
.mki-link-mapper-item[data-changed] > .mki-link-mapper-anchor {
  border-radius: 0;
  rotate: 45deg;
}
.mki-link-mapper-item:is([data-selected], [data-drop]) {
  outline: 2px solid Highlight;
  outline-offset: -2px;
}
.mki-link-mapper-item[data-partner] {
  background: color-mix(in srgb, Highlight 15%, transparent);
}
.mki-link-mapper-item:is([data-unavailable], [data-disabled]) {
  opacity: 0.5;
}
/* Out of sight and out of reach, except where the user can want it. */
.mki-link-mapper-item-remove {
  visibility: hidden;
  min-width: 24px;
  min-height: 24px;
}
.mki-link-mapper-item:is(:hover, :focus-within, [data-selected]) .mki-link-mapper-item-remove {
  visibility: visible;
}
.mki-link-mapper-line[data-changed] {
  stroke-dasharray: 6 4;
}
.mki-link-mapper-line:is([data-selected], [data-partner], [data-near], [data-temporary]) {
  stroke: Highlight;
}
```

## 3. Quick start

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

That is all the configuration there is. The user presses a column and then a field, or drags a line from one to the other, and `links` holds the new list. A column has one link, so a new one replaces the old one; a field takes any number of them.

Without a height the lists are as tall as their items. Give the component a height and each list scrolls on its own:

```html
<mki-link-mapper style="height: 24rem" [sources]="columns" [targets]="fields" [(links)]="links" />
```

As the growing part of a flex column it needs `flex: 1 1 0; min-height: 0`, like every element that is to scroll inside one.

## 4. Items

| Field | Type | Meaning |
|---|---|---|
| `id` | `string \| number` | Identifies the item within its list. Both lists may use the same identifiers. `1` and `'1'` are different |
| `label` | `string` | The text of the item |
| `detail` | `string` | A second, smaller line of text |
| `disabled` | `boolean` | The item is shown with its links, and the user can neither select it nor make or remove a link of it |

Your own fields go next to these. Extend `MkiLinkMapperItem`, and your type comes back in the selection, in `canLink` and in the templates:

```ts
interface Column extends MkiLinkMapperItem {
  readonly type: 'text' | 'number' | 'date';
}
```

- The items are shown in the order of the arrays. The component does not sort.
- `null` and `undefined` entries are skipped. Of two items with the same `id` in one list the first one counts, and in development mode the console names the others.
- A text that does not fit is cut off. The tooltip of an item has the full texts and the labels of the items it is linked with.
- The arrays are compared by reference: pass a new array when something changes. Items that are still there keep their state.

## 5. Links

A link is `{ source, target }`: the `id` of an item of each list. The component never changes the links you give it. It reports a new list, in which every link the user did not touch is the same object as before, in the same order, and a new link comes last. So your own fields on a link survive:

```ts
interface MappedColumn extends MkiLinkMapperLink {
  readonly note?: string;
}
```

There are two ways to hold the links.

**You control them** by setting `links`. The component then shows exactly these links. What the user does is a request, which takes effect when you pass it back. The two-way binding `[(links)]` passes every request back. Handle the event yourself to refuse some of them:

```html
<mki-link-mapper [sources]="columns" [targets]="fields" [links]="links()" (linksChange)="request($event)" />
```

```ts
request(links: readonly MkiLinkMapperLink[]): void {
  if (links.length <= 10) {
    this.links.set(links);
  } // otherwise the component keeps showing the links it was given
}
```

**The component manages them** when `links` is left out or `undefined`. They start as the links of `original`, or without any, and `linksChange` still reports every change. They start again when `original` gets other pairs.

- `null` counts as an empty list that you control.
- When you stop providing `links`, the component goes on with the ones it had.
- **A link that names an item its list does not have** is not drawn and not counted. It stays in every list the component reports, so an incomplete list of items never makes you lose links. When the item that does exist reaches its limit, such a link is the first to give way.
- Of two links with the same two ends the first one counts. `null` and `undefined` entries are left out.

## 6. Inputs, events and state

Selector: `mki-link-mapper`. In a template the component is available as `mkiLinkMapper` (`#mapper="mkiLinkMapper"`).

| Input | Type | Default | Meaning |
|---|---|---|---|
| `sources`, `targets` | `readonly (MkiLinkMapperItem \| null \| undefined)[]` | None | The items of the two lists. The source list comes first in the reading direction |
| `links` | `readonly (MkiLinkMapperLink \| null \| undefined)[]` | `undefined` | The links when you control them; see [section 5](#5-links) |
| `original` | The same | None | The links to compare with, usually the saved ones; see [section 9](#9-showing-and-saving-changes) |
| `linksPerSource` | `number \| 'unlimited'` | `1` | How many links a source item can have; see [section 8](#8-which-links-are-possible) |
| `linksPerTarget` | `number \| 'unlimited'` | `'unlimited'` | How many links a target item can have |
| `canLink` | `MkiLinkMapperCanLink` | Every pair | Decides which pairs the user can link |
| `filter` | `'all' \| 'unlinked'` | `undefined` | Which items the lists show when you control it; see [section 10](#10-the-filter) |
| `filterControl` | `boolean` | `true` | Whether the component shows its control for the filter |
| `hint` | `boolean` | `true` | Whether the hint line is shown |
| `readonly` | `boolean` | `false` | Turns off making and removing links; see [section 12](#12-read-only) |
| `sourcesLabel`, `targetsLabel` | `string` | `Sources`, `Targets` | The names of the two lists, shown above them |
| `label` | `string` | None | Accessible name of the component |

| Event | Value | When |
|---|---|---|
| `linksChange` | `readonly MkiLinkMapperLink[]` | The user changed the links: the complete new list |
| `edit` | `{ added, removed, links }` | The same change once more, with the links it added and removed. Follows `linksChange` |
| `filterChange` | `'all' \| 'unlinked'` | The user chose which items the lists show |
| `selectionChange` | `MkiLinkMapperSelection \| null` | Something else is selected, or nothing any more; see [section 11](#11-selection) |

| State | Type | Meaning |
|---|---|---|
| `difference` | `Signal<{ added, removed }>` | The current links compared with `original`; see [section 9](#9-showing-and-saving-changes) |

Every action of the user is reported once. Linking two items can remove other links in the same step, and `edit` is where you see that: tell the user, for example, that an older link was replaced. An action that changes nothing reports nothing.

## 7. What the user can do

- **Link by pressing.** Press an item, then an item of the other list. Either list can come first. The first press selects the item; pressing it again clears the selection.
- **Link by dragging.** Drag from anywhere on an item to an item of the other list, in either direction. When a release would link the item under the pointer, that item is highlighted and the line ends at its anchor. While the pointer is held near the top or the bottom of the other list, that list scrolls. Releasing anywhere else, or `Escape`, changes nothing.
- **With a finger**, a movement along a list scrolls it, and a movement towards the other list draws a line. Once a line has started, it follows the finger in every direction. Two fingers zoom the page.
- **Select a link** by pressing its line, or both of its ends one after the other. A press within 12 px of a line is enough, and the closest line is taken.
- **Remove links.** A selected line has a remove control in its middle; `Delete` and `Backspace` do the same. An item has a remove control for all of its links at once. It appears while the pointer is over the item, while the item is selected, and while the focus is in its row.

The hint line above the lists says what the next step is. All of this has a way with the keyboard; see [section 16](#16-keyboard-and-accessibility).

## 8. Which links are possible

`linksPerSource` and `linksPerTarget` limit how many links one item can have: a whole number from 1, or `'unlimited'`.

| `linksPerSource` | `linksPerTarget` | Result |
|---|---|---|
| `1` (default) | `'unlimited'` (default) | Each source item goes to one target item, and several can share it |
| `1` | `1` | Pairs, one to one |
| `'unlimited'` | `'unlimited'` | Every combination |
| `1` | `3` | A target item takes up to three source items |

- **At a limit of 1 a new link replaces the old one**, in the same change. With both limits at 1, linking two items that are both linked elsewhere removes two links.
- **At a higher limit a full item takes no further link** until the user removes one: the component does not guess which one should go.

`canLink` decides about single pairs. It receives the two items as you gave them and the current links:

```ts
import { MkiLinkMapperCanLink } from '@mki-ng/components/link-mapper';

readonly sameType: MkiLinkMapperCanLink<Column, Field> = ({ source, target }) => source.type === target.type;
```

```html
<mki-link-mapper [sources]="columns" [targets]="fields" [canLink]="sameType" [(links)]="links" />
```

While an item is selected, the component asks for every item of the other list and marks the ones that cannot be linked. So the function has to be quick, and it must not change anything. Make it once and keep it in a field. It can read signals: the marks follow when these change.

These rules restrict what the user can do. Links that you provide are shown as they are, also when they break a rule.

## 9. Showing and saving changes

Give the component the saved links as `original`, and it marks what differs: lines with a new link are dashed, and the items whose links are no longer the same have another mark. When the user goes back to the old pairs, the marks go away, whatever the order.

```ts
@Component({
  selector: 'app-mapping',
  imports: [MkiLinkMapper],
  template: `
    <mki-link-mapper
      #mapper="mkiLinkMapper"
      [sources]="columns"
      [targets]="fields"
      [original]="saved()"
      [(links)]="links"
    />
    @let changes = mapper.difference();
    <button type="button" [disabled]="!changes.added.length && !changes.removed.length" (click)="save()">
      Save {{ changes.added.length }} new and {{ changes.removed.length }} removed links
    </button>
    <button type="button" (click)="links.set(saved())">Discard the changes</button>
  `,
})
export class MappingComponent {
  readonly columns: MkiLinkMapperItem[] = [
    { id: 1, label: 'Full name' },
    { id: 2, label: 'Phone' },
  ];
  readonly fields: MkiLinkMapperItem[] = [
    { id: 'name', label: 'Name' },
    { id: 'phone', label: 'Phone numbers' },
  ];
  readonly saved = signal<readonly MkiLinkMapperLink[]>([{ source: 1, target: 'name' }]);
  readonly links = signal(this.saved());

  save(): void {
    // Send the links to your server first. The marks go away once they are the original ones.
    this.saved.set(this.links());
  }
}
```

Loading, saving, asking for confirmation and showing messages are up to you. The comparison looks at the pairs only, not at the order or at your own fields.

## 10. The filter

The lists show every item, or only the items without a link. The component has a control for it above the lists, and it manages the filter itself, starting with every item. Bind `[(filter)]` to start with the other value or to use a control of your own:

```ts
readonly filter = signal<MkiLinkMapperFilter>('unlinked');
```

```html
<mki-link-mapper [sources]="columns" [targets]="fields" [(links)]="links" [(filter)]="filter" [filterControl]="false" />
```

While only the items without a link are shown, an item does not disappear at the moment it is linked: the user would never see the line. With `original`, every item whose links differ from the original ones stays in the lists, until you provide the saved links as the new original ones. Without `original`, an item whose links the user changed stays until the filter is set again; choosing the active option once more does that too.

The number above each list always counts the items of the whole list.

## 11. Selection

One thing is selected at a time: an item or a link. `selectionChange` tells you what, with your own objects, so that you can show more about it elsewhere:

```ts
onSelection(selection: MkiLinkMapperSelection<Column, Field> | null): void {
  switch (selection?.kind) {
    case 'source': // selection.item is a Column
    case 'target': // selection.item is a Field
    case 'link': // selection.link, selection.source and selection.target
  }
}
```

The items linked with a selected item are marked, and so are the lines to them. When none of them is in view, the other list scrolls to the first one. Only that list moves, never the page.

The selection belongs to the user: the application cannot set it. It is cleared when its item or its link is no longer shown, and by every new link.

## 12. Read-only

With `readonly` the user can neither make nor remove links, and no control for it is shown. Selecting still works, because it shows what is linked with what, and so do the filter and scrolling. A line that is being drawn when `readonly` is set is dropped.

## 13. Templates

**The content of an item**, for both lists:

```html
<mki-link-mapper [sources]="columns" [targets]="fields" [(links)]="links">
  <ng-template mkiLinkMapperItem let-item let-side="side" let-partners="partners" let-changed="changed">
    <app-type-icon [type]="item.type" /> {{ item.label }}
    @if (side === 'target' && !partners.length) { <em>still empty</em> }
  </ng-template>
</mki-link-mapper>
```

| Variable | Meaning |
|---|---|
| `$implicit` (`let-item`) | The item as you gave it |
| `side` | `'source'` or `'target'` |
| `partners` | The items it is linked with, as you gave them |
| `changed` | Whether its links differ from the original ones |

The mark the lines end at, the number of links and the remove control stay. Items may have any height, and different ones: the lines are measured, not calculated.

A control inside the template (a button, a hyperlink, a form field) keeps its own behavior: using it neither selects nor links the item, and no line starts on it. Each one is a stop of its own in the Tab order, so a template for a long list is better without one.

**A list that shows no item**:

```html
<ng-template mkiLinkMapperEmpty let-side let-reason="reason">
  @if (reason === 'all-linked') { Done: everything here has a link. } @else { Nothing to show. }
</ng-template>
```

`$implicit` is the list, and `reason` is `'no-items'` or `'all-linked'`.

Import `MkiLinkMapperItemTemplate` or `MkiLinkMapperEmptyTemplate` next to `MkiLinkMapper` for these.

## 14. Settings for the application or a part of it

```ts
import { provideMkiLinkMapperConfig } from '@mki-ng/components/link-mapper';

export const appConfig: ApplicationConfig = {
  providers: [
    provideMkiLinkMapperConfig({
      linksPerTarget: 1,
      hint: false,
      labels: { sources: 'Words', targets: 'Translations' },
    }),
  ],
};
```

`provideMkiLinkMapperConfig()` works at every injector level: the application, a route, a component. A setting that is left out, or is `undefined`, is inherited from the surrounding injector and in the end from the built-in defaults.

| Setting | Type | Default |
|---|---|---|
| `linksPerSource` | `number \| 'unlimited'` | `1` |
| `linksPerTarget` | `number \| 'unlimited'` | `'unlimited'` |
| `canLink` | `MkiLinkMapperCanLink` | Every pair |
| `filterControl` | `boolean` | `true` |
| `hint` | `boolean` | `true` |
| `labels` | `Partial<MkiLinkMapperLabels>` | The English texts below |

Priority: an input of a component, then the nearest `provideMkiLinkMapperConfig()`, then the ones around it, then the defaults.

### Displayed texts (`labels`)

`labels` is merged key by key, so you only list the texts you replace.

| Key | Default | Used for |
|---|---|---|
| `sources` | `'Sources'` | The name of the source list; `sourcesLabel` wins over it |
| `targets` | `'Targets'` | The name of the target list; `targetsLabel` wins over it |
| `unlinkedCount` | `` (unlinked, total) => `${unlinked} of ${total} not linked` `` | The number above a list |
| `filter` | `'Items shown'` | The accessible name of the filter control |
| `filterAll` | `'All'` | The option that shows every item |
| `filterUnlinked` | `'Not linked'` | The option that shows only the items without a link |
| `hintIdle` | `'To link two items, press both or drag a line between them.'` | The hint line while nothing is selected |
| `hintItem` | `(label) => 'Choose its partner in the other list.'` | The hint line while an item is selected or a line is dragged from it; also announced |
| `hintLink` | `(removable) => 'Press Delete or the button on the line to remove the link.'`, or `'This link cannot be removed.'` | The hint line while a link is selected; also announced |
| `hintReadonly` | `'Press an item to see what it is linked with.'` | The hint line of a read-only component |
| `linkCount` | `(count) => String(count)` | The number an item with more than one link shows |
| `unlinked` | `'Not linked.'` | Description of an item without a link |
| `linkedWith` | `` (partners) => `Linked with ${partners.join(', ')}.` `` | Description and tooltip of an item with links |
| `changed` | `'Changed.'` | Added to the description of an item whose links differ from the original ones |
| `unavailable` | `'Cannot be linked with the selected item.'` | Added to the description of an item that cannot be linked |
| `removeLinks` | `` (label, count) => `Remove the link of "${label}"` `` / `` `Remove the ${count} links of "${label}"` `` | The accessible name of the remove control of an item |
| `removeLink` | `` (source, target) => `Remove the link between "${source}" and "${target}"` `` | The accessible name of the remove control on a line |
| `noItems` | `'No items.'` | A list without items |
| `allLinked` | `'Every item has a link.'` | A list that shows nothing because every item has a link |
| `announceSelected` | `` (label) => `"${label}" selected.` `` | Announced with the hint line when an item is selected |
| `announceLinkSelected` | `` (source, target) => `Link between "${source}" and "${target}" selected.` `` | Announced with the hint line when a link is selected |
| `announceLinked` | `` (source, target, replaced) => `Linked "${source}" and "${target}".` ``, and a sentence for every link that gave way | Announced when a link is made |
| `announceRemoved` | `(count) => 'Link removed.'` / `` `${count} links removed.` `` | Announced when links are removed |
| `announceRefused` | `` (source, target) => `"${source}" and "${target}" cannot be linked.` `` | Announced when the user tries to link two items that cannot be linked |

## 15. Styling

### Structure and classes

```html
<mki-link-mapper class="mki-link-mapper" role="group">
  <div class="mki-link-mapper-bar">
    <div class="mki-link-mapper-hint">…</div>
    <div class="mki-link-mapper-filter">
      <button class="mki-link-mapper-filter-option" aria-pressed="true">All</button>
      <button class="mki-link-mapper-filter-option" aria-pressed="false">Not linked</button>
    </div>
  </div>
  <div class="mki-link-mapper-body">
    <div class="mki-link-mapper-heading" data-side="source">
      <span class="mki-link-mapper-title">Sources</span>
      <span class="mki-link-mapper-count">1 of 3 not linked</span>
    </div>
    <div class="mki-link-mapper-list" data-side="source" role="grid">
      <div class="mki-link-mapper-item" data-side="source" data-linked role="row">
        <div class="mki-link-mapper-content" role="gridcell">
          <div class="mki-link-mapper-label">Full name</div>
          <div class="mki-link-mapper-detail">Anna Meyer</div>
        </div>
        <span class="mki-link-mapper-link-count">2</span>
        <span role="gridcell"><button class="mki-link-mapper-item-remove">…</button></span>
        <span class="mki-link-mapper-anchor"></span>
      </div>
      …
    </div>
    <!-- The heading and the list with data-side="target" -->
    <div class="mki-link-mapper-gutter">
      <svg class="mki-link-mapper-lines">… <path class="mki-link-mapper-line" /> …</svg>
      <button class="mki-link-mapper-line-remove">…</button>
    </div>
  </div>
  <div class="mki-link-mapper-live">…</div>
</mki-link-mapper>
```

The headings, the lists and the gutter are direct children of the body, and the items are direct children of their list. Without the hint line and the filter control there is no bar. A list that shows no item holds one element with the class `mki-link-mapper-empty`. `mki-link-mapper-live` is the visually hidden region that announces what happened.

### Modifier classes

Set on `<mki-link-mapper>`:

| Class | Effect |
|---|---|
| `mki-link-mapper-sm` | Lower items with smaller text and tighter spacing |

### State attributes

Boolean states are expressed by presence.

| Element | Attribute | Meaning |
|---|---|---|
| The component | `data-filter` | `all` or `unlinked` |
| The component | `data-readonly` | Read-only |
| The component | `data-linking` | An item is selected or a line is dragged: the other list waits for a partner |
| The component | `data-dragging` | A line is dragged |
| A heading, a list, an item | `data-side` | `source` or `target` |
| An item | `data-linked` | It has a link |
| An item | `data-changed` | Its links differ from the original ones |
| An item | `data-selected` | The selected item |
| An item | `data-partner` | Linked with the selected item, or an end of the selected link |
| An item | `data-unavailable` | It cannot be linked with the item that waits for a partner |
| An item | `data-drop` | A release would link it |
| An item | `data-disabled` | A disabled item |
| A line | `data-changed` | Its link is not among the original ones |
| A line | `data-selected` | The selected link |
| A line | `data-partner` | A line of the selected item |
| A line | `data-near` | A press would select it |
| A line | `data-temporary` | The line that is being dragged |
| An option of the filter | `aria-pressed` | Whether it is active |

### CSS variables

Set them on the component or on any ancestor.

| Variable | Default | Meaning |
|---|---|---|
| `--mki-link-mapper-gutter` | `6rem` | Width of the space between the lists. Works without the stylesheet too |
| `--mki-link-mapper-item-height` | `2.25rem` (small: `1.75rem`) | Least height of an item |
| `--mki-link-mapper-padding` | `0.625rem` (small: `0.5rem`) | Space at both ends of an item |
| `--mki-link-mapper-gap` | `0.5rem` (small: `0.375rem`) | Space between the parts of an item |
| `--mki-link-mapper-fg` | `--mki-color-on-surface` | Text |
| `--mki-link-mapper-muted` | `--mki-color-muted` | Text of less weight |
| `--mki-link-mapper-accent` | `--mki-color-accent` | The selected item, marked lines, the focus |
| `--mki-link-mapper-hover-bg` | `--mki-color-hover` | Background of an item under the pointer |
| `--mki-link-mapper-selected-bg` | The accent color at 16% | Background of the selected item and of its partners, and of both ends of a selected link |
| `--mki-link-mapper-border` | `--mki-color-border` | Border of the lists |
| `--mki-link-mapper-anchor-size` | `0.625rem` (small: `0.5rem`) | Size of the mark the lines end at |
| `--mki-link-mapper-linked` | `--mki-link-mapper-accent` | The mark of an item with a link |
| `--mki-link-mapper-unlinked` | `--mki-link-mapper-muted` | The mark of an item without a link |
| `--mki-link-mapper-changed` | A mix of the danger and the accent color | The mark of a changed item, and its new lines |
| `--mki-link-mapper-line` | `--mki-link-mapper-muted` | Color of a line |
| `--mki-link-mapper-line-size` | `1.5px` | Thickness of a line. Marked lines are 1 px thicker |
| `--mki-link-mapper-remove-bg` | `--mki-color-danger` | Background of the remove control on a line |
| `--mki-link-mapper-remove-fg` | `--mki-color-on-danger` | Icon of the remove control on a line |
| `--mki-link-mapper-duration` | `--mki-duration` (`140ms`) | Length of the animations |

### Light and dark themes

By default the theme follows the system (`prefers-color-scheme`). To fix one, set `data-mki-theme` to `light` or `dark` on any ancestor of the component.

### Overriding with your own CSS

Every rule of the library is in `@layer mki`, so any rule of yours that is not in a layer wins, whatever its specificity:

```css
/* Thicker lines over a wider gutter. */
.import-page .mki-link-mapper {
  --mki-link-mapper-gutter: 10rem;
  --mki-link-mapper-line-size: 2.5px;
}

/* Labels may wrap. The lines follow the items, whatever their height. */
.mki-link-mapper-label {
  white-space: normal;
}
```

If your CSS uses `@layer` too, the layer declared first has the lowest priority. Declare the order before any import. For Tailwind v4, see [section 2](#with-tailwind-css-v4).

### Rules a stylesheet must keep

- **The remove control of an item that is out of sight is out of reach too.** Hide it with `visibility: hidden`, not only with `opacity`: nothing hovers on a touch screen, and a tap on a part of the item that looks empty would remove its links. Show it while the focus is in its row, because the keyboard cannot reach it otherwise.
- **Linked, not linked and changed differ in more than color.** The built-in marks are filled, hollow, and standing on a corner.
- **An item, a remove control and an option of the filter are at least 24 by 24 CSS pixels.**
- The mark the lines end at may be anywhere in its item, or be left out. The lines then end at the middle of the gutter side of the item.

What the component writes inline, and a stylesheet should leave alone: the three columns of the body, `overflow` on the lists, `touch-action` on the items, and the place of the lines and of the remove control on a line. It writes no CSS variable. The lines have a plain look of their own as SVG attributes, and every rule of a stylesheet wins over these.

## 16. Keyboard and accessibility

The component is a group with the name you give with `label`. Each list follows the WAI-ARIA grid pattern for layouts: one row per item, with the item and its remove control as cells. Each list is one stop in the Tab order.

| Key | Where | Effect |
|---|---|---|
| `Tab` | | Filter control, source list, target list, remove control of the selected line |
| `↓` / `↑` | Item and its remove control | Next or previous item |
| `Home` / `End` | Item and its remove control | First or last item |
| Characters | Item | Next item whose label starts with them |
| `Enter` / `Space` | Item | The same as a press: selects the item, links it with the selected one, or selects an existing link |
| `→` / `←` | Item and its remove control | From the item to its remove control and back. Swapped in a right-to-left context |
| `Enter` / `Space` | A remove control | Removes the link or links |
| `Delete` / `Backspace` | Anywhere in the component | Removes the selected link; without one, the links of the focused item |
| `Escape` | Anywhere in the component | Drops the line that is being drawn, or else clears the selection |

- **Inside a window or a dialog that closes on `Escape`**, the first `Escape` only drops the line or clears the selection. A key the component has acted on goes no further.
- The description of an item says what it is linked with, or that it has no link, and whether that is a change. While another item is selected, it also says when the two cannot be linked. The lines themselves are hidden from assistive technology.
- The arrow keys also reach disabled items, so that they can be read.
- A polite live region announces what was selected and what to do next, a new link and the links it replaced, removed links, and two items that cannot be linked. With links that you control, a change is announced once you have passed it back. It is not announced when other links, or items with other identifiers or labels, arrive instead of it or together with it.
- When what has the focus goes away, the focus moves to the closest place that makes sense: from a remove control to its item, from an item to the closest one that is still shown.
- Dragging is never the only way: two presses do the same.
- With `prefers-reduced-motion: reduce` nothing is animated.

## 17. Right-to-left

The component follows the text direction it is in: the source list is on the right, the lines run the other way, and the left and right arrow keys swap their meaning.

Set the direction with the `dir` attribute, on the component or on an ancestor. A `dir` that changes while the page is open is followed at the next change detection pass that reaches the component. A direction that only CSS sets (`direction: rtl` without a `dir` attribute) is not supported: the built-in stylesheet reads the attribute.

The stylesheet puts the scroll bar of the source list on its outer side in both directions, so that it does not stand between the items and their lines.

## 18. Supported scope

Only these kinds of API are supported and stay compatible across versions:

| Kind | Contents |
|---|---|
| Settings and options | The inputs, the events and the `difference` signal of `<mki-link-mapper>` listed in [section 6](#6-inputs-events-and-state); `provideMkiLinkMapperConfig()` and `MkiLinkMapperConfig` |
| Appearance | The classes, `data-*` attributes and CSS variables listed in [styling](#15-styling) |
| Template slots | `mkiLinkMapperItem` and `mkiLinkMapperEmpty` with their contexts |
| Strategies | `canLink` with its function and context types |

`@mki-ng/components/link-mapper` exports only the symbols these kinds need. The full list is in `projects/components/link-mapper/public-api.golden.ts`, and the declarations of the symbols in `public-api.api.md` next to it. Everything else is internal and may change in any version:

- The rules for the links, the measuring and the drawing, and the config token are not exported and cannot be imported through deep paths: the `exports` of the package only open the entry points and the stylesheets.
- The lists of links the component reports, the context of `canLink`, the selection and the resolved config are frozen; changing them throws a `TypeError`. Your own items and links are passed through as given and not frozen.
- The type declarations contain no internal members (members marked `@internal` are removed by `stripInternal` at build time).
- The elements that are not listed in [styling](#15-styling), such as the groups inside the drawing, may change.

The public API has snapshot tests: `npm test` first compares the exported names and their built declarations with the snapshots, and exporting more or fewer symbols, or changing a declaration, fails.

## 19. Known limitations

- **`sources`, `targets`, `links` and `original` are compared by reference**: changing an array in place does not update the component.
- **No virtual scrolling**: every item is in the document. The component is made for lists of up to a few hundred items. Only the lines that cross the visible part of the gutter are drawn.
- **Always side by side**: on a narrow screen each list gets half of the room that the gutter leaves. A smaller `--mki-link-mapper-gutter` helps.
- **Only the lists scroll during a drag**, not the page around them. Two presses work across any distance.
- **Removed links are not drawn**: the items at their ends are marked, and `difference` lists them.
- **No search, no undo history, and no automatic matching**, for example by equal names. The application can do all of these with the links it provides and the changes it receives.
- **The selection cannot be set by the application.**
- **Server-side rendering (SSR) is not verified yet**: the code does not access the global `window` / `document` directly, and outside a browser the lists are rendered with the state of every item and without lines, but SSR has never been run.
- **Touch has not been tried on a real device**: drawing a line, scrolling and zooming with fingers are checked in Safari in the iOS 26 simulator. Browsers on Android have not been tried.
- **Screen readers have not been tried**: the roles, names, states and announcements are tested, not what a screen reader makes of them.
