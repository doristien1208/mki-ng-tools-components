# Overflow tab (tab strip that adapts to its width) behavior specification

> Status: Implemented, pre-1.0 (see `projects/components/overflow-tab`) | Requirement ID prefix: `OT`

## 1. Purpose and scope

A horizontal strip of tabs that switches between the views of one area. It is made for places whose width changes: a side panel that can be resized, a split view, a phone screen.

When the tabs do not fit, the strip adapts instead of cutting tabs off. How it adapts is a strategy. Three are built in:

- **Compact** (the default): the tabs give up their labels in steps and keep their icons. No tab is hidden.
- **Slide**: the tabs keep their size and the strip slides sideways. It is built for touch first: the strip follows the finger. The usual choice for phone screens.
- **Menu**: the tabs that do not fit move into a menu. The selected tab always stays in the strip.

Whatever the strategy, a strip whose tabs still do not fit slides, so every tab can always be reached.

The component draws the strip only. It neither owns nor renders the views the tabs switch between, and it does not change the data it is given.

It fits a small or medium number of views of one area. It does not fit navigation between pages (those are links), vertical tab lists, or document tabs that can be closed and reordered.

## 2. Terms

| Term | Definition |
|---|---|
| Tab | One entry of the strip. It stands for one view |
| Strip | The row of tabs together with the controls the component adds around it |
| Label, icon, badge | The parts of a tab: its text, its symbol, and a small marker such as a count |
| Selected tab | The tab whose view is shown |
| Available width | The inline size the strip has for its tabs |
| Full form | A tab that shows all of its parts |
| Compact form | A tab that shows its icon and its badge, not its label |
| Layout plan | For every tab, how it is shown: in the strip in its full form, in the strip in its compact form, or in the menu |
| Strategy | The function that makes the layout plan from the measured sizes |
| Sliding | Moving the row of tabs along the strip while the row is wider than the strip |
| Edge | The start or the end of the strip, in the reading direction |
| Edge button | A button at an edge that slides the strip towards that edge |
| More control | The button that opens the menu of the tabs that are not in the strip |

## 3. Requirements

### 3.1 Tabs

- **OT-01** The application provides the tabs as a list. A tab has at least an identifier and a label. It may have an icon, a badge, a disabled flag and an accessible name of its own.
- **OT-02** Identifiers must be unique within one strip. Selection, tracking and events always use identifiers, never labels or positions.
- **OT-03** Empty entries in the list must be ignored and must not cause errors. Of two tabs with the same identifier the first one counts.
- **OT-04** The component does not change its input data.
- **OT-05** The tabs are shown in the order of the list, in the strip and in the menu.
- **OT-06** When the list changes (a tab added, removed or moved; a label, an icon or a badge changed), the tabs that still exist keep their state, and the layout is worked out again without any other trigger.

### 3.2 Selection

- **OT-10** A strip has at most one selected tab.
- **OT-11** The selection can be controlled (the application provides the identifier and receives the requested changes) or uncontrolled (the component manages it and still reports every change).
- **OT-12** Uncontrolled: at the start the first tab that is not disabled is selected. When the selected tab is removed or becomes disabled, the next tab that can be selected takes over, or the previous one when there is none after it. Each of these selections is reported, the first one included.
- **OT-13** Controlled: the strip shows the provided tab as selected and nothing else. A request of the user is reported and takes effect only when the application passes it back. An identifier that matches no tab, or the identifier of a disabled tab, means that no tab is selected.
- **OT-14** Selecting the tab that is already selected reports nothing.
- **OT-15** A disabled tab cannot be selected by the user: not with a pointer, not with the keyboard, not from the menu.
- **OT-16** With the keyboard, moving to a tab selects it at once, or only moves the focus and leaves the selection to a confirm key. (Setting: `activation`, default at once)

### 3.3 Layout

- **OT-20** The component measures the available width and the sizes of the tabs as they are really drawn. It must not assume a font, a spacing or a fixed breakpoint.
- **OT-21** The layout plan is worked out again whenever one of its inputs changes: the available width, the list of tabs, the size of a tab (a label, an icon or a badge changed, a font finished loading), the selected tab, the strategy, the text direction.
- **OT-22** A strategy makes the layout plan. (Setting: `overflow`, default the compact strategy)
- **OT-23** Measuring must not be visible: the strip never shows a state that only exists to be measured.
- **OT-24** A plan must not switch back and forth while the available width stays near the point where it changes. A plan that shows more is taken only when it fits with room to spare.
- **OT-25** Under every plan each tab that is not disabled can be reached and selected, with a pointer and with the keyboard: in the strip, by sliding, or in the menu.
- **OT-26** When the tabs in the strip are wider than the available width under the plan in use, the strip slides (3.5), whatever the strategy.
- **OT-27** A label that the plan hides stays in the document and is only clipped from view, so the change can be animated and the tab keeps its accessible name.
- **OT-28** The first plan is applied without animation. Later changes of plan may be animated, respecting the user's reduced motion preference.
- **OT-29** Outside a browser nothing is measured: every tab is rendered in the strip in its full form, and selection keeps working.

### 3.4 Compact strategy

- **OT-30** A tab with an icon has a compact form. A tab without an icon has none: it always shows its label.
- **OT-31** The plan is the first of these steps that fits: (1) every tab in its full form; (2) the selected tab in its full form and all the other tabs in their compact form; (3) every tab in its compact form. When none fits, step 3 is used and the strip slides.
- **OT-32** A badge is shown in every step.
- **OT-33** A tab in its compact form offers its label as a tooltip.

### 3.5 Sliding

- **OT-40** The slide strategy keeps every tab in the strip in its full form, at every width.
- **OT-41** While the row of tabs is wider than the strip, the row slides along the strip: under a finger, following it and running on with the momentum the platform gives; with a trackpad or a horizontal wheel; and with a vertical wheel while the pointer is over the strip.
- **OT-42** A wheel movement that cannot slide the strip any further in its direction is left to the page.
- **OT-43** Sliding never changes the selection. A touch that slides the strip does not select the tab under the finger.
- **OT-44** When the selection changes, by the user or by the application, the selected tab is brought completely into view. The same happens when a change of layout leaves the selected tab cut off.
- **OT-45** A tab that takes the keyboard focus is brought completely into view.
- **OT-46** Bringing a tab into view moves the strip only. The page and other scrolling ancestors must not move.
- **OT-47** Sliding that the component starts (an edge button, bringing a tab into view) may be animated, respecting the user's reduced motion preference.

### 3.6 Edges

- **OT-50** Each edge reports whether tabs lie beyond it, so the stylesheet can show a hint there. The report follows sliding, resizing and changes of the tabs.
- **OT-51** An edge with tabs beyond it can show an edge button. One press slides the strip by about one strip width towards that edge, never past the last tab.
- **OT-52** By default the edge buttons appear only on devices with a pointer that can hover. On a touch-only device the strip is slid with the finger and shows the hints alone. (Setting: `edgeButtons`: automatic, always or never; default automatic)
- **OT-53** A tab that is brought into view (OT-44, OT-45) must not end under an edge button.

### 3.7 Menu strategy

- **OT-60** Tabs stay in the strip in their full form, in the order of the list, as long as they fit. The others go to the menu.
- **OT-61** The selected tab is always in the strip. The remaining room goes to the other tabs in the order of the list.
- **OT-62** The more control is shown only while at least one tab is in the menu, and its width counts when the plan is made.
- **OT-63** The more control shows the number of tabs in the menu.
- **OT-64** The menu lists the tabs that are not in the strip, in the order of the list, each with its icon, its label and its badge. A disabled tab is listed and cannot be chosen.
- **OT-65** Choosing a tab in the menu selects it, closes the menu and moves the focus to that tab, which is now in the strip.
- **OT-66** The menu has an explicit open state. It closes on a choice, on `Escape`, on `Tab`, on a press outside, and when the layout plan changes. Closing without a choice returns the focus to the more control.
- **OT-67** When the selected tab and the more control alone do not fit, both stay and the strip slides (OT-26).

### 3.8 Custom strategies

- **OT-70** A strategy is a function. It receives the available width, the spacing between tabs, the width of the more control and, for every tab, its identifier, whether it is selected, whether it is disabled, the width of its full form and the width of its compact form (none when the tab has no compact form). It returns the form of every tab: full, compact or in the menu.
- **OT-71** The three built-in strategies are created by functions, and a function of the application is accepted in their place.
- **OT-72** The result of a strategy is corrected, not trusted: a tab it leaves out is shown in its full form; the selected tab is never put in the menu; a tab without a compact form that is asked to be compact is shown in its full form; identifiers that match no tab are ignored.
- **OT-73** A strategy cannot change what it receives. It must give the same result for the same input, and it may be called more than once for one layout.

### 3.9 The view of a tab

- **OT-80** The component does not render the views. The application shows the view of the selected tab.
- **OT-81** The application can tie the element that holds the view to the strip. That element then has the tab panel role and is named by the selected tab, and the selected tab refers to it.

### 3.10 Texts and templates

- **OT-90** Every text the component shows or announces itself (the names of the more control, of the menu and of the edge buttons) comes from one replaceable text setting. (Setting: `labels`)
- **OT-91** The icon of a tab is a text (an emoji, an icon font ligature) or a template set on that tab, or it comes from one icon template for the whole strip, which receives the tab. With an icon template for the whole strip, every tab counts as having an icon.

### 3.11 Direction

- **OT-100** The strip follows the text direction it is in. In a right-to-left context the first tab is on the right, the edges swap sides, and the left and right arrow keys swap their meaning.

## 4. Settings

"Global" means `provideMkiOverflowTabConfig()`, which works at every injector level (application, route, component). "Instance" means an input of `<mki-overflow-tab>`. An instance value wins over the config.

| Setting | Level | Default | Description |
|---|---|---|---|
| `tabs` | Instance | None | The list of tabs |
| `selected` | Instance | Not set (uncontrolled) | The identifier of the selected tab, when the application controls it |
| `overflow` | Global / instance | The compact strategy | The strategy that makes the layout plan |
| `edgeButtons` | Global / instance | Automatic | When the edge buttons appear: automatic (devices with a pointer that can hover), always or never |
| `activation` | Global / instance | At once | Whether moving to a tab with the keyboard selects it at once, or a confirm key is needed |
| `label` | Instance | None | Accessible name of the strip |
| `labels` | Global | Built-in English texts | Every displayed or announced text |

The strip reports a change of selection, or a request for one, as an event that carries the identifier. Bound together with `selected`, it gives a two-way binding.

## 5. Style contract

The tabs are direct children of the list. The list is the box that slides.

Classes (parts):

- `mki-overflow-tab` (the component), `mki-overflow-tab-list` (the element with the `tablist` role that holds the tabs)
- A tab: `mki-overflow-tab-item`; inside it: `mki-overflow-tab-icon`, `mki-overflow-tab-label` (the part that is clipped in the compact form), `mki-overflow-tab-badge`
- Around the list: `mki-overflow-tab-edge` (an edge button), `mki-overflow-tab-more` (the more control), `mki-overflow-tab-more-count`
- Menu (drawn in an overlay outside the component): `mki-overflow-tab-menu-pane`, `mki-overflow-tab-menu`, `mki-overflow-tab-menu-item`
- `mki-overflow-tab-panel` (written on the element the application ties to the strip, OT-81)

Classes (modifiers), set by the application on `<mki-overflow-tab>`:

- `mki-overflow-tab-sm` (density)

State attributes (boolean states are expressed by presence):

- The component: `data-ready` (the first plan has been applied; animations are allowed from now on), `data-sliding` (the row of tabs is wider than the strip), `data-overflow-start` and `data-overflow-end` (tabs lie beyond that edge)
- A tab: `data-selected`, `data-disabled`, `data-compact` (shown in its compact form)
- An edge button: `data-edge` (`start` / `end`)
- The more control: `data-open` (the menu is open)
- A menu entry: `aria-disabled`

CSS variables:

- `--mki-overflow-tab-height`, `--mki-overflow-tab-gap` (between tabs), `--mki-overflow-tab-padding` (inside a tab), `--mki-overflow-tab-part-gap` (between the parts of a tab)
- `--mki-overflow-tab-fg`, `--mki-overflow-tab-muted`, `--mki-overflow-tab-accent`, `--mki-overflow-tab-hover-bg`
- `--mki-overflow-tab-mark-size` (thickness of the mark of the selected tab)
- `--mki-overflow-tab-badge-bg`, `--mki-overflow-tab-badge-fg`
- `--mki-overflow-tab-edge-size` (width of the hint at an edge), `--mki-overflow-tab-duration` (length of the animations)
- `--mki-overflow-tab-menu-bg`, `--mki-overflow-tab-menu-min-width`

No variable is written by the behavior layer.

Rules every stylesheet for this component must keep, the built-in one and a replacement alike, because the layout plan is made from measured sizes:

- The width of the list does not depend on its tabs: the list takes the room that is left over, never the width of its content.
- Between the full form and the compact form of a tab, only the label part changes size. The space between the icon and the label belongs to the label part, so a compact tab is exactly its full form without the label part.
- The label part ends with its text: nothing follows the text inside it. Its natural width is measured from its start edge to the end of the text.
- Nothing is animated before `data-ready` is present.
- The label part hides its text by clipping, not by removing it (OT-27).
- A tab in its compact form stays at least 24 by 24 CSS pixels (section 6).

The behavior layer writes inline only what must work without the stylesheet:

- On the list: the tabs form one row that does not wrap, and the list scrolls along the inline axis. Sliding depends on both.
- On a tab that is in the menu, and on the more control while no tab is in the menu: out of sight and out of the layout. Both stay in the document, because their sizes are measured there (OT-23).
- On an edge button at an edge without tabs beyond it: out of sight. It keeps its place, so the room it covers can be measured (OT-53).

Everything else, hiding the scrollbar included, is the stylesheet's.

The stylesheet draws the mark of the selected tab on the tab itself. It may add snapping, so that sliding ends on the boundary of a tab when it stops near one.

## 6. Accessibility

- Follows the WAI-ARIA tabs pattern: the list has the `tablist` role and the accessible name given by `label`; every tab has the `tab` role with its selection state; a disabled tab is marked as disabled.
- The accessible name of a tab is its label followed by its badge, unless the tab has an accessible name of its own. It is the same in the full form and in the compact form.
- Only one tab is in the Tab order: the selected one, or the first tab that can be selected when none is. The arrow keys move between the tabs and wrap around at the ends; `Home` and `End` go to the first and the last tab. Disabled tabs are skipped.
- With `activation` set to at once, moving selects. Otherwise `Enter` or `Space` selects the focused tab.
- A tab that takes the focus is brought into view (OT-45). Focus is always visible.
- An element that the application ties to the strip (OT-81) has the `tabpanel` role. The selected tab names it and refers to it.
- The more control is a button outside the list, with its own place in the Tab order. Its accessible name says how many tabs it holds; it states that it opens a menu and whether the menu is open. In the menu, Up and Down move and wrap around, `Home` and `End` go to the ends, `Enter` or `Space` chooses, `Escape` closes.
- The edge buttons have accessible names and are not in the Tab order: the keyboard reaches every tab without them.
- Sliding with a finger is never the only way to reach a tab: pressing a tab that is partly in view brings it into view, and the keyboard and the edge buttons reach the rest.
- A tab in its compact form stays at least 24 by 24 CSS pixels. The built-in stylesheet guarantees it; a replacement must keep it.
- A change of layout plan is not announced: the tabs, their names and their order are the same before and after it.

## 7. Known pitfalls

- **Hiding a tab or a label by taking it out of the layout**: nothing can be animated, and a label that is removed takes the accessible name of the tab with it. Clip the label instead and keep it in the document.
- **Showing everything in order to measure it**: putting every tab back for one moment and hiding some again produces a visible flash, most of all when only a badge changed. Measure in a way that does not change what is shown.
- **Measuring while an animation runs**: the size of a tab is in between two forms for the length of the animation, and the observer that reports sizes fires on every frame of it. A plan made from in-between sizes changes again on the next frame. Use sizes that do not depend on the progress of an animation: the width of a tab without its label part, and the natural width of the label part.
- **Fixed breakpoints**: widths that were right for one font, one language and one badge are wrong for the next. The points at which the plan changes come from measured sizes only.
- **No room to spare**: a plan that is taken as soon as it fits exactly flips on every pixel while the user drags a splitter across that point.
- **Changing the layout inside the size observer**: a change that produces a new size notification in the same frame is reported by the browser as a loop. One pass must reach a stable plan.
- **Letting the selected tab go into the menu**: the user no longer sees which view is shown. The selected tab keeps its place in the strip.
- **A menu for one tab**: with few tabs, a menu costs one more press and saves almost no room. That is why the default strategy makes tabs smaller and hides none.
- **A tab without an icon**: it has nothing left to show without its label. It must keep its label, and the strip slides instead.
- **Bringing a tab into view with the scrolling of the document**: the general way to scroll an element into view also moves the page and every scrolling ancestor, which is a jump the user did not ask for, for example when the application changes the selection while the strip is off screen. Move the strip alone.
- **Scroll positions in right-to-left contexts**: the position counts from the start edge and is zero or negative there. Code that assumes positive values slides the wrong way and reports the wrong edge.
- **Moving the strip by a distance**: when the movement is not animated, as with reduced motion, Safari on iPadOS 26 goes twice as far with `scrollBy()`. Work out the position and pass that. Safari also keeps whole pixels only and drops the rest, so a position that brings the end of a tab into view has to be rounded up.
- **Taking over the wheel**: a strip that turns every vertical wheel movement into sliding traps the page under the pointer. Once the strip cannot slide further, the movement belongs to the page.
- **Buttons as the only way to slide on a touch screen**: users expect to move the strip with a finger. Buttons are for pointers that hover.
- **Dragging as the only way to slide**: users who cannot drag are locked out. Every tab must be reachable with single presses and with the keyboard.
- **Animating the first layout**: a strip that is created narrow would start by visibly closing its labels. The first plan is applied before animations are switched on.
- **An overlay outside the component**: the menu is not a descendant of the strip, so it misses a theme that an ancestor of the strip sets. The menu must take over the theme of the strip.

## 8. Acceptance scenarios

1. Two tabs with icons in a strip that is wide enough: both show their labels.
2. The strip gets narrower than the two full forms: the tab that is not selected goes to its compact form, the selected tab keeps its label, and nothing overflows.
3. The strip gets narrower again: both tabs are compact. Narrower still: the strip slides, and both tabs can still be reached and selected.
4. In step 2 of the compact strategy, select the compact tab: it takes its full form, the tab selected before becomes compact, and nothing overflows.
5. The available width moves one pixel back and forth across a point where the plan changes: the plan changes once at most.
6. The strip gets wide again: the labels come back, and only once there is room to spare.
7. The badge of a tab changes from one digit to four: the plan is worked out again without any other change, and no state that exists only for measuring is drawn.
8. A tab without an icon, compact strategy, narrow strip: that tab keeps its label and the strip slides.
9. A strip that is created narrow: its first drawing already shows the right plan, without animation.
10. Slide strategy with ten tabs in a narrow strip: every tab keeps its full form. Sliding with a finger selects nothing. At the start only the end edge reports more tabs, in the middle both edges do, at the end only the start edge does.
11. Select a tab that is partly cut off at an edge: it is brought completely into view, and the page does not move.
12. The application selects a tab that is out of view while the strip itself is scrolled off screen: the strip slides to that tab and the page does not move.
13. A device with a pointer that can hover: edge buttons appear at the edges that have more tabs, and a press slides by about one strip width. A touch-only device with the default setting: no edge buttons.
14. A vertical wheel movement over a strip that can slide: the strip slides. The same movement once the strip is at its end: the page scrolls.
15. Menu strategy with six tabs and room for three and the more control: the menu lists the other three and the more control shows 3. Choose one of them: it is selected, shown in the strip and focused, and another tab has moved to the menu.
16. Menu strategy, the last tab is selected, the strip gets narrower: the selected tab stays in the strip.
17. Keyboard only: move with the arrow keys, `Home` and `End`; select; open the menu, choose a tab, and close the menu with `Escape` with the focus back on the more control.
18. `activation` set to a confirm key: the arrow keys move the focus without selecting; `Enter` selects.
19. Controlled selection, and the application does not pass a request back: the strip keeps showing the tab the application provides.
20. Right-to-left context: the first tab is on the right, the left arrow key moves to the next tab, and the edge reports are on the swapped sides.
21. Reduced motion is requested: plans change and the strip slides without animation.
22. A custom strategy puts the selected tab in the menu and leaves one tab out: the selected tab stays in the strip and the tab that was left out is shown in its full form.
23. Without the stylesheet: selection, the keyboard, sliding and the menu work.
24. Rendered outside a browser: every tab is in the markup in its full form, and nothing is measured.

## 9. Out of scope and follow-ups

Out of scope: rendering, loading or caching the views; tabs that are links to pages; vertical tab lists; tabs that can be closed, added or reordered by the user.

Possible later options: dragging the strip with a mouse; sliding the view itself to go to the next tab; a mark that travels from the old selected tab to the new one; more than one row of tabs; tabs that share the width equally; several views that stay in the document, with one shown.

## 10. Open questions

### 10.1 Decided (settled during implementation, may still change)

Decided before the implementation:

- **Name**: `overflow-tab`. The entry point is `@mki-ng/components/overflow-tab`, the element is `<mki-overflow-tab>`, and classes and CSS variables start with `mki-overflow-tab`.
- **Requirement prefix**: `OT`, because `T` belongs to Tree.
- **Three built-in strategies, compact by default**: compact, slide and menu. Compact is the default because a strip often holds only a few tabs, and a menu for one or two of them costs more than it saves.
- **Steps of the compact strategy (OT-31)**: first the tabs that are not selected give up their labels, then every tab does. Tighter spacing is not a step: the sizes are measured as drawn, so a stylesheet can tighten its spacing with the width without the plan knowing about it.
- **When even the last step does not fit**: the strip slides (OT-26). This holds for every strategy, so no plan can make a tab unreachable.
- **Sliding is made for touch first (3.5, 3.6)**: on a phone the strip moves with the finger and shows hints at its edges. Edge buttons are for pointers that hover (OT-52). This concerns the slide strategy and the sliding every strategy falls back to; the menu strategy behaves the same on every device.
- **Not in the first version**: sliding the view itself to change the tab, and dragging the strip with a mouse (section 9). A wheel, a trackpad, the edge buttons and the keyboard cover a mouse user.
- **Tabs come as a list (OT-01)**, not as elements written in the template: the component has to draw each tab itself in order to clip its label, to draw it again in the menu and to measure its parts.
- **The view (OT-81)**: one element whose content the application swaps. Several views that all stay in the document, with only one shown, are not covered (section 9).
- **Hidden labels stay in the document (OT-27)**, for the animation and for the accessible name.
- **Points of change come from measured sizes, with room to spare (OT-20, OT-24)**. The room to spare is 8 px, a fixed value inside the component.
- **Tooltip of a compact tab (OT-33)**: the tooltip of the browser. A touch-only device has none; there, selecting the tab shows its label in step 2 of the compact strategy.
- **The menu strategy** keeps the selected tab in the strip, shows a count on the more control and measures without changing what is shown (OT-23, OT-61, OT-63).
- **Animations respect the reduced motion preference (OT-28, OT-47)**.
- **Package name**: `@mki-ng/components`. The npm organization exists; nothing is published yet.

Decisions made during implementation:

- **Public names**: the component `MkiOverflowTab` (`mki-overflow-tab`, exported in templates as `mkiOverflowTab`), the directive for the view `MkiOverflowTabPanel` (`[mkiOverflowTabPanel]`), the icon template `mkiOverflowTabIcon`, the strategies `compactOverflow()`, `slideOverflow()` and `menuOverflow()`, the settings `provideMkiOverflowTabConfig()`. The inputs are `tabs`, `selected`, `overflow`, `edgeButtons`, `activation` and `label`; the event is `selectedChange`, so `[(selected)]` is a two-way binding.
- **Controlled or not (OT-11)**: `selected` left out or `undefined` means the strip manages the selection. Any other value means the application controls it, and `null` means that no tab is selected.
- **The first selection is reported (OT-12)**: an application that does not control the selection learns which view to show from the event alone. Selections the strip makes by itself are reported right after the change detection pass that caused them, so a handler can change the state of the application. A report that is out of date by then is not sent: the application has taken the selection over, or the selection has moved on.
- **`overflow` takes a strategy function only (OT-22, OT-71)**, not the name of a built-in one: one way to set it, and the same type in the input and in the config.
- **`tabs` is compared by reference (OT-06)**: a new list is a new array. A tab is the same tab while its identifier stays.
- **Values of a tab (OT-01)**: a badge of `0` is shown, an empty one is not. An entry without an identifier is skipped like an empty one. A repeated identifier is reported in development mode.
- **Measuring (OT-20, OT-23)**: every tab stays in the list, and a tab in the menu is taken out of sight and out of the layout, not out of the document. Two widths are read for a tab from one drawing: the tab without its label part, and the natural width of the label part. Neither depends on the progress of an animation, so nothing has to be shown, hidden or stopped in order to measure. The more control that is out of sight is also hidden from assistive technology and out of the Tab order by its own attributes, whatever a stylesheet does.
- **Labels that are still closing (OT-24, OT-26)**: for the length of the animation the tabs can be wider than the strip although the plan fits. That is not sliding: the edge reports and the position of the strip leave it alone, and look again when the animation ends.
- **When a new size is answered (OT-21)**: a new width of the strip and a change of the inputs are answered before the browser paints. A tab that changed size by itself (a font that finished loading, a style of the application) is answered in the next frame, because answering inside the size observer is what browsers report as a loop.
- **Change detection**: the listeners for sliding, the wheel, sizes and the pointer capability are added outside the Angular zone. Sliding and a new width that leaves the plan as it is start no change detection of the application; a new plan redraws the strip itself.
- **Bringing a tab into view (OT-44 to OT-46, OT-53)**: the strip sets its own position and nothing else. Focus that a pointer press gives moves nothing, so a tab does not slide away under the pointer; the selection that follows the press brings the tab into view. The room an edge button covers is measured, its margin included.
- **Edge buttons (OT-51, OT-52)**: "a pointer that can hover" is the media feature `any-hover`, and the strip follows it when it changes. One press slides by 85% of the part of the strip that no edge button covers.
- **Wheel (OT-41, OT-42)**: a movement counts as vertical when it is more vertical than horizontal. A wheel movement with `Ctrl` held is left alone: it zooms the page.
- **Direction (OT-100, OT-21)**: the direction is the one the browser resolved for the list. A `dir` attribute that changes is noticed at the next change detection pass that reaches the strip. A direction set by CSS alone is not supported, because the built-in stylesheet reads the attribute. The text of a badge and of the more control is isolated from the direction around it, so digits with a sign keep their order (`+3`, `99+`).
- **Icons (OT-91)**: a template set on a tab wins over the template of the strip, which wins over a text. With a template for the strip, the `icon` text of a tab is data for that template.
- **Texts (OT-90)**: `more` (the name of the more control), `moreCount` (what it shows, `+3` by default), `menu`, `edgeStart`, `edgeEnd`.
- **The menu (OT-64 to OT-66)**: drawn in a CDK overlay with a backdrop that cannot be seen, so a press outside closes it and reaches nothing else. It takes over the theme of the strip: the `data-mki-theme` of the nearest ancestor of the strip is repeated on the menu, unless that ancestor holds the menu too (the root element, for example). The menu inherits from such an ancestor already, and the attribute on the menu would hide the variables an application sets there. `Escape` and `Tab` are taken from the overlay, so they close the menu wherever the focus is, and the key does not go on to the document. When no entry can be chosen, the menu itself takes the focus: left on the more control, the focus would send the keys to what holds the strip as well, and a window that closes on `Escape` would close together with the menu. When the application controls the selection, the focus moves to the chosen tab once the application has passed the choice back.
- **Snapping**: the built-in stylesheet has none.
- **Without the stylesheet**: selection, the keyboard, sliding, the edge reports and the menu keep working (tests run with the stylesheet disabled). The compact form needs rules that clip the label part; without them a compact plan changes nothing that is drawn and the strip slides.
- **No experimental Angular API**: `effect()` and `afterNextRender()` are developer preview in Angular 19, so the inputs are taken in by `ngAfterContentChecked` and the strip is measured in `ngAfterViewChecked`. The directive for the view ties its element to the strip in `ngOnChanges`, so only when it is given a strip.
- **Public scope**: 20 exported symbols, with the two snapshots next to `public-api.ts`. The layout core (reading the tabs, correcting the answer of a strategy, the room to spare) and the config token are internal.

### 10.2 Not decided yet

- Whether `overflow` should also accept the names of the built-in strategies.
- Whether the built-in stylesheet should snap the strip to the boundary of a tab.
- Server-side rendering is not verified (the code does not access global objects directly, and the path outside a browser of OT-29 is tested by simulating the server platform, but SSR has never been run).
- Sliding with a finger is the scrolling of the browser and is tested with simulated input only, not on a touch device.
