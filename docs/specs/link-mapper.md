# Link mapper (two lists whose items are linked with lines) behavior specification

> Status: Implemented, pre-1.0 (see `projects/components/link-mapper`) | Requirement ID prefix: `LM`

## 1. Purpose and scope

Two lists stand side by side with a space between them. The user links an item of one list with an item of the other, and a line across the space shows the link. Typical uses are telling which column of an imported file fills which field, which old category becomes which new one, and matching exercises.

The component covers the linking itself: making, changing and removing links, showing which items have none, and marking what differs from an earlier set of links. It neither owns nor changes the data it is given. Every change is handed to the application, which decides when to save it and what to tell the user.

It fits two flat lists of up to a few hundred items each. It does not fit diagrams whose nodes can be placed freely, more than two lists, or nested lists.

## 2. Terms

| Term | Definition |
|---|---|
| Source list, target list | The two lists. The source list comes first in the reading direction |
| Item | One entry of a list |
| Link | A pair of one source item and one target item |
| Line | The drawing of a link |
| Gutter | The space between the two lists, where the lines are drawn |
| Anchor | The mark on the gutter side of an item. The lines of the item end there |
| Partner | An item at the other end of a link |
| Press | A click, a tap, or `Enter` or `Space` on the focused element |
| Drag | Moving the pointer away from an item while the button or the finger is held down |
| Shown | Part of its list under the current filter, also while it is scrolled out of view |
| In view | Inside the visible part of its list |
| Limit | How many links one item can have |
| Original links | The links the current links are compared with, usually the ones that are saved |
| Remove control | A button that removes links. A selected line has one, and so has an item, as long as there is a link the user can remove |

## 3. Requirements

### 3.1 Items and links

- **LM-01** The application provides two lists of items, the source list and the target list. An item has at least an identifier and a label. It may have a second line of text and a disabled flag. The application defines the other fields through a generic type, which can differ between the two lists.
- **LM-02** Identifiers must be unique within one list. The same identifier may appear in both lists. An item is always referred to by its list and its identifier, never by its label or its position.
- **LM-03** The links are provided as a list. A link names one source item and one target item by their identifiers. The application may add fields of its own to a link.
- **LM-04** Empty entries must be ignored and must not cause errors. Of two items with the same identifier in one list, and of two links with the same two ends, the first one counts.
- **LM-05** A link that names an item that is not in its list is not drawn, and it is not an error. It stays in the links the component reports, so nothing is lost without an action of the user. The item that does exist is shown as if it did not have that link. When a new link would exceed the limit of that item (LM-20), such a link gives way first.
- **LM-06** The component does not change its input data. In the links it reports, every link that the user did not touch is the same object as before and keeps its place. A new link comes last. Entries that LM-04 ignores are left out.
- **LM-07** The items are shown in the order of their lists. When the lists or the links change, the items that still exist keep their state, and the lines are drawn again without any other trigger.

### 3.2 Who holds the links

- **LM-10** The links can be controlled (the application provides them and receives the requested changes) or uncontrolled (the component manages them and still reports every change).
- **LM-11** Uncontrolled: the links start as the original links (3.10), or without any when there are none. They start again when the application provides original links with other pairs.
- **LM-12** Controlled: the component shows the provided links and nothing else. A change the user makes takes effect only when the application passes it back.
- **LM-13** Every change the user makes is reported once. The application learns the complete new list of links, and which links the change added and removed, so that it can say, for example, that an older link was replaced. An action that changes no link reports nothing.

### 3.3 Which links are possible

- **LM-20** A limit says how many links one item can have, separately for the items of each list: a whole number from 1, or no limit. With the defaults, several source items can share one target item. With both limits at 1, the items are paired one to one. (Settings: `linksPerSource`, default 1; `linksPerTarget`, default no limit)
- **LM-21** When an item with a limit of 1 gets a new link, the new link replaces every link the item had, in the same change. When both items have a limit of 1, both lose their old links.
- **LM-22** An item with a higher limit takes no further link once the limit is reached, until one of its links is removed. Which of them should go is not for the component to guess.
- **LM-23** The application can decide which pairs can be linked. Its function receives the source item, the target item and the current links, and answers yes or no. (Setting: `canLink`, default every pair)
- **LM-24** A disabled item is shown with its links, but the user can neither select it nor make or remove a link of it. Its lines can be selected; they have no remove control. A change that would remove one of its links as a side effect (LM-21) is not possible either.
- **LM-25** The limits, `canLink` and the disabled flag restrict what the user can do. Links the application provides are shown as they are, also when they break one of these rules.
- **LM-26** While an item is selected or a line is dragged, the items of the other list that cannot be linked with that item are marked. Its partners are not among them: they are linked already.

### 3.4 Linking by pressing

- **LM-30** Pressing an item selects it. Pressing it again clears the selection. Pressing another item of the same list selects that item instead.
- **LM-31** While an item is selected, pressing an item of the other list links the two and clears the selection. Either list can come first.
- **LM-32** Pressing the two ends of an existing link changes no link. It selects that link (3.6), so that it can be removed without aiming at its line.
- **LM-33** Pressing an item that cannot be linked with the selected one changes nothing. The selection stays.
- **LM-34** A control inside an item (a button, a hyperlink, a form field, an editable element) keeps its own behavior: using it neither selects nor links the item, and no drag starts on it.

### 3.5 Linking by dragging

- **LM-40** Dragging from an item to an item of the other list links the two. A drag can start in either list and anywhere on an item. A movement of less than 5 px is still a press. Only one line is dragged at a time.
- **LM-41** During a drag a temporary line runs from the anchor of the item to the pointer, over the lists as well. When a release would link the item under the pointer, that item is marked and the line ends at its anchor instead.
- **LM-42** A drag ends without a change when the pointer is released anywhere else, when `Escape` is pressed, when the browser takes the pointer away, and when the item the drag started from is no longer shown.
- **LM-43** A drag clears the selection when it starts, and it never ends in a press.
- **LM-44** While the pointer is held over the other list near its top or bottom edge, that list scrolls as long as it can. The marked item follows the scrolling, also when the pointer rests.
- **LM-45** Mouse, touch and pen are supported. With a finger, a movement along a list scrolls that list, and a movement towards the other list draws a line. While a line is drawn the finger does not scroll, whatever direction it goes on in. Two fingers zoom the page.
- **LM-46** Moving the pointer during a drag does not make the application check for changes. The temporary line and the marks still follow at once.

### 3.6 Selection

- **LM-50** At most one thing is selected: one item or one link. Selecting something else replaces the selection. `Escape`, and a press on an empty place in the gutter, clear it.
- **LM-51** While an item is selected, its partners and the lines to them are marked. While a link is selected, its line and both of its items are marked. Marked lines are drawn above the others.
- **LM-52** When an item is selected and none of its partners is in view, the other list scrolls to the first partner that is shown. The scrolling may be animated, respecting the user's reduced motion preference.
- **LM-53** Pressing a line selects its link. Pressing it again clears the selection. A press within 12 px of a line is enough; when several lines are that close, the closest one is taken. The line a press would select is marked while the pointer is near it.
- **LM-54** Every change of the selection is reported, so that the application can show the item or the link elsewhere too.
- **LM-55** The selection is cleared when its item or its link is no longer shown.

### 3.7 Removing links

- **LM-60** The user removes a selected link with the remove control on its line, or with `Delete` or `Backspace`. The keys work right after the link was selected, whichever way it was selected.
- **LM-61** The remove control of a line stands at the middle of the line. When the middle is outside the visible part of the gutter, it stands at the closest point of the line inside it. It is hidden while no part of the line is inside.
- **LM-62** Every item with a link that the user can remove has a remove control of its own. It removes all of these links in one change and says how many there are.
- **LM-63** The remove control of an item is visible while the pointer hovers over the item, while the item is selected, and while the keyboard focus is in its row. While it is not visible it cannot be pressed.
- **LM-64** `Delete` and `Backspace` on an item do what its remove control does, unless a link is selected (LM-60).

### 3.8 Lines

- **LM-70** A line runs from the anchor of its source item to the anchor of its target item, where the anchors are really drawn. Items may have any height, and different ones. The line is a curve that leaves both anchors straight towards the other list.
- **LM-71** The lines follow when a list scrolls, when an item or the component changes its size, and when the lists, the links or the filter change.
- **LM-72** A line is drawn when both of its items are shown. An item that is scrolled out of view still has its line: the line runs towards the item and is cut off at the upper or lower edge of the gutter.
- **LM-73** A line that does not cross the visible part of the gutter is left out of the document.
- **LM-74** Scrolling a list does not make the application check for changes. The lines still follow at once.
- **LM-75** Outside a browser nothing is measured and no line is drawn. The lists and the state of every item are rendered.

### 3.9 Lists and filter

- **LM-80** The two lists stand side by side with the gutter between them. Given a height, the component keeps to it and each list scrolls on its own. Without one, the lists are as tall as their items.
- **LM-81** Each list has a heading with its name and the number of its items that have no link. The number counts every item of the list, whatever the filter.
- **LM-82** The lists show every item, or only the items without a link. The filter can be controlled or uncontrolled, like the links. (Setting: `filter`, default every item)
- **LM-83** While the lists show the items without a link, they also show every item whose links differ from the original ones, so that a change can be checked and undone before it is saved. Without original links, an item whose links the user changed stays until the filter is set again.
- **LM-84** The component offers a control for the filter. Choosing the value that is active already sets the filter again (LM-83). (Setting: `filterControl`, default yes)
- **LM-85** A list that shows no item says why: it has no items, or every item has a link.

### 3.10 Original links

- **LM-90** The application can provide original links. A line whose link is not among them is marked as changed, and so is an item whose partners are not the ones it had. Without original links nothing is marked. (Setting: `original`, default none)
- **LM-91** The comparison looks at the pairs only. Once the original pairs are back, whatever the way and the order, nothing is marked.
- **LM-92** The application can read the difference at any time: the links that were added and the links that were removed, compared with the original ones. Without original links there is no difference.

### 3.11 Read-only

- **LM-100** Read-only means that the user can neither make nor remove links, and that no control for it is shown. Selecting, the filter and scrolling keep working. Because nothing can be linked, a press on an item of the other list selects that item. (Setting: `readonly`, default no)
- **LM-101** A drag that is running when the component becomes read-only ends without a change.

### 3.12 Keyboard

- **LM-110** Each list is one stop in the Tab order. Inside a list, Up and Down move between the items, and `Home` and `End` go to the first and the last one, also from the remove control of an item. Typing characters goes to the next item whose label starts with them.
- **LM-111** Everything a pointer can do has a way with the keyboard. `Enter` and `Space` press the focused item, which covers selecting, linking and selecting an existing link (LM-30 to LM-33). Links are removed as in LM-60 and LM-64. The remove controls and the filter control can be focused.
- **LM-112** An item that takes the keyboard focus is brought completely into view. This moves its list only: the page and other scrolling ancestors must not move. The same holds for LM-52.
- **LM-113** A key the component has acted on goes no further. `Escape` with nothing to cancel or to clear is left to what holds the component, and so is every key pressed in a form field inside an item.
- **LM-114** The focus is not lost. When a focused remove control goes away, the focus moves to its item, or to the source item of the link when the control belonged to a line. The same happens when that line is scrolled out of view. When the focused item is no longer shown, the focus moves to the closest item that is, or to the component when the list shows none.

### 3.13 Texts and templates

- **LM-120** Every text the component shows or announces itself comes from one replaceable text setting. (Setting: `labels`)
- **LM-121** An item shows its label and its second line. A text that does not fit is cut off. The full text and the labels of the partners are offered as a tooltip.
- **LM-122** A template can replace the content of the items. It receives the item, the list it belongs to, its partners, and whether it is changed. The anchor, the number of links and the remove control stay.
- **LM-123** An item with more than one link shows their number.
- **LM-124** A template can replace the text of a list that shows no item. It receives the list and the reason (LM-85).
- **LM-125** A hint line says what the user can do next. It follows the state: nothing selected, an item selected, a link selected (and whether the user can remove it), read-only. (Setting: `hint`, default yes)

### 3.14 Direction

- **LM-130** The component follows the text direction it is in. In a right-to-left context the source list is on the right, the lines run the other way, and the left and right arrow keys swap their meaning.

## 4. Settings

"Global" means `provideMkiLinkMapperConfig()`, which works at every injector level (application, route, component). "Instance" means an input of `<mki-link-mapper>`. An instance value wins over the config.

| Setting | Level | Default | Description |
|---|---|---|---|
| `sources`, `targets` | Instance | None | The items of the two lists |
| `links` | Instance | Not set (uncontrolled) | The links, when the application controls them |
| `original` | Instance | None | The links to compare with |
| `linksPerSource` | Global / instance | 1 | How many links a source item can have: a whole number from 1, or `'unlimited'` |
| `linksPerTarget` | Global / instance | `'unlimited'` | How many links a target item can have |
| `canLink` | Global / instance | Every pair | The function that decides which pairs can be linked |
| `filter` | Instance | Not set (uncontrolled, starts with every item) | Which items the lists show, when the application controls it: every item, or only those without a link |
| `filterControl` | Global / instance | Yes | Whether the component shows its control for the filter |
| `hint` | Global / instance | Yes | Whether the hint line is shown |
| `readonly` | Instance | No | Turns off making and removing links |
| `sourcesLabel`, `targetsLabel` | Instance | From `labels` | The names of the two lists, shown in their headings |
| `label` | Instance | None | Accessible name of the component |
| `labels` | Global | Built-in English texts | Every displayed or announced text |

The shortest use needs the two lists and a two-way binding of `links`.

A change of the links is reported as an event that carries the new list. Bound together with `links`, it gives a two-way binding, and the filter works the same way. What a change added and removed (LM-13) and the selection (LM-54) are reported as events of their own.

## 5. Style contract

The headings, the lists and the gutter are direct children of the body. The items are direct children of their list.

Classes (parts):

- `mki-link-mapper` (the component), `mki-link-mapper-body` (holds the two lists and the gutter)
- Bar: `mki-link-mapper-bar`, `mki-link-mapper-hint`, `mki-link-mapper-filter`, `mki-link-mapper-filter-option`. Without the hint and the filter control there is no bar
- A list: `mki-link-mapper-heading`, `mki-link-mapper-title`, `mki-link-mapper-count`, `mki-link-mapper-list` (the element that scrolls), `mki-link-mapper-empty`
- An item: `mki-link-mapper-item`; inside it: `mki-link-mapper-content` (the default texts or the template), `mki-link-mapper-label`, `mki-link-mapper-detail` (the second line), `mki-link-mapper-link-count`, `mki-link-mapper-item-remove`, `mki-link-mapper-anchor`
- Gutter: `mki-link-mapper-gutter`, `mki-link-mapper-lines`, `mki-link-mapper-line`, `mki-link-mapper-line-remove`
- `mki-link-mapper-live` (the visually hidden region that announces changes)

Classes (modifiers), set by the application on `<mki-link-mapper>`:

- `mki-link-mapper-sm` (density)

State attributes (boolean states are expressed by presence):

- The component: `data-filter` (`all` / `unlinked`), `data-readonly`, `data-linking` (an item is selected or a line is dragged, so the other list waits for a partner), `data-dragging`
- A heading, a list and an item: `data-side` (`source` / `target`)
- An item: `data-linked`, `data-changed`, `data-selected`, `data-partner` (linked with the selected item, or an end of the selected link), `data-unavailable` (LM-26), `data-drop` (a release would link it), `data-disabled`
- A line: `data-changed`, `data-selected`, `data-partner` (a line of the selected item), `data-near` (a press would select it), `data-temporary` (the line of a drag)
- A button of the filter: `aria-pressed`

CSS variables:

- `--mki-link-mapper-gutter` (width of the gutter), `--mki-link-mapper-item-height` (the least height of an item), `--mki-link-mapper-padding`, `--mki-link-mapper-gap` (between the parts of an item)
- `--mki-link-mapper-fg`, `--mki-link-mapper-muted`, `--mki-link-mapper-accent`, `--mki-link-mapper-hover-bg`, `--mki-link-mapper-selected-bg`, `--mki-link-mapper-border`
- `--mki-link-mapper-anchor-size`, `--mki-link-mapper-linked`, `--mki-link-mapper-unlinked`, `--mki-link-mapper-changed` (the colors of the three states)
- `--mki-link-mapper-line`, `--mki-link-mapper-line-size` (color and thickness of a line)
- `--mki-link-mapper-remove-bg`, `--mki-link-mapper-remove-fg` (the remove control on a line)
- `--mki-link-mapper-duration` (length of the animations)

No variable is written by the behavior layer.

Rules every stylesheet for this component must keep, the built-in one and a replacement alike:

- The remove control of an item that is out of sight is out of reach too: `visibility: hidden`, not only transparent (LM-63). It is visible while the focus is in its row, because the keyboard cannot reach it otherwise.
- Linked, not linked and changed differ in more than color (section 6).
- An item, a remove control and a button of the filter are at least 24 by 24 CSS pixels.
- A stylesheet may leave out the anchor. The lines then end at the middle of the gutter side of the item.

The behavior layer writes inline only what must work without the stylesheet:

- On the body: three columns, the source list, the gutter and the target list. The lists share the room equally, and the gutter takes `--mki-link-mapper-gutter`, or 6rem when it is not set.
- On the lists: scrolling along the block axis.
- On the items: the touch gestures that are left to the browser, which are the one along the list (LM-45) and zooming with two fingers. Nothing is written where no line can start: on disabled items and while read-only.
- On the lines: their place over the gutter. A line runs across the edge of a list up to the anchor, and is cut off at the upper and lower edge of the gutter. The temporary line is not cut off; while the anchor at one of its ends is out of view, that end stops at the edge.
- On the remove control of a line: its position.

The lines have a plain look of their own through SVG presentation attributes. Every rule of a stylesheet wins over these.

## 6. Accessibility

- The component is a group with the accessible name given by `label`.
- Each list follows the WAI-ARIA grid pattern in its form for layouts: a grid named by its heading, one row per item. A row has the item and, when there is one, its remove control. This form is made for lists whose entries have controls of their own, and it keeps every list to one stop in the Tab order.
- An item states whether it is selected and whether it is disabled. Its description says which items it is linked with, or that it has no link, and whether that is a change. While another item is selected, it also says when the two cannot be linked (LM-26). Up and Down also reach disabled items, so that they can be read.
- The lines are hidden from assistive technologies: the descriptions of the items say the same.
- The order of the Tab stops is: the filter control, the source list, the target list, the remove control of the selected line. The two lists follow each other directly, because linking goes from one to the other. A control inside a template is an ordinary stop of its own, so a template for a long list is better without one.
- Dragging is never the only way: two presses do the same (3.4).
- Announced through a polite live region: an item was selected and what to do next, a link was made (with the link it replaced), links were removed (how many), a link was selected, and two items cannot be linked. A change is announced once it is shown.
- The state of an item is never shown by color alone. Linked, not linked and changed differ in the shape of the anchor as well.
- The focus is always visible.

| Key | Where | Action |
|---|---|---|
| Up / Down | Item and its remove control | Previous / next item of the list |
| `Home` / `End` | Item and its remove control | First / last item of the list |
| Characters | Item | Next item whose label starts with them |
| `Enter` / `Space` | Item | Presses the item: selects it, links it, or selects an existing link |
| Left / Right | Item and its remove control | Moves between the two; the keys swap in a right-to-left context |
| `Enter` / `Space` | A remove control | Removes the link or links |
| `Delete` / `Backspace` | Anywhere in the component | Removes the selected link; without one, the links of the focused item |
| `Escape` | Anywhere in the component | Ends a drag, or else clears the selection, or else is left to what holds the component |

## 7. Known pitfalls

- **Line ends worked out from the position in the list**: a position times a fixed row height is wrong as soon as one item wraps, has other content or another font. Use the measured place of every anchor.
- **Measuring on every scroll step**: reading the place of every anchor again makes the browser lay out the page over and over. The places inside a list change only with its items and their sizes. Scrolling shifts all of them by the same amount.
- **Screen distances in a scaled ancestor**: inside a scaled container, screen distances differ from the coordinates of the drawing. Measure the anchors in the coordinates of the drawing and convert the position of the pointer into them.
- **Taking a press from pointer events only**: assistive technologies activate an element with a click that has no pointer events before it, and the item does not react. Take the press from the click, and drop the click that follows a drag.
- **Blocking every touch gesture on the items**: a line can then be drawn with a finger, but the list can no longer be scrolled with one. Leave the gesture along the list to the browser and take the one across. When the browser takes a gesture over it cancels the pointer: that is the end of a drag, not a release.
- **Relying on `touch-action` alone**: iOS Safari starts to scroll once the finger has moved about 10 pixels along the list, however far it has gone across, and even when a line is already being drawn. It cancels the pointer then, and every line at a slant is lost. Prevent the default of `touchmove` as well, but only while a line is drawn. The listener must not be passive, and it must be there before the finger goes down: WebKit ignores one that is added during the gesture. With more than one finger down leave the event alone, or the page can no longer be zoomed.
- **The target of a pointer event during a drag**: with touch, every event of a gesture goes to the element it started on, and the temporary line lies under the pointer. Look up the item at the position of the pointer, and let the temporary line ignore the pointer.
- **A list that scrolls under a resting pointer**: no pointer event arrives, and the marked item is out of date. Look it up again after every step of the scrolling.
- **A transparent control that can still be pressed**: nothing hovers on a touch screen, so a tap on a part of an item that looks empty removes its link. Hide the control for presses too.
- **Keys of a control inside an item**: `Enter` and `Space` on the control also reach the item, and one key press removes a link and selects the item at the same time. The item acts on a key only while it has the focus itself.
- **`Escape` inside a window**: a window that closes on `Escape` would close although the user only wanted to clear a selection. Keep the key while there is something to end or to clear, and only then.
- **`Backspace` in a form field**: a template may contain a field. The key edits its text there and must not remove a link.
- **Change detection for every pointer move and scroll step**: handled inside the Angular zone, each of them checks the whole application. Listen outside the zone and write the lines directly.
- **Replacing a link without a word**: a line disappears somewhere else in the list, perhaps out of view. The report says what was removed (LM-13), and the change is announced.
- **Announcing what has not happened**: with controlled links the application can refuse a change. Announce a link when it is shown, not when it is requested.
- **New links that vanish**: while only the items without a link are shown, an item would leave at the moment it is linked, before the user has seen the line. That is why changed items stay (LM-83).
- **Dropping links to items the lists do not have**: a list may be incomplete. When the component reports only what it can draw, saving the report deletes the rest (LM-05).
- **One set of identifiers for both lists**: two lists often share identifiers, for example when both count from 1. A key made of the identifier alone mixes up two items.
- **A thin line as the only way to remove a link**: it is hard to hit with a finger and out of reach for the keyboard. That is why the two ends (LM-32) and the items (LM-62) offer it too.
- **Wide invisible strokes around the lines**: where lines run close together the strokes overlap, and the line drawn last wins instead of the closest one. Compare the distances.
- **Bringing an item into view with the scrolling of the document**: that also moves the page and every scrolling ancestor. Move the list alone.
- **Left as the start**: in a right-to-left context the source anchors are on the right. Take both ends of a line from the measured anchors.
- **Selecting text while drawing a line**: the browser starts to select text, or to drag an image of a template, on the same press. Prevent both for the length of a drag.
- **Every line in the document**: with several hundred links most lines are out of view and still cost time on every scroll step. Draw the ones that cross the visible part of the gutter.

## 8. Acceptance scenarios

1. Two lists and a two-way binding of `links`, no other setting: press a source item, then a target item. A line connects them, the new list of links is reported, and nothing is selected any more.
2. The same in the other order, target item first: the same link.
3. Drag from a source item to a target item, and from a target item to a source item: over the item the line ends at its anchor, and both make a link. Release next to the lists, or press `Escape` during the drag: no link changes and nothing is selected.
4. Default limits: link three source items with the same target item. Three lines end at it, and it shows the number 3. Link one of the three with another target item: its old line is gone, the other two stay, and the report has one added and one removed link.
5. Both limits at 1, with the links A-X and B-Y: link A with Y. Only A-Y is left, and the report has one added and two removed links.
6. A limit of 2 for target items, one of them with two links: select a third source item. The full target item is marked, and pressing it changes nothing.
7. `canLink` refuses a pair: the target item is marked while the source item is selected, and neither a press nor a drag links the two. The same pair provided by the application is drawn.
8. A disabled item with a link: its line is drawn, the item cannot be selected, and the link cannot be removed or replaced from either end. Press the line: it is selected and has no remove control. Select the item at the other end: the line and the disabled item are marked.
9. Press both ends of an existing link: no link changes, and its line is selected. `Delete` removes it.
10. Press a line: the line and its two items are marked. Use the remove control on the line: the link is gone. With two lines 8 px apart, the one closer to the pointer is taken.
11. Scroll until the middle of the selected line leaves the visible part of the gutter while a part of the line is still in it: the remove control stands on that part.
12. Select a target item whose three partners are all out of view: the source list scrolls to the first of them, and the page does not move.
13. Items of different heights, one of them with a text over three lines: every line ends at its anchor. Add text to one item: the lines of the items below it move along.
14. Two lists with 500 items each and 500 links: scroll one list. The lines follow, only the lines that cross the visible part of the gutter are in the document, and the application does not check for changes.
15. Show only the items without a link, then link two of them: both stay, with their line. Set the filter again: without original links they are gone. With original links they stay until the application provides the saved links as the new original ones.
16. With original links, link a source item with another target item: its line, that item, its old partner and its new partner are marked as changed, and the difference has one added and one removed link. Link it back: nothing is marked, and there is no difference.
17. Read-only: pressing an item marks its partners. No press, drag or key changes a link, and no remove control is shown.
18. Controlled links, and the application does not pass a change back: the lines stay as they were, and no change is announced.
19. A link names an item that is not in its list: nothing fails and no line is drawn. Link two other items: the reported list still contains that link.
20. Keyboard only: go to the source list with `Tab`, to an item with Down, press `Enter`, go to the target list with `Tab`, to an item, press `Enter`: the two are linked. Remove the link with `Delete`.
21. The component inside a window that closes on `Escape`, with an item selected: the first `Escape` clears the selection and the window stays, the second one closes the window.
22. A touch screen: a finger that moves along the source list scrolls it. A finger that moves towards the target list draws a line, also at a slant, and no list scrolls with it. Two fingers on the items zoom the page. A tap selects.
23. Drag a line to the bottom edge of a long target list and hold the pointer still: the list scrolls on, and the marked item changes while the pointer rests.
24. An assistive technology activates an item with a click alone: the item is selected.
25. Uncontrolled, with original links that arrive later: the links start as these. Change one, then provide original links with other pairs: the links start again from the new ones.
26. Right-to-left context: the source list is on the right, the lines end at the anchors, and the left arrow key goes from an item to its remove control.
27. Six source items, two of them without a link: the heading of the source list says that 2 of 6 have no link, with either value of the filter.
28. Go to the remove control of an item with the arrow key and press `Enter`: the link is gone, and the focus is on the item.
29. A template for the items that contains a button: pressing the button runs its own action, and the item is neither selected nor linked.
30. Reduced motion is requested: the list goes to a partner without animation.
31. Without the stylesheet: the lists stand side by side, and pressing, dragging, the lines, the keyboard, removing and the filter work.
32. Rendered outside a browser: both lists are in the markup with the state of every item. There are no lines, and nothing is measured.

## 9. Out of scope and follow-ups

Out of scope: loading and saving the links; asking before a change is made or dropped; messages after a change; a history to undo single steps; finding links automatically, for example by equal names. The application does all of these with the links it provides and the changes it receives.

Possible later options: a search field; a filter for each list on its own; virtual scrolling for long lists; nested lists; showing links that were removed; refusing a new link at a limit of 1 instead of replacing the old one; dragging the end of an existing line to another item; other shapes, colors for each link, and texts on lines; a selection set by the application; placing partners next to each other; scrolling the page during a drag.

## 10. Open questions

### 10.1 Decided (settled during implementation, may still change)

Decided before the implementation:

- **Name**: `link-mapper`. The entry point is `@mki-ng/components/link-mapper`, the element is `<mki-link-mapper>`, and classes and CSS variables start with `mki-link-mapper`.
- **Requirement prefix**: `LM`.
- **What the component does and what the application does**: the component covers making and removing links, the selection, the filter, the read-only mode, marking differences and customizable item content. The application prepares the two lists, saves the links, handles errors and permissions, asks for confirmation and shows messages. The component only reports.
- **Limits (LM-20)**: set separately for each list. The default is one link per source item and no limit per target item.
- **Names of the two sides**: `source` and `target`, in the settings, the attributes and the events. Left and right would be wrong in a right-to-left context.
- **What the lists show at the start (LM-82)**: every item, so that the links the application provides are visible at once. An application whose lists are mostly linked already can start with the items without a link.
- **A limit above 1 that is reached (LM-22)**: no further link until one is removed. The oldest link does not give way, because the user has not said that it should.
- **Pressing both ends of an existing link (LM-32)**: it selects the link. Removing it takes a second step, so no link goes by accident.
- **Selecting while read-only (LM-100)**: it works, because it shows what is linked with what.
- **Drawing a line with a finger (LM-45)**: a movement along the list scrolls, a movement across draws a line.
- **Where the line of a drag ends (LM-41)**: at the anchor of the item a release would link, otherwise at the pointer. A line that always ran to the pointer would cross the text of that item, which then looks struck through.
- **`canLink` and disabled items (LM-23, LM-24)**: part of the first version. Without them the component would link any two items.
- **The hint line and the filter control (LM-84, LM-125)**: the component draws them, and each can be turned off.
- **Long lists**: no virtual scrolling in the first version. All items are in the document, the lines only as far as they are in view (LM-73).
- **Package name**: `@mki-ng/components`. The npm organization exists; nothing is published yet.

Decisions made during implementation:

- **Public names**: the component `MkiLinkMapper` (`mki-link-mapper`, exported in templates as `mkiLinkMapper`), the templates `mkiLinkMapperItem` and `mkiLinkMapperEmpty`, and `provideMkiLinkMapperConfig()`. The events are `linksChange`, `edit`, `filterChange` and `selectionChange`. The difference (LM-92) is a signal of the component, `difference`.
- **Controlled or not (LM-10, LM-82)**: `links` or `filter` left out or `undefined` means the component manages it. `null` for `links` means an empty list the application controls. When the application stops providing one of them, the component goes on with the value it had.
- **No limit (LM-20)** is written `'unlimited'`. A number that is not whole is rounded down, and whatever is not a number from 1 counts as 1.
- **Order of the events (LM-13, LM-54)**: `linksChange`, then `edit`, then `selectionChange`. Values that the component hands out are frozen; the items and links of the application are not.
- **Compared by reference (LM-07)**: a new list is a new array. An item is the same item while its identifier stays, and a link while its two ends stay.
- **Distances and times**: 5 px until a press becomes a drag (LM-40), 12 px around a line (LM-53), 48 px at the edges of a list for scrolling during a drag, at up to 900 px per second (LM-44), and 0.7 seconds between two typed characters that belong together (LM-110). They are fixed values inside the component.
- **When a finger or a pen draws (LM-45)**: when it moves more across than along the list, or once it has left the list at the side. A mouse draws in every direction. While a line is drawn the component prevents the default of `touchmove`, so that the browser does not start to scroll. For this both lists have a `touchmove` listener that is not passive.
- **Measuring (LM-70, LM-71)**: the places of the anchors are read once and kept until the items or a size change. Scrolling moves the drawing and reads the scroll positions only.
- **Change detection (LM-46, LM-74)**: scrolling, hovering and the moves of a drag are listened to outside the Angular zone and write to the document directly. The start and the end of a drag, and every change of the links or the selection, are handled inside it.
- **Announcements (LM-10, LM-12)**: a change of links the component keeps itself is always announced. With controlled links a change the application does not pass back is never announced, and the next change replaces an announcement that is still waiting. Other data drops it, also when it comes together with the change: items with other identifiers or labels, or links whose pairs are neither the ones from before the change nor the ones it asked for. A link that is missing in newly loaded links was not removed by the user. The order, the other fields, and new arrays with the same content make no difference.
- **What took the focus keeps it (LM-114)**: the component gives the focus a new place only when nothing else in the document has it. In a shadow root this includes the elements outside of that root, for example a dialog.
- **Direction (LM-130)**: the direction is the one the browser resolved for the component. A `dir` attribute that changes is noticed at the next change detection pass that reaches the component. A direction set by CSS alone is not supported, because the built-in stylesheet reads the attribute.
- **Changed links in the built-in stylesheet**: a dashed line and an anchor standing on its corner, next to a color of their own.

### 10.2 Not decided yet

- Drawing a line with a finger (LM-45) has to be checked on a real touch device. So far it works in Safari in the iOS 26 simulator: lines across and at a slant link, the lists scroll, and two fingers zoom. Browsers on Android have not been tried. Should it turn out to be unreliable, a line can start only at the anchor, or only after a long press.
