/** @internal A place in the coordinates of the drawing: pixels from its upper left corner. */
export interface LinePoint {
  readonly x: number;
  readonly y: number;
}

/**
 * @internal
 * A line from one anchor to another: a cubic curve that leaves both ends horizontally. Its
 * control points are halfway between the ends, each at the height of its own end, so the curve
 * never turns back, neither sideways nor up and down.
 */
export interface LineCurve {
  readonly from: LinePoint;
  readonly to: LinePoint;
}

const round = (value: number): number => Math.round(value * 100) / 100;

/** @internal The curve as the `d` attribute of an SVG path. */
export function linePath({ from, to }: LineCurve): string {
  const middle = round((from.x + to.x) / 2);
  return `M${round(from.x)} ${round(from.y)}C${middle} ${round(from.y)} ${middle} ${round(to.y)} ${round(to.x)} ${round(to.y)}`;
}

/** @internal The point of the curve at `t`, from 0 at the one end to 1 at the other. */
export function linePoint({ from, to }: LineCurve, t: number): LinePoint {
  const rest = 1 - t;
  // The share of each end: the control points add to the height of their own end.
  const height = t * t * (3 - 2 * t);
  // Both control points are at the middle.
  const middle = 3 * rest * t;
  return {
    x: rest * rest * rest * from.x + middle * ((from.x + to.x) / 2) + t * t * t * to.x,
    y: from.y + (to.y - from.y) * height,
  };
}

/** @internal Whether any part of the curve lies between two heights. */
export function lineCrosses({ from, to }: LineCurve, top: number, bottom: number): boolean {
  return Math.min(from.y, to.y) <= bottom && Math.max(from.y, to.y) >= top;
}

/**
 * @internal
 * The middle of the curve, or the point closest to it between two heights when the middle is
 * outside of them. Without any such point it is the end that comes closest.
 */
export function lineMiddle(curve: LineCurve, top: number, bottom: number): LinePoint {
  const { from, to } = curve;
  const middle = (from.y + to.y) / 2;
  const height = Math.min(Math.max(middle, top), bottom);
  if (height === middle || from.y === to.y) {
    return linePoint(curve, 0.5);
  }
  const share = Math.min(1, Math.max(0, (height - from.y) / (to.y - from.y)));
  // The inverse of 3t^2 - 2t^3 between 0 and 1.
  return linePoint(curve, 0.5 - Math.sin(Math.asin(1 - 2 * share) / 3));
}

const STEPS = 24;

/** @internal How far a point is from the closest point of the curve. */
export function lineDistance(curve: LineCurve, point: LinePoint): number {
  const distance = (t: number): number => {
    const at = linePoint(curve, t);
    return Math.hypot(at.x - point.x, at.y - point.y);
  };
  let best = 0;
  let least = distance(0);
  for (let step = 1; step <= STEPS; step++) {
    const next = distance(step / STEPS);
    if (next < least) {
      least = next;
      best = step / STEPS;
    }
  }
  // Closes in on the best of the steps, from half a step away on either side.
  for (let reach = 0.5 / STEPS; reach > 1e-4; reach /= 2) {
    for (const t of [best - reach, best + reach]) {
      if (t >= 0 && t <= 1) {
        const next = distance(t);
        if (next < least) {
          least = next;
          best = t;
        }
      }
    }
  }
  return least;
}
