import { MkiWindowInsets, MkiWindowPoint, MkiWindowRect, MkiWindowSize } from './types';

/*
 * The core does not know what a window snapshot looks like outside of it, so everything here
 * is written for any snapshot type `W`. The public types and functions, which name the
 * snapshot the window manager lists, are in `../strategies.ts`.
 */

/** @internal What a placement strategy gets to see. The context and everything in it is frozen. */
export interface MkiWindowPlacementContextOf<W> {
  /** Size of the window being placed. */
  readonly size: MkiWindowSize;
  /** Size of the boundary. */
  readonly bounds: MkiWindowSize;
  readonly insets: MkiWindowInsets;
  /** The boundary minus the insets, in host coordinates. */
  readonly area: MkiWindowRect;
  /** Windows that already exist, minimized ones included. */
  readonly windows: readonly W[];
}

/** @internal Decides where a new window goes. */
export type MkiWindowPlacementStrategyOf<W> = (
  context: MkiWindowPlacementContextOf<W>,
) => MkiWindowPoint;

/** @internal What the built-in strategies look at in an existing window: only where it is. */
interface Placed {
  readonly position: MkiWindowPoint;
}

export interface MkiCascadePlacementOptions {
  /** First slot, relative to the top-left corner of the usable area. Default `{ x: 24, y: 24 }`. */
  readonly origin?: MkiWindowPoint;
  /** Distance between two neighbouring slots. Default `{ x: 28, y: 28 }`. */
  readonly offset?: MkiWindowPoint;
}

/**
 * @internal
 * Cascade: every slot is shifted right and down from the previous one. The first slot that no
 * existing window sits on is used, so closing a window frees its slot again.
 */
export function cascadePlacement(
  options: MkiCascadePlacementOptions = {},
): MkiWindowPlacementStrategyOf<Placed> {
  const origin = options.origin ?? { x: 24, y: 24 };
  const offset = options.offset ?? { x: 28, y: 28 };

  return ({ size, area, windows }) => {
    const slot = (index: number): MkiWindowPoint => ({
      x: area.x + origin.x + index * offset.x,
      y: area.y + origin.y + index * offset.y,
    });
    const slotsAlong = (room: number, step: number): number =>
      step > 0 ? Math.floor(Math.max(0, room) / step) + 1 : Infinity;
    const slotCount = Math.max(
      1,
      Math.min(
        slotsAlong(area.width - size.width - origin.x, offset.x),
        slotsAlong(area.height - size.height - origin.y, offset.y),
        // Both offsets are zero: every slot is the same point.
        offset.x > 0 || offset.y > 0 ? Infinity : 1,
        1000,
      ),
    );
    const taken = (point: MkiWindowPoint): boolean =>
      windows.some(
        (other) =>
          Math.abs(other.position.x - point.x) < 1 && Math.abs(other.position.y - point.y) < 1,
      );

    for (let index = 0; index < slotCount; index++) {
      const candidate = slot(index);
      if (!taken(candidate)) {
        return candidate;
      }
    }
    // Every slot that fits is taken: start a second round.
    return slot(windows.length % slotCount);
  };
}

/** @internal Places the window in the middle of the usable area. */
export function centerPlacement(): MkiWindowPlacementStrategyOf<unknown> {
  return ({ size, area }) => ({
    x: area.x + (area.width - size.width) / 2,
    y: area.y + (area.height - size.height) / 2,
  });
}

export interface MkiEdgePlacementOptions {
  readonly edge: 'top' | 'right' | 'bottom' | 'left';
  /** Gap kept between the window and the usable area. Default `16`. */
  readonly margin?: number;
  /** Where the window sits along the edge. Default `center`. */
  readonly align?: 'start' | 'center' | 'end';
}

/** @internal Docks the window against one edge of the usable area, keeping a margin. */
export function edgePlacement(options: MkiEdgePlacementOptions): MkiWindowPlacementStrategyOf<unknown> {
  const margin = options.margin ?? 16;
  const align = options.align ?? 'center';

  return ({ size, area }) => {
    const along = (start: number, room: number, length: number): number => {
      switch (align) {
        case 'start':
          return start + margin;
        case 'end':
          return start + room - length - margin;
        default:
          return start + (room - length) / 2;
      }
    };
    switch (options.edge) {
      case 'top':
        return { x: along(area.x, area.width, size.width), y: area.y + margin };
      case 'bottom':
        return {
          x: along(area.x, area.width, size.width),
          y: area.y + area.height - size.height - margin,
        };
      case 'left':
        return { x: area.x + margin, y: along(area.y, area.height, size.height) };
      case 'right':
        return {
          x: area.x + area.width - size.width - margin,
          y: along(area.y, area.height, size.height),
        };
    }
  };
}
