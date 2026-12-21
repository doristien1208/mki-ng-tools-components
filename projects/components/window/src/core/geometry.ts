import {
  MkiWindowInsets,
  MkiWindowPoint,
  MkiWindowRect,
  MkiWindowResizeEdge,
  MkiWindowSize,
} from './types';

/** @internal */
export const MKI_WINDOW_NO_INSETS: MkiWindowInsets = Object.freeze({
  top: 0,
  right: 0,
  bottom: 0,
  left: 0,
});

/** @internal The part of the boundary that windows may occupy: the boundary minus the reserved insets. */
export function usableArea(bounds: MkiWindowSize, insets: MkiWindowInsets): MkiWindowRect {
  return {
    x: insets.left,
    y: insets.top,
    width: Math.max(0, bounds.width - insets.left - insets.right),
    height: Math.max(0, bounds.height - insets.top - insets.bottom),
  };
}

function clamp(value: number, min: number, max: number): number {
  // When the range is empty the lower bound wins, so the top-left corner stays reachable.
  return max < min ? min : Math.min(Math.max(value, min), max);
}

/**
 * @internal
 * Keeps a window inside the area.
 *
 * A window larger than the area cannot fit. It is then anchored to the top-left corner of the
 * area, which keeps its drag handle within reach.
 */
export function constrainPosition(
  position: MkiWindowPoint,
  size: MkiWindowSize,
  area: MkiWindowRect | null,
): MkiWindowPoint {
  if (!area) {
    return position;
  }
  const x = clamp(position.x, area.x, area.x + area.width - size.width);
  const y = clamp(position.y, area.y, area.y + area.height - size.height);
  return x === position.x && y === position.y ? position : { x, y };
}

/**
 * @internal
 * Applies the minimum and maximum size. The area is an implicit maximum, but the minimum wins
 * when the area is smaller than the minimum.
 */
export function constrainSize(
  size: MkiWindowSize,
  minSize: MkiWindowSize,
  maxSize: MkiWindowSize | null,
  area: MkiWindowRect | null,
): MkiWindowSize {
  const maxWidth = Math.min(maxSize?.width ?? Infinity, area?.width ?? Infinity);
  const maxHeight = Math.min(maxSize?.height ?? Infinity, area?.height ?? Infinity);
  const width = clamp(size.width, minSize.width, maxWidth);
  const height = clamp(size.height, minSize.height, maxHeight);
  return width === size.width && height === size.height ? size : { width, height };
}

/** @internal */
export interface MkiWindowResizeLimits {
  readonly minSize: MkiWindowSize;
  readonly maxSize: MkiWindowSize | null;
  readonly area: MkiWindowRect | null;
}

/**
 * @internal
 * Moves the given edge of a rectangle by a pointer delta.
 *
 * The opposite edge stays where it is. The result respects the size limits and never leaves
 * the area.
 */
export function resizeRect(
  start: MkiWindowRect,
  edge: MkiWindowResizeEdge,
  dx: number,
  dy: number,
  limits: MkiWindowResizeLimits,
): MkiWindowRect {
  const { minSize, maxSize, area } = limits;
  let { x, y, width, height } = start;

  if (edge.includes('e')) {
    const room = area ? area.x + area.width - start.x : Infinity;
    width = clamp(start.width + dx, minSize.width, Math.min(maxSize?.width ?? Infinity, room));
  } else if (edge.includes('w')) {
    const right = start.x + start.width;
    const room = area ? right - area.x : Infinity;
    width = clamp(start.width - dx, minSize.width, Math.min(maxSize?.width ?? Infinity, room));
    x = right - width;
  }

  if (edge.includes('s')) {
    const room = area ? area.y + area.height - start.y : Infinity;
    height = clamp(start.height + dy, minSize.height, Math.min(maxSize?.height ?? Infinity, room));
  } else if (edge.includes('n')) {
    const bottom = start.y + start.height;
    const room = area ? bottom - area.y : Infinity;
    height = clamp(start.height - dy, minSize.height, Math.min(maxSize?.height ?? Infinity, room));
    y = bottom - height;
  }

  return { x, y, width, height };
}

/** @internal */
export function samePoint(a: MkiWindowPoint, b: MkiWindowPoint): boolean {
  return a.x === b.x && a.y === b.y;
}

/** @internal */
export function sameSize(a: MkiWindowSize, b: MkiWindowSize): boolean {
  return a.width === b.width && a.height === b.height;
}
