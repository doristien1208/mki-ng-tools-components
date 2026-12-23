import { findScrollParent } from './scroll';

/** @internal A header that may stay in view, and the first row after its folder. */
export interface TreeStickyTarget {
  readonly element: HTMLElement;
  readonly level: number;
  /** The row that follows the last row of the folder, or `null` at the end of the list. */
  readonly end: HTMLElement | null;
}

interface Entry extends TreeStickyTarget {
  /** Where the header sticks: the summed height of the sticky headers of its ancestors. */
  base: number;
  height: number;
  /** Top of the header in the normal flow, relative to the list. */
  top: number;
  /** Top of the first row after the folder, relative to the list. */
  endTop: number;
  applied: string;
}

/**
 * @internal
 * Keeps the headers of the first levels in view while their folder scrolls by.
 *
 * The rows of the tree are siblings, so `position: sticky` alone would keep a header in view
 * long after its folder has left. Sticky positioning still does the pinning (it never lags
 * behind the scroll position); this class adds what the flat structure lacks: the offset that
 * stacks a header below the headers of its ancestors, and the release of a header once the
 * end of its folder reaches it.
 *
 * Everything is measured: offsets come from the real heights, and they are measured again
 * whenever a header or the list changes size.
 */
export class TreeStickyController {
  readonly #list: HTMLElement;
  readonly #view: Window & typeof globalThis;
  #entries: Entry[] = [];
  #scroller: HTMLElement | null = null;
  #resizeObserver: ResizeObserver | null = null;
  #frame = 0;
  #measurePending = false;

  readonly #onScroll = (event: Event): void => {
    const target = event.target as Node | null;
    if (this.#entries.length && target && (target === this.#list.ownerDocument || target.contains(this.#list))) {
      this.#schedule(false);
    }
  };

  readonly #onResize = (): void => this.#schedule(true);

  constructor(list: HTMLElement, view: Window & typeof globalThis) {
    this.#list = list;
    this.#view = view;
    // Scroll events do not bubble. Capturing on the document sees every scroll container.
    list.ownerDocument.addEventListener('scroll', this.#onScroll, { capture: true, passive: true });
    view.addEventListener('resize', this.#onResize, { passive: true });
    if (view.ResizeObserver) {
      this.#resizeObserver = new view.ResizeObserver(this.#onResize);
    }
  }

  /** Replaces the headers to keep in view, in document order. */
  setTargets(targets: readonly TreeStickyTarget[]): void {
    const kept = new Set(targets.map((target) => target.element));
    for (const entry of this.#entries) {
      if (!kept.has(entry.element)) {
        this.#clear(entry.element);
      }
    }
    this.#resizeObserver?.disconnect();
    this.#resizeObserver?.observe(this.#list);
    this.#entries = targets.map((target) => {
      this.#resizeObserver?.observe(target.element);
      return { ...target, base: 0, height: 0, top: 0, endTop: 0, applied: '' };
    });
    this.measure();
  }

  /** Measures every header again and positions them. */
  measure(): void {
    this.#measurePending = false;
    if (!this.#entries.length) {
      return;
    }
    this.#scroller = findScrollParent(this.#list);
    // Measured in the normal flow: a header that is stuck reports where it is stuck.
    for (const entry of this.#entries) {
      entry.element.style.position = 'relative';
      entry.element.style.top = '';
      entry.applied = '';
    }
    const list = this.#list.getBoundingClientRect();
    const stack: Entry[] = [];
    for (const entry of this.#entries) {
      const box = entry.element.getBoundingClientRect();
      entry.top = box.top - list.top;
      entry.height = box.height;
      entry.endTop = entry.end ? entry.end.getBoundingClientRect().top - list.top : list.height;
      while (stack.length && stack[stack.length - 1].level >= entry.level) {
        stack.pop();
      }
      const parent = stack[stack.length - 1];
      entry.base = parent ? parent.base + parent.height : 0;
      stack.push(entry);
    }
    this.#apply();
  }

  destroy(): void {
    this.#list.ownerDocument.removeEventListener('scroll', this.#onScroll, { capture: true });
    this.#view.removeEventListener('resize', this.#onResize);
    this.#resizeObserver?.disconnect();
    if (this.#frame) {
      this.#view.cancelAnimationFrame(this.#frame);
    }
    for (const entry of this.#entries) {
      this.#clear(entry.element);
    }
    this.#entries = [];
  }

  #schedule(measure: boolean): void {
    this.#measurePending ||= measure;
    if (this.#frame) {
      return;
    }
    this.#frame = this.#view.requestAnimationFrame(() => {
      this.#frame = 0;
      if (this.#measurePending) {
        this.measure();
      } else {
        this.#apply();
      }
    });
  }

  #clear(element: HTMLElement): void {
    element.style.position = '';
    element.style.top = '';
    element.style.zIndex = '';
    element.removeAttribute('data-stuck');
  }

  /** Positions every header for the current scroll position. Reads two boxes, writes on change. */
  #apply(): void {
    const scroller = this.#scroller;
    const edge = scroller ? scroller.getBoundingClientRect().top + scroller.clientTop : 0;
    // Where the top edge of the scrolling box is, in the coordinates of the list.
    const line = edge - this.#list.getBoundingClientRect().top;
    for (const entry of this.#entries) {
      const room = entry.endTop - line;
      let applied: string;
      if (room <= entry.base) {
        // The folder has scrolled past the place where its header would stick.
        applied = 'released';
      } else {
        // While the end of the folder passes, it pushes the header out.
        applied = String(Math.min(entry.base, room - entry.height));
      }
      const stuck = applied !== 'released' && entry.top - line < Number(applied);
      const state = `${applied}|${stuck}`;
      if (state === entry.applied) {
        continue;
      }
      entry.applied = state;
      const style = entry.element.style;
      if (applied === 'released') {
        style.position = 'relative';
        style.top = '';
      } else {
        style.position = 'sticky';
        style.top = `${applied}px`;
      }
      // Headers of shallower levels cover headers of deeper levels.
      style.zIndex = `calc(var(--mki-tree-sticky-z, 20) - ${entry.level})`;
      entry.element.toggleAttribute('data-stuck', stuck);
    }
  }
}
