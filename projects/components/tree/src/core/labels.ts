/** Every text the tree shows or announces. Replace them to localize the tree. */
export interface MkiTreeLabels {
  /** Name of the control that opens the actions of a folder. */
  readonly actions: (folder: string) => string;
  /** Shown while the children or the next page of a folder are loading. */
  readonly loading: string;
  /** Shown when loading the children of a folder failed. */
  readonly loadError: string;
  readonly retry: string;
  /** Shown in a folder that has nothing in it. */
  readonly empty: string;
  /** Name of the control that loads the next page. */
  readonly loadMore: string;
  /** Shown at the end of a list that took more than one page to load. */
  readonly end: string;
  /** Name of the sort control. */
  readonly sort: string;
  /** Text of the sort control while nothing is chosen. Choosing it resets the sorting. */
  readonly sortDefault: string;
  /** Name of the item area of a folder. */
  readonly items: (folder: string) => string;
  /** Name of the field that renames a folder in place. */
  readonly rename: (folder: string) => string;

  /** Validation message: the name is blank. */
  readonly nameRequired: string;
  /** Validation message: the name contains one of the forbidden characters. */
  readonly nameForbidden: (characters: string) => string;
  /** Validation message: the name is longer than the limit. */
  readonly nameTooLong: (max: number) => string;
  /** Validation message: a sibling folder has this name already. */
  readonly nameDuplicate: (name: string) => string;

  /** Announced to assistive technologies when a folder starts loading. */
  readonly announceLoading: (folder: string) => string;
  /** Announced when loading the children of a folder failed. */
  readonly announceError: (folder: string) => string;
  /** Announced when the last page of a folder has arrived. */
  readonly announceEnd: (folder: string) => string;

  /** Title of the dialog that creates a folder. `parent` is `null` at the top level. */
  readonly createTitle: (parent: string | null) => string;
  /** Title of the dialog that renames a folder. */
  readonly renameTitle: (folder: string) => string;
  /** Label of the name field of the dialogs. */
  readonly nameField: string;
  /** Hint of the dialogs when the name that will be used differs from the text typed. */
  readonly nameResult: (name: string) => string;
  readonly createConfirm: string;
  readonly renameConfirm: string;
  readonly cancel: string;
}

/** @internal */
export const MKI_TREE_DEFAULT_LABELS: MkiTreeLabels = Object.freeze({
  actions: (folder: string) => `Actions for ${folder}`,
  loading: 'Loading…',
  loadError: 'Could not load.',
  retry: 'Retry',
  empty: 'This folder is empty.',
  loadMore: 'Load more',
  end: 'No more items.',
  sort: 'Sort',
  sortDefault: 'Default order',
  items: (folder: string) => `Items in ${folder}`,
  rename: (folder: string) => `Rename ${folder}`,
  nameRequired: 'Enter a name.',
  nameForbidden: (characters: string) => `A name cannot contain any of these characters: ${characters}`,
  nameTooLong: (max: number) => `A name cannot be longer than ${max} characters.`,
  nameDuplicate: (name: string) => `"${name}" already exists here.`,
  announceLoading: (folder: string) => `Loading ${folder}`,
  announceError: (folder: string) => `Could not load ${folder}`,
  announceEnd: (folder: string) => `No more items in ${folder}`,
  createTitle: (parent: string | null) => (parent === null ? 'New folder' : `New folder in ${parent}`),
  renameTitle: (folder: string) => `Rename ${folder}`,
  nameField: 'Name',
  nameResult: (name: string) => `It will be named "${name}".`,
  createConfirm: 'Create',
  renameConfirm: 'Rename',
  cancel: 'Cancel',
});
