# Facet filter usage guide

Groups of options with checkboxes that filter a list and narrow each other: books by genre, language and author, parts by category, material and supplier. The user starts with any group and is offered only what still leads to an item.

This document is for developers who use the component. The full definition of the behavior (every requirement, the acceptance scenarios, the design trade-offs) is in the [specification](../specs/facet-filter.md).

- [1. Installation](#1-installation)
- [2. Adding the stylesheet](#2-adding-the-stylesheet)
- [3. Quick start](#3-quick-start)
- [4. Items and facets](#4-items-and-facets)
- [5. Choices](#5-choices)
- [6. Inputs, events and results](#6-inputs-events-and-results)
- [7. How the facets narrow each other](#7-how-the-facets-narrow-each-other)
- [8. What stays under the pointer](#8-what-stays-under-the-pointer)
- [9. Long facets](#9-long-facets)
- [10. Little room](#10-little-room)
- [11. Your own content for the options](#11-your-own-content-for-the-options)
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
| `@angular/cdk` | `>=19.0.0 <23.0.0` | `layout` and `platform` |

The range covers Angular 19 to 22. A later major version is added once the library has been tested with it; until then npm reports a peer dependency conflict there.

| Entry point | Contents |
|---|---|
| `@mki-ng/components/facet-filter` | The component, its template slot, settings and types |

The component and the template directive are standalone; put the ones you use into the `imports` of your component.

> The package `@mki-ng/components` is not published to npm yet. Until it is, run `npm run build` in this repository and install the build output with `npm install <repository path>/dist/components`.

## 2. Adding the stylesheet

The Angular component carries no appearance; it only writes classes and `data-*` attributes. The appearance comes from the plain CSS shipped with the package, entirely inside `@layer mki`.

| File | Contents |
|---|---|
| `styles/mki.css` | Everything: theme variables plus every component |
| `styles/theme.css` | Theme variables (`--mki-*`) only |
| `styles/facet-filter.css` | The rules of the facet filter; the file starts with `@import './theme.css'` |

**Option 1: everything.** Add one line to your global CSS:

```css
@import '@mki-ng/components/styles/mki.css';
```

**Option 2: this component only.** List the file in `styles` in `angular.json`:

```json
"styles": [
  "node_modules/@mki-ng/components/styles/facet-filter.css",
  "src/styles.css"
]
```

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

Everything that is behavior works without the stylesheet: choosing, narrowing, keeping things under the pointer, showing all options, clearing, and opening and closing the panel. The component writes the heights this takes inline.

What is missing is the appearance, and one thing that belongs to it: inside a limited height nothing scrolls. When you write your own appearance, start from these rules, and read [the rules a stylesheet must keep](#rules-a-stylesheet-must-keep):

```css
/* Given a height, the facets scroll and the clear control stays in view. */
.mki-facet-filter,
.mki-facet-filter-panel:not([hidden]) {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  min-height: 0;
}
.mki-facet-filter-facets {
  min-height: 0;
  overflow-y: auto;
}
/* A change of height is animated. */
.mki-facet-filter-facet,
.mki-facet-filter-room {
  transition: height 140ms;
}
.mki-facet-filter-option {
  display: flex;
  align-items: baseline;
  gap: 0.5rem;
  min-height: 1.5rem;
}
.mki-facet-filter-content {
  display: flex;
  flex: 1;
  justify-content: space-between;
  gap: 0.5rem;
}
.mki-facet-filter-option[data-unavailable] {
  font-style: italic;
  opacity: 0.6;
}
.mki-facet-filter button {
  min-width: 1.5rem;
  min-height: 1.5rem;
  align-self: start;
}
```

## 3. Quick start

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

That is all the configuration there is. The component finds the options in the books, shows how many books each of them leads to, and keeps the choices. Choose "Poetry" and "English" is gone, because there is no English poetry; choose "German" first and both genres stay. `filter.matches()` holds the books that match, always in step with what the component shows.

The component does not show the items, sort them or load them. That is your part, and so is the place of the filter on the page.

## 4. Items and facets

`items` is your list. The component hands out the same objects again, in the same order, and never changes them. While there is no list yet (`null` or `undefined`), no option is shown, nothing matches, and the choices wait for it. An empty list is a list: it has no options either, but it is not marked with `data-loading`.

`facets` describes the properties to filter by, in the order they are shown:

| Field | Type | Meaning |
|---|---|---|
| `id` | `string` | Names the facet in the choices. Unique within one component |
| `label` | `string` | The heading |
| `value` | `(item) => MkiFacetFilterValues` | Reads what an item has for the facet |
| `options` | `{ value, label? }[]` | Optional. The order and the texts of the options |
| `unavailable` | `'hide' \| 'disable'` | Optional. What happens to options that lead to no item; see [section 7](#7-how-the-facets-narrow-each-other) |
| `limit` | `number \| 'unlimited'` | Optional. How many options are shown at first; see [section 9](#9-long-facets) |

**What `value` returns** is a text, a number or a boolean, or a list of them when an item has several. The item then counts for each of its values, and it is in the result once. An item without a value (`null`, `undefined`, an empty text, `NaN` or an empty list) belongs to no option, and it does not match while the facet has a choice.

```ts
readonly facets: MkiFacetFilterFacet<Book>[] = [
  { id: 'author', label: 'Author', value: (book) => book.authors },
  { id: 'decade', label: 'Decade', value: (book) => `${Math.floor(book.year / 10)}0s` },
  {
    id: 'format',
    label: 'Format',
    value: (book) => book.format,
    options: [
      { value: 'print', label: 'Printed book' },
      { value: 'ebook', label: 'E-book' },
    ],
  },
];
```

**The options** are the values the items have. Without a list of your own they stand in the order of their texts, by the rules of the `LOCALE_ID` of the application: "9" comes before "10", and upper and lower case make no difference. With `options` they have your order and your texts; a value that is not on your list comes after it, with itself as the text. The order never depends on the choices or the numbers.

- **Values are compared as text**: `2024` and `'2024'` are the same option. "Science" and "science" are two; bring them together in `value` if they mean the same.
- **`items` and `facets` are compared by reference and entry by entry.** Give the component a new array to change them; a new array with the same entries changes nothing. `value` is called once for every item when one of them changes, not with every choice.
- **Make `facets` once**, in a field or a `computed()`. A list that is written in the template is made again when something it uses changes, and every value is then read again.
- `value` may read signals of your application, for example the current language. The options follow them.
- Entries that are empty are skipped. Of two facets with the same `id` the first one counts, and development mode logs a warning.
- A facet that has no option to show is left out, together with its heading.

## 5. Choices

The choices are plain data: the chosen values under the `id` of their facet. A facet without a choice is left out.

```ts
{ genre: ['Crime', 'Poetry'], language: ['German'] }
```

There are two ways to run them.

**The component keeps the choices** when `selection` is left out, or is `undefined`. It starts without a choice, and every change is still reported through `selectionChange`.

**You keep the choices** when `selection` has a value (`null` stands for no choice):

- The component shows them and nothing else.
- When the user changes one, `selectionChange` carries the complete new choices, and nothing changes until you pass them back.

```html
<mki-facet-filter [items]="books" [facets]="facets" [(selection)]="selection" />
```

```ts
readonly selection = signal<MkiFacetFilterSelection>({ language: ['German'] });
```

What the component reports can be stored as it is and provided again later:

- **A value no item has** is shown all the same, with the number 0, for example when it comes from an old link. The user sees why nothing matches, and can remove it.
- **A facet the component does not have** is ignored, and it stays in what the component reports. Nothing is lost without an action of the user.
- **A single value** may be provided without a list around it: `{ language: 'German' }`. What is reported always has lists.
- Values the user did not touch keep their order and their type, and a new one comes last.

The component never removes a choice on its own, also when nothing matches any more or when the items change.

### In the address of the page

The query parameters of the router have the form of the choices already, and values are compared as text. So they can be bound directly:

```ts
import { Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { MkiFacetFilter, MkiFacetFilterSelection } from '@mki-ng/components/facet-filter';

@Component({
  selector: 'app-book-page',
  imports: [MkiFacetFilter],
  template: `
    <mki-facet-filter [items]="books" [facets]="facets" [selection]="parameters()" (selectionChange)="open($event)" />
  `,
})
export class BookPageComponent {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  // books and facets as above

  /** ?genre=Crime&genre=Poetry&language=German */
  protected readonly parameters = toSignal(this.route.queryParams, { initialValue: {} });

  protected open(selection: MkiFacetFilterSelection): void {
    // Parameters that are no facet are part of it as well, so the others on the page stay.
    void this.router.navigate([], { relativeTo: this.route, queryParams: selection });
  }
}
```

The back button then undoes the last choice. Add `replaceUrl: true` if it should leave the page instead.

## 6. Inputs, events and results

Selector: `mki-facet-filter`. In a template the component is available as `mkiFacetFilter` (`#filter="mkiFacetFilter"`).

| Input | Type | Default | Meaning |
|---|---|---|---|
| `items` | `readonly (T \| null \| undefined)[] \| null \| undefined` | None | The items to filter |
| `facets` | `readonly (MkiFacetFilterFacet<T> \| null \| undefined)[] \| null \| undefined` | None | The properties to filter by; see [section 4](#4-items-and-facets) |
| `selection` | `Record<string, MkiFacetFilterValues> \| null \| undefined` | `undefined` | The choices when you keep them; see [section 5](#5-choices) |
| `unavailable` | `'hide' \| 'disable'` | `'hide'` | What happens to options that lead to no item; see [section 7](#7-how-the-facets-narrow-each-other) |
| `limit` | `number \| 'unlimited'` | `8` | How many options a facet shows at first; see [section 9](#9-long-facets) |
| `counts` | `boolean` | `true` | Whether the options show how many items they lead to |
| `clearControl` | `boolean` | `true` | Whether the component shows its control that removes every choice |
| `collapsible` | `boolean \| string` | `false` | Whether the panel can be closed: always, never, or while a media query matches; see [section 10](#10-little-room) |
| `open` | `boolean \| undefined` | `undefined` | Whether the panel is open when you decide |
| `label` | `string` | `'Filter'` | The accessible name of the component, and the text of the button that opens the panel |

`unavailable`, `limit`, `counts`, `clearControl` and `collapsible` can also be set for the application or a part of it ([section 12](#12-settings-for-the-application-or-a-part-of-it)). The value of a facet wins over the input, and the input wins over those settings.

| Event | Payload | When |
|---|---|---|
| `selectionChange` | `MkiFacetFilterSelection` | The user changed a choice, or asked for it while you keep the choices. Once for every change, with the complete new choices |
| `openChange` | `boolean` | The user opened or closed the panel, or asked for it while you decide |

| Member | Type | Meaning |
|---|---|---|
| `matches` | `Signal<readonly T[]>` | The items that match: the same objects, in the order of the list. Without a choice every item |
| `choiceCount` | `Signal<number>` | How many options are chosen |
| `clear()` | | Removes every choice, like the control of the component. It is reported as one change |

`matches()` and `choiceCount()` belong to the choices the component shows at that moment. Read them in the template next to the component, in a `computed()`, or in an event handler. While you keep the choices, they change once you have passed the new ones back.

```html
@if (filter.choiceCount()) {
  <app-book-list [books]="filter.matches()" />
} @else {
  <app-overview />
}
```

To read them in the class of your component, use a view query:

```ts
private readonly filter = viewChild(MkiFacetFilter<Book>);
protected readonly cheapest = computed(() => Math.min(...(this.filter()?.matches() ?? []).map((book) => book.price)));
```

## 7. How the facets narrow each other

An item matches when it has at least one of the chosen values **of every facet** that has a choice. More choices in one facet let more items through, and choices in more facets let fewer through.

The number of an option says how many items have its value among those that match the choices **of all other facets**. The choices of its own facet do not count, so after "Crime" the other genres are still there to be chosen as well.

| `unavailable` | An option whose number is 0 | Choose it for |
|---|---|---|
| `'hide'` (the default) | Is left out | Long facets: a few choices make them short |
| `'disable'` | Stays in its place, marked, and cannot be chosen | Short facets the user knows by heart, such as sizes |

```ts
{ id: 'size', label: 'Size', value: (shirt) => shirt.sizes, unavailable: 'disable' }
```

A chosen option is always shown and can always be removed. While its number is 0 it is marked, so when nothing matches, the user sees which choices do not go together. The component does not decide which one has to go.

## 8. What stays under the pointer

A choice in the second facet can make the first one much shorter. If everything below it jumped up at once, the pointer would rest on another option, and the next press would hit that one. So while a mouse is used, the facets above the pointer keep their height: the room they no longer need stays empty, and what they have no room for is cut off. They take the height they need once the pointer moves up to them or leaves the component. The facets below the pointer change at once.

- With a finger or the keyboard nothing rests on an option, and every facet takes the height it needs right away.
- An option whose choice the user removes stays where it is, also when it leads to nothing any more. It goes once the pointer has left the component and the focus is elsewhere. A choice that was removed by mistake can be made again right there.
- The control that removes every choice keeps its place while there is no choice, so nothing moves when it comes and goes. If there should be no room for it, turn it off (`clearControl`) and call `clear()` from a button of your own.

**This works inside the component only.** When the list next to it gets shorter, the whole page can become shorter, and a browser that was scrolled down then scrolls back. Two ways to avoid it: keep the filter in view with a height of its own, or give the list a least height.

```css
.books-page {
  display: grid;
  grid-template-columns: 16rem 1fr;
  align-items: start;
}
.books-page > mki-facet-filter {
  position: sticky;
  top: 1rem;
  max-height: calc(100vh - 2rem);
}
.books-page > .books {
  min-height: 100vh;
}
```

## 9. Long facets

A facet shows its first 8 options and a button for the others ("Show 12 more"). Choices beyond them are shown as well, and the button does not count them. Pressed again, the button shows the first ones only.

- Showing all options moves the focus to the first one that was added. Showing fewer keeps it on the button and brings the button into view.
- The button is there only while it has something to show or to hide. When choices elsewhere leave fewer options than the limit, it is gone.
- `limit` takes a whole number from 1, or `'unlimited'`. It can be set for one facet:

```ts
{ id: 'country', label: 'Country', value: (book) => book.country, limit: 5 }
```

A facet with several hundred options works, but nobody reads through them. Group the values in `value` (by decade, by region), or leave such a property to a search field of your own.

## 10. Little room

**A limited height.** Give the component a `height` or a `max-height`, and its facets scroll inside it while the control that removes every choice stays in view.

**A narrow screen.** Where the filter stands above the list instead of next to it, its panel can be closed. A button above it opens and closes it, and shows how many options are chosen:

```html
<mki-facet-filter collapsible="(max-width: 60rem)" [items]="books" [facets]="facets" />
```

`collapsible` is `true` (or the attribute without a value), `false`, or a media query. Use the query at which your own layout changes: next to a list the component is narrower than on a phone, so its own width does not tell which of the two it is.

- A panel that can be closed starts closed, and choosing an option does not close it.
- While it cannot be closed, there is no button and the panel is shown, whatever `open` says.
- `open` lets you decide. The button then only asks for a change through `openChange`, and `[(open)]="isFilterOpen"` passes it back.
- Outside a browser a media query cannot be evaluated, and the panel is rendered as if it did not match.

## 11. Your own content for the options

By default an option shows its text and its number. A template draws something else in their place, for every facet of the component:

```html
<mki-facet-filter [items]="paints" [facets]="facets">
  <ng-template mkiFacetFilterOption let-value let-label="label" let-count="count" let-facet="facet">
    @if (facet.id === 'color') {
      <span class="dot" [style.background]="value"></span>
    }
    <span>{{ label }}</span>
    <small>{{ count }}</small>
  </ng-template>
</mki-facet-filter>
```

Import `MkiFacetFilterOptionTemplate` next to `MkiFacetFilter` for it. The content belongs to your template, so the `styles` of your component reach it:

```css
.dot {
  align-self: center;
  width: 0.75rem;
  height: 0.75rem;
  border-radius: 50%;
}
```

| Variable | Type | Meaning |
|---|---|---|
| `$implicit` | `MkiFacetFilterValue` | The value |
| `label` | `string` | The text of the option |
| `count` | `number` | How many items it leads to |
| `chosen` | `boolean` | It is chosen |
| `available` | `boolean` | Its number is not 0 |
| `facet` | `MkiFacetFilterFacet` | The facet as you gave it |

The checkbox stays, and pressing anywhere in the content chooses the option. The content is part of a `<label>`: put no button, link or field into it. The accessible name of the option stays its text and its number, whatever the template shows.

## 12. Settings for the application or a part of it

```ts
import { provideMkiFacetFilterConfig } from '@mki-ng/components/facet-filter';

export const appConfig: ApplicationConfig = {
  providers: [
    provideMkiFacetFilterConfig({
      collapsible: '(max-width: 60rem)',
      labels: { clear: 'Reset the filter' },
    }),
  ],
};
```

`provideMkiFacetFilterConfig()` works at every injector level: the application, a route, a component. A setting that is left out, or is `undefined`, is inherited from the surrounding injector and in the end from the built-in defaults.

| Setting | Type | Default |
|---|---|---|
| `unavailable` | `'hide' \| 'disable'` | `'hide'` |
| `limit` | `number \| 'unlimited'` | `8` |
| `counts` | `boolean` | `true` |
| `clearControl` | `boolean` | `true` |
| `collapsible` | `boolean \| string` | `false` |
| `labels` | `Partial<MkiFacetFilterLabels>` | The English texts below |

Priority: a facet, then an input of the component, then the nearest `provideMkiFacetFilterConfig()`, then the ones around it, then the defaults.

### Displayed texts (`labels`)

`labels` is merged key by key, so you only list the texts you replace.

| Key | Default | Used for |
|---|---|---|
| `filter` | `'Filter'` | The name of the component and the text of the button that opens the panel, unless the component has a `label` |
| `choiceCount` | `(count) => String(count)` | The number that button shows next to its text |
| `toggleName` | `` (label, count) => `${label}, ${count} chosen` `` | The accessible name of that button while there is a choice |
| `optionCount` | `(count) => String(count)` | The number an option shows |
| `optionName` | `(label, count) => 'Crime, 1 item'` / `'Crime, 2 items'` | The accessible name of an option |
| `showAll` | `` (hidden) => `Show ${hidden} more` `` | The button of a long facet |
| `showFewer` | `'Show fewer'` | The same button while all options are shown |
| `clear` | `'Clear all'` | The control that removes every choice |
| `announceMatches` | `(count) => 'No items match.'` / `'1 item matches.'` / `'2 items match.'` | Announced after the choices changed |

Numbers are written without a separator for thousands. For large numbers replace `optionCount`, for example with `(count) => count.toLocaleString('en')`.

## 13. Styling

### Structure and classes

```html
<mki-facet-filter class="mki-facet-filter" role="search" data-active data-collapsible data-open>
  <!-- Only while the panel can be closed -->
  <button class="mki-facet-filter-toggle">
    Filter <span class="mki-facet-filter-toggle-count">1</span>
  </button>
  <div class="mki-facet-filter-panel">
    <div class="mki-facet-filter-facets">
      <div class="mki-facet-filter-facet" role="group" data-active>
        <div class="mki-facet-filter-heading">Genre</div>
        <div class="mki-facet-filter-options">
          <label class="mki-facet-filter-option" data-chosen>
            <input type="checkbox" class="mki-facet-filter-checkbox" />
            <span class="mki-facet-filter-content">
              <span class="mki-facet-filter-label">Crime</span>
              <span class="mki-facet-filter-count">2</span>
            </span>
          </label>
          …
        </div>
        <button class="mki-facet-filter-more">Show 12 more</button>
      </div>
      …
    </div>
    <button class="mki-facet-filter-clear">Clear all</button>
  </div>
  <div class="mki-facet-filter-live" aria-live="polite"></div>
</mki-facet-filter>
```

The toggle and the panel are direct children of the component, and the options are direct children of their list. `mki-facet-filter-facets` is the element that scrolls inside a limited height. A facet that has just lost its last option leaves an empty `mki-facet-filter-room` in its place until that has closed. `mki-facet-filter-live` is the visually hidden region that announces the result.

### Modifier classes

Set on `<mki-facet-filter>`:

| Class | Effect |
|---|---|
| `mki-facet-filter-sm` | Lower options with smaller text and tighter spacing |

### State attributes

Boolean states are expressed by presence.

| Element | Attribute | Meaning |
|---|---|---|
| The component | `data-active` | There is a choice |
| The component | `data-collapsible` | The panel can be closed at the moment |
| The component | `data-open` | It can be closed and is open |
| The component | `data-loading` | There are no items yet (`null` or `undefined`) |
| A facet | `data-active` | It has a choice |
| A facet | `data-expanded` | It shows options beyond its limit because the user asked for them |
| An option | `data-chosen` | It is chosen |
| An option | `data-unavailable` | It leads to no item. Together with `data-chosen`: a choice that does not go with the others |

### CSS variables

Set them on the component or on any ancestor.

| Variable | Default | Meaning |
|---|---|---|
| `--mki-facet-filter-gap` | `1.25rem` (small: `0.875rem`) | Space between the facets |
| `--mki-facet-filter-option-height` | `2rem` (small: `1.625rem`) | Least height of an option |
| `--mki-facet-filter-checkbox-size` | `1rem` (small: `0.875rem`) | Width and height of a checkbox |
| `--mki-facet-filter-fg` | `--mki-color-on-surface` | Text |
| `--mki-facet-filter-muted` | `--mki-color-muted` | Numbers, the outline of a checkbox, and options that lead to nothing |
| `--mki-facet-filter-accent` | `--mki-color-accent` | Chosen checkboxes, the number on the toggle, the button of a long facet, the focus |
| `--mki-facet-filter-hover-bg` | `--mki-color-hover` | Background of an option or a button under the pointer |
| `--mki-facet-filter-border` | `--mki-color-border` | Outline of the buttons |
| `--mki-facet-filter-duration` | `--mki-duration` (`140ms`) | Length of the animations |

### Light and dark themes

By default the theme follows the system (`prefers-color-scheme`). To fix one, set `data-mki-theme` to `light` or `dark` on any ancestor of the component.

### Overriding with your own CSS

Every rule of the library is in `@layer mki`, so any rule of yours that is not in a layer wins, whatever its specificity:

```css
/* The filter as a card, with a line between the facets. */
.books-page .mki-facet-filter {
  --mki-facet-filter-gap: 2rem;
  padding: 1rem;
  border: 1px solid var(--mki-color-border);
}

/* Options as pills in a row. The checkbox is still there for the keyboard. */
.mki-facet-filter-options {
  flex-flow: row wrap;
  gap: 0.375rem;
}
.mki-facet-filter-option {
  border: 1px solid var(--mki-color-border);
}
.mki-facet-filter-option[data-chosen] {
  border: 2px solid var(--mki-color-accent);
}
```

If your CSS uses `@layer` too, the layer declared first has the lowest priority. Declare the order before any import. For Tailwind v4, see [section 2](#with-tailwind-css-v4).

### Rules a stylesheet must keep

A few things must stay true in your overrides and in a stylesheet that replaces the built-in one:

- **Chosen, not chosen and not available differ in more than color.**
- **An option and a button are at least 24 by 24 CSS pixels.**
- **A closed panel stays hidden.** It has the `hidden` attribute, and any `display` you set on `.mki-facet-filter-panel` wins over that. Add `:not([hidden])` to the selector, or a rule for `[hidden]`.
- **The scrolling inside a limited height comes from the stylesheet.** Every element between the component and the facets needs `min-height: 0`.
- **The checkbox can still be seen when it has the focus.** Do not hide it with `display: none`: it is what the keyboard reaches.
- **Nothing sets the height of a facet in motion but `transition: height`.** The component measures the heights a change starts and ends with. If your page allows keywords in transitions (`interpolate-size: allow-keywords`), set it to `numeric-only` on the facets, as the built-in stylesheet does.

What the component writes inline, and a stylesheet should leave alone: `height` and `overflow-y` on a facet and on the room of one, while it keeps its height or changes it; `visibility: hidden` on the clear control while there is no choice. It writes no CSS variable.

## 14. Keyboard and accessibility

The component is a search landmark with the name you give with `label`. Every facet is a group named by its heading, and every option is a native checkbox. Its name is its text and its number ("Crime, 2 items").

| Key | Where | Effect |
|---|---|---|
| `Tab` / `Shift`+`Tab` | Anywhere | Next or previous option or button |
| `Space` | An option | Chooses it, or removes the choice |
| `Enter` / `Space` | A button | Presses it |

- **Give the component a `label`** when there is more than one search on the page, for example `label="Filter the books"`.
- **The focus is not lost.** When the focused option is gone, the closest one of its facet has the focus; when the facet is gone, the component has it. When the panel closes with the focus inside it, the button above it has it.
- **The number of matching items is announced** half a second after the last change of the choices ("2 items match."). If you show the same number yourself, do not make it a live region as well.
- A disabled option (`unavailable="disable"`) is a disabled checkbox and no stop of `Tab`.
- The button of a long facet says whether all options are shown, and its name starts with the heading of the facet.
- With `prefers-reduced-motion: reduce` nothing is animated.

The heading of a facet is no heading of the document outline (`<h3>`), because the component cannot know the right level.

## 15. Right-to-left

The component follows the text direction it is in: the checkboxes are on the right, and the numbers at the left end of their rows. Set the direction with the `dir` attribute, on the component or on an ancestor, or with CSS.

## 16. Supported scope

Only these kinds of API are supported and stay compatible across versions:

| Kind | Contents |
|---|---|
| Settings and options | The inputs, events and members of `<mki-facet-filter>` listed in [section 6](#6-inputs-events-and-results); the fields of a facet; `provideMkiFacetFilterConfig()` and `MkiFacetFilterConfig` |
| Appearance | The classes, `data-*` attributes and CSS variables listed in [styling](#13-styling) |
| Template slots | `mkiFacetFilterOption` and its context |

The component has no strategies.

`@mki-ng/components/facet-filter` exports only the symbols these kinds need. The full list is in `projects/components/facet-filter/public-api.golden.ts`, and the declarations of the symbols in `public-api.api.md` next to it. Everything else is internal and may change in any version:

- The core (reading the values, counting, ordering) and the config token are not exported and cannot be imported through deep paths: the `exports` of the package only open the entry points and the stylesheets.
- The resolved config is frozen; changing it throws a `TypeError`. Your own items and facets are passed through as given and not frozen.
- The type declarations contain no internal members (members marked `@internal` are removed by `stripInternal` at build time).

The public API has snapshot tests: `npm test` first compares the exported names and their built declarations with the snapshots, and exporting more or fewer symbols, or changing a declaration, fails.

## 17. Known limitations

- **All items are in the browser**: the component does not ask a server for options or numbers. It is made for up to several thousand items and a handful of facets.
- **`items` and `facets` are compared by reference and entry by entry**: changing an array or an item in place does not update the component.
- **The scroll position of the page is not kept**: see [section 8](#8-what-stays-under-the-pointer).
- **Any of the chosen values is enough**: there is no way to ask for items that have all chosen values of one facet.
- **No search field for long facets, no ranges** (prices, years), no facets inside facets, and no control that clears a single facet.
- **One template for all facets**: tell them apart with `facet` inside it.
- **Server-side rendering (SSR) is not verified yet**: the code does not access the global `window` / `document` directly, and the facets are rendered outside a browser too, but SSR has never been run.
- **Touch is verified with simulated input only**, not on a real device.
