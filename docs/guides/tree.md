# Tree usage guide

Folder tree: shows nested folders with their items, as a compact navigator or as a browser with an item area per folder.

This document is for developers who use the component. The full definition of the behavior (every requirement, the acceptance scenarios, the design trade-offs) is in the [specification](../specs/tree.md).

- [1. Installation](#1-installation)
- [2. Adding the stylesheet](#2-adding-the-stylesheet)
- [3. Quick start](#3-quick-start)
- [4. Data](#4-data)
- [5. Navigator and browser](#5-navigator-and-browser)
- [6. Inputs, events and methods](#6-inputs-events-and-methods)
- [7. Expanding and collapsing](#7-expanding-and-collapsing)
- [8. Selection and activation](#8-selection-and-activation)
- [9. Actions](#9-actions)
- [10. Creating and renaming folders](#10-creating-and-renaming-folders)
- [11. Paged loading](#11-paged-loading)
- [12. Sticky headers](#12-sticky-headers)
- [13. Sorting](#13-sorting)
- [14. Template slots](#14-template-slots)
- [15. Virtual scrolling](#15-virtual-scrolling)
- [16. Settings for the application or a part of it](#16-settings-for-the-application-or-a-part-of-it)
- [17. Styling](#17-styling)
- [18. Keyboard and accessibility](#18-keyboard-and-accessibility)
- [19. Supported scope](#19-supported-scope)
- [20. Known limitations](#20-known-limitations)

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
| `@angular/cdk` | `>=19.0.0 <23.0.0` | `overlay` and `portal` for the action menu, `scrolling` for virtual scrolling, `platform`; `dialog` only when you import the default dialogs |

The range covers Angular 19 to 22. A later major version is added once the library has been tested with it; until then npm reports a peer dependency conflict there.

| Entry point | Contents |
|---|---|
| `@mki-ng/components/tree` | The tree, its template slots, settings and types |
| `@mki-ng/components/tree/dialogs` | Optional: the default dialogs for creating and renaming folders. The tree does not depend on it; an application that does not import it does not load it |

Components and directives are standalone; put the ones you use into the `imports` of your component.

> The package `@mki-ng/components` is not published to npm yet. Until it is, run `npm run build` in this repository and install the build output with `npm install <repository path>/dist/components`.

## 2. Adding the stylesheet

The Angular component carries no appearance; it only writes classes and `data-*` attributes. The appearance comes from the plain CSS shipped with the package, entirely inside `@layer mki`.

| File | Contents |
|---|---|
| `styles/mki.css` | Everything: theme variables plus every component |
| `styles/theme.css` | Theme variables (`--mki-*`) only |
| `styles/tree.css` | The Tree rules, including the action menu and the default dialogs; the file starts with `@import './theme.css'` |

**Option 1: everything.** Add one line to your global CSS:

```css
@import '@mki-ng/components/styles/mki.css';
```

**Option 2: Tree only.** List the file in `styles` in `angular.json`:

```json
"styles": [
  "node_modules/@mki-ng/components/styles/tree.css",
  "src/styles.css"
]
```

The action menu and the default dialogs are drawn in an overlay at the end of `<body>`, outside the tree, so the stylesheet has to be global: it does not work from the `styles` of a component. The structural styles of the CDK overlay are added by the CDK itself; you do not need to import them.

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

Preflight still applies to what your own templates render inside the tree, as it does on the rest of the page. Your own CSS outside any layer wins over both.

### Without the stylesheet

Everything that is behavior works without the stylesheet, because the component writes it as inline styles or does not need styles at all: rendering, expanding, selection, all keyboard interaction, the action menu, paged loading, virtual scrolling, and sticky headers including their offsets.

What is missing is the appearance. Rows are plain blocks without indentation, names wrap, and item areas are not arranged. When you write your own appearance, start from these rules:

```css
.mki-tree-node {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  /* The component writes the level of every row. */
  padding-inline-start: calc(var(--mki-tree-level) * 1.25rem);
  cursor: pointer;
}
.mki-tree-nav .mki-tree-label {
  white-space: nowrap;
}
.mki-tree-area {
  padding-inline-start: calc(var(--mki-tree-level) * 1.25rem);
}
.mki-tree-node[data-selected],
.mki-tree-item[data-selected] {
  color: HighlightText;
  background: Highlight;
}
/* A sticky header covers what scrolls below it. */
.mki-tree-header[data-sticky] {
  background: Canvas;
}
.mki-tree-menu {
  display: flex;
  flex-direction: column;
  background: Canvas;
  border: 1px solid GrayText;
}
```

## 3. Quick start

Import `MkiTree` and give it folders. Nothing else is needed: no provider, no setting.

```ts
import { Component } from '@angular/core';
import { MkiTree, MkiTreeFolder } from '@mki-ng/components/tree';

@Component({
  selector: 'app-files',
  imports: [MkiTree],
  template: `<mki-tree label="Files" [nodes]="folders" />`,
})
export class FilesComponent {
  readonly folders: MkiTreeFolder[] = [
    {
      id: 'docs',
      name: 'Documents',
      folders: [{ id: 'reports', name: 'Reports', items: [{ id: 'q1', name: 'Q1.pdf' }] }],
      items: [{ id: 'readme', name: 'Readme.md' }],
    },
    { id: 'media', name: 'Media' },
  ];
}
```

This shows a navigator with every folder expanded. Clicking a folder collapses and expands it, and the arrow keys move through the tree. Everything else is opt-in: each of the following sections adds one input or one event.

## 4. Data

The tree neither owns nor changes the data. It shows what you pass to `nodes` and reports what the user does as events; you change your data and pass the new value in. Always pass a new array (or a signal with a new value): the tree compares the `nodes` reference, so changing an array in place does not update it.

**Nested input.** A folder is an object with an `id` and a `name`. It may have `folders`, `items`, a `lazy` flag ([lazy children](#lazy-children)) and a `paging` state ([paged loading](#11-paged-loading)). An item is an object with an `id` and a `name`.

**Flat input.** Every node names its parent with `parentId`; roots have `parentId: null`. A node is a folder unless it has `kind: 'item'`.

```ts
import { Component } from '@angular/core';
import { MkiTree, MkiTreeFlatNode } from '@mki-ng/components/tree';

@Component({
  selector: 'app-flat-files',
  imports: [MkiTree],
  template: `<mki-tree [nodes]="rows" />`,
})
export class FlatFilesComponent {
  readonly rows: MkiTreeFlatNode[] = [
    { id: 1, name: 'Documents', parentId: null },
    { id: 2, name: 'Reports', parentId: 1 },
    { id: 3, name: 'Q1.pdf', parentId: 2, kind: 'item' },
    { id: 4, name: 'Media', parentId: null },
  ];
}
```

The input counts as flat when no entry has a `folders` or `items` array and at least one entry has a `parentId` property.

**Your own fields.** Extend the interfaces. The tree passes your objects through untouched: templates receive them, and events carry them as `node.data`.

```ts
import { MkiTreeFolder, MkiTreeItem } from '@mki-ng/components/tree';

export interface FileItem extends MkiTreeItem {
  readonly size: number;
  readonly modified: string;
}

export interface FileFolder extends MkiTreeFolder<FileItem> {
  readonly folders?: readonly FileFolder[];
  readonly owner?: string;
}
```

**Rules.**

- Identifiers are `string | number` and must be unique within the whole tree, across folders and items. `1` and `'1'` are different identifiers. Of two nodes with the same identifier the first one is kept; in development mode a warning is logged.
- The tree finds, tracks and reports nodes by identifier only. Names may repeat and may change.
- Empty entries (`null`, `undefined`) anywhere in the input are skipped. Flat nodes whose parent does not exist, and flat items without a parent folder, are left out.
- After new data arrives, folders that still exist keep their expansion, and nodes that still exist stay selected.

**Node snapshots.** Events and templates describe a node as a `MkiTreeNode`:

| Field | Type | Description |
|---|---|---|
| `id` | `MkiTreeId` | Identifier |
| `name` | `string` | Name |
| `kind` | `'folder' \| 'item'` | |
| `level` | `number` | Depth; roots are at level 0 |
| `parentId` | `MkiTreeId \| null` | `null` for a root |
| `path` | `readonly MkiTreeId[]` | Identifiers of the ancestors, the root first. Empty for a root |
| `data` | Your object | The object from the input, as given |

Snapshots are frozen. `data` is your object and is neither copied nor frozen.

## 5. Navigator and browser

`presentation` chooses how the same tree is shown. Both share every input, event and keyboard shortcut unless a table below says otherwise.

| | `nav` (default) | `browser` |
|---|---|---|
| Layout | One row per folder and per item, indented by level | One header row per folder; the items of an expanded folder are shown together in an item area |
| Suited to | A sidebar | The main content area |
| Items look like | A row with an icon and the name, or your [item template](#14-template-slots) inside the row | A button with the name, or your item template (for example a card) |
| Only here | `overflow`, `virtualScroll`, the modifier classes `mki-tree-lines` and `mki-tree-compact` | `itemsPlacement`, `stickyDepth`, the empty state, the modifier classes `mki-tree-items-grid` and `mki-tree-items-list` |

```ts
import { Component } from '@angular/core';
import { MkiTree, MkiTreeItemTemplate, MkiTreeNodeEvent } from '@mki-ng/components/tree';

import { FileFolder } from './own-fields';

@Component({
  selector: 'app-file-browser',
  imports: [MkiTree, MkiTreeItemTemplate],
  template: `
    <mki-tree
      presentation="browser"
      class="mki-tree-items-grid"
      [nodes]="folders"
      [stickyDepth]="2"
      (activate)="open($event)"
    >
      <ng-template mkiTreeItem let-file let-folder="folder" let-path="path">
        <button type="button" class="file-card">
          <strong>{{ file.name }}</strong>
          <small>{{ file.size }} KB in {{ folder.name }}</small>
        </button>
      </ng-template>
    </mki-tree>
  `,
})
export class FileBrowserComponent {
  folders: FileFolder[] = [];

  open(event: MkiTreeNodeEvent): void {
    // `path` holds the identifiers of the ancestors, the root first.
    console.log(event.node.kind, event.node.id, event.node.path);
  }
}
```

In the browser, `itemsPlacement` decides whether the item area of a folder comes before its subfolders (`'first'`, the default) or after them (`'last'`). The arrangement of the items inside an area is a matter of style, see [styling](#17-styling).

In the navigator, names never wrap. `overflow` decides what happens to a name wider than its row: `'truncate'` (default) cuts it off with an ellipsis, `'scroll'` lets the tree scroll sideways.

## 6. Inputs, events and methods

### Inputs

"Config" in the default column means the value comes from [`provideMkiTreeConfig()`](#16-settings-for-the-application-or-a-part-of-it) when the input is not set; the built-in default is in parentheses.

| Input | Type | Default | Description |
|---|---|---|---|
| `nodes` | `MkiTreeNodes \| null \| undefined` | Nothing | The data, nested or flat |
| `presentation` | `'nav' \| 'browser'` | `'nav'` | See [section 5](#5-navigator-and-browser) |
| `label` | `string` | None | Accessible name of the tree |
| `initialExpansion` | `'all' \| 'none' \| number \| readonly MkiTreeId[]` | Config (`'all'`) | Which folders start expanded |
| `expandedIds` | `readonly MkiTreeId[]` | Not set | Bind it to control the expansion yourself |
| `selectionMode` | `'none' \| 'single' \| 'multiple'` | `'none'` | |
| `selectedIds` | `readonly MkiTreeId[]` | Not set | Bind it to control the selection yourself |
| `selectable` | `'all' \| 'folders' \| 'items' \| (node) => boolean` | `'all'` | Which nodes can be selected |
| `actions` | `readonly MkiTreeAction[]` | `[]` | The operations offered on folders |
| `readonly` | `boolean` | `false` | Turns off every action, creating and renaming included |
| `inlineRename` | `boolean` | `false` | Renames in place instead of emitting `renameRequest` |
| `itemsPlacement` | `'first' \| 'last'` | Config (`'first'`) | Browser: item area before or after the subfolders |
| `stickyDepth` | `number` | Config (`0`) | Browser: number of levels whose headers stay in view |
| `loadMoreMargin` | `number` | Config (`200`) | Pixels before the end of a paged list at which more is requested |
| `loadMoreMode` | `'auto' \| 'manual'` | Config (`'auto'`) | Load the next page automatically, or with a control |
| `sortOptions` | `readonly MkiTreeSortOption[]` | `[]` | Providing at least one shows the sort control |
| `sortValue` | `string \| null \| (folder) => string \| null` | `null` | The chosen sort option |
| `sortScope` | `'root' \| 'all' \| number \| (folder) => boolean` | `'root'` | The folders that show the sort control |
| `nameValidators` | `readonly MkiTreeNameValidator[]` | Config (three built-in ones) | |
| `nameComparison` | `'case-insensitive' \| 'case-sensitive' \| (a, b) => boolean` | Config (`'case-insensitive'`) | |
| `duplicateStrategy` | `MkiTreeDuplicateSetting` | Config | |
| `overflow` | `'truncate' \| 'scroll'` | `'truncate'` | Navigator: names wider than the row |
| `virtualScroll` | `boolean` | `false` | Navigator: renders only the rows in view |
| `virtualRowHeight` | `number` | `32` | Height of a row in pixels while virtual scrolling is on |

Boolean inputs can be written as plain attributes: `<mki-tree readonly virtualScroll>`.

### Events

| Event | Payload | When |
|---|---|---|
| `expandedIdsChange` | `readonly MkiTreeId[]` | The set of expanded folders changes, or should change when you control it |
| `selectedIdsChange` | `readonly MkiTreeId[]` | The selection changes, or should change when you control it |
| `activate` | `{ node }` | A node is clicked or confirmed with the keyboard |
| `action` | `{ node, key }` | An action is chosen for a folder |
| `loadChildren` | `{ node, fail() }` | A folder marked `lazy` is expanded for the first time, or retried |
| `loadMore` | `{ node }` | The end of a paged folder is in reach, or its "load more" control is used |
| `sortChange` | `{ node, key }` | A sort option is chosen for a folder; `key` is `null` for the reset option |
| `createRequest` | `{ parent }` | The user wants a new folder; `parent` is `null` at the top level |
| `renameRequest` | `{ node }` | The user wants to rename a folder (not emitted with `inlineRename`) |
| `folderCreate` | `{ parent, name }` | A new folder with a checked name is to be created |
| `folderRename` | `{ node, name }` | A folder is to be renamed to a checked name |

Every payload is frozen. No event changes anything by itself: the tree shows the result once your data, or the state you control, reflects it.

### Methods

Reach the tree with a template reference (`#tree="mkiTree"`) or with `viewChild(MkiTree)`.

| Method | Description |
|---|---|
| `expandAll()` | Expands every folder. Folders whose children are not loaded yet stay collapsed |
| `collapseAll()` | Collapses every folder |
| `expand(id)` / `collapse(id)` | Expands or collapses one folder |
| `expandTo(id)` | Expands the ancestors of a node, so the node is shown |
| `requestCreate(parentId?)` | Starts creating a folder in `parentId`, or at the top level without it: emits `createRequest` |
| `requestRename(id)` | Starts renaming a folder: emits `renameRequest`, or opens the field in place with `inlineRename` |
| `checkName(mode, target, name)` | Checks a folder name without submitting it; returns `MkiTreeNameResult` |
| `submitCreate(parentId, name)` | Submits the name of a new folder; emits `folderCreate` when it passes |
| `submitRename(id, name)` | Submits a new name; emits `folderRename` when it passes and differs |

`labels` is a read-only member with the texts of this tree, for add-ons that should show the same wording.

**The methods work on what the tree has been given.** A method uses the data and the settings the tree has at the moment of the call, whether it has rendered them yet or not. The tree is given a new value when the template that binds it is checked, or at once by `setInput()` on a tree created in code:

```ts
// Given to the tree at once: the method finds the new folder.
treeRef.setInput('nodes', next);
treeRef.instance.expandTo('new-folder');

// Changed in your own state only: the template that binds `folders()` to the tree is checked
// later, so the method still works on the previous data and does not find the folder.
this.folders.set(next);
this.tree().expandTo('new-folder');
```

In the second case, call the method once the new data has reached the tree, or pass what the tree should show through an input instead: `expandedIds` does for the expansion what `nodes` does for the data. The same applies to a method called before the tree has any data, for example in a constructor.

## 7. Expanding and collapsing

By default every folder starts expanded and the tree keeps the state itself. `initialExpansion` changes the starting point: `'all'`, `'none'`, a number of levels (`1` expands the roots only), or a list of folder identifiers. Folders that appear later follow the same rule.

A folder that is collapsed and expanded again shows its descendants as they were: the state of every folder is kept, also while it is hidden and across data updates.

### Controlling the expansion

Bind `expandedIds` to own the state, for example to keep it in the URL. The tree then changes nothing by itself: it emits `expandedIdsChange` with the list it would like, and shows what you pass back in.

```ts
import { Component, signal } from '@angular/core';
import { MkiTree, MkiTreeFolder, MkiTreeId } from '@mki-ng/components/tree';

@Component({
  selector: 'app-controlled-tree',
  imports: [MkiTree],
  template: `
    <button type="button" (click)="tree.expandAll()">Expand all</button>
    <button type="button" (click)="tree.collapseAll()">Collapse all</button>
    <button type="button" (click)="tree.expandTo('q1')">Show Q1.pdf</button>

    <mki-tree
      #tree="mkiTree"
      [nodes]="folders"
      [expandedIds]="expanded()"
      (expandedIdsChange)="expanded.set($event)"
    />
  `,
})
export class ControlledTreeComponent {
  folders: MkiTreeFolder[] = [];
  /** For example restored from the URL or from storage. */
  readonly expanded = signal<readonly MkiTreeId[]>(['docs']);
}
```

Without the `expandedIds` binding, `expandedIdsChange` still reports every change.

### Lazy children

Mark a folder with `lazy: true` when its children are not loaded yet. It starts collapsed whatever the initial expansion says. Expanding it for the first time emits `loadChildren`; the tree shows a loading row until you answer.

- **Success**: provide the children in your data and drop the `lazy` flag.
- **Failure**: call `event.fail()`. The tree shows an error row with a "Retry" control, which emits `loadChildren` again.

```ts
import { Component, signal } from '@angular/core';
import { MkiTree, MkiTreeFolder, MkiTreeLoadChildrenEvent } from '@mki-ng/components/tree';

@Component({
  selector: 'app-lazy-tree',
  imports: [MkiTree],
  template: `<mki-tree [nodes]="folders()" (loadChildren)="load($event)" />`,
})
export class LazyTreeComponent {
  readonly folders = signal<MkiTreeFolder[]>([{ id: 'archive', name: 'Archive', lazy: true }]);

  async load(event: MkiTreeLoadChildrenEvent): Promise<void> {
    try {
      const response = await fetch(`/api/folders/${event.node.id}`);
      if (!response.ok) {
        throw new Error(response.statusText);
      }
      const children: Pick<MkiTreeFolder, 'folders' | 'items'> = await response.json();
      // Provide the children and drop the flag: the folder expands.
      this.folders.update((folders) =>
        folders.map((folder) =>
          folder.id === event.node.id ? { id: folder.id, name: folder.name, ...children } : folder,
        ),
      );
    } catch {
      // Shows the error state with a retry control. Retrying emits `loadChildren` again.
      event.fail();
    }
  }
}
```

The tree does not ask twice while a load is running, however often the folder is collapsed and expanded.

## 8. Selection and activation

`selectionMode` turns selection on. A click selects one node; in `'multiple'` mode `Ctrl` (or `Command`) adds or removes a node and `Shift` selects the range from the node selected last, in on-screen order. `Space` selects with the keyboard.

`selectable` limits what can be selected: `'all'`, `'folders'`, `'items'`, or a function of the node. Like the expansion, the selection is yours once you bind `selectedIds`.

```ts
import { Component, signal } from '@angular/core';
import { MkiTree, MkiTreeFolder, MkiTreeId } from '@mki-ng/components/tree';

@Component({
  selector: 'app-file-picker',
  imports: [MkiTree],
  template: `
    <mki-tree
      selectionMode="multiple"
      selectable="items"
      [nodes]="folders"
      [selectedIds]="selected()"
      (selectedIdsChange)="selected.set($event)"
    />
    <p>{{ selected().length }} selected</p>
  `,
})
export class FilePickerComponent {
  folders: MkiTreeFolder[] = [];
  readonly selected = signal<readonly MkiTreeId[]>([]);
}
```

**What a click does.** A click selects where selection applies to the node. A folder that cannot be selected (no selection mode, or `selectable` excludes it) expands or collapses instead. The expand control at the start of a row and a double click always expand or collapse.

**Activation.** Every click on a node and every `Enter` emits `activate` with the node, whether or not anything was selected. Use it to open a file or to navigate: `event.node.path` holds the identifiers of the ancestors.

## 9. Actions

Give the tree a list of actions and every folder with at least one available action shows a button that opens a menu. Choosing an entry emits `action` with the key and the folder; the menu closes and focus goes back to where it was opened.

| Field | Type | Description |
|---|---|---|
| `key` | `string` | Identifies the action in the `action` event |
| `label` | `string` | Text of the menu entry |
| `icon` | `string \| TemplateRef` | Optional: text (an emoji, an icon font ligature) or a template |
| `variant` | `string` | Optional: written to the entry as `data-variant`. The stylesheet knows `danger` |
| `when` | `({ node, level }) => boolean \| 'hidden' \| 'disabled'` | Optional: whether the action applies to this folder. `false` or `'hidden'` leaves it out, `'disabled'` lists it disabled |
| `intent` | `'create' \| 'rename'` | Optional: choosing the action also starts creating a subfolder or renaming the folder, see [section 10](#10-creating-and-renaming-folders) |

```ts
import { Component, signal } from '@angular/core';
import {
  MkiTree,
  MkiTreeAction,
  MkiTreeActionEvent,
  MkiTreeCreateEvent,
  MkiTreeFolder,
  MkiTreeRenameEvent,
} from '@mki-ng/components/tree';
import { MkiTreeDialogs } from '@mki-ng/components/tree/dialogs';

@Component({
  selector: 'app-managed-tree',
  imports: [MkiTree, MkiTreeDialogs],
  template: `
    <button type="button" (click)="tree.requestCreate()">New folder</button>

    <mki-tree
      #tree="mkiTree"
      mkiTreeDialogs
      [nodes]="folders()"
      [actions]="actions"
      (action)="run($event)"
      (folderCreate)="create($event)"
      (folderRename)="rename($event)"
    />
  `,
})
export class ManagedTreeComponent {
  readonly folders = signal<MkiTreeFolder[]>([]);

  readonly actions: MkiTreeAction[] = [
    { key: 'new', label: 'New subfolder', icon: '+', intent: 'create' },
    { key: 'rename', label: 'Rename', intent: 'rename' },
    // Not offered for root folders.
    { key: 'move', label: 'Move', when: ({ level }) => level > 0 },
    // Listed for every folder, but disabled for the ones marked as protected.
    {
      key: 'delete',
      label: 'Delete',
      variant: 'danger',
      when: ({ node }) => (node.data.protected ? 'disabled' : true),
    },
  ];

  run(event: MkiTreeActionEvent): void {
    if (event.key === 'delete') {
      console.log('delete', event.node.id);
    }
  }

  create(event: MkiTreeCreateEvent): void {
    // `event.name` is trimmed, defaulted and unique among its siblings.
    console.log('create', event.name, 'in', event.parent?.id ?? 'the top level');
  }

  rename(event: MkiTreeRenameEvent): void {
    console.log('rename', event.node.id, 'to', event.name);
  }
}
```

The tree has no rule about any action: what an action means, and where it applies, is entirely in your list. `readonly` turns all of them off at once.

`when` is evaluated when `actions`, the node or `readonly` change, and again when the menu opens. A condition that depends on other state of your application needs a new `actions` array for the button to appear or disappear.

Actions belong to folders. To offer operations on an item, put controls into your [item template](#14-template-slots).

## 10. Creating and renaming folders

The tree contains no dialog. It reports that the user wants to create or rename a folder, someone asks for the name, and the name comes back to the tree to be checked. Only then does the tree emit the event you act on:

1. **Intent**: an action with `intent: 'create'` or `intent: 'rename'` is chosen, `F2` is pressed on a folder (it starts the first available action with the `rename` intent), or you call `requestCreate()` / `requestRename()`. The tree emits `createRequest` or `renameRequest`.
2. **Asking for the name**: the default dialogs, renaming in place, or your own user interface.
3. **Submitting**: `submitCreate()` or `submitRename()` checks the name. When it passes, the tree emits `folderCreate` or `folderRename` with the final name. You create or rename the folder in your data.

### The default dialogs

Add the `mkiTreeDialogs` directive from `@mki-ng/components/tree/dialogs` to the tree, as in the example of [section 9](#9-actions). It answers both intents with a dialog: `Enter` confirms, `Escape` and a click on the backdrop cancel. While a name does not pass, the reason is shown and confirming is disabled; when the name that will be used differs from the text typed (a sequence number was added), the dialog says so.

### Renaming in place

Set `inlineRename` and renaming edits the name right in its row, without `renameRequest`: `Enter` submits, `Escape` cancels, leaving the field submits a name that passes and drops one that does not. A refused name keeps the field open and shows the reason. Creating still goes through `createRequest`.

### Your own user interface

Listen to `createRequest` and `renameRequest`, ask for the name any way you like, and submit it. `checkName()` gives the same verdict without submitting, for validation while the user types.

```ts
import { Component, signal, viewChild } from '@angular/core';
import { MkiTree, MkiTreeCreateEvent, MkiTreeCreateRequest, MkiTreeFolder } from '@mki-ng/components/tree';

@Component({
  selector: 'app-own-prompt',
  imports: [MkiTree],
  template: `
    <mki-tree [nodes]="folders" [actions]="actions" (createRequest)="ask($event)" (folderCreate)="create($event)" />

    @if (request(); as open) {
      <form (submit)="submit($event, field.value)">
        <label>
          Name of the new folder
          <input #field (input)="error.set(check(field.value))" />
        </label>
        <p role="alert">{{ error() }}</p>
        <button type="submit" [disabled]="!!error()">Create</button>
        <button type="button" (click)="request.set(null)">Cancel</button>
      </form>
    }
  `,
})
export class OwnPromptComponent {
  private readonly tree = viewChild.required(MkiTree);

  folders: MkiTreeFolder[] = [];
  readonly actions = [{ key: 'new', label: 'New subfolder', intent: 'create' as const }];
  readonly request = signal<MkiTreeCreateRequest | null>(null);
  readonly error = signal('');

  ask(request: MkiTreeCreateRequest): void {
    this.error.set('');
    this.request.set(request);
  }

  /** The same rules as the default dialogs: the tree checks the name. */
  check(name: string): string {
    const result = this.tree().checkName('create', this.request()?.parent?.id ?? null, name);
    return result.status === 'invalid' ? result.error : '';
  }

  submit(event: Event, name: string): void {
    event.preventDefault();
    const result = this.tree().submitCreate(this.request()?.parent?.id ?? null, name);
    if (result.status === 'invalid') {
      this.error.set(result.error);
    } else {
      this.request.set(null);
    }
  }

  create(event: MkiTreeCreateEvent): void {
    console.log('create', event.name);
  }
}
```

`checkName()`, `submitCreate()` and `submitRename()` return a `MkiTreeNameResult`:

| `status` | Meaning | Other fields |
|---|---|---|
| `'ok'` | The name passes. `submit…()` has emitted the event | `name`: the final name |
| `'unchanged'` | Renaming to the current name. Nothing is emitted | `name` |
| `'invalid'` | The name is refused. Nothing is emitted | `name`, `error`: the reason, ready to show |

### Name rules

A submitted name goes through these steps, in order:

1. Leading and trailing spaces are removed.
2. Creating with an empty name uses `defaultFolderName` (`New folder`).
3. Renaming to the current name ends here with `'unchanged'`.
4. The validators run in order; the first message refuses the name. Built in: `nameRequired()`, `nameForbiddenCharacters()` (`\ / : * ? " < > |` and control characters) and `nameMaxLength()` (255 characters).
5. When a sibling folder has the name already (`nameComparison`, by default ignoring case), the duplicate strategy decides. By default creating adds a sequence number, `Reports (2)` (`appendSequence()`), and renaming is refused (`rejectDuplicate()`).
6. A name the strategy changed runs through the validators again.

Every part can be replaced, for one tree with the inputs of the same name or for a part of the application with the config:

```ts
import {
  MkiTreeDuplicateStrategy,
  MkiTreeNameValidator,
  nameMaxLength,
  nameRequired,
  provideMkiTreeConfig,
} from '@mki-ng/components/tree';

/** Names may not start with a dot. Returns the message, or `null` when the name passes. */
const noLeadingDot: MkiTreeNameValidator = (name) =>
  name.startsWith('.') ? 'A name cannot start with a dot.' : null;

/** "Reports" becomes "Reports copy", then "Reports copy 2", … */
const appendCopy: MkiTreeDuplicateStrategy = ({ name, isTaken }) => {
  let candidate = `${name} copy`;
  for (let sequence = 2; isTaken(candidate); sequence++) {
    candidate = `${name} copy ${sequence}`;
  }
  return { name: candidate };
};

export const treeNaming = provideMkiTreeConfig({
  // Replaces the built-in list, so list the built-in validators you want to keep.
  nameValidators: [nameRequired(), noLeadingDot, nameMaxLength(60)],
  nameComparison: 'case-sensitive',
  duplicateStrategy: { create: appendCopy },
});
```

A validator receives the trimmed name and a context (`mode`, `siblings`, `labels`). A duplicate strategy receives the name, the names of the sibling folders and `isTaken(candidate)`, and returns `{ name }` or `{ error }`. `duplicateStrategy` accepts one strategy for both cases, or `{ create, rename }` to set them separately; a case you leave out keeps its current strategy.

## 11. Paged loading

A folder with many items can load them page by page. You hold the paging state and pass it in with the folder: `paging: { hasMore, loading }`. When the end of the items comes into view and there is more, the tree emits `loadMore` with the folder.

```ts
import { Component, signal } from '@angular/core';
import { MkiTree, MkiTreeFolder, MkiTreeItem, MkiTreeNodeEvent } from '@mki-ng/components/tree';

@Component({
  selector: 'app-paged-tree',
  imports: [MkiTree],
  template: `<mki-tree presentation="browser" [nodes]="folders()" (loadMore)="loadMore($event)" />`,
})
export class PagedTreeComponent {
  readonly folders = signal<MkiTreeFolder[]>([
    { id: 'inbox', name: 'Inbox', items: [], paging: { hasMore: true } },
  ]);

  async loadMore(event: MkiTreeNodeEvent): Promise<void> {
    const id = event.node.id;
    const loaded = this.folders().find((folder) => folder.id === id)?.items?.length ?? 0;
    this.patch(id, (folder) => ({ ...folder, paging: { hasMore: true, loading: true } }));

    const response = await fetch(`/api/folders/${id}/items?offset=${loaded}`);
    const page: { items: MkiTreeItem[]; hasMore: boolean } = await response.json();

    this.patch(id, (folder) => ({
      ...folder,
      items: [...(folder.items ?? []), ...page.items],
      paging: { hasMore: page.hasMore, loading: false },
    }));
  }

  private patch(id: MkiTreeFolder['id'], change: (folder: MkiTreeFolder) => MkiTreeFolder): void {
    this.folders.update((folders) => folders.map((folder) => (folder.id === id ? change(folder) : folder)));
  }
}
```

- Loading is triggered by visibility, not by scroll events, so it also happens when the first page is too short to scroll. `loadMoreMargin` (default 200 px) asks that far before the end is reached.
- The tree emits one `loadMore` per folder and waits: it does not ask again until `loading` goes back to `false`, new items arrive, or `hasMore` becomes `false`. Setting `loading: true` while you fetch is recommended, but not required.
- When a request ends without new items, typically because it failed, the folder switches to a "Load more" control instead of asking again by itself.
- While loading, the folder shows a loading state. After the last page it shows "No more items.", unless everything fit into a single page.
- `loadMoreMode="manual"` always shows the "Load more" control instead of loading automatically.

Each folder is paged on its own. In the navigator a paged folder ends with a row that shows the same states.

## 12. Sticky headers

In the browser, `stickyDepth` keeps the headers of the first levels in view while their folder scrolls by: `[stickyDepth]="2"` keeps the root folder and its subfolder stacked at the top. Deeper headers scroll with the content. The default is `0`, off.

The tree measures the real heights of the headers and positions them itself; it measures again when a header wraps or the container changes size. Headers of shallower levels cover deeper ones.

**Layout restriction.** Headers stick to the nearest ancestor that scrolls or clips its content (any `overflow` other than `visible`). If an ancestor between the tree and the box that actually scrolls has `overflow: hidden`, headers stick to that ancestor and never move. Give the tree a scrolling box of its own, or let the page scroll.

A sticky header needs a background, or the content shows through. The stylesheet uses `--mki-tree-header-bg`, which defaults to the surface color of the theme; set it when the tree sits on another background. The stacking level is `--mki-tree-sticky-z` (default `20`).

Sticky headers are not available together with virtual scrolling, which is a navigator feature.

## 13. Sorting

The tree never sorts. It can show a sort control, tell you what the user chose, and show the current choice; you sort your data and pass it in.

```ts
import { Component, computed, signal } from '@angular/core';
import { MkiTree, MkiTreeFolder, MkiTreeSortEvent, MkiTreeSortOption } from '@mki-ng/components/tree';

@Component({
  selector: 'app-sorted-tree',
  imports: [MkiTree],
  template: `
    <mki-tree
      [nodes]="sorted()"
      [sortOptions]="options"
      [sortValue]="sortKey()"
      (sortChange)="sortKey.set($event.key)"
    />
  `,
})
export class SortedTreeComponent {
  readonly options: MkiTreeSortOption[] = [
    { key: 'name', label: 'Name' },
    { key: 'name-desc', label: 'Name, descending' },
  ];
  readonly sortKey = signal<string | null>(null);
  private readonly folders = signal<MkiTreeFolder[]>([]);

  /** The tree never sorts: the application hands over the data in the order it wants. */
  readonly sorted = computed(() => {
    const key = this.sortKey();
    if (key === null) {
      return this.folders();
    }
    const direction = key === 'name-desc' ? -1 : 1;
    return [...this.folders()].sort((a, b) => direction * a.name.localeCompare(b.name));
  });

  onSort(event: MkiTreeSortEvent): void {
    console.log(event.node.name, event.key);
  }
}
```

- Providing `sortOptions` shows the control. It does not depend on any other feature.
- The control has a reset option, shown as "Default order" while nothing is chosen. Choosing it emits `sortChange` with `key: null`.
- You own the value: the control shows the new choice once you pass it back through `sortValue`. For a different value per folder, pass a function: `[sortValue]="sortOf"` with `sortOf = (folder: MkiTreeNode) => …`.
- `sortScope` decides which folders show the control: `'root'` (default), `'all'`, a number of levels, or a function of the folder. The event carries the folder, so you know which part to sort.

## 14. Template slots

Four parts of the tree can be replaced with a template. Put the `ng-template` inside `<mki-tree>` and add the directive to the `imports` of your component.

| Directive | Replaces | Context |
|---|---|---|
| `mkiTreeItem` | An item: the content of an item in the item area of the browser, or of an item row in the navigator | `$implicit`: your item object; `node`; `folder`: your folder object; `path`; `selected` |
| `mkiTreeHeader` | The whole content of a folder row: expand control, icon, name, sort control and action button | `$implicit`: your folder object; `node`; `level`; `expandable`; `expanded`; `selected`; `loading`; `error`; `hasActions`; `toggle()`; `openActions(anchor)` |
| `mkiTreeEmpty` | The empty state of the browser | `$implicit`: your folder object; `node` |
| `mkiTreeIcon` | The icon of a folder row, of an item row in the navigator and of the default item in an item area of the browser | `$implicit`: the node; `kind`; `expanded` |

The example of [section 5](#5-navigator-and-browser) shows an item template. The other three:

```ts
import { Component } from '@angular/core';
import {
  MkiTree,
  MkiTreeEmptyTemplate,
  MkiTreeFolder,
  MkiTreeHeaderTemplate,
  MkiTreeIconTemplate,
} from '@mki-ng/components/tree';

@Component({
  selector: 'app-custom-tree',
  imports: [MkiTree, MkiTreeEmptyTemplate, MkiTreeHeaderTemplate, MkiTreeIconTemplate],
  template: `
    <!-- Replace the icons only. -->
    <mki-tree [nodes]="folders">
      <ng-template mkiTreeIcon let-node let-expanded="expanded">
        {{ node.kind === 'item' ? '📄' : expanded ? '📂' : '📁' }}
      </ng-template>
    </mki-tree>

    <!-- Replace the whole header row, and the empty state. -->
    <mki-tree presentation="browser" [nodes]="folders" [actions]="actions">
      <ng-template
        mkiTreeHeader
        let-folder
        let-expanded="expanded"
        let-expandable="expandable"
        let-hasActions="hasActions"
        let-toggle="toggle"
        let-openActions="openActions"
      >
        <button type="button" [disabled]="!expandable" [attr.aria-expanded]="expanded" (click)="toggle()">
          {{ expanded ? '−' : '+' }}
        </button>
        <h3>{{ folder.name }}</h3>
        @if (hasActions) {
          <button #more type="button" aria-label="Actions" (click)="openActions(more)">⋯</button>
        }
      </ng-template>

      <ng-template mkiTreeEmpty let-folder>Drop files into {{ folder.name }} to get started.</ng-template>
    </mki-tree>
  `,
})
export class CustomTreeComponent {
  folders: MkiTreeFolder[] = [];
  readonly actions = [{ key: 'share', label: 'Share' }];
}
```

- **Items.** A click anywhere in your item activates and selects it; controls inside it (buttons, links, fields, editable elements) keep their own behavior and do not activate the item. Make the item focusable yourself: inside an item area the focus order is the order of your template. The usual way is a template that is one `<button>` (or one `<a href>`): a button or link that is the only element of the item is the item itself, so a click on it activates the item. As soon as the template has a second element next to it, or the button sits deeper inside, every button is a control of its own; a click on the rest of the item still activates it.
- **Headers.** The row stays the tree item: it keeps its role, its states and the keyboard handling. Your template decides what is in it. `toggle()` expands or collapses the folder and `openActions(anchor)` opens the action menu at the given element.
- **Empty state.** Without a template, "This folder is empty." is shown in a folder that contains nothing at all. With a template, it is shown in every folder without items, also when the folder has subfolders.

Template contexts are typed loosely (`any` for your objects), because a template cannot know the type of your data.

## 15. Virtual scrolling

For large trees in the navigator, `virtualScroll` renders only the rows in view. It needs two things: the tree must have a height, and every row has the same height, `virtualRowHeight` (default 32 px).

```ts
import { Component } from '@angular/core';
import { MkiTree, MkiTreeFolder } from '@mki-ng/components/tree';

@Component({
  selector: 'app-big-tree',
  imports: [MkiTree],
  styles: `
    mki-tree {
      height: 24rem;
    }
  `,
  template: `<mki-tree virtualScroll [virtualRowHeight]="28" [nodes]="folders" />`,
})
export class BigTreeComponent {
  folders: MkiTreeFolder[] = [];
}
```

Expansion, selection and the position of a node among its siblings live outside the rows, so they survive rows being recycled. The keyboard works across the whole tree: moving to a row that is not rendered scrolls to it first.

The browser ignores `virtualScroll`: its item areas vary in height. For large folders there, use [paged loading](#11-paged-loading), and `--mki-tree-items-max-height` to let an item area scroll inside itself.

## 16. Settings for the application or a part of it

`provideMkiTreeConfig()` sets defaults for every tree below it. It works at any level: in the application providers, in the providers of a route, or in the `providers` of a component. Levels are merged from the outside in; an inner level inherits what it does not set. An input on a tree wins over the config.

```ts
import { ApplicationConfig } from '@angular/core';
import { appendSequence, provideMkiTreeConfig } from '@mki-ng/components/tree';

export const appConfig: ApplicationConfig = {
  providers: [
    provideMkiTreeConfig({
      initialExpansion: 1,
      loadMoreMargin: 400,
      defaultFolderName: 'Untitled',
      // "Untitled", "Untitled 2", "Untitled 3", …
      duplicateStrategy: { create: appendSequence({ format: (name, sequence) => `${name} ${sequence}` }) },
      labels: {
        loading: 'One moment…',
        empty: 'Nothing here yet.',
        actions: (folder) => `More for ${folder}`,
      },
    }),
  ],
};
```

| Setting | Type | Built-in default | Also an input |
|---|---|---|---|
| `initialExpansion` | `'all' \| 'none' \| number \| readonly MkiTreeId[]` | `'all'` | Yes |
| `itemsPlacement` | `'first' \| 'last'` | `'first'` | Yes |
| `stickyDepth` | `number` | `0` | Yes |
| `loadMoreMargin` | `number` | `200` | Yes |
| `loadMoreMode` | `'auto' \| 'manual'` | `'auto'` | Yes |
| `nameValidators` | `readonly MkiTreeNameValidator[]` | `nameRequired()`, `nameForbiddenCharacters()`, `nameMaxLength()` | Yes |
| `nameComparison` | `'case-insensitive' \| 'case-sensitive' \| (a, b) => boolean` | `'case-insensitive'` | Yes |
| `duplicateStrategy` | One strategy, or `{ create?, rename? }` | `{ create: appendSequence(), rename: rejectDuplicate() }` | Yes |
| `defaultFolderName` | `string` | `'New folder'` | No |
| `labels` | `Partial<MkiTreeLabels>` | English, see below | No |

`labels` and `duplicateStrategy` are merged key by key; every other setting is replaced as a whole. The config is read when a tree is created and frozen; changing the object later has no effect.

### Displayed texts (`labels`)

Every text the tree shows or announces comes from `labels`. To localize, list the keys you change; the rest are inherited.

| Key | Built-in value | Purpose |
|---|---|---|
| `actions` | `(folder) => 'Actions for ' + folder` | Name of the action button and of the menu |
| `loading` | `Loading…` | Loading state of children and of the next page |
| `loadError` | `Could not load.` | Error state of lazy children |
| `retry` | `Retry` | The retry control |
| `empty` | `This folder is empty.` | Default empty state |
| `loadMore` | `Load more` | The control of manual paging |
| `end` | `No more items.` | End notice of a paged folder |
| `sort` | `Sort` | Name of the sort control |
| `sortDefault` | `Default order` | The reset option of the sort control |
| `items` | `(folder) => 'Items in ' + folder` | Name of an item area |
| `rename` | `(folder) => 'Rename ' + folder` | Name of the field when renaming in place |
| `nameRequired` | `Enter a name.` | Validation message |
| `nameForbidden` | `(characters) => 'A name cannot contain any of these characters: ' + characters` | Validation message |
| `nameTooLong` | `(max) => 'A name cannot be longer than ' + max + ' characters.'` | Validation message |
| `nameDuplicate` | `(name) => '"' + name + '" already exists here.'` | Validation message |
| `announceLoading` / `announceError` / `announceEnd` | `Loading …` / `Could not load …` / `No more items in …` (each a function of the folder name) | Announced to assistive technologies |
| `createTitle` | `(parent) => parent === null ? 'New folder' : 'New folder in ' + parent` | Title of the create dialog |
| `renameTitle` | `(folder) => 'Rename ' + folder` | Title of the rename dialog |
| `nameField` | `Name` | Label of the field in the dialogs |
| `nameResult` | `(name) => 'It will be named "' + name + '".'` | Hint of the dialogs when the final name differs from the text typed |
| `createConfirm` / `renameConfirm` / `cancel` | `Create` / `Rename` / `Cancel` | Buttons of the dialogs |

## 17. Styling

### Structure and classes

Every row is a direct child of the list. Nothing is nested: the level of a row is the CSS variable `--mki-tree-level`.

```
mki-tree                          .mki-tree-nav | .mki-tree-browser
│                                 [data-overflow] [data-readonly] [data-virtual]
├─ mki-tree-list                  role="tree"
│  ├─ mki-tree-node               a folder row; also has mki-tree-header
│  │  │                           [data-kind="folder"] [data-level] [data-expanded] [data-selected]
│  │  │                           [data-loading] [data-error] [data-sticky] [data-stuck]
│  │  │                           [data-entering] [data-editing]
│  │  ├─ mki-tree-toggle
│  │  ├─ mki-tree-icon
│  │  ├─ mki-tree-label           or mki-tree-rename (+ mki-tree-rename-error) while renaming in place
│  │  ├─ mki-tree-sort
│  │  └─ mki-tree-actions
│  │     └─ mki-tree-actions-button
│  ├─ mki-tree-node               an item row (navigator)   [data-kind="item"]
│  │  ├─ mki-tree-toggle          empty, keeps the names aligned
│  │  ├─ mki-tree-icon
│  │  └─ mki-tree-label
│  ├─ mki-tree-node               a status row              [data-kind="status"]
│  │                              plus one of mki-tree-loading, mki-tree-error, mki-tree-more, mki-tree-end
│  └─ mki-tree-area               the item area of a folder (browser)   [data-level] [data-entering]
│     ├─ mki-tree-items
│     │  └─ mki-tree-item         [data-selected]
│     │     └─ mki-tree-item-button   the default look; your item template replaces it
│     ├─ mki-tree-empty
│     └─ mki-tree-loading | mki-tree-more (mki-tree-more-button) | mki-tree-end
└─ mki-tree-live                  announcements, visually hidden

In the overlay container, outside the tree:

mki-tree-menu-pane
└─ mki-tree-menu                  role="menu"
   └─ mki-tree-menu-item          [data-key] [data-variant] [aria-disabled]

mki-tree-dialog-backdrop
mki-tree-dialog-pane
└─ mki-tree-dialog                [data-mode]
   └─ mki-tree-dialog-form
      ├─ mki-tree-dialog-title
      ├─ mki-tree-dialog-field    (mki-tree-dialog-label, mki-tree-dialog-input)
      ├─ mki-tree-dialog-message  [data-kind]
      └─ mki-tree-dialog-actions
         └─ mki-tree-dialog-button   [data-action]
```

### Modifier classes

Set them on `<mki-tree>`.

| Class | Effect |
|---|---|
| `mki-tree-compact` | Lower rows and tighter spacing |
| `mki-tree-lines` | Indentation guide lines |
| `mki-tree-items-grid` | Browser: items in a grid of equal columns (`--mki-tree-item-min-width`) |
| `mki-tree-items-list` | Browser: one item per line |
| `mki-tree-items-wrap` | Browser: items wrap, each as wide as its content. This is the default, so the class is optional |

### State attributes

| Attribute | Element | Values |
|---|---|---|
| `data-overflow` | `.mki-tree` (navigator) | `truncate`, `scroll` |
| `data-readonly` | `.mki-tree` | Present when read-only |
| `data-virtual` | `.mki-tree` | Present while virtual scrolling is on |
| `data-kind` | `.mki-tree-node` | `folder`, `item`, `status` |
| `data-level` | `.mki-tree-node`, `.mki-tree-area` | The level as a number |
| `data-expanded` | `.mki-tree-node` | Present on an expanded folder |
| `data-selected` | `.mki-tree-node`, `.mki-tree-item` | Present when selected |
| `data-loading` | `.mki-tree-node` | Present on a folder whose children are loading, and on a loading status row |
| `data-error` | `.mki-tree-node` | Present on a folder whose children failed to load |
| `data-sticky` | `.mki-tree-header` | Present on headers within `stickyDepth` |
| `data-stuck` | `.mki-tree-header` | Present while the header is held at the top |
| `data-entering` | `.mki-tree-node`, `.mki-tree-area` | Present on rows revealed by the last expansion, until their animation ends |
| `data-editing` | `.mki-tree-node` | Present while the folder is renamed in place |
| `data-key`, `data-variant` | `.mki-tree-menu-item` | The key and the variant of the action |
| `data-mode` | `.mki-tree-dialog` | `create`, `rename` |
| `data-kind` | `.mki-tree-dialog-message` | `hint`, `error` |
| `data-action` | `.mki-tree-dialog-button` | `confirm`, `cancel` |

Boolean states are expressed by whether the attribute is present: use `[data-selected]`, not `[data-selected='true']`. The same states are available to assistive technologies as `aria-expanded`, `aria-selected`, `aria-busy` and `aria-disabled`.

### CSS variables

Tree variables, which fall back to the theme variables when unset:

| Variable | Default | Purpose |
|---|---|---|
| `--mki-tree-indent` | `1.25rem` | Indentation per level |
| `--mki-tree-row-height` | `2rem` (compact `1.625rem`) | Minimum height of a row. Written by the component while virtual scrolling is on |
| `--mki-tree-gap` | `0.375rem` in a row (compact `0.25rem`), `0.5rem` between items | Space between the parts of a row, and between items |
| `--mki-tree-padding` | `0.5rem` | Space before the first level and after the last part of a row |
| `--mki-tree-fg` / `--mki-tree-muted` | `--mki-color-on-surface` / `--mki-color-muted` | Text color; color of icons and status rows |
| `--mki-tree-accent` | `--mki-color-accent` | Focus ring and selection |
| `--mki-tree-hover-bg` / `--mki-tree-selected-bg` | `--mki-color-hover` / 16% of the accent color | Background of a hovered and of a selected row |
| `--mki-tree-header-bg` | `--mki-color-surface` | Background of sticky headers |
| `--mki-tree-sticky-z` | `20` | Stacking level of sticky headers |
| `--mki-tree-line-color` | `--mki-color-border` | Indentation guide lines |
| `--mki-tree-items-max-height` | `none` | An item area scrolls inside itself beyond this height |
| `--mki-tree-item-min-width` | `10rem` | Smallest column of the grid arrangement |
| `--mki-tree-menu-bg` / `--mki-tree-menu-min-width` | `--mki-color-surface` / `10rem` | Action menu |
| `--mki-tree-dialog-width` | `min(24rem, 100vw - 2rem)` | Width of the default dialogs |
| `--mki-tree-level` | Written by the component | The level of a row, for your own indentation rules |

The theme variables (`theme.css`) are shared by every component and listed in the [Window guide](window.md#css-variables).

### Light and dark themes

By default the theme follows the system (`prefers-color-scheme`). To fix one, set `data-mki-theme` to `light` or `dark` on any ancestor of the tree:

```html
<html data-mki-theme="dark">
```

The action menu and the dialogs are drawn outside the tree; the tree copies the theme of its nearest ancestor with `data-mki-theme` onto them. It does not when that ancestor holds them too, as `<html>` and `<body>` do: they inherit the theme from there, together with the `--mki-*` variables you set on that element.

### Overriding with your own CSS

Every rule of the library is in `@layer mki`, so any rule of yours that is not in a layer wins, whatever its specificity:

```css
/* Wider indentation and taller rows, for every tree. */
.mki-tree {
  --mki-tree-indent: 1.75rem;
  --mki-tree-row-height: 2.5rem;
}

/* A different look for the selected row. */
.mki-tree-node[data-selected] {
  font-weight: 600;
  box-shadow: inset 3px 0 0 var(--mki-color-accent);
}

/* Items of the browser in a grid of wider cards. */
.file-browser.mki-tree-items-grid {
  --mki-tree-item-min-width: 16rem;
}
```

If your CSS uses `@layer` too, the layer declared first has the lowest priority. Declare the order before any import. Put `mki` after a layer that resets the styles of every element, and before the layers that should override the tree, for example `@layer reset, mki, components;`. For Tailwind v4, see [section 2](#with-tailwind-css-v4).

## 18. Keyboard and accessibility

The tree follows the WAI-ARIA tree pattern: the list has the `tree` role, every row is a `treeitem` with its level, its position among its siblings, their number, and its expanded and selected state. Only one row is in the Tab order; the arrow keys reach the others.

| Key | Effect |
|---|---|
| `↓` / `↑` | Next or previous row |
| `→` | Expands a collapsed folder; on an expanded folder, moves to its first child |
| `←` | Collapses an expanded folder; otherwise moves to the parent folder |
| `Home` / `End` | First or last row |
| Typing characters | Moves to the next node whose name starts with them |
| `Enter` | Activates the node (and selects it, where selection applies); on an error or "load more" row, retries or loads |
| `Space` | Selects the node; in `multiple` mode, adds or removes it |
| `Shift`+`F10` or the menu key | Opens the action menu of the folder |
| `F2` | Starts renaming the folder (the first available action with the `rename` intent) |
| `Tab` on a browser header | Moves into the item area of that folder |
| `Escape` inside an item area | Moves back to the header of that folder |

In the action menu: `↓` / `↑` / `Home` / `End` move, `Enter` chooses, `Escape` and `Tab` close. Focus returns to the row or the button that opened the menu. Disabled actions are passed over. When every action is disabled, the menu itself has the focus, and `Escape` and `Tab` close it all the same.

- Give the tree an accessible name with `label`.
- Loading, a failed load and the end of a paged list are announced through a polite live region.
- Status rows (loading, error, "load more", end) are tree items, so they are reachable with the arrow keys and announced in place.
- An item area is a `group` named after its folder. Inside it the focus order is that of your template.
- With virtual scrolling the list itself is the tab stop while focus is outside the tree; focus then moves to the current row.
- Revealed rows fade in; with `prefers-reduced-motion: reduce` nothing is animated.

## 19. Supported scope

Only these kinds of API are supported and stay compatible across versions:

| Kind | Contents |
|---|---|
| Settings and options | The inputs, events and methods of `<mki-tree>` listed in [section 6](#6-inputs-events-and-methods); `provideMkiTreeConfig()` and `MkiTreeConfig`; the `mkiTreeDialogs` directive |
| Appearance | The classes, `data-*` attributes and CSS variables listed in [styling](#17-styling) |
| Template slots | `mkiTreeItem`, `mkiTreeHeader`, `mkiTreeEmpty`, `mkiTreeIcon` and their contexts |
| Strategies | The built-in validators and duplicate strategies, and the function and context types for custom ones |

`@mki-ng/components/tree` and `@mki-ng/components/tree/dialogs` export only the symbols these kinds need. The full lists are in `projects/components/tree/public-api.golden.ts` and `projects/components/tree/dialogs/public-api.golden.ts`, and the declarations of the symbols in `public-api.api.md` next to each of them. Everything else is internal and may change in any version:

- The state core (node index, expansion, selection, visible list), the row component and the config token are not exported and cannot be imported through deep paths: the `exports` of the package only open the entry points and the stylesheets.
- Node snapshots, event payloads, template contexts and the resolved config are frozen; changing them throws a `TypeError`. Your own objects (`data`) are passed through as given and not frozen.
- The type declarations contain no internal members (members marked `@internal` are removed by `stripInternal` at build time). Members starting with `_` that are still visible at runtime are internal; do not use them.
- The elements inside a row that are not listed in [styling](#17-styling), such as the built-in icons, may change.

The public API has snapshot tests: `npm test` first compares the exported names and their built declarations with the snapshots, and exporting more or fewer symbols, or changing a declaration, fails. The same check makes sure the type declarations of the package contain the public symbols only.

## 20. Known limitations

- **Virtual scrolling is for the navigator**: the browser ignores `virtualScroll`, and sticky headers and virtual scrolling cannot be combined.
- **Virtual scrolling needs rows of one height**: a template that makes rows taller than `virtualRowHeight` is clipped.
- **Sticky headers and clipping ancestors**: see the layout restriction in [section 12](#12-sticky-headers). Tested inside a scrolling box, not with the page itself scrolling.
- **Actions are for folders**: items have no action menu; offer controls in your item template.
- **Action conditions follow `actions`**: a `when` that reads other state is evaluated again when the menu opens, but the button of a folder only appears or disappears when `actions`, the node or `readonly` change.
- **Collapsing is not animated**: revealed rows fade in, collapsed rows leave at once.
- **The stylesheet must be global**: the action menu and the dialogs are drawn outside the tree.
- **`nodes` is compared by reference**: changing an array in place does not update the tree.
- **Right-to-left layouts are not verified**: the stylesheet uses logical properties, but the expand control and the left and right arrow keys are not mirrored.
- **Server-side rendering (SSR) is not verified yet**: the code does not access the global `window` / `document` directly, and measuring, visibility detection and the action menu are skipped outside a browser, but SSR has never been run.
- **Touch**: the action menu opens from its button; there is no long-press gesture.

Design questions still under discussion are listed in [section 10.2 of the specification](../specs/tree.md#102-not-decided-yet).
