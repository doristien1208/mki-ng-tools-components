/** @internal */
export interface PointerSessionHandlers {
  /** Called for every move, with the distance travelled since the session started. */
  move(dx: number, dy: number): void;
  /** Called once. `commit` is `false` when the gesture was cancelled. */
  end(commit: boolean): void;
}

/**
 * @internal
 * Follows one pointer from `pointerdown` until it is released.
 *
 * The pointer is captured, so moves keep arriving while it is outside the element, over an
 * iframe or outside the browser window. Works for mouse, touch and pen alike.
 */
export function trackPointer(
  start: PointerEvent,
  element: HTMLElement,
  handlers: PointerSessionHandlers,
): void {
  const { pointerId, clientX, clientY } = start;
  let done = false;

  const onMove = (event: PointerEvent): void => {
    if (event.pointerId === pointerId) {
      handlers.move(event.clientX - clientX, event.clientY - clientY);
    }
  };
  const finish = (commit: boolean): void => {
    if (done) {
      return;
    }
    done = true;
    element.removeEventListener('pointermove', onMove);
    element.removeEventListener('pointerup', onUp);
    element.removeEventListener('pointercancel', onCancel);
    element.removeEventListener('lostpointercapture', onLost);
    try {
      element.releasePointerCapture(pointerId);
    } catch {
      // The capture is already gone.
    }
    handlers.end(commit);
  };
  const onUp = (event: PointerEvent): void => {
    if (event.pointerId === pointerId) {
      onMove(event);
      finish(true);
    }
  };
  const onCancel = (event: PointerEvent): void => {
    if (event.pointerId === pointerId) {
      finish(false);
    }
  };
  const onLost = (event: PointerEvent): void => {
    if (event.pointerId === pointerId) {
      finish(true);
    }
  };

  element.addEventListener('pointermove', onMove);
  element.addEventListener('pointerup', onUp);
  element.addEventListener('pointercancel', onCancel);
  element.addEventListener('lostpointercapture', onLost);
  try {
    element.setPointerCapture(pointerId);
  } catch {
    // No active pointer with this id (synthetic event). Events sent to the element still work.
  }
}
