import { LineCurve, lineCrosses, lineDistance, lineMiddle, linePath, linePoint } from './lines';

const curve = (x1: number, y1: number, x2: number, y2: number): LineCurve => ({ from: { x: x1, y: y1 }, to: { x: x2, y: y2 } });

/** The curve as the browser draws it, to check the formulas against. */
function drawn(line: LineCurve): SVGPathElement {
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', linePath(line));
  return path;
}

const CURVES = [curve(0, 20, 100, 220), curve(0, 220, 100, 20), curve(100, 10, 0, 300), curve(0, 50, 100, 50), curve(-30, -400, 140, 900)];

describe('link mapper: the curve of a line', () => {
  it('LM-70: starts and ends at the anchors and leaves both of them straight towards the other list', () => {
    expect(linePath(curve(0, 20, 100, 220))).toBe('M0 20C50 20 50 220 100 220');
    // From right to left.
    expect(linePath(curve(100, 20, 0, 220))).toBe('M100 20C50 20 50 220 0 220');
    expect(linePath(curve(0.123456, 1 / 3, 10, 2 / 3))).toBe('M0.12 0.33C5.06 0.33 5.06 0.67 10 0.67');
  });

  it('LM-61: the calculated points lie on the curve the browser draws', () => {
    for (const line of CURVES) {
      const path = drawn(line);
      const length = path.getTotalLength();
      // Every calculated point is close to a point of the drawing.
      for (const t of [0, 0.1, 0.35, 0.5, 0.8, 1]) {
        const at = linePoint(line, t);
        let least = Infinity;
        for (let step = 0; step <= 2000; step++) {
          const point = path.getPointAtLength((length * step) / 2000);
          least = Math.min(least, Math.hypot(point.x - at.x, point.y - at.y));
        }
        expect(least).withContext(`${linePath(line)} at ${t}`).toBeLessThan(0.6);
      }
    }
  });

  it('LM-61: the middle of a line is the point halfway between its ends', () => {
    for (const line of CURVES) {
      const middle = lineMiddle(line, -10000, 10000);
      expect(middle.x).toBeCloseTo((line.from.x + line.to.x) / 2, 6);
      expect(middle.y).toBeCloseTo((line.from.y + line.to.y) / 2, 6);
    }
  });

  it('LM-61: with the middle out of sight, it is the point of the line closest to it', () => {
    for (const line of [curve(0, 20, 100, 220), curve(0, 220, 100, 20), curve(100, 20, 0, 220)]) {
      for (const [top, bottom, height] of [
        [150, 400, 150],
        [0, 90, 90],
        [200, 400, 200],
        [0, 30, 30],
      ]) {
        const at = lineMiddle(line, top, bottom);
        expect(at.y).toBeCloseTo(height, 6);
        expect(lineDistance(line, at)).toBeLessThan(0.05);
      }
    }
  });

  it('LM-61: a line that ends short of the visible part gives its closest end', () => {
    const line = curve(0, 20, 100, 220);
    expect(lineMiddle(line, 300, 400)).toEqual({ x: 100, y: 220 });
    expect(lineMiddle(line, -50, 10).x).toBeCloseTo(0, 6);
    expect(lineMiddle(line, -50, 10).y).toBeCloseTo(20, 6);
    // A level line has one height only.
    expect(lineMiddle(curve(0, 50, 100, 50), 80, 90)).toEqual({ x: 50, y: 50 });
  });

  it('LM-73: a line crosses the visible part when any part of it lies there', () => {
    const line = curve(0, 100, 100, 300);
    expect(lineCrosses(line, 0, 99)).toBeFalse();
    expect(lineCrosses(line, 0, 100)).toBeTrue();
    expect(lineCrosses(line, 150, 160)).toBeTrue();
    expect(lineCrosses(line, 301, 400)).toBeFalse();
    // Both ends are out of sight, on either side of the visible part.
    expect(lineCrosses(curve(0, 900, 100, -900), 0, 400)).toBeTrue();
  });

  it('LM-53: the distance is the one to the closest point of the curve', () => {
    for (const line of CURVES) {
      const path = drawn(line);
      const length = path.getTotalLength();
      for (const point of [
        { x: 50, y: 60 },
        { x: 10, y: 200 },
        { x: 95, y: 25 },
        { x: -20, y: 120 },
      ]) {
        let least = Infinity;
        for (let step = 0; step <= 4000; step++) {
          const at = path.getPointAtLength((length * step) / 4000);
          least = Math.min(least, Math.hypot(at.x - point.x, at.y - point.y));
        }
        expect(lineDistance(line, point)).withContext(linePath(line)).toBeCloseTo(least, 0);
      }
    }
  });
});
