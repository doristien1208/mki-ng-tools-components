/** Every text the component shows or announces itself. Replace them to localize the component. */
export interface MkiLinkMapperLabels {
  /** Name of the source list. The `sourcesLabel` of a component wins over it. */
  readonly sources: string;
  /** Name of the target list. The `targetsLabel` of a component wins over it. */
  readonly targets: string;
  /** Next to the name of a list: how many of its items have no link. */
  readonly unlinkedCount: (unlinked: number, total: number) => string;

  /** Name of the control for the filter. */
  readonly filter: string;
  /** The choice of the filter that shows every item. */
  readonly filterAll: string;
  /** The choice of the filter that shows only the items without a link. */
  readonly filterUnlinked: string;

  /** Hint line while nothing is selected. */
  readonly hintIdle: string;
  /** Hint line while an item is selected or a line is dragged from it. Also announced with the selection. */
  readonly hintItem: (label: string) => string;
  /**
   * Hint line while a link is selected. `removable` is `false` when one of its items is
   * disabled. Also announced with the selection.
   */
  readonly hintLink: (removable: boolean) => string;
  /** Hint line of a read-only component. */
  readonly hintReadonly: string;

  /** The number an item with more than one link shows. */
  readonly linkCount: (count: number) => string;
  /** Description of an item without a link. A sentence. */
  readonly unlinked: string;
  /** Description and tooltip of an item with links: the labels of the items it is linked with. A sentence. */
  readonly linkedWith: (partners: readonly string[]) => string;
  /** Added to the description of an item whose links differ from the original ones. A sentence. */
  readonly changed: string;
  /** Added to the description of an item that cannot be linked with the selected one. A sentence. */
  readonly unavailable: string;

  /** Name of the remove control of an item. `count` is the number of links it removes. */
  readonly removeLinks: (label: string, count: number) => string;
  /** Name of the remove control on a line. */
  readonly removeLink: (source: string, target: string) => string;

  /** A list without any item. */
  readonly noItems: string;
  /** A list that shows nothing because each of its items has a link. */
  readonly allLinked: string;

  /** Announced when an item was selected, followed by the hint line. */
  readonly announceSelected: (label: string) => string;
  /** Announced when a link was selected, followed by the hint line. */
  readonly announceLinkSelected: (source: string, target: string) => string;
  /** Announced when a link was made. `replaced` holds the labels of the links that gave way. */
  readonly announceLinked: (
    source: string,
    target: string,
    replaced: readonly { readonly source: string; readonly target: string }[],
  ) => string;
  /** Announced when links were removed. */
  readonly announceRemoved: (count: number) => string;
  /** Announced when the user tries to link two items that cannot be linked. */
  readonly announceRefused: (source: string, target: string) => string;
}

const quoted = (source: string, target: string): string => `"${source}" and "${target}"`;

/** @internal */
export const MKI_LINK_MAPPER_DEFAULT_LABELS: MkiLinkMapperLabels = Object.freeze({
  sources: 'Sources',
  targets: 'Targets',
  unlinkedCount: (unlinked: number, total: number) => `${unlinked} of ${total} not linked`,

  filter: 'Items shown',
  filterAll: 'All',
  filterUnlinked: 'Not linked',

  hintIdle: 'To link two items, press both or drag a line between them.',
  hintItem: () => 'Choose its partner in the other list.',
  hintLink: (removable: boolean) =>
    removable ? 'Press Delete or the button on the line to remove the link.' : 'This link cannot be removed.',
  hintReadonly: 'Press an item to see what it is linked with.',

  linkCount: (count: number) => String(count),
  unlinked: 'Not linked.',
  linkedWith: (partners: readonly string[]) => `Linked with ${partners.join(', ')}.`,
  changed: 'Changed.',
  unavailable: 'Cannot be linked with the selected item.',

  removeLinks: (label: string, count: number) =>
    count === 1 ? `Remove the link of "${label}"` : `Remove the ${count} links of "${label}"`,
  removeLink: (source: string, target: string) => `Remove the link between ${quoted(source, target)}`,

  noItems: 'No items.',
  allLinked: 'Every item has a link.',

  announceSelected: (label: string) => `"${label}" selected.`,
  announceLinkSelected: (source: string, target: string) => `Link between ${quoted(source, target)} selected.`,
  announceLinked: (
    source: string,
    target: string,
    replaced: readonly { readonly source: string; readonly target: string }[],
  ) =>
    [
      `Linked ${quoted(source, target)}.`,
      ...replaced.map((link) => `Removed the link between ${quoted(link.source, link.target)}.`),
    ].join(' '),
  announceRemoved: (count: number) => (count === 1 ? 'Link removed.' : `${count} links removed.`),
  announceRefused: (source: string, target: string) => `${quoted(source, target)} cannot be linked.`,
});
