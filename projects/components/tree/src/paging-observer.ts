import { MkiTreeId } from './core/types';
import { findScrollParent } from './scroll';

/**
 * @internal
 * Watches the markers at the end of paged lists and reports the ones that come into view.
 *
 * Visibility detection instead of scroll events: it also fires for a list that is too short
 * to scroll, and once per crossing instead of once per scrolled pixel. The margin extends the
 * visible range downwards, so the next page is requested before the end is reached.
 */
export class TreePagingObserver {
  readonly #observers = new Map<HTMLElement | null, IntersectionObserver>();
  readonly #targets = new Map<Element, { id: MkiTreeId; root: HTMLElement | null }>();
  readonly #view: (Window & typeof globalThis) | null;
  readonly #reached: (id: MkiTreeId) => void;
  #margin: number;

  constructor(view: (Window & typeof globalThis) | null, margin: number, reached: (id: MkiTreeId) => void) {
    this.#view = view;
    this.#margin = margin;
    this.#reached = reached;
  }

  /** Changes the distance in advance. Every marker is observed again. */
  setMargin(margin: number): void {
    if (margin === this.#margin) {
      return;
    }
    this.#margin = margin;
    const targets = [...this.#targets];
    this.disconnect();
    for (const [element, { id }] of targets) {
      this.observe(element, id);
    }
  }

  observe(element: Element, id: MkiTreeId): void {
    const Observer = this.#view?.IntersectionObserver;
    if (!Observer) {
      return;
    }
    // Margins only apply to the box that actually scrolls, so that box has to be the root.
    const root = element.isConnected ? findScrollParent(element) : null;
    let observer = this.#observers.get(root);
    if (!observer) {
      observer = new Observer(
        (entries) => {
          for (const entry of entries) {
            const target = this.#targets.get(entry.target);
            if (target && entry.isIntersecting) {
              this.#reached(target.id);
            }
          }
        },
        { root, rootMargin: `0px 0px ${Math.max(0, this.#margin)}px 0px` },
      );
      this.#observers.set(root, observer);
    }
    this.#targets.set(element, { id, root });
    observer.observe(element);
  }

  unobserve(element: Element): void {
    const target = this.#targets.get(element);
    if (target) {
      this.#observers.get(target.root)?.unobserve(element);
      this.#targets.delete(element);
    }
  }

  disconnect(): void {
    for (const observer of this.#observers.values()) {
      observer.disconnect();
    }
    this.#observers.clear();
    this.#targets.clear();
  }
}
