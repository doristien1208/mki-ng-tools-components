# Facet filter (groups of options that narrow each other) behavior specification

> Status: Implemented, pre-1.0 (see `projects/components/facet-filter`) | Requirement ID prefix: `FF`

## 1. Purpose and scope

A list is filtered by several properties of its items at once, for example books by genre, language and publisher. Each property is shown as a group of options with checkboxes. The groups narrow each other in every direction: a choice in one group leaves only those options in the others that still lead to an item. The user can start with any group, and is not offered combinations that do not exist.

The component covers the filtering itself: finding the options in the items, keeping the groups in step, saying how many items an option leads to, and working out which items match. It neither owns nor changes the items. Loading them, showing the ones that match, and keeping the choices in the address of the page stay with the application.

It fits items that are all in the browser, up to several thousand, with a handful of groups of up to a few hundred options each. It does not fit lists that a server filters, and it has no field for free text.

## 2. Terms

| Term | Definition |
|---|---|
| Item | One entry of the list that is filtered |
| Facet | A property the items are filtered by. It is shown as a group of options under a heading |
| Value | What an item has for a facet. An item can have several values for one facet, or none |
| Option | A value the user can choose in a facet |
| Choice | A chosen option |
| Match | An item matches when it has at least one of the chosen values of every facet that has a choice |
| Number of an option | How many items have its value, among the items that match the choices of all other facets |
| Available | Said of an option whose number is not 0 |
| Limit | How many options a facet shows at first |
| Panel | The facets and the clear control |
| Clear control | The button that removes every choice |
| Toggle | The button that opens and closes the panel where room is short |

## 3. Requirements

### 3.1 Items and facets

- **FF-01** The application provides the items as a list and the facets as a list. A facet has an identifier, a label and a function that reads its value from an item. The type of the items is generic. There can be any number of facets, and one is enough.
- **FF-02** A value is a string, a number or a boolean. The function can return several values for one item, for example the authors of a book. An item for which it returns nothing (`null`, `undefined`, an empty text, `NaN` or an empty list) belongs to no option of the facet, and it does not match while the facet has a choice.
- **FF-03** Values are compared as text. A choice that comes out of the address of a page as the text "2024" finds the number 2024. A single value can be provided without a list around it, as an address with one value gives it.
- **FF-04** Empty entries in either list must be ignored and must not cause errors. Of two facets with the same identifier, the first one counts.
- **FF-05** The component does not change its input data. When the items or the facets change, the choices stay as they are, and the options, their numbers and the matching items follow without any other trigger.
- **FF-06** The values are read from the items when the items or the facets change, not with every choice. A new list with the same entries is no change.
- **FF-07** While the application provides no items yet (`null` or `undefined`), no option is shown and nothing matches. The choices are kept.

### 3.2 Options

- **FF-10** The options of a facet are the values the items have for it, each of them once. The label of an option is its value as text.
- **FF-11** The application can give a facet a list of options, each with a value and, where it should differ from the value, a label. The list sets their order and their labels. An entry of the list that no item has as a value is an option with the number 0. Values that are not on the list follow after it, in the order of FF-12. (Setting: `options` of a facet, default none)
- **FF-12** Without such a list the options stand in the order of their labels, by the rules of the language of the application. Upper and lower case make no difference, and numbers are ordered by their size. Labels that differ in nothing else keep a fixed order.
- **FF-13** The order of the options depends neither on the choices nor on the numbers.
- **FF-14** A facet that has no option to show is left out, together with its heading.

### 3.3 Choices

- **FF-20** Pressing an option chooses it, and pressing it again removes the choice. Any number of options can be chosen in every facet.
- **FF-21** An item matches when it has at least one of the chosen values of every facet that has a choice. More choices in one facet therefore let more items through, and choices in more facets let fewer through.
- **FF-22** The choices can be controlled (the application provides them and receives the requested changes) or uncontrolled (the component manages them and still reports every change). (Setting: `selection`)
- **FF-23** Controlled: the component shows the provided choices and nothing else. A change the user makes takes effect only when the application passes it back.
- **FF-24** Every change the user makes is reported once, with the complete new choices as plain data: the identifier of every facet that has a choice, and its chosen values. A facet without a choice is left out. Values the user did not touch keep their order, and a new one comes last. What is reported can be stored as it is, or written into an address, and provided again later.
- **FF-25** A provided choice is shown even when no item has its value, for example because it comes from an old link. It has the number 0 and can be removed like any other choice. Otherwise nothing would tell the user why no item matches.
- **FF-26** Choices of a facet that the component does not have are ignored. They stay in what the component reports, so nothing is lost without an action of the user.
- **FF-27** The component never removes a choice on its own, also when no item matches any more. Which one should go is not for the component to guess.
- **FF-28** The clear control removes every choice of the facets in one change. It is shown while there is a choice. Without one it can be neither seen nor used, but its place stays free, so that nothing moves when it comes and goes. The application can do the same from its own code. (Setting: `clearControl`, default yes)

### 3.4 Narrowing each other

- **FF-30** The number of an option says how many items have its value among the items that match the choices of all other facets. The choices of its own facet do not count, because every further choice there adds items.
- **FF-31** An option whose number is 0 is not available. Such options are left out, or they stay in their place, marked, and cannot be chosen. (Setting: `unavailable`, `'hide'` or `'disable'`, default `'hide'`)
- **FF-32** The facets narrow each other in every direction. No facet comes before the others, and the order in which the choices were made makes no difference.
- **FF-33** A chosen option is always shown and can always be removed, whatever its number. While its number is 0 it is marked, so that the user can see which choices do not go together.

### 3.5 Calm layout

- **FF-40** An option that is pressed with a mouse stays under the pointer. For this the facets above the pointer keep their height as long as the pointer is over the component: the room a facet no longer needs stays empty, and what it has no room for is cut off. A facet takes the height it needs once the pointer has moved up to it or has left the component. The facets below the pointer take it at once. The same holds for a facet as a whole: one above the pointer that has nothing left to show leaves its room empty, and one that would come in there waits. Inside a limited height the end of the facets can stay empty as well, as long as the scroll position needs it. Using the clear control counts as leaving, because nothing is left to press there.
- **FF-41** With a finger or the keyboard no pointer rests on an option, and all facets take the height they need right away. The same happens when a key is pressed after a mouse was used.
- **FF-42** An option whose choice the user removes stays in its list and can be chosen again, also when it is not available any more or lies beyond the limit. This lasts while the mouse pointer is over the component or while the option has the focus, so that a choice removed by mistake can be made again right there. A key that is pressed ends the first of the two, as in FF-41.
- **FF-43** A change of height is animated, respecting the user's reduced motion preference.

### 3.6 Long facets

- **FF-50** A facet shows its first options up to a limit. A button shows all of them, and shows fewer again when it is pressed once more. The button is there only while it has options to show or to hide. (Setting: `limit`, default 8, or no limit)
- **FF-51** Choices beyond the limit are shown as well, after the first options and in their order. The button says how many options are hidden, which leaves out the choices that are shown already.
- **FF-52** Once all options are shown, the focus is on the first one that was added. Once fewer are shown again, the focus is on the button, and the button is in view.
- **FF-53** Whether a facet shows all of its options does not change with the choices.

### 3.7 Result

- **FF-60** The application can read the matching items at any time: the same objects, in the order of the list. Without a choice every item matches.
- **FF-61** The application can read how many options are chosen, for example to show an overview until there is a choice.
- **FF-62** The choices, the numbers and the matching items always belong together. The application never reads new choices together with old matching items.

### 3.8 Panel

- **FF-70** The component takes the width it is given. Given a limited height, its facets scroll inside it and the clear control stays in view. Otherwise it is as tall as its content.
- **FF-71** Where room is short, the panel can be closed. A toggle stands above it then, which opens and closes the panel and says how many options are chosen. The application says when this applies: never, always, or while a media query matches. (Setting: `collapsible`, default never)
- **FF-72** A panel that can be closed starts closed. Whether it is open can be controlled or uncontrolled, like the choices. (Setting: `open`)
- **FF-73** While the panel cannot be closed there is no toggle, and the panel is shown whatever `open` says.
- **FF-74** Making or removing a choice does not close the panel.

### 3.9 Keyboard and focus

- **FF-80** Every option and every button can be reached with `Tab`, in reading order. `Space` on an option does what a press does.
- **FF-81** The focus is not lost. When the focused option is no longer shown, the focus moves to the closest option of its facet, or to the component when the facet shows none. When the clear control goes away after it was used, the focus moves to the component. When the panel closes with the focus inside it, the focus moves to the toggle.

### 3.10 Texts and templates

- **FF-90** Every text the component shows or announces itself comes from one replaceable text setting. (Setting: `labels`)
- **FF-91** An option shows its label and its number. A label that does not fit wraps, so that it can be read in full. The numbers can be turned off. (Setting: `counts`, default yes)
- **FF-92** A template can replace the content of the options. It receives the facet, the value, the label and the number, and whether the option is chosen and available. The checkbox stays.
- **FF-93** After a change of the choices, the number of matching items is announced to assistive technologies.

### 3.11 Direction, and outside a browser

- **FF-95** The component follows the text direction it is in. In a right-to-left context the checkboxes are on the right.
- **FF-96** Outside a browser the facets are rendered with their options and numbers, and the matching items can be read. A media query cannot be evaluated there, and the panel is rendered as if it did not match.

## 4. Settings

"Global" means `provideMkiFacetFilterConfig()`, which works at every injector level (application, route, component). "Instance" means an input of `<mki-facet-filter>`. "Facet" means a field of a single facet. The value of a facet wins over the one of the instance, which wins over the config.

| Setting | Level | Default | Description |
|---|---|---|---|
| `items` | Instance | None | The items to filter |
| `facets` | Instance | None | The facets, each with an identifier, a label and the function that reads its value from an item |
| `options` | Facet | None | The options in the wanted order, with their labels |
| `selection` | Instance | Not set (uncontrolled, starts without a choice) | The choices, when the application controls them |
| `unavailable` | Global / instance / facet | `'hide'` | What happens to options that lead to no item: `'hide'` leaves them out, `'disable'` keeps them in their place |
| `limit` | Global / instance / facet | 8 | How many options a facet shows at first: a whole number from 1, or `'unlimited'` |
| `counts` | Global / instance | Yes | Whether the options show their numbers |
| `clearControl` | Global / instance | Yes | Whether the component shows its control for removing every choice |
| `collapsible` | Global / instance | No | Whether the panel can be closed: yes (also as an attribute without a value), no, or a media query |
| `open` | Instance | Not set (uncontrolled, starts closed) | Whether the panel is open, when the application controls it |
| `label` | Instance | From `labels` | The name of the component: the text of the toggle, and the accessible name |
| `labels` | Global | Built-in English texts | Every displayed or announced text |

The shortest use needs the items and the facets. The application reads the matching items from the component, in the same template.

A change of the choices is reported as an event that carries the new choices. Bound together with `selection`, it gives a two-way binding, and `open` works the same way.

## 5. Style contract

The toggle and the panel are direct children of the component. The panel holds the facets, in an element that scrolls, and the clear control. The options are direct children of their list.

Classes (parts):

- `mki-facet-filter` (the component)
- Toggle: `mki-facet-filter-toggle`, `mki-facet-filter-toggle-count`
- Panel: `mki-facet-filter-panel`, `mki-facet-filter-facets` (the element that scrolls), `mki-facet-filter-clear`
- A facet: `mki-facet-filter-facet`, `mki-facet-filter-heading`, `mki-facet-filter-options`, `mki-facet-filter-more` (the button that shows all options)
- `mki-facet-filter-room` (the empty place of a facet that has just lost its last option, until it has closed)
- An option: `mki-facet-filter-option`; inside it: `mki-facet-filter-checkbox`, `mki-facet-filter-content` (the default texts or the template), `mki-facet-filter-label`, `mki-facet-filter-count`
- `mki-facet-filter-live` (the visually hidden region that announces the result)

Classes (modifiers), set by the application on `<mki-facet-filter>`:

- `mki-facet-filter-sm` (density)

State attributes (boolean states are expressed by presence):

- The component: `data-active` (there is a choice), `data-collapsible`, `data-open`, `data-loading` (there are no items yet, FF-07)
- A facet: `data-active`, `data-expanded` (it shows all of its options)
- An option: `data-chosen`, `data-unavailable` (its number is 0). A choice that leads to no item has both

CSS variables:

- `--mki-facet-filter-gap` (between the facets), `--mki-facet-filter-option-height` (the least height of an option), `--mki-facet-filter-checkbox-size`
- `--mki-facet-filter-fg`, `--mki-facet-filter-muted`, `--mki-facet-filter-accent`, `--mki-facet-filter-hover-bg`, `--mki-facet-filter-border`
- `--mki-facet-filter-duration` (length of the animations)

No variable is written by the behavior layer.

Rules every stylesheet for this component must keep, the built-in one and a replacement alike:

- Chosen, not chosen and not available differ in more than color.
- An option and a button are at least 24 by 24 CSS pixels.
- A closed panel stays hidden: no `display` of the stylesheet may win over the `hidden` attribute.
- The scrolling of the facets inside a limited height (FF-70) comes from the stylesheet.
- The height of a facet and of a room may have a transition, which is how a change is animated (FF-43). Nothing else may set it in motion: the behavior layer measures both ends of a change.

The behavior layer writes inline only:

- On a facet and on a room: the height and that the rest is cut off, and only while it keeps its height (FF-40) or changes it (FF-43).
- On the clear control: that it is not visible, while there is no choice (FF-28).

## 6. Accessibility

- The component is a search landmark with the accessible name given by `label`. The landmark is meant for filters too, and it lets people jump to the filter and past it.
- Each facet is a group named by its heading.
- An option is a native checkbox. Its name is its label, followed by its number as a phrase. An option that FF-31 keeps in its place is a disabled checkbox. One that FF-42 keeps is not, because it can be chosen again.
- Every checkbox is a stop of its own in the Tab order, as in every group of checkboxes. The limit keeps the way through a long facet short.
- The button of a long facet says whether all options are shown, and its name contains the name of the facet.
- The toggle says whether the panel is open, and its name contains the number of choices.
- The number of matching items is announced through a polite live region, once the change is shown. Several changes in a quick row are announced once.
- The focus is always visible.

| Key | Where | Action |
|---|---|---|
| `Tab` / `Shift`+`Tab` | Anywhere | Next / previous option or button |
| `Space` | Option | Chooses it, or removes the choice |
| `Enter` / `Space` | A button | Presses it |

## 7. Known pitfalls

- **Narrowing a facet by its own choices**: after the first choice every other option of the same facet is gone, and a second one cannot be made. Work out the options of a facet from the choices of the other facets only.
- **Leaving out a choice that is not available**: the filter is still in effect, but nothing on the screen shows it, and the user cannot remove it.
- **A choice nobody can see**: a value from an old link that no item has filters everything out while no checkbox is ticked. Show it as an option (FF-25).
- **Facets that move under the pointer**: a choice in the second facet makes the first one shorter, and everything below it jumps up. Removing the choice pushes it all down again. Either way the next press hits another option. Scrolling the facets cannot always make up for it: there is nothing to scroll while all of them fit.
- **Mouse events after a tap**: browsers send mouse events after a tap as well, and the pointer then seems to rest on the component until the next tap somewhere else. Look at the type of the pointer.
- **Counting on the focus after a press**: Safari does not give the focus to a checkbox or a button that is pressed. What depends on the focus must also hold without it.
- **Removing the option that has the focus**: the focus falls back to the page, and the next `Tab` starts at the top. The same happens to a clear control that goes away when it is pressed.
- **Counting every option beyond the limit on the button**: choices beyond the limit are shown already, and the button promises more than it adds.
- **Working out the numbers one option at a time**: that goes through all items for every option. Go through the items once instead. An item that fails in no facet counts in all of them, an item that fails in exactly one facet counts in that one only, and every other item counts nowhere.
- **The state of a native checkbox**: it changes on its own when it is pressed. When the application does not pass a change back, the bound value stays the same, so the binding does not write it again and the checkbox shows the wrong state. Set it back.
- **Ordering by character codes**: all capital letters come before all small ones, and "10" before "9". Use the comparison of the language.
- **Values that differ in case or spaces only**: they are two options. The function of the facet is the place to bring them together.
- **Telling a narrow screen from the width of the component**: next to a list the component is narrower than on a phone, where it takes the whole width. Only the page knows which of the two it is, so the application gives the media query.
- **A filter inside a form**: a button without a type submits the form, and a checkbox with a name is sent along with it.
- **Announcing every step**: several quick choices queue up as many announcements. Wait for a short pause and announce the last result.

## 8. Acceptance scenarios

The scenarios use these books, with the facets genre and language:

| Book | Genre | Language |
|---|---|---|
| A | Crime | English |
| B | Crime | German |
| C | Poetry | German |
| D | Travel | French |
| E | Travel | English |

1. Items and facets, no other setting: genre offers Crime 2, Poetry 1 and Travel 2, language offers English 2, French 1 and German 2. Every book matches, and there is no clear control.
2. Choose Poetry: language offers German 1 only. Choose German: genre offers Crime 1 and Poetry 1, and Travel is gone. Book C matches.
3. The same two choices in the other order: the same options, numbers and book.
4. Choose German: English and French are still offered, with the numbers they had. Choose English as well: genre offers Crime 2, Poetry 1 and Travel 1, and the books A, B, C and E match.
5. Choose Crime, Travel and French, then remove Travel: no book matches. Crime and French are still chosen, marked, with the number 0. Remove either of them: books match again.
6. With a mouse, choose an option of the second facet that makes the first one shorter: the option is still under the pointer, and the first facet has empty room at its end. Move the pointer away from the component: the first facet gets shorter.
7. Go back with the mouse and remove that choice: the option is still under the pointer, and the first facet shows no more than it has room for. Move the pointer up to the first facet: it gets the height it needs.
8. The same two changes with a finger, and with `Space`: the first facet changes its height right away.
9. With a mouse, remove a choice that is not available any more: the option stays and can be chosen again. Move the pointer away and the focus on: it is gone.
10. With the keyboard, remove a choice that is not available any more: the option keeps the focus. Press `Tab`: it is gone, and the focus is on the next control.
11. A facet with 20 options: 8 are shown, and the button says that 12 are hidden. Show all, choose the 15th, show fewer: 9 are shown, and the button says 11.
12. Show all options with the keyboard: the focus is on the 9th option. Go to the button and show fewer: the focus is on the button, and it is in view.
13. Choices in another facet leave 5 of the 20 options: they are shown, and there is no button.
14. `unavailable` is `'disable'`: choose German. Travel stays in its place with the number 0 and cannot be chosen.
15. Items with the number 2024 as a value, and a provided choice with the text "2024": the option is chosen, and the items match.
16. A provided choice that no item has: it is shown with the number 0, and nothing matches. Use the clear control: every item matches, and one change is reported.
17. Provided choices contain a facet the component does not have: they do not affect the result. Choose an option: the reported choices still contain them.
18. Controlled choices, and the application does not pass a change back: the checkbox is not ticked, the result stays as it was, and nothing is announced.
19. The items arrive after the choices: until then no option is shown. Then the choices are in effect.
20. Provide other items while there are choices: options, numbers and result follow. A choice whose value is gone stays, with the number 0.
21. A book with two authors: it counts for both of them, and it is in the result once.
22. A book without a language: there is no empty option, and the book does not match once a language is chosen.
23. A facet with a list of options of its own: they have the order and the labels of the list. A value that is not on the list comes after them.
24. The labels "apple", "Zebra", "banana", "10" and "9": the order is 9, 10, apple, banana, Zebra.
25. Two choices in two facets, then the clear control: one change is reported, it has no choice, and the focus is on the component.
26. `collapsible` with a media query that matches: there is a toggle, and the panel is closed. Open it and choose an option: the panel stays open, and the toggle shows the number 1. Make the window wide: the toggle is gone, and the panel is shown.
27. A limited height and a long facet that shows all of its options: the facets scroll, and the clear control stays in view.
28. 5,000 items and three facets: a choice does not read the values of the items again.
29. A template that puts a colored dot in front of the label: pressing the dot chooses the option, and the checkbox is still there.
30. The component inside a form: neither a choice nor a button submits the form.
31. Reduced motion is requested: the facets change their height without animation.
32. Right-to-left context: the checkboxes are on the right, and the numbers are at the left end of their rows.
33. Without the stylesheet: choosing, narrowing, showing all options, clearing, and opening and closing the panel work.
34. Rendered outside a browser: the facets are in the markup with their options and numbers.

## 9. Out of scope and follow-ups

Out of scope: loading the items; showing, sorting and paging the ones that match; searching the items for a text; writing the choices into the address of the page and reading them from it; going back to an earlier scroll position. The application does all of these with the choices and the matching items.

Possible later options: a search field for long facets; facets in which only one option can be chosen; ranges, for example of prices or years; facets inside facets, for example a genre and its kinds; items that must have all chosen values of a facet instead of one of them; options ordered by their number; closing single facets; a control that clears a single facet; a list of all choices, each with its own remove control; options and numbers that a server provides; reading the matching items without showing the component.

## 10. Open questions

### 10.1 Decided (settled during implementation, may still change)

Decided before the implementation:

- **Name**: `facet-filter`. The entry point is `@mki-ng/components/facet-filter`, the element is `<mki-facet-filter>`, and classes and CSS variables start with `mki-facet-filter`. "Facet" is the common word for such a group, and it does not limit their number.
- **Requirement prefix**: `FF`.
- **What the component does and what the application does**: the component finds the options, keeps the facets in step, holds the choices when it is asked to, and works out the matching items. The application provides the items and shows the ones that match.
- **Number of facets (FF-01)**: any number, and each of them narrows all the others.
- **Options that lead to no item (FF-31)**: they are left out, because a long facet becomes short that way and shows what is left at a glance. They can be kept in their place, disabled, for the whole component or for one facet.
- **What happens under the pointer (FF-40)**: the facets above the pointer keep their height until the pointer has moved away, so the pressed option does not move. If everything below them jumped at once, the next press would hit another option.
- **Choices without a result (FF-27, FF-33)**: they stay, and the ones that do not go together are marked. The user decides which one goes.
- **Numbers (FF-91)**: shown at every option, and they can be turned off.
- **Narrow screens (FF-71)**: the toggle is part of the component. The application says when it is there, because only the page knows how much room there is.
- **Long facets (FF-50)**: 8 options and a button for the others. There is no search field in the first version.
- **Package name**: `@mki-ng/components`. The npm organization exists; nothing is published yet.

Decisions made during implementation:

- **Public names**: the component `MkiFacetFilter` (`mki-facet-filter`, exported in templates as `mkiFacetFilter`), the template `mkiFacetFilterOption`, and `provideMkiFacetFilterConfig()`. The events are `selectionChange` and `openChange`. The matching items (FF-60) and the number of choices (FF-61) are signals of the component, `matches` and `choiceCount`, and `clear()` removes every choice.
- **Controlled or not (FF-22, FF-72)**: `selection` or `open` left out or `undefined` means the component manages it. `null` for `selection` means that there is no choice, and the application controls it. When the application stops providing one of them, the component goes on with the value it had.
- **The place of the clear control (FF-28)**: first it came and went with the choices. Inside a limited height the first choice then made room for it, and it could end up right under the pointer that had just pressed an option. Now its place is always there.
- **Several facets that come and go (FF-40)**: the room of a facet includes the space after it. When every facet is empty there is nothing to keep in place, and all of them go at once.
- **Scrolled facets (FF-40, FF-70)**: the scroll position stays as it is during a change. Where the facets would become too short for it, the last one gets the missing room until the pointer has left or the next change needs less.
- **What the mouse has to do (FF-40)**: only a real movement counts. Browsers also report one when the layout changes under a pointer that rests.
- **The heights (FF-43)**: the behavior layer writes the height a facet has and the one it gets, and a transition of the stylesheet does the rest. Without a transition the change is immediate.
- **No limit (FF-50)** is written `'unlimited'`. A number that is not whole is rounded down, and whatever is not a number from 1 counts as 1.
- **The order without a list (FF-12)**: the language is the `LOCALE_ID` of the application.
- **Announcements (FF-93)**: half a second after the last change of the choices. Other items do not cause one, and while the items are still missing it waits for them.
- **Change detection**: the movements of the mouse and scrolling are listened to outside the Angular zone. They cause a pass only when a facet has to change its height or an option has to go.

### 10.2 Not decided yet

Nothing at the moment. Questions that come up during the implementation are added here.
