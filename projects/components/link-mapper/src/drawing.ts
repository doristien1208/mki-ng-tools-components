import { LineCurve, LinePoint, lineCrosses, lineDistance, lineMiddle, linePath } from './core/lines';
import { SIDES, otherSide } from './core/links';
import { MkiLinkMapperSide } from './core/types';

const SVG = 'http://www.w3.org/2000/svg';

/** How far lines may reach out of the gutter sideways: to the anchors, wherever these are. */
const REACH = 10000;

/** @internal A line to draw, between two items named by their place among the items shown. */
export interface Line {
  readonly key: string;
  readonly source: number;
  readonly target: number;
  readonly changed: boolean;
  /** Its link is selected. */
  readonly selected: boolean;
  /** One of its items is selected. */
  readonly partner: boolean;
}

/** A line in the document. */
interface DrawnLine {
  readonly path: SVGPathElement;
  curve: LineCurve;
  d: string;
}

const flag = (element: Element, name: string, on: boolean): void => {
  if (element.hasAttribute(name) !== on) {
    element.toggleAttribute(name, on);
  }
};

/**
 * @internal
 * Draws the lines over the gutter. It writes to the document itself, so that a scroll step or a
 * move of the pointer needs no change detection.
 *
 * All places are in the coordinates of the drawing: CSS pixels from the upper left corner of the
 * gutter, before any transform of an ancestor. The anchors are measured once, together with how
 * far their list was scrolled. Scrolling only shifts them.
 */
export class LinkDrawing {
  readonly #svg: SVGSVGElement;
  readonly #lists: Readonly<Record<MkiLinkMapperSide, HTMLElement>>;
  /** Cuts the lines off at the top and the bottom of the gutter. */
  readonly #plain: SVGGElement;
  readonly #marked: SVGGElement;
  readonly #lines = new Map<string, DrawnLine>();
  /** The line of a drag. */
  #loose: SVGPathElement | null = null;
  #anchors: Readonly<Record<MkiLinkMapperSide, readonly LinePoint[]>> = { source: [], target: [] };
  /** The height of the gutter. Zero while the component is not displayed. */
  #height = 0;
  #scale: LinePoint = { x: 1, y: 1 };
  #near: string | null = null;

  constructor(svg: SVGSVGElement, lists: Readonly<Record<MkiLinkMapperSide, HTMLElement>>) {
    this.#svg = svg;
    this.#lists = lists;
    const clip = this.#create('svg', { x: -REACH, y: 0, width: 2 * REACH, height: '100%', overflow: 'hidden' });
    const shift = this.#create('g', { transform: `translate(${REACH} 0)` });
    this.#plain = this.#create('g', {});
    this.#marked = this.#create('g', { 'stroke-width': 4 });
    shift.append(this.#plain, this.#marked);
    clip.append(shift);
    svg.replaceChildren(clip);
  }

  /** Reads where the anchors are. */
  measure(): void {
    const svg = this.#svg;
    const box = svg.getBoundingClientRect();
    const style = svg.ownerDocument.defaultView!.getComputedStyle(svg);
    // Inside a scaled ancestor a distance on the screen is not one of the drawing.
    this.#scale = { x: box.width / parseFloat(style.width) || 1, y: box.height / parseFloat(style.height) || 1 };
    this.#height = box.height / this.#scale.y;
    const anchors: Record<MkiLinkMapperSide, readonly LinePoint[]> = { source: [], target: [] };
    for (const side of SIDES) {
      const list = this.#lists[side];
      const { scrollLeft, scrollTop } = list;
      const listBox = list.getBoundingClientRect();
      const beforeGutter = listBox.left + listBox.right < box.left + box.right;
      anchors[side] = Array.from(list.children, (item) => {
        let at = item.lastElementChild?.getBoundingClientRect();
        let x: number;
        if (at && at.width > 0 && at.height > 0) {
          x = (at.left + at.right) / 2;
        } else {
          // The stylesheet leaves out the anchor.
          at = item.getBoundingClientRect();
          x = beforeGutter ? at.right : at.left;
        }
        const { x: left, y: top } = this.#toDrawing(box, x, (at.top + at.bottom) / 2);
        return { x: left + scrollLeft, y: top + scrollTop };
      });
    }
    this.#anchors = anchors;
  }

  /** Draws the lines that cross the gutter, and takes all others out of the document. */
  draw(lines: readonly Line[]): void {
    const shift = this.#shift();
    const gone = new Set(this.#lines.keys());
    for (const line of lines) {
      const from = this.#anchorAt('source', line.source, shift);
      const to = this.#anchorAt('target', line.target, shift);
      if (!from || !to || !this.#height || !lineCrosses({ from, to }, 0, this.#height)) {
        continue;
      }
      gone.delete(line.key);
      const curve = { from, to };
      const d = linePath(curve);
      let drawn = this.#lines.get(line.key);
      if (!drawn) {
        drawn = { path: this.#create('path', { class: 'mki-link-mapper-line', d }), curve, d };
        this.#lines.set(line.key, drawn);
      } else if (drawn.d !== d) {
        drawn.path.setAttribute('d', d);
        drawn.d = d;
      }
      drawn.curve = curve;
      const { path } = drawn;
      flag(path, 'data-changed', line.changed);
      flag(path, 'data-selected', line.selected);
      flag(path, 'data-partner', line.partner);
      flag(path, 'data-near', line.key === this.#near);
      // Marked lines are drawn above the others.
      const group = line.selected || line.partner ? this.#marked : this.#plain;
      if (path.parentNode !== group) {
        group.append(path);
      }
    }
    for (const key of gone) {
      this.#lines.get(key)!.path.remove();
      this.#lines.delete(key);
    }
  }

  /** The line within `reach` of a place in the window that is closest to it. */
  closest(clientX: number, clientY: number, reach: number): string | null {
    const point = this.#toDrawing(this.#svg.getBoundingClientRect(), clientX, clientY);
    let closest: string | null = null;
    let least = reach;
    for (const [key, { curve }] of this.#lines) {
      if (!lineCrosses(curve, point.y - reach, point.y + reach)) {
        continue;
      }
      const distance = lineDistance(curve, point);
      if (distance <= least) {
        least = distance;
        closest = key;
      }
    }
    return closest;
  }

  /** Marks the line a press would select, or none. */
  markNear(key: string | null): void {
    if (key === this.#near) {
      return;
    }
    this.#lines.get(this.#near ?? '')?.path.removeAttribute('data-near');
    this.#near = key;
    this.#lines.get(key ?? '')?.path.setAttribute('data-near', '');
  }

  /**
   * The middle of a line, or the point of it closest to the middle that keeps `margin` to the
   * top and the bottom of the gutter. `null` when the line does not cross the gutter.
   */
  middleOf(key: string, margin: number): LinePoint | null {
    const line = this.#lines.get(key);
    return line ? lineMiddle(line.curve, margin, this.#height - margin) : null;
  }

  /**
   * Draws the line of a drag from an item to `partner`, the item of the other list that a release
   * would link. While there is none (-1), the line runs to a place in the window.
   */
  drawLoose(side: MkiLinkMapperSide, index: number, partner: number, clientX: number, clientY: number): void {
    const from = this.#looseEnd(side, index);
    if (!from) {
      this.clearLoose();
      return;
    }
    const to =
      this.#looseEnd(otherSide(side), partner) ??
      this.#toDrawing(this.#svg.getBoundingClientRect(), clientX, clientY);
    if (!this.#loose) {
      this.#loose = this.#create('path', { class: 'mki-link-mapper-line', 'data-temporary': '' });
      this.#svg.append(this.#loose);
    }
    this.#loose.setAttribute('d', linePath({ from, to }));
  }

  clearLoose(): void {
    this.#loose?.remove();
    this.#loose = null;
  }

  /** The anchor of an item, or the edge it is behind while it is scrolled out of view. */
  #looseEnd(side: MkiLinkMapperSide, index: number): LinePoint | null {
    const anchor = this.#anchorAt(side, index, this.#shift());
    return anchor && { x: anchor.x, y: Math.min(Math.max(anchor.y, 0), this.#height) };
  }

  /** How far the lists are scrolled. */
  #shift(): Readonly<Record<MkiLinkMapperSide, LinePoint>> {
    const { source, target } = this.#lists;
    return {
      source: { x: source.scrollLeft, y: source.scrollTop },
      target: { x: target.scrollLeft, y: target.scrollTop },
    };
  }

  #anchorAt(
    side: MkiLinkMapperSide,
    index: number,
    shift: Readonly<Record<MkiLinkMapperSide, LinePoint>>,
  ): LinePoint | null {
    const anchor = this.#anchors[side][index];
    return anchor ? { x: anchor.x - shift[side].x, y: anchor.y - shift[side].y } : null;
  }

  #toDrawing(box: DOMRect, clientX: number, clientY: number): LinePoint {
    return { x: (clientX - box.left) / this.#scale.x, y: (clientY - box.top) / this.#scale.y };
  }

  #create<K extends keyof SVGElementTagNameMap>(name: K, attributes: Record<string, string | number>): SVGElementTagNameMap[K] {
    const element = this.#svg.ownerDocument.createElementNS(SVG, name);
    for (const [key, value] of Object.entries(attributes)) {
      element.setAttribute(key, String(value));
    }
    return element;
  }
}
