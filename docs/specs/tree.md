# Tree (folder tree) behavior specification

> Status: Implemented, pre-1.0 (see `projects/components/tree`) | Requirement ID prefix: `T`

## 1. Purpose and scope

Shows a nested folder structure. Every folder can contain subfolders and items.

One shared core with two presentations:

- **Browser**: an expanded folder shows an item area (the application decides how items look, for example as cards) and its subfolders. Suited to the main content area.
- **Navigator**: a compact indented list in which folders and items each take one row. Suited to a sidebar.

The component neither owns nor changes the data. Every change is handed to the application as an event.

## 2. Terms

| Term | Definition |
|---|---|
| Node | One unit of the tree: a folder or an item |
| Folder | A node that can contain subfolders and items |
| Item | A leaf node; the application defines its content type |
| Level | Depth of a node; the root is 0 |
| Visible list | The sequence of nodes actually drawn from top to bottom, given the current expansion state |
| Action | An operation on a folder, defined by the application |
| Intent event | A request the component emits to say the user wants to do something; the application carries it out |

## 3. Requirements

### 3.1 Data model

- **T-01** A folder has at least an identifier and a name. It may have subfolders, items, a paging state, and a flag that it has children not loaded yet.
- **T-02** An item has at least an identifier and a name. The application defines the other fields through a generic type.
- **T-03** Identifiers must be unique within the whole tree. Locating, tracking and paths always use identifiers, never names.
- **T-04** Nested input is accepted, and so is flat input expressed as "identifier + parent identifier".
- **T-05** Invalid nodes (empty values) in the input must be ignored and must not cause errors.
- **T-06** Empty folders are shown as usual.
- **T-07** The component does not change its input data.
- **T-08** An operation called on the tree (expanding, collapsing, starting or submitting a creation or a renaming, checking a name) works on the data and the settings the tree has been given at that moment, also when the tree has not rendered them yet.

### 3.2 Core

- **T-10** The core handles the node index, the expanded set, the selected set and the computation of the visible list. It has nothing to do with rendering.
- **T-11** The visible list is one sequence. Every entry carries its level, whether it can expand, whether it is expanded, its position among its siblings and the number of siblings.
- **T-12** The view renders the visible list, not recursive components. It must work with virtual scrolling.
- **T-13** Depth has no limit, and no protection such as "expand more levels" is needed.

### 3.3 Expanding and collapsing

- **T-20** Every folder expands and collapses on its own.
- **T-21** The expansion state can be controlled (provided by the application, which receives the changes) or uncontrolled (managed by the component).
- **T-22** The initial state can be set: all expanded, all collapsed, expanded to a given level, or a given list of identifiers. (Setting: `initialExpansion`, default all expanded)
- **T-23** Operations are provided to expand all, collapse all, and expand to a given node (with its ancestors).
- **T-24** When a folder is collapsed and expanded again, the expansion state of its descendants is kept.
- **T-25** After the data is updated, nodes that still exist keep their expansion state.
- **T-26** Expanding and collapsing may be animated, respecting the user's reduced motion preference.

### 3.4 Lazy loading of children

- **T-30** A folder can be marked as "has children that are not loaded yet". The first expansion emits a load request.
- **T-31** While loading, a loading state is shown; on failure an error state is shown with a way to retry.
- **T-32** A folder must not emit a second request while its load is in progress.

### 3.5 Selection

- **T-40** Selection modes: none, single, multiple. (Setting: `selectionMode`, default none)
- **T-41** The selection state can be controlled.
- **T-42** Which nodes can be selected can be set (for example items only).
- **T-43** Activating a node (click or keyboard confirmation) emits an event with the node and the identifier path of its ancestors.

### 3.6 Header and actions

- **T-50** Every folder has a header row: expand control, icon, name, action area. A template can replace the whole row.
- **T-51** The application provides the list of actions. Every action has a key, a display text, an icon (optional) and an appearance variant (optional).
- **T-52** Every action can declare when it applies, deciding from the node and the level whether it is shown or disabled. The component must not contain any rule for a specific action key.
- **T-53** Activating an action emits an event with the action key and the target node. The action menu then closes and focus returns to the element that opened it.
- **T-54** A node without available actions shows no action entry point.
- **T-55** Actions can be turned off as a whole, which makes the component read-only.

### 3.7 Creating and renaming

- **T-60** The core contains no dialog. Creating and renaming are expressed as intent events: "request to create a subfolder in this folder", "request to rename this folder".
- **T-61** A default dialog is offered as an option, imported separately from the core. It adds no size when it is not imported.
- **T-62** The default dialog is confirmed and cancelled with the keyboard; clicking the backdrop cancels.
- **T-63** Name validation is expressed as replaceable validators. Built-in validators: not blank, no characters forbidden by file systems, maximum length. When validation fails, the reason is shown and confirmation is disabled.
- **T-64** Leading and trailing spaces are removed from the name before it is submitted.
- **T-65** When no name is entered while creating, a default name is used. (Setting: `defaultFolderName`)
- **T-66** Creating and renaming must both check for duplicate names among siblings. The comparison can be set. (Setting: `nameComparison`, default case-insensitive)
- **T-67** How duplicates are handled is a strategy: add a sequence number automatically, or treat it as a validation error. (Setting: `duplicateStrategy`; by default creating adds a sequence number and renaming treats it as an error)
- **T-68** When renaming leaves the name unchanged, no event is emitted.
- **T-69** Inline renaming (editing right where the name is) is available as an option.

### 3.8 Item area (browser)

- **T-70** A template of the application decides how items look. The template receives the item, its folder and the identifier path of its ancestors.
- **T-71** How the item area is arranged (wrapping, grid, list) is decided by modifier classes and CSS variables.
- **T-72** Within one folder, whether the item area or the subfolders come first can be set. (Setting: `itemsPlacement`, default items first)
- **T-73** A folder without items can show an empty-state template.
- **T-74** Clicking an item in an item area activates it. A control inside the item (a button, a link, a form field, an editable element) keeps its own behavior and does not activate the item. The exception is a button or a link that is the only element of the item: it is the item itself, so activating it activates the item. The default item is such a button.

### 3.9 Paged loading

- **T-80** Every folder can be paged on its own. The application holds the paging state (whether there is more, whether it is loading) and passes it in.
- **T-81** When the end of the item area enters the visible range (including a configurable distance in advance) and there is more data, a request to load more is emitted. (Setting: `loadMoreMargin`)
- **T-82** T-81 must still trigger when the content is too short to produce a scrollbar.
- **T-83** A folder must not emit a second request before the application reports that loading has ended.
- **T-84** While loading, a loading state is shown. When there is no more data and more than one page was loaded, an end notice is shown. With a single page it is not shown.
- **T-85** Loading can be switched to manual (showing a "load more" control) instead of triggering automatically.

### 3.10 Sticky headers (browser)

- **T-90** The headers of the first few levels can stay fixed at the top while scrolling, stacking downwards level by level. (Setting: `stickyDepth`, default 0, which means off)
- **T-91** The stacking offset is computed from the real height of the headers above. It must be recomputed when a header height changes (line wrapping, container size changes).
- **T-92** Headers of shallower levels cover headers of deeper levels.
- **T-93** Headers beyond the configured number of levels scroll with the content.

### 3.11 Sorting

- **T-100** The component does not sort the data itself.
- **T-101** Sort options can be provided, which shows a sort control. Choosing one emits an event; the application controls the current value.
- **T-102** The sort control includes a reset option. When nothing is chosen, a default text is shown.
- **T-103** Whether the sort control is shown depends only on whether sort options are provided, not on the action feature.
- **T-104** The levels at which the sort control appears can be set. (Setting: `sortScope`, default the root only)

### 3.12 Navigator presentation

- **T-110** One row per node, indented by level. Folders and items have their own default icons, which can be replaced.
- **T-111** Within one folder, subfolders come before items.
- **T-112** Names do not wrap. What happens when a name is wider than the row (truncation or horizontal scrolling) can be set.
- **T-113** Indentation guide lines are available as an option.

## 4. Settings

"Global" means `provideMkiTreeConfig()`, which works at every injector level (application, route, component). "Instance" means an input of `<mki-tree>`. An instance value wins over the config.

| Setting | Level | Default | Description |
|---|---|---|---|
| `presentation` | Instance | `nav` | Navigator or browser |
| `initialExpansion` | Global / instance | All expanded | Initial expansion state |
| `expandedIds` | Instance | Not set (uncontrolled) | The expanded folders, when the application controls them |
| `selectionMode` | Instance | None | Selection mode |
| `selectedIds` | Instance | Not set (uncontrolled) | The selected nodes, when the application controls them |
| `selectable` | Instance | All nodes | Which nodes can be selected |
| `actions` | Instance | None | Action list with the conditions of each action |
| `readonly` | Instance | No | Turns off every action |
| `inlineRename` | Instance | No | Renames in place instead of asking for a dialog |
| `itemsPlacement` | Global / instance | Items first | Order of the item area and the subfolders |
| `stickyDepth` | Global / instance | 0 | Number of sticky header levels |
| `loadMoreMargin` | Global / instance | 200 px | Distance at which loading is triggered in advance |
| `loadMoreMode` | Global / instance | Automatic | Automatic or manual loading |
| `sortOptions` / `sortValue` / `sortScope` | Instance | None / none / root only | Sort options, the current value, and the levels where the control appears |
| `nameValidators` | Global / instance | The three built-in ones | Name validators |
| `nameComparison` | Global / instance | Case-insensitive | How duplicate names are compared |
| `duplicateStrategy` | Global / instance | See T-67 | How duplicates are handled |
| `defaultFolderName` | Global | `New folder` | Name used when none is entered |
| `overflow` | Instance | Truncate | What happens to long names in the navigator |
| `virtualScroll` / `virtualRowHeight` | Instance | No / 32 px | Whether virtual scrolling is on (navigator only), and the height of a row while it is |
| `label` | Instance | None | Accessible name of the tree |
| `labels` | Global | Built-in English texts | Every displayed text |

## 5. Style contract

Every row is a direct child of the list; nothing is nested. The level of a row is the CSS variable `--mki-tree-level`, which the stylesheet turns into indentation.

Classes (parts):

- `mki-tree` (the component), `mki-tree-list` (the element with the `tree` role that holds the rows)
- Rows: `mki-tree-node` (a folder, an item or a status row), `mki-tree-header` (also on a folder row), `mki-tree-area` (the item area of a folder in the browser)
- Inside a row: `mki-tree-toggle`, `mki-tree-icon`, `mki-tree-label`, `mki-tree-sort`, `mki-tree-actions`, `mki-tree-actions-button`, `mki-tree-rename`, `mki-tree-rename-error`
- Inside an item area: `mki-tree-items`, `mki-tree-item`, `mki-tree-item-button` (the default look of an item), `mki-tree-empty`
- Loading and paging: `mki-tree-loading`, `mki-tree-error`, `mki-tree-retry`, `mki-tree-more`, `mki-tree-more-button`, `mki-tree-end`, `mki-tree-sentinel` (the invisible marker whose visibility triggers loading)
- Action menu (drawn in an overlay outside the tree): `mki-tree-menu-pane`, `mki-tree-menu`, `mki-tree-menu-item`
- Default dialogs (drawn in an overlay outside the tree): `mki-tree-dialog-pane`, `mki-tree-dialog-backdrop`, `mki-tree-dialog`, `mki-tree-dialog-form`, `mki-tree-dialog-title`, `mki-tree-dialog-field`, `mki-tree-dialog-label`, `mki-tree-dialog-input`, `mki-tree-dialog-message`, `mki-tree-dialog-actions`, `mki-tree-dialog-button`
- `mki-tree-live` (the visually hidden region that announces state changes)

`mki-tree-children`, listed in the draft, does not exist: a wrapper around the children of a folder would mean nested rendering (T-12).

Classes (modifiers), set by the application on `<mki-tree>` except for the first group:

- `mki-tree-browser`, `mki-tree-nav` (presentation; written by the component)
- `mki-tree-compact` (density), `mki-tree-lines` (indentation guide lines)
- `mki-tree-items-wrap`, `mki-tree-items-grid`, `mki-tree-items-list` (arrangement of the item area; wrapping is the default, so its class is optional)

State attributes (boolean states are expressed by presence):

- The component: `data-overflow` (`truncate` / `scroll`, navigator), `data-readonly`, `data-virtual`
- Row: `data-kind` (`folder` / `item` / `status`), `data-level`, `data-expanded`, `data-selected`, `data-loading`, `data-error`, `data-entering` (revealed by the last expansion, until its animation ends), `data-editing` (being renamed in place)
- Header: `data-sticky` (within the sticky depth), `data-stuck` (currently held at the top)
- Item in an item area: `data-selected`
- Menu entry: `data-key`, `data-variant`, `aria-disabled`
- Dialog: `data-mode` (`create` / `rename`); its message: `data-kind` (`hint` / `error`); its buttons: `data-action` (`confirm` / `cancel`)

CSS variables:

- `--mki-tree-indent`, `--mki-tree-row-height`, `--mki-tree-gap`, `--mki-tree-padding`
- `--mki-tree-fg`, `--mki-tree-muted`, `--mki-tree-accent`, `--mki-tree-hover-bg`, `--mki-tree-selected-bg`
- `--mki-tree-header-bg`, `--mki-tree-line-color`, `--mki-tree-sticky-z`
- `--mki-tree-items-max-height`, `--mki-tree-item-min-width`
- `--mki-tree-menu-bg`, `--mki-tree-menu-min-width`, `--mki-tree-dialog-width`
- `--mki-tree-level` (written by the behavior layer, used to compute the indentation)
- `--mki-tree-row-height` is also written by the behavior layer while virtual scrolling is on, from `virtualRowHeight`

## 6. Accessibility

- Follows the WAI-ARIA tree pattern: tree and node roles, level, position among siblings and number of siblings, expansion state, selection state.
- Only one node of the whole tree is in the Tab order; the others are reached with the arrow keys.
- Keyboard: Up and Down move; Right expands or enters the first child; Left collapses or goes back to the parent; Home / End; typing characters jumps to a matching node; the confirm key activates a node.
- The action menu can be opened with the keyboard; after it closes, focus returns to the original node.
- State changes such as loading, load failure and no more data must be announced to assistive technologies.
- Inside the item area of the browser, the focus order follows the content of the application's template; the component provides keyboard ways into and out of the item area.

## 7. Known pitfalls

- **Building paths from names**: paths break with nodes of the same name or after renaming. Always use identifiers.
- **Recursive rendering**: one component instance per node is expensive for deep or large data, and events have to be forwarded level by level. A flattened visible list solves performance, event forwarding and the depth limit at once.
- **Expansion state kept in node components**: the state is lost when a node is recreated (data update, recycling by virtual scrolling). The expansion state must live in the core.
- **Detecting the end with scroll events**: never fires when the content is too short to scroll, and repeated events easily cause duplicate requests. Use visibility detection instead, and let the component prevent duplicates itself.
- **Measuring sticky header heights only once**: after a header wraps or the container size changes, the offsets are wrong and headers overlap or leave gaps. Heights must be observed continuously.
- **Sticky positioning and scroll containers**: when an ancestor creates its own scrolling or clipping area, sticky positioning becomes relative to that ancestor and stops working. The documentation must describe this layout restriction.
- **Built-in action rules**: hard-coding "hide this action at that level" in the component makes it unusable elsewhere. Let every action declare its own conditions instead.
- **Dialogs built into the component**: their appearance and texts cannot be replaced, and every user is forced to load them. Use intent events plus optional add-ons instead.
- **Closing menus on blur**: relying on blur to close a menu behaves inconsistently with keyboard and touch. A menu needs an explicit open state.
- **Renaming without the duplicate check**: checking only when creating lets siblings end up with the same name. Check in both cases.
- **Unrelated features tied together**: whether a control is shown must not depend on an unrelated setting.

## 8. Acceptance scenarios

1. Sticky depth set to 3, scroll data with more than three levels: the headers of the first three levels stay fixed in order without overlapping; the fourth level scrolls with the content.
2. Collapse a folder and expand it again: the expansion state of its descendants is the same as before collapsing.
3. After a data update (one item added): existing nodes keep their expansion and selection state.
4. Create a folder without entering a name while a sibling already has the default name: the duplicate strategy produces a name with a sequence number.
5. Enter a name with a forbidden character: the reason is shown and confirmation cannot be submitted.
6. Rename to the original name: no event is emitted. Rename to the name of an existing sibling: handled by the duplicate strategy.
7. The end of the item area enters the visible range and there is more data: exactly one load request is emitted until the application reports the end.
8. The first page is too short to produce a scrollbar and there is more data: a load request is still emitted.
9. Only one page of data: no end notice is shown.
10. An action declares that it does not apply to the root level: the root level does not show it, other levels do.
11. Ten thousand nodes with virtual scrolling on: scrolling is smooth and the number of nodes on screen matches the visible range.
12. Keyboard only: move, expand, collapse, select, open the action menu and run an action.
13. Expanding a "not loaded yet" folder fails: an error is shown; retrying succeeds and the folder expands.

## 9. Out of scope and follow-ups

Out of scope: fetching, caching and sorting the data; file upload.

Possible later options: moving and reordering by drag and drop, search filtering that expands matching paths, tri-state checkboxes, context menus on nodes.

## 10. Open questions

### 10.1 Decided (settled during implementation, may still change)

The four items listed originally:

- **Default value of `loadMoreMargin`**: 200 px. It is applied as the bottom margin of the visibility detection, relative to the nearest ancestor that scrolls (the viewport when there is none).
- **Characters forbidden by file systems**: `\ / : * ? " < > |` and the control characters (U+0000 to U+001F, U+007F), the set Windows refuses, which contains what macOS and Linux refuse. `nameForbiddenCharacters(characters)` takes another set. The maximum length of `nameMaxLength()` is 255, counted in characters (code points), the limit of one path segment on common file systems.
- **Format of the automatic sequence number**: `Name (2)`, starting at 2 and taking the lowest free number, the convention of desktop file managers. `appendSequence({ format, start })` changes both.
- **Item areas of varying height with virtual scrolling**: virtual scrolling applies to the navigator only, where every row has the same height (`virtualRowHeight`, default 32 px). The browser ignores `virtualScroll`: its item areas vary in height, and the CDK strategy for rows of unknown height is experimental, which the library does not build on. The browser has paged loading (T-80) and `--mki-tree-items-max-height` for large folders instead.

Decisions made during implementation:

- **One component, two presentations**: `<mki-tree>` with `presentation` (`nav` by default, or `browser`), not two components. Both share the same core, inputs, events and keyboard handling.
- **What a row is (T-11, T-12)**: the visible list has four kinds of entries, all rendered as siblings: a folder, an item (navigator), the item area of a folder (browser) and a status row (loading, error, "load more", end). An item area is one entry whatever the number of items in it.
- **Controlled and uncontrolled (T-21, T-41)**: binding `expandedIds` or `selectedIds` makes that state controlled: the tree reports the requested list and shows only what is passed back in. Without the binding the tree manages the state and still reports changes.
- **How the expansion is stored (T-22, T-24, T-25)**: the initial rule plus the folders that deviate from it. Folders that appear later follow the rule; folders that disappear and come back remember their state. A rule never expands a folder whose children are not loaded yet, and neither does "expand all": expanding 500 unloaded folders at once would send 500 requests.
- **Lazy children (T-30 to T-32)**: a folder with `lazy: true`. The first expansion emits `loadChildren` with the node and a `fail()` callback. Success is expressed by the data: the application provides the children and drops the flag. Retrying emits the event again. A folder that is expanded from the start (controlled state) requests its children right after the first rendering, not during it.
- **Clicking a node (T-20, T-40, T-43)**: a click selects where selection applies to the node, and otherwise expands or collapses a folder. The expand control and a double click always expand or collapse. `Ctrl` or `Command` adds or removes, `Shift` selects a range in on-screen order from the node selected last. Every click and every confirmation with the keyboard emits `activate`.
- **Actions (T-50 to T-55)**: on folders only. A folder with at least one available action shows one button that opens a menu; the menu is drawn in a CDK overlay, has an explicit open state and closes on a choice, `Escape`, `Tab` or a press outside. `when` returns `true`, `false` / `'hidden'` or `'disabled'`; a disabled action stays in the menu. When no action in it can be chosen, the menu itself takes the focus, so its keys work and none of them reaches the row below the menu or what holds the tree. The menu and the default dialogs repeat the `data-mki-theme` of the nearest ancestor of the tree, unless that ancestor holds them too (the root element, for example): they inherit from it already, and the attribute would hide the variables an application sets there. Conditions are evaluated when the actions, the node or `readonly` change and again when the menu opens, so a condition that reads other application state needs a new `actions` array to refresh the button.
- **From an action to creating or renaming (T-60)**: an action may declare `intent: 'create'` or `intent: 'rename'`. Choosing it emits `action` and then starts that flow (`createRequest`, `renameRequest` or renaming in place). The tree still has no rule for any action key. `F2` starts the first available action with the `rename` intent.
- **Submitting names (T-63 to T-68)**: whoever asks for the name (the default dialogs, renaming in place, a dialog of the application) submits it with `submitCreate()` / `submitRename()`, and can check it while the user types with `checkName()`. The order is: trim, default name (creating only), unchanged (renaming only), validators, duplicate strategy, validators again when the strategy changed the name. Duplicates are compared with the sibling folders only, not with items.
- **Default dialogs (T-61, T-62)**: the directive `mkiTreeDialogs` from `@mki-ng/components/tree/dialogs`, placed on `<mki-tree>`. It uses `@angular/cdk/dialog` and only the public API of the tree. The bundle of the tree has no reference to it (checked on the build output).
- **Renaming in place (T-69)**: `Enter` submits, `Escape` cancels, leaving the field submits a valid name and drops a refused one. A refused name keeps the field open and shows the reason.
- **Empty state (T-73)**: without a template, the default text is shown for a folder that contains nothing at all. With a template, it is shown for every folder without items, including folders that only contain subfolders.
- **Controls inside an item (T-74)**: in the navigator the row is the tree item and takes focus itself, so every control inside it keeps its own behavior. In an item area the content of the item has to be focusable, and the usual way is a template that is one button. That button is recognized by being the only element of the item; a button next to other content, or deeper inside it, is a control of its own.
- **Icons (T-110)**: the icon template also replaces the icon of the default item in an item area, so a tree shows the same icons in both presentations.
- **Paged loading (T-80 to T-85)**: the tree marks a request as running from the moment it emits `loadMore` until the application reports the end (the `loading` flag going back to `false`, new items, or `hasMore` becoming `false`). A request that ends without new items switches that folder to the manual "load more" control, so a failing request is not repeated forever. The end notice counts the pages the tree itself saw arriving. In the navigator a paged folder ends with a status row.
- **Sticky headers (T-90 to T-93)**: rows are siblings, so CSS alone cannot release a header at the end of its folder. The behavior layer writes `position: sticky`, the offset (the measured heights of the sticky headers above) and the stacking order as inline styles, moves a header out when the end of its folder passes, and measures again when a header or the list changes size. Browser presentation only. Sticky positioning is relative to the nearest ancestor that scrolls or clips; an ancestor with `overflow: hidden` between the tree and the box that actually scrolls stops it.
- **Sorting (T-100 to T-104)**: a native `select` per folder. `sortValue` is one key for every folder or a function of the folder; `sortScope` is `'root'`, `'all'`, a number of levels or a function.
- **Animation (T-26)**: the rows revealed by an expansion get `data-entering` and the stylesheet fades them in. Collapsing is not animated: the rows leave the list at once.
- **Input (T-03 to T-05)**: identifiers are `string | number`, and `1` differs from `'1'`. The input counts as flat when no entry has a `folders` or `items` array and at least one has a `parentId` property. Of two nodes with the same identifier the first one wins and a warning is logged in development mode. Flat items without a parent folder are left out. `folders` and `items` are typed without empty values, so application code can work with them; at run time empty entries are skipped.
- **Accessibility (section 6)**: status rows are tree items, so they are reachable and announced in place. An item area is a `group` named after its folder; `Tab` on a header moves into it and `Escape` back to the header. `Shift`+`F10` and the menu key open the action menu. With virtual scrolling the list itself is the tab stop while focus is outside the tree, because the row that would be may not be rendered. A key acts on the current state of its row, not on the rendered one: with coalesced or zoneless change detection a second key can arrive before the first one is on screen.
- **Without the stylesheet**: rendering, expanding, selection, the keyboard, paged loading, virtual scrolling and sticky headers keep working, because none of them reads a style rule; tests check rendering, expanding, paged loading, virtual scrolling and sticky headers with the stylesheet disabled. Missing are indentation, the single-line names of the navigator, the arrangement of item areas and the appearance of the action menu and the dialogs.
- **Public scope**: 52 exported symbols for the tree and 1 for the dialogs. Each entry point has two snapshots next to its `public-api.ts`: `public-api.golden.ts` (names and kinds) and `public-api.api.md` (the declarations as built). The core, the row component and the config token are internal. Aliases that only name a piece of another type (the kind of a node, the icon of an action, a parent identifier) are written inline instead of being exported. `labels` is a public read-only member of the tree, so add-ons show the same texts.
- **No experimental Angular API**: `effect()` and `afterNextRender()` are developer preview in Angular 19, so the inputs are taken in by a lifecycle hook, `ngAfterContentChecked`: by then the inputs are set and the templates placed inside the tree are known, and the tree itself is rendered only afterwards.
- **Operations between two renderings (T-08)**: besides that hook, the tree takes in its inputs at the start of every method an application can call. A method called right after `setInput()`, or after a parent template has passed new values down, therefore sees them. What the application has changed in its own state and not yet passed to the tree is unknown to the tree: a method called at that moment works on the previous data. Taking in the inputs inside a method does not make them dependencies of an effect that calls the method.
- **Rows reused by virtual scrolling (T-12)**: virtual scrolling keeps the rows it takes out of the list and reuses them for other nodes. The tree finds the element of a node by the node, and a row that was taken out still stands for the node it showed last, so one node can have more than one element; the one in the document counts. Focus that waits for a row that is not rendered yet moves once that row is in the document, and is dropped when the row leaves the list first.
- **Package name**: `@mki-ng/components`. The npm organization exists; nothing is published yet.

### 10.2 Not decided yet

- Virtual scrolling for the browser presentation (see above).
- Whether collapsing should be animated, which needs the rows to stay until the animation ends.
- Actions on items. Currently only folders have actions; an item template can offer its own controls.
- Whether an action menu should also open on a secondary click or a long press.
- Right-to-left layouts are not verified: the stylesheet uses logical properties, but the expand control and the left and right arrow keys are not mirrored.
- Server-side rendering is not verified (the code does not access global objects directly, and measuring, visibility detection and the action menu are skipped outside a browser, but SSR has never been run).
- Sticky headers are tested inside a scrolling box, not with the page itself scrolling.
