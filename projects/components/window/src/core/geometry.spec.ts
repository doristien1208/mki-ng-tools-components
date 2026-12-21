import { constrainPosition, constrainSize, resizeRect, usableArea } from './geometry';
import { MKI_WINDOW_RESIZE_EDGES, MkiWindowRect, MkiWindowResizeEdge } from './types';

const AREA: MkiWindowRect = { x: 0, y: 0, width: 1000, height: 800 };
const START: MkiWindowRect = { x: 300, y: 200, width: 400, height: 300 };
const LIMITS = { minSize: { width: 200, height: 150 }, maxSize: null, area: AREA };

describe('window geometry (no rendering)', () => {
  it('W-50: each of the eight edges moves only its own sides', () => {
    const expected: Record<MkiWindowResizeEdge, MkiWindowRect> = {
      n: { x: 300, y: 180, width: 400, height: 320 },
      ne: { x: 300, y: 180, width: 430, height: 320 },
      e: { x: 300, y: 200, width: 430, height: 300 },
      se: { x: 300, y: 200, width: 430, height: 280 },
      s: { x: 300, y: 200, width: 400, height: 280 },
      sw: { x: 330, y: 200, width: 370, height: 280 },
      w: { x: 330, y: 200, width: 370, height: 300 },
      nw: { x: 330, y: 180, width: 370, height: 320 },
    };
    for (const edge of MKI_WINDOW_RESIZE_EDGES) {
      expect(resizeRect(START, edge, 30, -20, LIMITS)).withContext(edge).toEqual(expected[edge]);
    }
  });

  it('W-51: resizing stops at the minimum and the maximum, keeping the opposite edge fixed', () => {
    expect(resizeRect(START, 'e', -9999, 0, LIMITS)).toEqual({ ...START, width: 200 });
    // Shrinking from the left: the right edge (x 700) must not move.
    expect(resizeRect(START, 'w', 9999, 0, LIMITS)).toEqual({ ...START, x: 500, width: 200 });
    expect(resizeRect(START, 'n', 0, 9999, LIMITS)).toEqual({ ...START, y: 350, height: 150 });

    const capped = { ...LIMITS, maxSize: { width: 450, height: 320 } };
    expect(resizeRect(START, 'se', 9999, 9999, capped)).toEqual({ ...START, width: 450, height: 320 });
    expect(resizeRect(START, 'nw', -9999, -9999, capped)).toEqual({
      x: 250,
      y: 180,
      width: 450,
      height: 320,
    });
  });

  it('W-52: resizing stops at the boundary on every side', () => {
    expect(resizeRect(START, 'se', 9999, 9999, LIMITS)).toEqual({ ...START, width: 700, height: 600 });
    expect(resizeRect(START, 'nw', -9999, -9999, LIMITS)).toEqual({
      x: 0,
      y: 0,
      width: 700,
      height: 500,
    });

    const inset = usableArea({ width: 1000, height: 800 }, { top: 50, right: 100, bottom: 0, left: 0 });
    expect(resizeRect(START, 'ne', 9999, -9999, { ...LIMITS, area: inset })).toEqual({
      x: 300,
      y: 50,
      width: 600,
      height: 450,
    });
  });

  it('W-41: constrainPosition keeps a window inside the area, or anchors it top-left when too large', () => {
    const size = { width: 400, height: 300 };
    expect(constrainPosition({ x: -10, y: 900 }, size, AREA)).toEqual({ x: 0, y: 500 });
    expect(constrainPosition({ x: 50, y: 50 }, { width: 1200, height: 900 }, AREA)).toEqual({
      x: 0,
      y: 0,
    });
    const inside = { x: 10, y: 10 };
    expect(constrainPosition(inside, size, AREA)).toBe(inside);
    expect(constrainPosition(inside, size, null)).toBe(inside);
  });

  it('W-51: constrainSize lets the minimum win when the area is smaller than the minimum', () => {
    const tiny: MkiWindowRect = { x: 0, y: 0, width: 120, height: 100 };
    expect(constrainSize({ width: 400, height: 300 }, LIMITS.minSize, null, tiny)).toEqual({
      width: 200,
      height: 150,
    });
  });
});
