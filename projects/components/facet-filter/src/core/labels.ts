/** Every text the component shows or announces itself. Replace them to localize the component. */
export interface MkiFacetFilterLabels {
  /** Name of the component, and the text of the toggle. The `label` of a component wins over it. */
  readonly filter: string;
  /** What the toggle shows next to the name while there is a choice. */
  readonly choiceCount: (count: number) => string;
  /** Accessible name of the toggle while there is a choice. Contains the name of the component. */
  readonly toggleName: (label: string, count: number) => string;

  /** The number an option shows. */
  readonly optionCount: (count: number) => string;
  /** Accessible name of an option while the numbers are shown. Contains the text of the option. */
  readonly optionName: (label: string, count: number) => string;

  /**
   * The button that shows all options of a facet. `hidden` is how many options it adds.
   * Assistive technologies read the heading of the facet before it.
   */
  readonly showAll: (hidden: number) => string;
  /** The same button while all options are shown. */
  readonly showFewer: string;
  /** The control that removes every choice. */
  readonly clear: string;

  /** Announced after the choices changed: how many items match. A sentence. */
  readonly announceMatches: (count: number) => string;
}

const items = (count: number): string => (count === 1 ? '1 item' : `${count} items`);

/** @internal */
export const MKI_FACET_FILTER_DEFAULT_LABELS: MkiFacetFilterLabels = Object.freeze({
  filter: 'Filter',
  choiceCount: (count: number) => String(count),
  toggleName: (label: string, count: number) => `${label}, ${count} chosen`,

  optionCount: (count: number) => String(count),
  optionName: (label: string, count: number) => `${label}, ${items(count)}`,

  showAll: (hidden: number) => `Show ${hidden} more`,
  showFewer: 'Show fewer',
  clear: 'Clear all',

  announceMatches: (count: number) => (count === 1 ? '1 item matches.' : `${count || 'No'} items match.`),
});
