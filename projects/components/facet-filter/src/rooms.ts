/** @internal What stands at one place of the list of facets. */
export interface Place {
  /** The identifier of the facet. */
  readonly id: string;
  /** Whether it is only the room of a facet that has nothing to show any more. */
  readonly isRoom: boolean;
}

/** @internal What changes in the list of facets before it is rendered. */
export interface RoomPlan {
  /** Facets that go away. Their room stays for now, and then closes. */
  readonly emptied: ReadonlySet<string>;
  /** Facets that would come in above the pointer. There is no room for them yet. */
  readonly waiting: ReadonlySet<string>;
}

interface Box {
  readonly isRoom: boolean;
  /** The height as the style property has it. */
  readonly height: number;
  /** From its upper edge to the one of the next place. */
  readonly extent: number;
  /** Its edges in the window. */
  readonly top: number;
  readonly bottom: number;
}

/** A step from one height to another. */
interface Move {
  readonly element: HTMLElement;
  readonly place: Place;
  readonly from: number;
  to: number;
  /** The height the facet needs. */
  readonly needed: number;
}

/** Heights and edges that differ by less are the same: a browser lays out at parts of a pixel. */
const SAME = 0.5;

const same = (a: number, b: number): boolean => Math.abs(a - b) < SAME;

const NO_PLAN: RoomPlan = { emptied: new Set(), waiting: new Set() };

const write = (element: HTMLElement, height: number): void => {
  element.style.height = `${height}px`;
  // Not `hidden`: that would make the element something to scroll, and cut off the focus rings at its sides.
  element.style.overflowY = 'clip';
};

const clear = (element: HTMLElement): void => {
  element.style.height = '';
  element.style.overflowY = '';
};

const isHeightTransition = (animation: Animation): boolean =>
  (animation as Partial<CSSTransition>).transitionProperty === 'height';

/**
 * @internal
 * The heights of the facets. While the mouse pointer rests on the component, the facets above it
 * keep their height, so that whatever is under the pointer stays there. All others take the
 * height they need, animated by the transition of the stylesheet.
 *
 * One change goes through these steps: `measure`, `plan`, rendering, `record`, `settle`.
 */
export class FacetRooms {
  /**
   * Where the mouse pointer is, from the upper edge of the window. `null`: it is not over the
   * component, or a finger or the keyboard was used since.
   */
  pointer: number | null = null;

  readonly #list: HTMLElement;
  readonly #onClosed: (id: string) => void;
  #places: readonly Place[] = [];
  #elements: readonly HTMLElement[] = [];
  #before: { readonly boxes: ReadonlyMap<string, Box>; readonly height: number; readonly scrollTop: number } | null = null;
  /** Places above the pointer that have another height than they need. */
  readonly #held = new Set<HTMLElement>();
  /** The places that waiting facets would push down. `null`: the end of the list. */
  readonly #gates = new Set<string | null>();
  /** Whether the last place is longer than it needs to be. */
  #isFilled = false;
  readonly #moving = new Map<HTMLElement, Animation>();

  /** `list` holds the facets as its children. `onClosed` is called once the room of a facet has closed. */
  constructor(list: HTMLElement, onClosed: (id: string) => void) {
    this.#list = list;
    this.#onClosed = onClosed;
  }

  /** Whether anything would change if the pointer left. */
  get isHolding(): boolean {
    return this.#held.size > 0 || this.#gates.size > 0 || this.#isFilled;
  }

  /** Whether the pointer is no longer below everything that is held for it. */
  get isReleaseDue(): boolean {
    const { pointer } = this;
    if (pointer === null || !this.isHolding) {
      return false;
    }
    const isBelow = (edge: number | undefined): boolean => edge !== undefined && edge > pointer;
    return (
      [...this.#held].some((element) => isBelow(element.getBoundingClientRect().bottom)) ||
      [...this.#gates].some((id) =>
        id === null
          ? isBelow(this.#elements.at(-1)?.getBoundingClientRect().bottom)
          : isBelow(this.#elements[this.#places.findIndex((place) => place.id === id)]?.getBoundingClientRect().top),
      )
    );
  }

  /** Whether an element lies in a place that is held. */
  holds(element: Element): boolean {
    return [...this.#held].some((place) => place.contains(element));
  }

  /** Remembers what is in the document. Changes nothing. */
  record(places: readonly Place[]): void {
    this.#places = places;
    this.#elements = [...this.#list.children] as HTMLElement[];
  }

  /** Remembers the heights as they are, before the facets are rendered again. */
  measure(): void {
    const elements = [...this.#list.children];
    const known = elements.length > 0 && sameElements(elements, this.#elements);
    const boxes = known ? this.#boxes() : null;
    this.#before = boxes && {
      boxes: new Map(boxes.map((box, index) => [this.#places[index].id, box])),
      height: this.#list.scrollHeight,
      scrollTop: this.#list.scrollTop,
    };
  }

  /** What becomes of facets that come and go, given which ones have something to show from now on. */
  plan(facets: readonly { readonly id: string; readonly isEmpty: boolean }[]): RoomPlan {
    this.#gates.clear();
    const boxes = this.#before?.boxes;
    if (!boxes || facets.every(({ isEmpty }) => isEmpty)) {
      return NO_PLAN;
    }
    const emptied = new Set<string>();
    const waiting = new Set<string>();
    facets.forEach(({ id, isEmpty }, index) => {
      if (isEmpty && boxes.has(id)) {
        emptied.add(id);
      } else if (!isEmpty && !boxes.has(id) && this.pointer !== null) {
        const next = facets.slice(index + 1).find((facet) => boxes.has(facet.id))?.id ?? null;
        const edge = next === null ? Math.max(...[...boxes.values()].map(({ bottom }) => bottom)) : boxes.get(next)!.top;
        if (edge <= this.pointer) {
          waiting.add(id);
          this.#gates.add(next);
        }
      }
    });
    return { emptied, waiting };
  }

  /**
   * Gives every place its height after rendering. `reveal` is called while all of them have the
   * height they end up with, and it may scroll.
   */
  settle(reveal: () => void): void {
    const before = this.#before;
    this.#before = null;
    this.#held.clear();
    this.#isFilled = false;
    this.#moving.clear();
    if (!before) {
      this.#elements.forEach(clear);
      reveal();
      return;
    }

    // For a moment every facet has the height it needs. The spacer makes sure that there is not
    // less to scroll meanwhile: the browser would scroll the list or the page back.
    const list = this.#list;
    const spacer = list.ownerDocument.createElement('div');
    spacer.style.flex = 'none';
    spacer.style.height = `${before.height}px`;
    list.append(spacer);
    this.#elements.forEach(clear);
    const boxes = this.#boxes() ?? [];
    const moves = boxes.map((box, index) => this.#move(index, box, before.boxes));
    const end = boxes.length && this.#endOf(boxes.at(-1)!);
    for (const { element, from, to, needed } of moves) {
      if (same(from, to) && !same(to, needed)) {
        write(element, to);
      }
    }
    // Browsers also scroll to keep in its place what the user sees.
    this.#scrollTo(before.scrollTop);
    reveal();

    const { scrollTop } = list;
    this.#fill(moves, boxes, end);
    const moving = moves.filter(({ from, to }) => !same(from, to));
    moving.forEach(({ element, from }) => write(element, from));
    spacer.remove();
    // This makes the browser lay out as well, and the transitions start from what it has laid out.
    this.#scrollTo(scrollTop);
    moving.forEach(({ element, to }) => write(element, to));
    moves.forEach((move) => this.#follow(move));
    if (!boxes.length) {
      // Hidden in the same step: nobody sees a room close.
      this.#places.filter(({ isRoom }) => isRoom).forEach(({ id }) => this.#onClosed(id));
    }
  }

  /** From which height a place goes to which. */
  #move(index: number, now: Box, boxes: ReadonlyMap<string, Box>): Move {
    const element = this.#elements[index];
    const place = this.#places[index];
    const was = boxes.get(place.id);
    const needed = place.isRoom ? 0 : now.height;
    let from = 0;
    if (was) {
      // The room of a facet includes the space after it, which goes away with the facet.
      from = was.isRoom === place.isRoom ? was.height : Math.max(0, was.extent - (now.extent - now.height));
    }
    const isAbove = !!was && this.pointer !== null && was.bottom <= this.pointer;
    if (isAbove && !same(from, needed)) {
      this.#held.add(element);
      return { element, place, from, to: from, needed };
    }
    return { element, place, from, to: needed, needed };
  }

  /**
   * Makes the last place as long as the scroll position needs it to be. With less below the
   * pointer the browser would scroll back, and move everything under the pointer. `end` is where
   * the last place ends while every place has the height it needs.
   */
  #fill(moves: readonly Move[], boxes: readonly Box[], end: number): void {
    const { scrollTop, clientHeight } = this.#list;
    if (this.pointer === null || !scrollTop || !moves.length) {
      return;
    }
    const grown = moves.reduce((sum, { to }, index) => sum + to - boxes[index].height, 0);
    const missing = scrollTop + clientHeight - (end + grown + this.#pixels(this.#list, 'paddingBottom'));
    if (missing > SAME) {
      moves.at(-1)!.to += missing;
      this.#isFilled = true;
    }
  }

  /** Where a place ends, from the start of what the list scrolls. */
  #endOf({ bottom }: Box): number {
    const list = this.#list;
    return (bottom - list.getBoundingClientRect().top) / this.#scale() - list.clientTop + list.scrollTop;
  }

  #scrollTo(top: number): void {
    // Not `scrollTop`: a stylesheet can make that a smooth movement.
    if (this.#list.scrollTop !== top) {
      this.#list.scrollTo({ top, behavior: 'instant' });
    }
  }

  /** Lets go of a place once it has the height it needs. */
  #follow({ element, place, to, needed }: Move): void {
    const done = (): void => {
      if (!same(to, needed)) {
        return;
      }
      if (place.isRoom) {
        this.#onClosed(place.id);
      } else {
        clear(element);
      }
    };
    const animation = element.getAnimations?.().find(isHeightTransition);
    if (!animation) {
      done();
      return;
    }
    this.#moving.set(element, animation);
    const finished = (): void => {
      // Another change can have taken over since.
      if (this.#moving.get(element) === animation) {
        this.#moving.delete(element);
        done();
      }
    };
    animation.finished.then(finished, finished);
  }

  /** The places as they are. `null` while they are not displayed. */
  #boxes(): readonly Box[] | null {
    const scale = this.#scale();
    const rects = this.#elements.map((element) => element.getBoundingClientRect());
    const boxes = this.#elements.map((element, index): Box => {
      const { top, bottom } = rects[index];
      return {
        isRoom: this.#places[index].isRoom,
        height: this.#pixels(element, 'height'),
        extent: ((rects[index + 1]?.top ?? bottom) - top) / scale,
        top,
        bottom,
      };
    });
    return boxes.some(({ height }) => Number.isNaN(height)) ? null : boxes;
  }

  /** The size of a pixel of the component in the window. */
  #scale(): number {
    return this.#list.getBoundingClientRect().width / this.#list.offsetWidth || 1;
  }

  #pixels(element: Element, property: 'height' | 'paddingBottom'): number {
    return parseFloat(element.ownerDocument.defaultView!.getComputedStyle(element)[property]);
  }
}

function sameElements(a: readonly Element[], b: readonly Element[]): boolean {
  return a.length === b.length && a.every((element, index) => element === b[index]);
}
