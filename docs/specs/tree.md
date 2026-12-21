# Tree (folder tree) behavior specification

> Status: Draft | Requirement ID prefix: `T`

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

| Setting | Level | Default | Description |
|---|---|---|---|
| `initialExpansion` | Global / instance | All expanded | Initial expansion state |
| `selectionMode` | Instance | None | Selection mode |
| `actions` | Instance | None | Action list with the conditions of each action |
| `readonly` | Instance | No | Turns off every action |
| `itemsPlacement` | Global / instance | Items first | Order of the item area and the subfolders |
| `stickyDepth` | Global / instance | 0 | Number of sticky header levels |
| `loadMoreMargin` | Global / instance | To be decided | Distance at which loading is triggered in advance |
| `loadMoreMode` | Global / instance | Automatic | Automatic or manual loading |
| `sortOptions` / `sortScope` | Instance | None / root only | Sort options and the levels where they appear |
| `nameValidators` | Global / instance | The three built-in ones | Name validators |
| `nameComparison` | Global / instance | Case-insensitive | How duplicate names are compared |
| `duplicateStrategy` | Global / instance | See T-67 | How duplicates are handled |
| `defaultFolderName` | Global | Built-in text | Name used when none is entered |
| `overflow` | Instance | Truncate | What happens to long names in the navigator |
| `virtualScroll` | Instance | No | Whether virtual scrolling is on |
| `labels` | Global | Built-in texts | Every displayed text |

## 5. Style contract

Classes (parts):

- `mki-tree`, `mki-tree-node`, `mki-tree-header`, `mki-tree-toggle`, `mki-tree-icon`, `mki-tree-label`, `mki-tree-actions`
- `mki-tree-items`, `mki-tree-children`, `mki-tree-empty`, `mki-tree-loading`, `mki-tree-end`, `mki-tree-sort`

Classes (modifiers):

- `mki-tree-browser`, `mki-tree-nav` (presentation)
- `mki-tree-compact` (density), `mki-tree-lines` (indentation guide lines)
- `mki-tree-items-wrap`, `mki-tree-items-grid`, `mki-tree-items-list` (arrangement of the item area)

State attributes:

- Node: `data-kind` (`folder` / `item`), `data-level`, `data-expanded`, `data-selected`, `data-loading`, `data-error`
- Header: `data-sticky`

CSS variables (excerpt, completed during implementation):

- `--mki-tree-indent`, `--mki-tree-row-height`, `--mki-tree-gap`
- `--mki-tree-header-bg`, `--mki-tree-line-color`, `--mki-tree-accent`
- `--mki-tree-items-max-height`, `--mki-tree-item-min-width`
- `--mki-tree-level` (written by the behavior layer, used to compute the indentation)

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

- The default value of `loadMoreMargin`.
- The character set of the built-in "characters forbidden by file systems" validator.
- The format of the automatic sequence number.
- How the browser handles item areas of varying height when virtual scrolling is on.
