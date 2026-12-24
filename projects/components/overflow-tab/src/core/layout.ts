import { MkiOverflowTabId } from './types';

/**
 * How a tab is shown: in the strip with all of its parts (`'full'`), in the strip without its
 * label (`'compact'`), or in the menu of the more control (`'menu'`).
 */
export type MkiOverflowTabForm = 'full' | 'compact' | 'menu';

/** What a strategy knows about one tab. Widths are CSS pixels as measured, fractions included. */
export interface MkiOverflowTabSize {
  readonly id: MkiOverflowTabId;
  readonly selected: boolean;
  readonly disabled: boolean;
  /** Width of the tab in its full form. */
  readonly fullWidth: number;
  /** Width of the tab in its compact form, or `null` when the tab has none (it has no icon). */
  readonly compactWidth: number | null;
}

/** What a strategy receives. Frozen. Widths are CSS pixels as measured, fractions included. */
export interface MkiOverflowTabLayoutContext {
  /** The inline size the strip has for its tabs while the more control is not shown. */
  readonly availableWidth: number;
  /** The space between two tabs. */
  readonly gap: number;
  /** The room the more control takes from the tabs while it is shown. */
  readonly moreWidth: number;
  /** The tabs in the order of the list. */
  readonly tabs: readonly MkiOverflowTabSize[];
}

/** The form a strategy gives to one tab. */
export interface MkiOverflowTabPlacement {
  readonly id: MkiOverflowTabId;
  readonly form: MkiOverflowTabForm;
}

/**
 * Makes the layout plan: the form of every tab. It must not change what it receives, it must
 * give the same result for the same input, and it may be called more than once for one layout.
 *
 * The strip corrects the result instead of trusting it: a tab that is left out is shown in its
 * full form, the selected tab never goes to the menu, a tab without a compact form that is
 * asked to be compact is shown in its full form, and identifiers that match no tab are ignored.
 * When the tabs in the strip are still wider than the strip, the strip slides.
 */
export type MkiOverflowTabStrategy = (
  context: MkiOverflowTabLayoutContext,
) => readonly MkiOverflowTabPlacement[];

/**
 * @internal
 * A plan that shows more is taken only when it fits with this much room to spare, in CSS
 * pixels. Without it the plan would flip on every pixel around the point where it changes.
 */
export const OVERFLOW_TAB_SPARE = 8;

/** Measured widths are fractions of a pixel. Sums of them are compared with this tolerance. */
const TOLERANCE = 0.01;

const FORMS: ReadonlySet<unknown> = new Set<MkiOverflowTabForm>(['full', 'compact', 'menu']);

function widthOf(tab: MkiOverflowTabSize, form: MkiOverflowTabForm): number {
  return form === 'compact' && tab.compactWidth !== null ? tab.compactWidth : tab.fullWidth;
}

/**
 * @internal
 * The width a plan needs: the tabs it keeps in the strip with the spaces between them, and the
 * more control when the plan puts a tab in the menu.
 */
export function plannedWidth(
  context: MkiOverflowTabLayoutContext,
  forms: readonly MkiOverflowTabForm[],
): number {
  let width = 0;
  let count = 0;
  let menu = false;
  context.tabs.forEach((tab, index) => {
    const form = forms[index];
    if (form === 'menu') {
      menu = true;
    } else {
      width += widthOf(tab, form);
      count++;
    }
  });
  return width + context.gap * Math.max(0, count - 1) + (menu ? context.moreWidth : 0);
}

const fits = (context: MkiOverflowTabLayoutContext, forms: readonly MkiOverflowTabForm[]): boolean =>
  plannedWidth(context, forms) <= context.availableWidth + TOLERANCE;

const placements = (
  context: MkiOverflowTabLayoutContext,
  forms: readonly MkiOverflowTabForm[],
): MkiOverflowTabPlacement[] => context.tabs.map((tab, index) => ({ id: tab.id, form: forms[index] }));

/**
 * The default strategy. No tab is hidden: the tabs give up their labels in steps and keep
 * their icons. The plan is the first step that fits:
 *
 * 1. every tab in its full form;
 * 2. the selected tab in its full form, all the other tabs in their compact form;
 * 3. every tab in its compact form.
 *
 * A tab without an icon has no compact form and always shows its label. When not even the
 * last step fits, the strip slides.
 */
export function compactOverflow(): MkiOverflowTabStrategy {
  const steps: readonly ((tab: MkiOverflowTabSize) => boolean)[] = [
    () => false,
    (tab) => !tab.selected,
    () => true,
  ];
  return (context) => {
    let forms: MkiOverflowTabForm[] = [];
    for (const compact of steps) {
      forms = context.tabs.map((tab) => (tab.compactWidth !== null && compact(tab) ? 'compact' : 'full'));
      if (fits(context, forms)) {
        break;
      }
    }
    return placements(context, forms);
  };
}

/**
 * Every tab stays in the strip in its full form, and the strip slides when the tabs are wider
 * than it. Made for touch first: the strip follows the finger. The usual choice for phone
 * screens.
 */
export function slideOverflow(): MkiOverflowTabStrategy {
  return (context) => context.tabs.map((tab) => ({ id: tab.id, form: 'full' }));
}

/**
 * The tabs stay in the strip in their full form, in the order of the list, as long as they
 * fit; the others go to the menu of the more control. The selected tab always stays in the
 * strip, and the room the more control takes is counted.
 */
export function menuOverflow(): MkiOverflowTabStrategy {
  return (context) => {
    const { tabs, availableWidth, gap, moreWidth } = context;
    const everything: MkiOverflowTabForm[] = tabs.map(() => 'full');
    if (fits(context, everything)) {
      return placements(context, everything);
    }
    // The selected tab has its place first; the room that is left goes to the others in order.
    const room = availableWidth - moreWidth;
    let used = 0;
    let count = 0;
    for (const tab of tabs) {
      if (tab.selected) {
        used += tab.fullWidth + (count ? gap : 0);
        count++;
      }
    }
    let open = true;
    const forms = tabs.map((tab): MkiOverflowTabForm => {
      if (tab.selected) {
        return 'full';
      }
      const next = used + tab.fullWidth + (count ? gap : 0);
      if (open && next <= room + TOLERANCE) {
        used = next;
        count++;
        return 'full';
      }
      // The strip shows the tabs in order: nothing after the first tab that does not fit.
      open = false;
      return 'menu';
    });
    return placements(context, forms);
  };
}

/**
 * @internal
 * The form of every tab of the context, in its order: the answer of the strategy after the
 * corrections every plan gets.
 */
export function resolveForms(
  strategy: MkiOverflowTabStrategy,
  context: MkiOverflowTabLayoutContext,
): MkiOverflowTabForm[] {
  const answer: unknown = strategy(context);
  const asked = new Map<MkiOverflowTabId, unknown>();
  if (Array.isArray(answer)) {
    for (const placement of answer as readonly (MkiOverflowTabPlacement | null | undefined)[]) {
      if (placement && typeof placement === 'object' && !asked.has(placement.id)) {
        asked.set(placement.id, placement.form);
      }
    }
  }
  return context.tabs.map((tab) => correctForm(tab, asked.get(tab.id)));
}

function correctForm(tab: MkiOverflowTabSize, asked: unknown): MkiOverflowTabForm {
  if (!FORMS.has(asked) || (asked === 'menu' && tab.selected) || (asked === 'compact' && tab.compactWidth === null)) {
    return 'full';
  }
  return asked as MkiOverflowTabForm;
}

/** How much a plan shows: first the number of tabs in the strip, then the number of labels. */
function shown(forms: readonly MkiOverflowTabForm[]): readonly [number, number] {
  let strip = 0;
  let full = 0;
  for (const form of forms) {
    if (form !== 'menu') {
      strip++;
    }
    if (form === 'full') {
      full++;
    }
  }
  return [strip, full];
}

function showsMore(forms: readonly MkiOverflowTabForm[], than: readonly MkiOverflowTabForm[]): boolean {
  const [strip, full] = shown(forms);
  const [otherStrip, otherFull] = shown(than);
  return strip > otherStrip || (strip === otherStrip && full > otherFull);
}

/**
 * @internal
 * The plan to use now. A plan that shows less than the plan in use is taken at once. A plan
 * that shows more is taken only when it still fits in a strip that is `OVERFLOW_TAB_SPARE`
 * narrower; until then the plan in use stays.
 */
export function decideForms(
  strategy: MkiOverflowTabStrategy,
  context: MkiOverflowTabLayoutContext,
  inUse: ReadonlyMap<MkiOverflowTabId, MkiOverflowTabForm> | null,
): MkiOverflowTabForm[] {
  const exact = resolveForms(strategy, context);
  if (!inUse) {
    return exact;
  }
  // The plan in use, for the tabs of now: a new tab has no form yet and takes the exact one.
  const current = context.tabs.map((tab, index) => correctForm(tab, inUse.get(tab.id) ?? exact[index]));
  if (!showsMore(exact, current)) {
    return exact;
  }
  const spared = resolveForms(
    strategy,
    Object.freeze({ ...context, availableWidth: Math.max(0, context.availableWidth - OVERFLOW_TAB_SPARE) }),
  );
  if (showsMore(spared, current)) {
    return spared;
  }
  // The plan in use stays while it fits. When it no longer does, because a tab or the
  // selection changed, the plan with room to spare is the one that is known to fit.
  return fits(context, current) ? current : spared;
}
