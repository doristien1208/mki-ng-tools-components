import { DOCUMENT } from '@angular/common';
import { Injectable, NgZone, inject, signal } from '@angular/core';

export interface TocHeading {
  readonly id: string;
  readonly label: string;
}

/** Vertical offset from the viewport top where a section becomes active (below 56px navbar). */
const ACTIVATION_OFFSET = 140;

/**
 * Tracks section headings of the active documentation page for the floating right scrubber.
 *
 * Uses live document-order geometry on rAF-throttled scroll so jumping across multiple sections
 * lights up each intermediate tick smoothly in sequence and never flickers backwards.
 */
@Injectable({ providedIn: 'root' })
export class SiteTocService {
  readonly #document = inject(DOCUMENT);
  readonly #zone = inject(NgZone);

  readonly headings = signal<readonly TocHeading[]>([]);
  readonly activeId = signal<string | null>(null);

  #listening = false;
  #rafId = 0;
  #settleTimer: ReturnType<typeof setTimeout> | null = null;
  /** Target clicked via `scrollTo()`; applied on scroll settle if the section sits near page bottom. */
  #pendingTarget: string | null = null;
  /** Target locked after settling near the bottom until the user scrolls away. */
  #settledTarget: string | null = null;
  #settledScrollY = -1;

  readonly #onScroll = (): void => {
    const view = this.#document.defaultView;
    if (!view) {
      return;
    }
    if (this.#settledTarget && Math.abs(view.scrollY - this.#settledScrollY) > 12) {
      this.#settledTarget = null;
    }
    if (!this.#rafId) {
      this.#rafId = view.requestAnimationFrame(() => {
        this.#rafId = 0;
        this.#syncActive();
      });
    }
    if (this.#pendingTarget) {
      this.#scheduleSettle();
    }
  };

  readonly #onScrollEnd = (): void => {
    this.#finishPending();
  };

  setHeadings(headings: readonly TocHeading[]): void {
    this.#clearPending();
    this.headings.set(headings);
    this.activeId.set(headings[0]?.id ?? null);
    if (!headings.length) {
      this.#unlisten();
      return;
    }
    this.#listen();
    void Promise.resolve().then(() => {
      if (this.headings() === headings) {
        this.#syncActive();
      }
    });
  }

  clear(): void {
    this.#clearPending();
    this.#unlisten();
    this.headings.set([]);
    this.activeId.set(null);
  }

  scrollTo(id: string): void {
    const el = this.#document.getElementById(id);
    const view = this.#document.defaultView;
    if (!el || !view) {
      return;
    }
    this.#settledTarget = null;
    this.#pendingTarget = id;

    // Do not jump activeId ahead of the scroll: let the scroll spy advance sequentially
    // through each section on the way, then settle cleanly on `id`.
    const beforeY = view.scrollY;
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    this.#scheduleSettle();

    // If the page is already at the target scroll position (no scroll event will fire),
    // highlight the clicked section immediately.
    view.setTimeout(() => {
      if (this.#pendingTarget === id && Math.abs(view.scrollY - beforeY) < 1) {
        this.#finishPending();
      }
    }, 80);
  }

  #syncActive(): void {
    const list = this.headings();
    const view = this.#document.defaultView;
    if (!list.length || !view) {
      return;
    }
    if (this.#settledTarget) {
      this.#setActive(this.#settledTarget);
      return;
    }

    const doc = this.#document.documentElement;
    const atBottom =
      view.scrollY > 0 && view.scrollY + view.innerHeight >= doc.scrollHeight - 4;
    if (atBottom && !this.#pendingTarget) {
      this.#setActive(list[list.length - 1].id);
      return;
    }

    let current = list[0].id;
    for (const heading of list) {
      const el = this.#document.getElementById(heading.id);
      if (!el) {
        continue;
      }
      if (el.getBoundingClientRect().top <= ACTIVATION_OFFSET) {
        current = heading.id;
      } else {
        break;
      }
    }
    this.#setActive(current);
  }

  #scheduleSettle(): void {
    const view = this.#document.defaultView;
    if (!view) {
      return;
    }
    if (this.#settleTimer !== null) {
      clearTimeout(this.#settleTimer);
    }
    this.#settleTimer = setTimeout(() => {
      this.#settleTimer = null;
      this.#finishPending();
    }, 160);
  }

  #finishPending(): void {
    const target = this.#pendingTarget;
    if (!target) {
      return;
    }
    this.#pendingTarget = null;
    if (this.#settleTimer !== null) {
      clearTimeout(this.#settleTimer);
      this.#settleTimer = null;
    }
    const view = this.#document.defaultView;
    this.#settledTarget = target;
    this.#settledScrollY = view?.scrollY ?? 0;
    this.#setActive(target);
  }

  #setActive(id: string): void {
    if (this.activeId() !== id) {
      this.#zone.run(() => this.activeId.set(id));
    }
  }

  #listen(): void {
    if (this.#listening) {
      return;
    }
    const view = this.#document.defaultView;
    if (!view) {
      return;
    }
    this.#listening = true;
    this.#zone.runOutsideAngular(() => {
      view.addEventListener('scroll', this.#onScroll, { passive: true });
      view.addEventListener('resize', this.#onScroll, { passive: true });
      view.addEventListener('scrollend', this.#onScrollEnd, { passive: true });
    });
  }

  #unlisten(): void {
    if (!this.#listening) {
      return;
    }
    this.#listening = false;
    const view = this.#document.defaultView;
    if (view) {
      view.removeEventListener('scroll', this.#onScroll);
      view.removeEventListener('resize', this.#onScroll);
      view.removeEventListener('scrollend', this.#onScrollEnd);
      if (this.#rafId) {
        view.cancelAnimationFrame(this.#rafId);
        this.#rafId = 0;
      }
    }
  }

  #clearPending(): void {
    this.#pendingTarget = null;
    this.#settledTarget = null;
    this.#settledScrollY = -1;
    if (this.#settleTimer !== null) {
      clearTimeout(this.#settleTimer);
      this.#settleTimer = null;
    }
  }
}
