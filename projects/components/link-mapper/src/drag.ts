import { NgZone } from '@angular/core';

/** How far the pointer moves before a press becomes a drag. */
const THRESHOLD = 5;

/** @internal What happens while a pointer is followed. */
export interface DragHandlers {
  /**
   * The pointer has moved far enough. Called once, inside the Angular zone, with the place of
   * the pointer in the window. Returns whether a drag may start here.
   */
  start(x: number, y: number): boolean;
  /**
   * The pointer moved during the drag. Called outside the Angular zone: a move starts no change
   * detection, so show the result by writing to the DOM.
   */
  move(x: number, y: number): void;
  /**
   * The drag is over. Called once, inside the Angular zone. `commit` is `false` when it was
   * cancelled; the pointer may still be down then.
   */
  end(commit: boolean): void;
  /** The pointer is up again after a drag, however the drag ended. Called outside the Angular zone. */
  released(): void;
}

/** @internal A pointer that is being followed. */
export interface DragSession {
  readonly pointerType: string;
  /** Whether a drag is going on. */
  readonly dragging: boolean;
  /** Ends the drag without calling `end`. The pointer is followed until it is up. */
  abandon(): void;
  /** Stops following the pointer. No handler is called any more. */
  dispose(): void;
}

/**
 * @internal
 * Follows a pointer from `pointerdown` until it is up, and tells a drag from a press: a pointer
 * that comes up before it has moved 5 pixels calls nothing.
 *
 * With a finger or a pen the browser scrolls the list when the movement goes along it, and then
 * cancels the pointer. A movement in that direction is therefore no drag, until the pointer has
 * left the list sideways.
 */
export function trackDrag(
  down: PointerEvent,
  list: HTMLElement,
  capture: HTMLElement,
  zone: NgZone,
  handlers: DragHandlers,
): DragSession {
  const { pointerId, pointerType, clientX, clientY } = down;
  const owner = list.ownerDocument;
  let state: 'press' | 'drag' | 'over' = 'press';

  /** Whether the movement is long enough and goes towards the other list. */
  const isDrag = (event: PointerEvent): boolean => {
    const across = Math.abs(event.clientX - clientX);
    const along = Math.abs(event.clientY - clientY);
    if (Math.hypot(across, along) < THRESHOLD) {
      return false;
    }
    if (pointerType === 'mouse' || across > along) {
      return true;
    }
    const box = list.getBoundingClientRect();
    return event.clientX < box.left || event.clientX > box.right;
  };

  const follow = (event: PointerEvent): void => {
    if (state === 'press' && isDrag(event)) {
      state = 'drag';
      if (!zone.run(() => handlers.start(event.clientX, event.clientY))) {
        state = 'over';
        return;
      }
      try {
        // Moves keep arriving while the pointer is over an iframe or outside the browser window.
        capture.setPointerCapture(pointerId);
      } catch {
        // No active pointer with this id (synthetic event). The document still gets the events.
      }
    }
    if (state === 'drag') {
      handlers.move(event.clientX, event.clientY);
    }
  };

  const end = (commit: boolean): void => {
    if (state === 'drag') {
      state = 'over';
      zone.run(() => handlers.end(commit));
    }
  };

  const up = (commit: boolean): void => {
    end(commit);
    dispose();
    if (state === 'over') {
      handlers.released();
    }
  };

  const onMove = (event: PointerEvent): void => {
    if (event.pointerId !== pointerId) {
      return;
    }
    if (pointerType === 'mouse' && event.buttons === 0) {
      // The button came up where no event could tell, for example over a native menu.
      up(false);
    } else {
      follow(event);
    }
  };
  const onUp = (event: PointerEvent): void => {
    if (event.pointerId === pointerId) {
      follow(event);
      up(true);
    }
  };
  const onCancel = (event: PointerEvent): void => {
    if (event.pointerId === pointerId) {
      up(false);
    }
  };
  const onKeydown = (event: KeyboardEvent): void => {
    if (state === 'drag' && event.key === 'Escape') {
      // Ends the drag and nothing else: the key does not reach what holds the component.
      event.preventDefault();
      event.stopPropagation();
      end(false);
    }
  };
  /** The browser would select text or drag an image of a template with the same movement. */
  const onSelect = (event: Event): void => event.preventDefault();

  const listeners: Readonly<Record<string, (event: never) => void>> = {
    pointermove: onMove,
    pointerup: onUp,
    pointercancel: onCancel,
    keydown: onKeydown,
    selectstart: onSelect,
    dragstart: onSelect,
  };

  const dispose = (): void => {
    for (const [type, listener] of Object.entries(listeners)) {
      owner.removeEventListener(type, listener as EventListener, true);
    }
  };

  zone.runOutsideAngular(() => {
    for (const [type, listener] of Object.entries(listeners)) {
      owner.addEventListener(type, listener as EventListener, true);
    }
  });

  return {
    pointerType,
    get dragging() {
      return state === 'drag';
    },
    abandon: () => {
      state = 'over';
    },
    dispose,
  };
}
