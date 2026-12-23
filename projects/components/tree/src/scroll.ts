/**
 * @internal
 * The nearest ancestor that scrolls or clips its content vertically, or `null` when that is
 * the viewport. Sticky positioning and visibility detection are both relative to it.
 */
export function findScrollParent(element: Element): HTMLElement | null {
  const view = element.ownerDocument.defaultView;
  if (!view) {
    return null;
  }
  for (let parent = element.parentElement; parent; parent = parent.parentElement) {
    if (parent === element.ownerDocument.body || parent === element.ownerDocument.documentElement) {
      return null;
    }
    if (view.getComputedStyle(parent).overflowY !== 'visible') {
      return parent;
    }
  }
  return null;
}

/** @internal The first element inside `root` that takes keyboard focus. */
export function firstFocusable(root: HTMLElement): HTMLElement | null {
  const candidates = root.querySelectorAll<HTMLElement>(
    'a[href], button, input, select, textarea, [tabindex], [contenteditable]',
  );
  for (const candidate of Array.from(candidates)) {
    if (
      candidate.tabIndex >= 0 &&
      !candidate.hasAttribute('disabled') &&
      candidate.getClientRects().length > 0
    ) {
      return candidate;
    }
  }
  return null;
}
