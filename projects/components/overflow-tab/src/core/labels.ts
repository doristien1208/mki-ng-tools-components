/** Every text the strip shows or announces itself. Replace them to localize the strip. */
export interface MkiOverflowTabLabels {
  /** Name of the more control. `count` is the number of tabs in its menu. */
  readonly more: (count: number) => string;
  /** The text the more control shows. `count` is the number of tabs in its menu. */
  readonly moreCount: (count: number) => string;
  /** Name of the menu of the more control. */
  readonly menu: string;
  /** Name of the edge button that slides the strip towards its start. */
  readonly edgeStart: string;
  /** Name of the edge button that slides the strip towards its end. */
  readonly edgeEnd: string;
}

/** @internal */
export const MKI_OVERFLOW_TAB_DEFAULT_LABELS: MkiOverflowTabLabels = Object.freeze({
  more: (count: number) => (count === 1 ? '1 more tab' : `${count} more tabs`),
  moreCount: (count: number) => `+${count}`,
  menu: 'More tabs',
  edgeStart: 'Show the tabs before',
  edgeEnd: 'Show the tabs after',
});
