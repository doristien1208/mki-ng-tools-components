import { Directive, ElementRef, InjectionToken, NgZone, inject } from '@angular/core';

import { trackPointer } from './pointer';

/** @internal What a drag handle needs from the window it moves. */
export interface MkiWindowDragTarget {
  /** Starts a pointer drag. Returns `false` when the window cannot be moved right now. */
  dragStart(): boolean;
  /**
   * Shows the window displaced by the given distance, without storing the position. Called
   * outside the Angular zone for every move of the pointer, so it must not rely on change
   * detection to show the displacement.
   */
  dragMove(dx: number, dy: number): void;
  /** Ends the drag. `commit` stores the final position, otherwise the window snaps back. */
  dragEnd(commit: boolean): void;
  /** Moves the window by one keyboard step in the given direction. */
  moveByKeyboard(directionX: number, directionY: number, large: boolean): void;
  /** Grows or shrinks the window by one keyboard step. */
  resizeByKeyboard(directionX: number, directionY: number, large: boolean): void;
}

/** @internal */
export const MKI_WINDOW_DRAG_TARGET = new InjectionToken<MkiWindowDragTarget>(
  'MKI_WINDOW_DRAG_TARGET',
);

/** Elements that keep their own pointer behaviour inside a drag handle. */
const INTERACTIVE = 'button, a[href], input, select, textarea, [contenteditable], [data-mki-no-drag]';

const ARROWS: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

/**
 * Makes an element a handle that moves its window.
 *
 * The title bar of every window is one already. Put the directive on an element inside the
 * content component to offer another handle.
 *
 * Pointer: drag the handle. Keyboard, while the handle has focus: arrow keys move the window,
 * Shift takes larger steps, Alt resizes instead of moving.
 */
@Directive({
  selector: '[mkiWindowDragHandle]',
  host: {
    tabindex: '0',
    // Without this a touch drag scrolls the page and the browser cancels the pointer.
    '[style.touch-action]': '"none"',
    '(pointerdown)': 'onPointerDown($event)',
    '(keydown)': 'onKeydown($event)',
  },
})
export class MkiWindowDragHandle {
  readonly #target = inject(MKI_WINDOW_DRAG_TARGET);
  readonly #element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  readonly #zone = inject(NgZone);

  /** @internal */
  protected onPointerDown(event: PointerEvent): void {
    if (!event.isPrimary || event.button !== 0) {
      return;
    }
    const origin = event.target as Element | null;
    const interactive = origin?.closest?.(INTERACTIVE);
    if (interactive && interactive !== this.#element && this.#element.contains(interactive)) {
      return;
    }
    if (!this.#target.dragStart()) {
      return;
    }
    // Stops text selection. It also stops the default focus change, so focus is moved by hand.
    event.preventDefault();
    this.#element.focus({ preventScroll: true });
    trackPointer(event, this.#element, this.#zone, {
      move: (dx, dy) => this.#target.dragMove(dx, dy),
      end: (commit) => this.#target.dragEnd(commit),
    });
  }

  /** @internal */
  protected onKeydown(event: KeyboardEvent): void {
    const direction = ARROWS[event.key];
    if (!direction || event.target !== this.#element || event.ctrlKey || event.metaKey) {
      return;
    }
    event.preventDefault();
    if (event.altKey) {
      this.#target.resizeByKeyboard(direction[0], direction[1], event.shiftKey);
    } else {
      this.#target.moveByKeyboard(direction[0], direction[1], event.shiftKey);
    }
  }
}
