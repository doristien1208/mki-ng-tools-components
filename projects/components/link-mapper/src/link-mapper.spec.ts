import { MediaMatcher } from '@angular/cdk/layout';
import {
  AfterViewInit,
  Component,
  Directive,
  ElementRef,
  EnvironmentProviders,
  NgZone,
  PLATFORM_ID,
  Provider,
  ViewEncapsulation,
  inject,
  input,
  provideExperimentalZonelessChangeDetection,
  signal,
  viewChild,
} from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideMkiLinkMapperConfig } from './config';
import { MkiLinkMapperLabels } from './core/labels';
import {
  MkiLinkMapperCanLink,
  MkiLinkMapperCanLinkContext,
  MkiLinkMapperEdit,
  MkiLinkMapperFilter,
  MkiLinkMapperItem,
  MkiLinkMapperItems,
  MkiLinkMapperLimit,
  MkiLinkMapperLink,
  MkiLinkMapperLinks,
  MkiLinkMapperSelection,
  MkiLinkMapperSide,
} from './core/types';
import { LinkDrawing } from './drawing';
import { MkiLinkMapper } from './link-mapper';
import { MkiLinkMapperEmptyTemplate, MkiLinkMapperItemTemplate } from './templates';

// ------------------------------------------------------------------ fixtures

interface Item extends MkiLinkMapperItem {
  readonly group?: string;
}

interface Link extends MkiLinkMapperLink {
  readonly note?: string;
}

/** Items with the given labels. The identifier is the first letter, so `Alpha` is `a`. */
const named = (labels: string): Item[] => labels.split(' ').map((label) => ({ id: label[0].toLowerCase(), label }));

/** Six items for each list. No letter appears twice, so one letter names an item of either list. */
const SOURCES = 'Alpha Bravo Charlie Delta Echo Foxtrot';
const TARGETS = 'Uniform Victor Whiskey Xray Yankee Zulu';

/** The links of a text like `a-x b-y`. */
const links = (pairs: string): Link[] =>
  pairs
    .split(' ')
    .filter(Boolean)
    .map((pair) => ({ source: pair[0], target: pair[2] }));

/** Links as a text like `a-x b-y`. */
const pairs = (given: readonly MkiLinkMapperLink[]): string => given.map((link) => `${link.source}-${link.target}`).join(' ');

/** Items `0`, `1`, … labelled `Source 1`, `Source 2`, … */
const many = (name: string, count: number): Item[] =>
  Array.from({ length: count }, (_, index) => ({ id: index, label: `${name} ${index + 1}` }));

/** Stands in for the media queries of the device. Without animations a test can check the scrolling at once. */
class FakeMedia {
  reduce = true;

  matchMedia(query: string): MediaQueryList {
    const media = this;
    return {
      media: query,
      get matches(): boolean {
        return media.reduce;
      },
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    } as unknown as MediaQueryList;
  }
}

/** Takes the focus once it is shown, like a field that waits to be filled in. */
@Directive({ selector: '[takesFocus]' })
class TakesFocus implements AfterViewInit {
  readonly takesFocus = input(false);
  readonly #element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  ngAfterViewInit(): void {
    if (this.takesFocus()) {
      this.#element.focus();
    }
  }
}

@Component({
  imports: [MkiLinkMapper, MkiLinkMapperEmptyTemplate, MkiLinkMapperItemTemplate, TakesFocus],
  // At the top of the window, whatever the test runner shows above: what lies outside of the
  // window cannot be found by its place.
  styles: `
    :host { position: fixed; top: 0; left: 0; }
    .scroller { position: relative; }
    .frame { transform-origin: 0 0; --mki-link-mapper-duration: 0s; }
  `,
  template: `
    <button class="before">before</button>
    <div class="scroller" [style.height.px]="scrollerHeight()" [style.overflow]="scrollerHeight() === null ? null : 'auto'">
      <div [style.height.px]="spacer()"></div>
      <div class="frame" [attr.dir]="dir()" [style.width.px]="width()" [style.transform]="transform()">
        <mki-link-mapper
          #mapper="mkiLinkMapper"
          [style.height.px]="height()"
          [label]="label()"
          [sources]="sources()"
          [targets]="targets()"
          [links]="links()"
          [original]="original()"
          [linksPerSource]="linksPerSource()"
          [linksPerTarget]="linksPerTarget()"
          [canLink]="canLink()"
          [filter]="filter()"
          [filterControl]="filterControl()"
          [hint]="hint()"
          [readonly]="readonly()"
          [sourcesLabel]="sourcesLabel()"
          [targetsLabel]="targetsLabel()"
          (linksChange)="onLinks($event)"
          (edit)="onEdit($event)"
          (filterChange)="onFilter($event)"
          (selectionChange)="onSelection($event)"
        >
          @if (itemTemplate()) {
            <ng-template mkiLinkMapperItem let-item let-side="side" let-partners="partners" let-changed="changed">
              <span class="own">{{ item.label }} {{ side }} {{ item.group }} [{{ names(partners) }}] {{ changed }}</span>
              <button type="button" class="own-button" (click)="own.push(item.id)"><i>go</i></button>
              <input class="own-field" [takesFocus]="item.id === waiting()" />
              <a class="own-link" href="#none" (click)="$event.preventDefault(); own.push(item.id)">more</a>
            </ng-template>
          }
          @if (emptyTemplate()) {
            <ng-template mkiLinkMapperEmpty let-side let-reason="reason"><b class="own-empty">{{ side }} {{ reason }}</b></ng-template>
          }
        </mki-link-mapper>
      </div>
      <div [style.height.px]="spacer()"></div>
    </div>
    <button class="after">after</button>
    <span class="checks">{{ check() }}</span>
  `,
})
class Host {
  readonly width = signal(600);
  readonly height = signal<number | null>(null);
  readonly dir = signal<'ltr' | 'rtl' | null>(null);
  readonly transform = signal<string | null>(null);
  readonly spacer = signal(0);
  readonly scrollerHeight = signal<number | null>(null);
  readonly label = signal<string | undefined>('Mapping');
  readonly sources = signal<MkiLinkMapperItems<Item> | null | undefined>(named(SOURCES));
  readonly targets = signal<MkiLinkMapperItems<Item> | null | undefined>(named(TARGETS));
  readonly links = signal<MkiLinkMapperLinks | null | undefined>(undefined);
  readonly original = signal<MkiLinkMapperLinks | null | undefined>(undefined);
  readonly linksPerSource = signal<MkiLinkMapperLimit | undefined>(undefined);
  readonly linksPerTarget = signal<MkiLinkMapperLimit | undefined>(undefined);
  readonly canLink = signal<MkiLinkMapperCanLink<Item, Item> | undefined>(undefined);
  readonly filter = signal<MkiLinkMapperFilter | undefined>(undefined);
  readonly filterControl = signal<boolean | undefined>(undefined);
  readonly hint = signal<boolean | undefined>(undefined);
  readonly readonly = signal(false);
  readonly sourcesLabel = signal<string | undefined>(undefined);
  readonly targetsLabel = signal<string | undefined>(undefined);
  readonly itemTemplate = signal(false);
  /** The item whose own field takes the focus when it is shown. */
  readonly waiting = signal<unknown>(null);
  readonly emptyTemplate = signal(false);
  readonly mapper = viewChild.required<MkiLinkMapper<Item, Item>>('mapper');

  /** Every list of links the component reported. */
  readonly changes: (readonly MkiLinkMapperLink[])[] = [];
  readonly edits: MkiLinkMapperEdit[] = [];
  readonly filters: MkiLinkMapperFilter[] = [];
  readonly selections: (MkiLinkMapperSelection<Item, Item> | null)[] = [];
  /** The events in the order they arrived. */
  readonly log: string[] = [];
  /** The items whose own controls were pressed. */
  readonly own: unknown[] = [];
  /** Whether a controlled test gives the component what the user asked for. */
  passBack = true;
  /** How often change detection ran over this component. */
  checks = 0;

  onLinks(given: readonly MkiLinkMapperLink[]): void {
    this.changes.push(given);
    this.log.push('links');
    if (this.passBack && this.links() !== undefined) {
      this.links.set(given);
    }
  }

  onEdit(edit: MkiLinkMapperEdit): void {
    this.edits.push(edit);
    this.log.push('edit');
  }

  onFilter(filter: MkiLinkMapperFilter): void {
    this.filters.push(filter);
    if (this.passBack && this.filter() !== undefined) {
      this.filter.set(filter);
    }
  }

  onSelection(selection: MkiLinkMapperSelection<Item, Item> | null): void {
    this.selections.push(selection);
    this.log.push(selection ? 'select' : 'clear');
  }

  names(items: readonly Item[]): string {
    return items.map((item) => item.label).join();
  }

  check(): string {
    this.checks++;
    return '';
  }
}

/** The shortest way to use the component: two lists and one value bound both ways. */
@Component({
  imports: [MkiLinkMapper],
  template: `<mki-link-mapper [sources]="sources" [targets]="targets" [(links)]="links" [(filter)]="filter" />`,
})
class TwoWayHost {
  readonly sources = named(SOURCES);
  readonly targets = named(TARGETS);
  readonly links = signal<readonly MkiLinkMapperLink[]>([]);
  readonly filter = signal<MkiLinkMapperFilter>('all');
}

const frame = (): Promise<void> => new Promise((resolve) => requestAnimationFrame(() => resolve()));
const later = (): Promise<void> => new Promise((resolve) => setTimeout(() => resolve()));

/** Lets the browser lay out, report sizes and draw. */
async function settle(fixture: ComponentFixture<unknown>): Promise<void> {
  // The sizes are reported at the end of the first frame.
  for (let round = 0; round < 2; round++) {
    await frame();
    fixture.detectChanges();
  }
  await later();
  fixture.detectChanges();
}

async function waitFor(condition: () => boolean, timeout = 3000): Promise<void> {
  const until = performance.now() + timeout;
  while (!condition() && performance.now() < until) {
    await frame();
  }
  expect(condition()).withContext('waited for a condition').toBeTrue();
}

// ------------------------------------------------------------------ the pointer and the keys

/** A place in the window. */
interface At {
  readonly x: number;
  readonly y: number;
}

const centerOf = (element: Element): At => {
  const box = element.getBoundingClientRect();
  return { x: (box.left + box.right) / 2, y: (box.top + box.bottom) / 2 };
};

const near = (one: At, other: At, reach = 1): boolean => Math.hypot(one.x - other.x, one.y - other.y) <= reach;

/** Sends a pointer event the way a browser does: to what lies under the pointer, unless a target is given. */
function pointer(type: string, at: At, init: PointerEventInit = {}, target?: Element | null): PointerEvent {
  const event = new PointerEvent(type, {
    bubbles: true,
    cancelable: true,
    composed: true,
    pointerId: 1,
    pointerType: 'mouse',
    isPrimary: true,
    button: type === 'pointermove' ? -1 : 0,
    buttons: type === 'pointerup' || type === 'pointercancel' ? 0 : 1,
    clientX: at.x,
    clientY: at.y,
    ...init,
  });
  (target ?? document.elementFromPoint(at.x, at.y) ?? document.body).dispatchEvent(event);
  return event;
}

function click(at: At, target?: Element | null): void {
  const event = new MouseEvent('click', {
    bubbles: true,
    cancelable: true,
    composed: true,
    detail: 1,
    clientX: at.x,
    clientY: at.y,
  });
  (target ?? document.elementFromPoint(at.x, at.y) ?? document.body).dispatchEvent(event);
}

/**
 * Sends a step of a touch gesture the way a browser does: to the element the first finger started
 * on. Any other finger is somewhere else on the page.
 */
function touchMove(target: Element, fingers = 1, cancelable = true): TouchEvent {
  const { x: clientX, y: clientY } = centerOf(target);
  const touches = Array.from(
    { length: fingers },
    (_, identifier) => new Touch({ identifier, target: identifier ? document.body : target, clientX, clientY }),
  );
  const own = touches.slice(0, 1);
  const event = new TouchEvent('touchmove', {
    bubbles: true,
    cancelable,
    composed: true,
    touches,
    targetTouches: own,
    changedTouches: own,
  });
  target.dispatchEvent(event);
  return event;
}

/** Presses an element, or a place in the window, with a mouse. */
function pressAt(where: Element | At): void {
  const [at, target] = where instanceof Element ? [centerOf(where), where] : [where, null];
  pointer('pointerdown', at, {}, target);
  pointer('pointerup', at, {}, target);
  click(at, target);
}

const key = (name: string, target: Element | null = document.activeElement, init: KeyboardEventInit = {}): KeyboardEvent => {
  const event = new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true, composed: true, ...init });
  (target ?? document.body).dispatchEvent(event);
  return event;
};

// ------------------------------------------------------------------ the component under test

interface Harness {
  readonly fixture: ComponentFixture<Host>;
  readonly host: Host;
  readonly media: FakeMedia;
  readonly root: HTMLElement;
  readonly mapper: HTMLElement;
  readonly gutter: HTMLElement;
  readonly list: (side: MkiLinkMapperSide) => HTMLElement;
  readonly rows: (side: MkiLinkMapperSide) => HTMLElement[];
  /** The items a list shows, as a text of their first letters. */
  readonly shown: (side: MkiLinkMapperSide) => string;
  /** The item whose label starts with this letter, in either list. */
  readonly row: (id: string) => HTMLElement;
  readonly cell: (id: string) => HTMLElement;
  readonly removeOf: (id: string) => HTMLElement | null;
  /** The state attributes an item has. */
  readonly state: (id: string) => string;
  /** The lines in the document as a text like `a-x b-y`. Their ends are looked up among the anchors. */
  readonly lines: () => string;
  readonly line: (pair: string) => SVGPathElement;
  readonly lineState: (pair: string) => string;
  readonly loose: () => SVGPathElement | null;
  readonly lineRemove: () => HTMLElement | null;
  readonly hint: () => string | null;
  readonly live: () => string;
  readonly press: (...ids: string[]) => Promise<void>;
  /** Drags a line from one item to another item or place, and releases it there. */
  readonly drag: (from: string, to: string | At, init?: PointerEventInit) => Promise<void>;
  readonly render: () => Promise<void>;
}

const anchorIn = (row: Element): Element => row.querySelector('.mki-link-mapper-anchor')!;
const contentOf = (row: Element): HTMLElement => row.querySelector<HTMLElement>('.mki-link-mapper-content')!;
const idOf = (row: Element): string => contentOf(row).textContent!.trim()[0].toLowerCase();
const marksOf = (element: Element, names: string): string =>
  names
    .split(' ')
    .filter((name) => element.hasAttribute(`data-${name}`))
    .join(' ');

/**
 * Where a point of a line, given by its distance from the start, lies in the window. Not with the
 * screen matrix of the line alone: in Safari that leaves out a scaled ancestor. The matrix of the
 * drawing leaves out the same, so what is between the two is right.
 */
function placeAt(path: SVGPathElement, length: number): At {
  const drawing = path.closest('.mki-link-mapper-gutter')!.querySelector('svg')!;
  const box = drawing.getBoundingClientRect();
  const { width, height } = getComputedStyle(drawing);
  const inDrawing = drawing.getScreenCTM()!.inverse().multiply(path.getScreenCTM()!);
  const point = path.getPointAtLength(length).matrixTransform(inDrawing);
  return {
    x: box.left + (point.x * box.width) / parseFloat(width),
    y: box.top + (point.y * box.height) / parseFloat(height),
  };
}

/** Both ends of a line, as places in the window. */
const endsOf = (path: SVGPathElement): [At, At] => [placeAt(path, 0), placeAt(path, path.getTotalLength())];

/** A place in the window on a line, given as a share of its length. */
const along = (path: SVGPathElement, share: number): At => placeAt(path, path.getTotalLength() * share);

/** The place halfway along a line. The remove control stands there once the line is selected. */
const halfway = (path: SVGPathElement): At => along(path, 0.5);

function harnessOf(fixture: ComponentFixture<Host>, media: FakeMedia): Harness {
  const root = fixture.nativeElement as HTMLElement;
  const mapper = (root.shadowRoot ?? root).querySelector<HTMLElement>('mki-link-mapper')!;
  const gutter = mapper.querySelector<HTMLElement>('.mki-link-mapper-gutter')!;
  const list = (side: MkiLinkMapperSide): HTMLElement =>
    mapper.querySelector<HTMLElement>(`.mki-link-mapper-list[data-side="${side}"]`)!;
  const rows = (side: MkiLinkMapperSide): HTMLElement[] =>
    Array.from(list(side).querySelectorAll<HTMLElement>(':scope > .mki-link-mapper-item'));
  const row = (id: string): HTMLElement => [...rows('source'), ...rows('target')].find((one) => idOf(one) === id)!;
  const paths = (): SVGPathElement[] =>
    Array.from(mapper.querySelectorAll<SVGPathElement>('.mki-link-mapper-line:not([data-temporary])'));
  const pairOf = (path: SVGPathElement): string => {
    const [from, to] = endsOf(path);
    const idAt = (side: MkiLinkMapperSide, at: At): string => {
      const found = rows(side).find((one) => near(centerOf(anchorIn(one)), at));
      return found ? idOf(found) : '?';
    };
    return `${idAt('source', from)}-${idAt('target', to)}`;
  };
  const line = (pair: string): SVGPathElement => paths().find((path) => pairOf(path) === pair)!;
  const render = async (): Promise<void> => {
    fixture.detectChanges();
    await settle(fixture);
  };
  return {
    fixture,
    host: fixture.componentInstance,
    media,
    root,
    mapper,
    gutter,
    list,
    rows,
    shown: (side) => rows(side).map(idOf).join(''),
    row,
    cell: (id) => contentOf(row(id)),
    removeOf: (id) => row(id).querySelector<HTMLElement>('.mki-link-mapper-item-remove'),
    state: (id) => marksOf(row(id), 'linked changed selected partner unavailable drop disabled'),
    lines: () => paths().map(pairOf).sort().join(' '),
    line,
    lineState: (pair) => marksOf(line(pair), 'changed selected partner near'),
    loose: () => mapper.querySelector<SVGPathElement>('.mki-link-mapper-line[data-temporary]'),
    lineRemove: () => mapper.querySelector<HTMLElement>('.mki-link-mapper-line-remove'),
    hint: () => mapper.querySelector('.mki-link-mapper-hint')?.textContent ?? null,
    live: () => mapper.querySelector('.mki-link-mapper-live')!.textContent!.trim(),
    press: async (...ids) => {
      for (const id of ids) {
        pressAt(contentOf(row(id)));
        await render();
      }
    },
    drag: async (from, to, init = {}) => {
      const start = centerOf(contentOf(row(from)));
      const end = typeof to === 'string' ? centerOf(contentOf(row(to))) : to;
      pointer('pointerdown', start, init, contentOf(row(from)));
      // The first step goes towards the other list, as a finger has to.
      pointer('pointermove', { x: start.x + Math.sign(end.x - start.x) * 20, y: start.y }, init);
      pointer('pointermove', end, init);
      pointer('pointerup', end, init);
      // A browser sends the click to the closest element that holds both places.
      click(end, mapper.querySelector('.mki-link-mapper-body'));
      await render();
    },
    render,
  };
}

async function setup(
  configure: (host: Host, media: FakeMedia) => void = () => undefined,
  providers: (Provider | EnvironmentProviders)[] = [],
): Promise<Harness> {
  const media = new FakeMedia();
  TestBed.configureTestingModule({ providers: [{ provide: MediaMatcher, useValue: media }, ...providers] });
  const fixture = TestBed.createComponent(Host);
  configure(fixture.componentInstance, media);
  fixture.detectChanges();
  await settle(fixture);
  return harnessOf(fixture, media);
}

/** Turns the stylesheet of the component off. Returns the function that turns it on again. */
function withoutStylesheet(): () => void {
  const sheets = Array.from(document.styleSheets).filter((sheet) => {
    try {
      return Array.from(sheet.cssRules).some((rule) => rule.cssText.includes('.mki-link-mapper-item'));
    } catch {
      return false;
    }
  });
  expect(sheets.length).withContext('the stylesheet of the component is loaded').toBeGreaterThan(0);
  sheets.forEach((sheet) => (sheet.disabled = true));
  return () => sheets.forEach((sheet) => (sheet.disabled = false));
}

/** The rules of the loaded stylesheets, the ones inside layers and media rules included. */
function allRules(): CSSRule[] {
  const flatten = (rules: CSSRuleList): CSSRule[] =>
    Array.from(rules).flatMap((rule) => [rule, ...('cssRules' in rule ? flatten(rule.cssRules as CSSRuleList) : [])]);
  return Array.from(document.styleSheets).flatMap((sheet) => {
    try {
      return flatten(sheet.cssRules);
    } catch {
      return [];
    }
  });
}

/** Whether an item lies completely inside the visible part of its list. */
function inView(row: HTMLElement): boolean {
  const list = row.parentElement!.getBoundingClientRect();
  const box = row.getBoundingClientRect();
  return box.top >= list.top - 1 && box.bottom <= list.bottom + 1;
}

// ------------------------------------------------------------------ tests

describe('MkiLinkMapper', () => {
  describe('items and links', () => {
    it('LM-01: draws both lists with the label, the second line and the disabled state of every item', async () => {
      const { rows, list } = await setup((host) => {
        host.sources.set([
          { id: 'a', label: 'Alpha', detail: 'The first' },
          { id: 'b', label: 'Bravo', disabled: true },
        ]);
        host.targets.set([{ id: 'x', label: 'Xray', group: 'own field' }]);
      });

      expect(rows('source').map((row) => row.querySelector('.mki-link-mapper-label')!.textContent)).toEqual(['Alpha', 'Bravo']);
      expect(rows('target').map((row) => row.querySelector('.mki-link-mapper-label')!.textContent)).toEqual(['Xray']);
      expect(rows('source').map((row) => row.querySelector('.mki-link-mapper-detail')?.textContent)).toEqual([
        'The first',
        undefined,
      ]);
      expect(rows('source').map((row) => row.hasAttribute('data-disabled'))).toEqual([false, true]);
      expect([list('source'), ...rows('source')].every((one) => one.dataset['side'] === 'source')).toBeTrue();
      expect([list('target'), ...rows('target')].every((one) => one.dataset['side'] === 'target')).toBeTrue();
      // The source list comes first.
      expect(list('source').getBoundingClientRect().right).toBeLessThan(list('target').getBoundingClientRect().left);
    });

    it('LM-02: the same identifier in both lists names two items, and 1 and "1" are different', async () => {
      const { host, rows, render } = await setup((host) => {
        host.sources.set([
          { id: 1, label: 'One' },
          { id: '1', label: 'Text one' },
          { id: 2, label: 'Same' },
        ]);
        host.targets.set([
          { id: 1, label: 'Same' },
          { id: 2, label: 'Same' },
        ]);
      });
      const marked = (name: string): string =>
        [...rows('source'), ...rows('target')].map((row) => (row.hasAttribute(name) ? 'x' : '.')).join('');

      pressAt(contentOf(rows('source')[1]));
      await render();
      expect(marked('data-selected')).toBe('.x...');
      pressAt(contentOf(rows('target')[0]));
      await render();
      expect(host.changes).toEqual([[{ source: '1', target: 1 }]]);
      expect(marked('data-linked')).toBe('.x.x.');

      pressAt(contentOf(rows('source')[0]));
      await render();
      pressAt(contentOf(rows('target')[1]));
      await render();
      expect(host.changes[1]).toEqual([
        { source: '1', target: 1 },
        { source: 1, target: 2 },
      ]);
      expect(marked('data-linked')).toBe('xx.xx');
    });

    it('LM-03: a link names its two items, and it can have fields of the application', async () => {
      const given: Link[] = [{ source: 'b', target: 'z', note: 'mine' }, ...links('a-x')];
      const { host, lines, state, press } = await setup((host) => host.links.set(given));

      expect(lines()).toBe('a-x b-z');
      expect(['a', 'b', 'c', 'x', 'y', 'z'].map(state)).toEqual(['linked', 'linked', '', 'linked', '', 'linked']);

      await press('c', 'y');
      expect(host.changes[0][0]).toBe(given[0]);
      expect((host.changes[0][0] as Link).note).toBe('mine');
    });

    it('LM-04: empty and repeated entries are skipped, and the first one counts', async () => {
      const warn = spyOn(console, 'warn');
      const { host, rows, shown, lines, press, render } = await setup((host) => {
        host.sources.set([null, { id: 'a', label: 'Alpha' }, undefined, { id: 'a', label: 'Again' }, { id: 'b', label: 'Bravo' }]);
        host.targets.set([{ id: 'x', label: 'Xray' }, null]);
        host.links.set([null, ...links('a-x'), undefined, { ...links('a-x')[0], note: 'second' } as Link]);
      });

      expect(shown('source')).toBe('ab');
      expect(shown('target')).toBe('x');
      expect(lines()).toBe('a-x');
      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn.calls.first().args[0]).toContain('source items: a');

      await press('b', 'x');
      expect(host.changes[0]).toEqual(links('a-x b-x'));
      expect(warn).toHaveBeenCalledTimes(1);

      for (const nothing of [null, undefined, []]) {
        host.sources.set(nothing);
        host.targets.set(nothing);
        host.links.set(nothing ?? null);
        await render();
        expect(rows('source').length + rows('target').length).toBe(0);
        expect(lines()).toBe('');
      }
    });

    it('LM-05: a link to an item that is not in its list is not drawn, is kept, and gives way first', async () => {
      const { host, lines, state, press, mapper } = await setup((host) => {
        host.links.set(links('a-x b-! ?-y'));
        host.linksPerTarget.set(1);
      });

      expect(lines()).toBe('a-x');
      expect(state('b')).toBe('');
      expect(state('y')).toBe('');
      expect(mapper.textContent).toContain('5 of 6 not linked');

      await press('c', 'z');
      expect(pairs(host.changes[0])).toBe('a-x b-! ?-y c-z');
      // The items take one link each: the ones that lead nowhere go.
      await press('b', 'y');
      expect(pairs(host.changes[1])).toBe('a-x c-z b-y');
      expect(pairs(host.edits[1].removed)).toBe('b-! ?-y');
    });

    it('LM-06: the input stays as it is, untouched links are the same objects in their order, and a new one comes last', async () => {
      const freeze = <T extends object>(list: T[]): readonly T[] => Object.freeze(list.map((one) => Object.freeze(one)));
      const given = freeze(links('a-x b-y c-z'));
      const { host, press } = await setup((host) => {
        host.sources.set(freeze(named(SOURCES)));
        host.targets.set(freeze(named(TARGETS)));
        host.links.set(given);
      });

      await press('b', 'u');
      expect(host.changes[0].length).toBe(3);
      expect(host.changes[0][0]).toBe(given[0]);
      expect(host.changes[0][1]).toBe(given[2]);
      expect(host.changes[0][2]).toEqual({ source: 'b', target: 'u' });
      expect(pairs(given)).toBe('a-x b-y c-z');
      expect(host.edits[0].removed[0]).toBe(given[1]);
    });

    it('LM-07: the items keep the order of their lists, and their state when the lists change', async () => {
      const { host, shown, row, cell, state, lines, press, render } = await setup((host) => host.links.set(links('c-x d-y')));
      expect(shown('source')).toBe('abcdef');
      await press('c');
      const element = row('c');
      expect(document.activeElement).toBe(cell('c'));

      host.sources.set([
        { id: 'n', label: 'New' },
        { id: 'd', label: 'Delta' },
        { id: 'c', label: 'Charlie', detail: 'With a second line now' },
        { id: 'b', label: 'Bravo' },
      ]);
      host.links.set(links('c-x d-y b-x'));
      await render();
      expect(shown('source')).toBe('ndcb');
      expect(row('c')).toBe(element);
      expect(state('c')).toBe('linked selected');
      expect(document.activeElement).toBe(cell('c'));
      // `lines` finds the ends of the lines among the anchors, where these are now.
      expect(lines()).toBe('b-x c-x d-y');
    });
  });

  describe('who holds the links', () => {
    it('LM-10: controlled and uncontrolled links both show and report a change', async () => {
      const controlled = await setup((host) => host.links.set([]));
      await controlled.press('a', 'x');
      expect(controlled.lines()).toBe('a-x');
      expect(pairs(controlled.host.links() as MkiLinkMapperLink[])).toBe('a-x');
      expect(controlled.host.changes.map(pairs)).toEqual(['a-x']);
      controlled.fixture.destroy();

      TestBed.resetTestingModule();
      const uncontrolled = await setup();
      await uncontrolled.press('a', 'x');
      await uncontrolled.press('b', 'x');
      expect(uncontrolled.lines()).toBe('a-x b-x');
      expect(uncontrolled.host.changes.map(pairs)).toEqual(['a-x', 'a-x b-x']);
    });

    it('LM-10: one two-way binding is all it needs (scenarios 1 and 2)', async () => {
      TestBed.configureTestingModule({ providers: [{ provide: MediaMatcher, useValue: new FakeMedia() }] });
      const fixture = TestBed.createComponent(TwoWayHost);
      fixture.detectChanges();
      await settle(fixture);
      const root = fixture.nativeElement as HTMLElement;
      const item = (label: string): Element =>
        Array.from(root.querySelectorAll('.mki-link-mapper-content')).find((one) => one.textContent!.includes(label))!;

      for (const [first, second] of [
        ['Alpha', 'Xray'],
        ['Yankee', 'Bravo'],
      ]) {
        pressAt(item(first));
        fixture.detectChanges();
        pressAt(item(second));
        await settle(fixture);
        expect(root.querySelector('[data-selected]')).toBeNull();
      }
      expect(pairs(fixture.componentInstance.links())).toBe('a-x b-y');
      expect(root.querySelectorAll('.mki-link-mapper-line').length).toBe(2);

      root.querySelectorAll<HTMLElement>('.mki-link-mapper-filter-option')[1].click();
      await settle(fixture);
      expect(fixture.componentInstance.filter()).toBe('unlinked');
    });

    it('LM-11: uncontrolled links start as the original links, and again when these have other pairs (scenario 25)', async () => {
      const { host, lines, press, render } = await setup();
      expect(lines()).toBe('');

      host.original.set(links('a-x b-y'));
      await render();
      expect(lines()).toBe('a-x b-y');
      await press('c', 'z');
      expect(lines()).toBe('a-x b-y c-z');

      // The same pairs as before, whatever the order: nothing starts again.
      host.original.set(links('b-y a-x'));
      await render();
      expect(lines()).toBe('a-x b-y c-z');

      host.original.set(links('d-u'));
      await render();
      expect(lines()).toBe('d-u');
      // Only the change of the user was reported.
      expect(host.changes.map(pairs)).toEqual(['a-x b-y c-z']);

      host.original.set(null);
      await render();
      expect(lines()).toBe('d-u');
    });

    it('LM-12: controlled links show what the application provides and nothing else (scenario 18)', async () => {
      const { host, lines, live, press, render } = await setup((host) => {
        host.links.set(links('a-x'));
        host.original.set(links('f-u'));
        host.passBack = false;
      });
      expect(lines()).toBe('a-x');

      await press('b', 'y');
      expect(pairs(host.changes[0])).toBe('a-x b-y');
      expect(lines()).toBe('a-x');
      expect(live()).not.toContain('Linked');

      host.links.set(links('c-z'));
      await render();
      expect(lines()).toBe('c-z');
      expect(host.changes.length).toBe(1);

      host.links.set(null);
      await render();
      expect(lines()).toBe('');
    });

    it('LM-12: links stay as they are when the application stops providing them', async () => {
      const { host, lines, press, render } = await setup((host) => host.links.set(links('a-x')));

      host.links.set(undefined);
      await render();
      expect(lines()).toBe('a-x');
      await press('b', 'y');
      expect(lines()).toBe('a-x b-y');
    });

    it('LM-13: a change is reported once, with the complete list, the added and the removed links', async () => {
      const { host, press } = await setup((host) => host.links.set(links('a-x b-y')));

      await press('a', 'y');
      expect(host.log).toEqual(['select', 'links', 'edit', 'clear']);
      expect(pairs(host.changes[0])).toBe('b-y a-y');
      expect(pairs(host.edits[0].added)).toBe('a-y');
      expect(pairs(host.edits[0].removed)).toBe('a-x');
      expect(host.edits[0].links).toBe(host.changes[0]);
      expect(Object.isFrozen(host.edits[0]) && Object.isFrozen(host.changes[0])).toBeTrue();
    });

    it('LM-13: an action that changes no link reports no change', async () => {
      const { host, press, drag, row, gutter } = await setup((host) => host.links.set(links('a-x')));

      await press('a', 'x');
      await press('a', 'b', 'b');
      await drag('a', 'x');
      await drag('a', 'b');
      await drag('c', centerOf(gutter));
      key('Delete', contentOf(row('c')));
      expect(host.changes).toEqual([]);
      expect(host.edits).toEqual([]);
    });
  });

  describe('which links are possible', () => {
    it('LM-20: by default a source item has one link and a target item any number (scenario 4)', async () => {
      const { host, lines, row, press } = await setup((host) => host.links.set([]));

      await press('a', 'x');
      await press('b', 'x');
      await press('c', 'x');
      expect(lines()).toBe('a-x b-x c-x');
      expect(row('x').querySelector('.mki-link-mapper-link-count')!.textContent).toBe('3');

      await press('b', 'z');
      expect(lines()).toBe('a-x b-z c-x');
      expect(pairs(host.edits[3].added)).toBe('b-z');
      expect(pairs(host.edits[3].removed)).toBe('b-x');
    });

    it('LM-20: the limits come from the inputs, or else from the config', async () => {
      const { host, lines, press, render } = await setup(
        (host) => host.links.set([]),
        [provideMkiLinkMapperConfig({ linksPerSource: 'unlimited', linksPerTarget: 1 })],
      );
      await press('a', 'x');
      await press('a', 'y');
      await press('b', 'x');
      expect(lines()).toBe('a-y b-x');

      host.links.set([]);
      host.linksPerSource.set(1);
      host.linksPerTarget.set('unlimited');
      await render();
      await press('a', 'x');
      await press('a', 'y');
      await press('b', 'y');
      expect(lines()).toBe('a-y b-y');
    });

    it('LM-21: a limit of 1 on both sides replaces the old links of both items in one change (scenario 5)', async () => {
      const { host, lines, live, press } = await setup((host) => {
        host.links.set(links('a-x b-y'));
        host.linksPerTarget.set(1);
      });

      await press('a', 'y');
      expect(lines()).toBe('a-y');
      expect(host.changes.length).toBe(1);
      expect(pairs(host.edits[0].added)).toBe('a-y');
      expect(pairs(host.edits[0].removed)).toBe('a-x b-y');
      // Nothing is replaced without a word.
      expect(live()).toBe(
        'Linked "Alpha" and "Yankee". Removed the link between "Alpha" and "Xray". Removed the link between "Bravo" and "Yankee".',
      );
    });

    it('LM-22: an item that reached a higher limit takes no link until one is removed (scenario 6)', async () => {
      const { host, lines, state, cell, press, drag } = await setup((host) => {
        host.links.set(links('a-x b-x'));
        host.linksPerTarget.set(2);
      });

      await press('c');
      expect(state('x')).toBe('linked unavailable');
      await press('x');
      await drag('c', 'x');
      expect(host.changes).toEqual([]);
      expect(lines()).toBe('a-x b-x');

      key('Escape');
      key('Delete', cell('a'));
      await press('c', 'x');
      expect(lines()).toBe('b-x c-x');
    });

    it('LM-23: the application decides which pairs can be linked (scenario 7)', async () => {
      const seen: MkiLinkMapperCanLinkContext<Item, Item>[] = [];
      const { host, lines, state, press, drag, render } = await setup((host) => {
        host.sources.set(named(SOURCES).map((item, index) => ({ ...item, group: index % 2 ? 'odd' : 'even' })));
        host.targets.set(named(TARGETS).map((item, index) => ({ ...item, group: index % 2 ? 'odd' : 'even' })));
        host.links.set(links('b-u'));
        host.canLink.set((context) => {
          seen.push(context);
          return context.source.group === context.target.group;
        });
      });
      // A provided link is drawn whatever the function says.
      expect(lines()).toBe('b-u');

      await press('a');
      expect(['u', 'v', 'w', 'x', 'y', 'z'].map(state)).toEqual([
        'linked',
        'unavailable',
        '',
        'unavailable',
        '',
        'unavailable',
      ]);
      expect(seen[0].source).toBe((host.sources() as Item[])[0]);
      expect(seen[0].target).toBe((host.targets() as Item[])[0]);
      expect(pairs(seen[0].links)).toBe('b-u');
      expect(Object.isFrozen(seen[0])).toBeTrue();

      await press('v');
      await drag('a', 'v');
      expect(host.changes).toEqual([]);
      await drag('a', 'w');
      expect(lines()).toBe('a-w b-u');

      host.canLink.set(undefined);
      await render();
      await press('c', 'v');
      expect(lines()).toBe('a-w b-u c-v');
    });

    it('LM-23: the function of the config is used unless an input is set', async () => {
      const { host, lines, press, render } = await setup(
        (host) => host.links.set([]),
        [provideMkiLinkMapperConfig({ canLink: ({ target }) => target.id === 'z' })],
      );
      await press('a', 'x', 'z');
      expect(lines()).toBe('a-z');

      host.canLink.set(({ target }) => target.id === 'x');
      await render();
      await press('b', 'z', 'x');
      expect(lines()).toBe('a-z b-x');
    });

    it('LM-24: the user can neither select a disabled item nor make or remove a link of it (scenario 8)', async () => {
      const { host, state, lines, line, lineState, lineRemove, removeOf, hint, press, drag, render, cell } = await setup((host) => {
        host.sources.set(named(SOURCES).map((item) => (item.id === 'b' ? { ...item, disabled: true } : item)));
        host.links.set(links('b-y c-y a-x'));
        host.linksPerTarget.set(1);
      });
      expect(state('b')).toBe('linked disabled');
      expect(removeOf('b')).toBeNull();

      await press('b');
      expect(state('b')).toBe('linked disabled');
      expect(host.selections).toEqual([]);
      await drag('b', 'z');
      expect(host.changes).toEqual([]);

      // Linking "Alpha" with "Yankee" would take the link away from "Bravo".
      await press('a');
      expect(state('y')).toBe('linked unavailable');
      await press('y');
      await drag('a', 'y');
      expect(host.changes).toEqual([]);
      expect(lines()).toBe('a-x b-y c-y');

      // Its line can be selected and not removed.
      pressAt(halfway(line('b-y')));
      await render();
      expect(lineState('b-y')).toBe('selected');
      expect(lineRemove()).toBeNull();
      expect(hint()).toBe('This link cannot be removed.');
      key('Delete');
      key('Backspace', cell('b'));
      await render();
      expect(lines()).toBe('a-x b-y c-y');

      // The other item removes only what the user may remove.
      key('Escape');
      key('Delete', cell('y'));
      await render();
      expect(lines()).toBe('a-x b-y');
      expect(removeOf('y')).toBeNull();
    });

    it('LM-24: a link of a disabled target cannot be removed from the source either', async () => {
      const { host, line, lines, lineRemove, removeOf, cell, render } = await setup((host) => {
        host.targets.set(named(TARGETS).map((item) => (item.id === 'x' ? { ...item, disabled: true } : item)));
        host.links.set(links('a-x b-y'));
      });
      expect([removeOf('a'), !!removeOf('b')]).toEqual([null, true]);

      key('Delete', cell('a'));
      pressAt(along(line('a-x'), 0.3));
      await render();
      expect(lineRemove()).toBeNull();
      key('Delete');
      await render();
      expect(host.changes).toEqual([]);
      expect(lines()).toBe('a-x b-y');
    });

    it('LM-24: a disabled item takes no new link', async () => {
      const { host, state, press, drag } = await setup((host) => {
        host.targets.set(named(TARGETS).map((item) => (item.id === 'x' ? { ...item, disabled: true } : item)));
        host.links.set([]);
      });

      await press('a');
      expect(state('x')).toBe('unavailable disabled');
      await press('x');
      await drag('a', 'x');
      expect(host.changes).toEqual([]);
    });

    it('LM-25: links that break a rule are shown as they are', async () => {
      const { lines, state } = await setup((host) => {
        host.sources.set(named(SOURCES).map((item) => ({ ...item, disabled: true })));
        host.links.set(links('a-x a-y b-x'));
        host.linksPerTarget.set(1);
        host.canLink.set(() => false);
      });

      expect(lines()).toBe('a-x a-y b-x');
      expect(state('a')).toBe('linked disabled');
    });

    it('LM-26: the items that cannot be linked are marked while an item waits for a partner, its partners are not', async () => {
      const { host, mapper, state, press, render, cell, gutter } = await setup((host) => {
        host.links.set(links('a-u'));
        host.canLink.set(({ target }) => target.id === 'w');
      });
      const unavailable = (): string =>
        Array.from(mapper.querySelectorAll('[data-unavailable]')).map(idOf).join('');
      expect(unavailable()).toBe('');

      await press('a');
      expect(state('u')).toBe('linked partner');
      expect(unavailable()).toBe('vxyz');
      expect(mapper.hasAttribute('data-linking')).toBeTrue();
      await press('a');
      expect(unavailable()).toBe('');
      expect(mapper.hasAttribute('data-linking')).toBeFalse();

      // From the other list.
      await press('v');
      expect(unavailable()).toBe('abcdef');
      await press('v');

      const start = centerOf(cell('a'));
      pointer('pointerdown', start, {}, cell('a'));
      pointer('pointermove', centerOf(gutter));
      await render();
      expect(unavailable()).toBe('vxyz');
      expect(mapper.hasAttribute('data-linking')).toBeTrue();
      pointer('pointerup', centerOf(gutter));
      await render();
      expect(unavailable()).toBe('');
      expect(host.changes).toEqual([]);
    });

    it('LM-26: the marks follow the signals that the function of the application reads', async () => {
      const onlyW = signal(false);
      const { mapper, press, render } = await setup((host) => host.canLink.set(({ target }) => !onlyW() || target.id === 'w'));
      const unavailable = (): string =>
        Array.from(mapper.querySelectorAll('[data-unavailable]')).map(idOf).join('');

      await press('a');
      expect(unavailable()).toBe('');
      onlyW.set(true);
      await render();
      expect(unavailable()).toBe('uvxyz');
    });
  });

  describe('linking by pressing', () => {
    it('LM-30: a press selects an item, a second one clears it, and another item of the list takes over', async () => {
      const { host, state, cell, press } = await setup();

      await press('a');
      expect(state('a')).toBe('selected');
      expect(cell('a').getAttribute('aria-selected')).toBe('true');
      await press('b');
      expect(state('a')).toBe('');
      expect(state('b')).toBe('selected');
      await press('b');
      expect(state('b')).toBe('');
      expect(cell('b').getAttribute('aria-selected')).toBe('false');
      expect(host.log).toEqual(['select', 'select', 'clear']);
    });

    it('LM-31: a press in the other list links the two and clears the selection, whichever list came first', async () => {
      const { host, mapper, lines, press } = await setup((host) => host.links.set([]));

      await press('a', 'x');
      expect(lines()).toBe('a-x');
      expect(mapper.querySelector('[data-selected]')).toBeNull();
      await press('y', 'b');
      expect(lines()).toBe('a-x b-y');
      expect(host.changes[1][1]).toEqual({ source: 'b', target: 'y' });
      expect(mapper.querySelector('[data-selected]')).toBeNull();
    });

    it('LM-31: a click without pointer events, as assistive technologies send it, is a press (scenario 24)', async () => {
      const { lines, state, cell, render } = await setup((host) => host.links.set([]));

      cell('a').click();
      await render();
      expect(state('a')).toBe('selected');
      cell('x').click();
      await render();
      expect(lines()).toBe('a-x');
    });

    it('LM-32: a press on both ends of a link selects it and changes nothing (scenario 9)', async () => {
      const { host, lines, lineState, state, press, render } = await setup((host) => host.links.set(links('a-x b-x')));

      await press('a', 'x');
      expect(lineState('a-x')).toBe('selected');
      expect(state('a')).toBe('linked partner');
      expect(host.changes).toEqual([]);
      await press('x', 'b');
      expect(lineState('b-x')).toBe('selected');
      expect(lineState('a-x')).toBe('');

      key('Delete');
      await render();
      expect(host.changes.map(pairs)).toEqual(['a-x']);
      expect(lines()).toBe('a-x');
    });

    it('LM-33: a press on an item that cannot be linked changes nothing and keeps the selection', async () => {
      const { host, state, live, press } = await setup((host) => host.canLink.set(({ target }) => target.id === 'z'));

      await press('a', 'x');
      expect(state('a')).toBe('selected');
      expect(host.changes).toEqual([]);
      expect(host.selections.length).toBe(1);
      expect(live()).toBe('"Alpha" and "Xray" cannot be linked.');
      await press('z');
      expect(pairs(host.changes[0])).toBe('a-z');
    });

    it('LM-34: a control inside an item keeps its own behavior (scenario 29)', async () => {
      const { host, row, state, loose, gutter, render } = await setup((host) => {
        host.itemTemplate.set(true);
        host.links.set([]);
      });
      const control = (id: string, selector: string): HTMLElement => row(id).querySelector<HTMLElement>(selector)!;

      // The press can hit an element inside the control.
      pressAt(control('a', '.own-button i'));
      pressAt(control('x', '.own-link'));
      pressAt(control('b', '.own-field'));
      await render();
      expect(host.own).toEqual(['a', 'x']);
      expect(host.log).toEqual([]);

      for (const selector of ['.own-button', '.own-field', '.own-link']) {
        const at = centerOf(control('a', selector));
        pointer('pointerdown', at, {}, control('a', selector));
        pointer('pointermove', centerOf(gutter));
        expect(loose()).withContext(selector).toBeNull();
        pointer('pointerup', centerOf(gutter));

        for (const name of ['Enter', ' ', 'Delete', 'Backspace', 'ArrowDown', 'Home', 'x']) {
          expect(key(name, control('a', selector)).defaultPrevented).withContext(`${selector} ${name}`).toBeFalse();
        }
      }
      await render();
      expect(host.log).toEqual([]);

      // Next to the controls it is the item again.
      pressAt(control('a', '.own'));
      await render();
      expect(state('a')).toBe('selected');
    });

    it('LM-34: a control that goes away with its own press does not select the item', async () => {
      const { host, row, render } = await setup((host) => host.itemTemplate.set(true));
      const button = row('a').querySelector<HTMLElement>('.own-button')!;
      button.addEventListener('click', () => button.remove());

      pressAt(button.querySelector('i')!);
      await render();
      expect(host.own).toEqual(['a']);
      expect(host.log).toEqual([]);
    });
  });

  describe('linking by dragging', () => {
    it('LM-40: a drag links two items in both directions (scenario 3)', async () => {
      const { host, lines, drag } = await setup((host) => host.links.set([]));

      await drag('a', 'x');
      expect(lines()).toBe('a-x');
      await drag('y', 'b');
      expect(lines()).toBe('a-x b-y');
      expect(host.changes[1][1]).toEqual({ source: 'b', target: 'y' });
      expect(host.changes.length).toBe(2);
    });

    it('LM-40: a movement of less than 5 px is a press, and one of 5 px is a drag', async () => {
      const { mapper, state, cell, render } = await setup();
      const start = centerOf(cell('a'));

      pointer('pointerdown', start, {}, cell('a'));
      pointer('pointermove', { x: start.x + 4, y: start.y });
      await render();
      expect(mapper.hasAttribute('data-dragging')).toBeFalse();
      pointer('pointerup', { x: start.x + 4, y: start.y });
      click({ x: start.x + 4, y: start.y });
      await render();
      expect(state('a')).toBe('selected');

      pointer('pointerdown', start, {}, cell('a'));
      pointer('pointermove', { x: start.x + 5, y: start.y });
      await render();
      expect(mapper.hasAttribute('data-dragging')).toBeTrue();
      pointer('pointerup', { x: start.x + 5, y: start.y });
    });

    it('LM-40: a drag starts anywhere on an item, with the main button only', async () => {
      const { mapper, row, cell, gutter, list, render } = await setup();
      const dragging = async (from: Element, init: PointerEventInit = {}): Promise<boolean> => {
        pointer('pointerdown', centerOf(from), init, from);
        pointer('pointermove', centerOf(gutter), init);
        await render();
        const result = mapper.hasAttribute('data-dragging');
        pointer('pointerup', centerOf(gutter), init);
        await render();
        return result;
      };

      expect(await dragging(anchorIn(row('a')))).toBeTrue();
      expect(await dragging(row('x'))).toBeTrue();
      expect(await dragging(cell('a').firstElementChild!)).toBeTrue();
      expect(await dragging(cell('a'), { button: 2, buttons: 2 })).toBeFalse();
      expect(await dragging(cell('a'), { button: 1, buttons: 4 })).toBeFalse();
      expect(await dragging(cell('a'), { isPrimary: false, pointerType: 'touch' })).toBeFalse();
      expect(await dragging(list('source'))).toBeFalse();
      expect(await dragging(gutter)).toBeFalse();
    });

    it('LM-40: only one line is dragged at a time', async () => {
      const { host, mapper, cell, loose, gutter, render } = await setup((host) => host.links.set([]));
      const touch = { pointerId: 7, pointerType: 'touch' };

      pointer('pointerdown', centerOf(cell('a')), {}, cell('a'));
      pointer('pointermove', centerOf(gutter));
      // A finger starts on another item while the mouse draws.
      pointer('pointerdown', centerOf(cell('c')), touch, cell('c'));
      pointer('pointermove', centerOf(cell('y')), touch);
      await render();
      expect(mapper.querySelectorAll('.mki-link-mapper-line').length).toBe(1);
      expect(near(endsOf(loose()!)[1], centerOf(gutter))).toBeTrue();
      pointer('pointerup', centerOf(cell('y')), touch);
      expect(host.changes).toEqual([]);

      pointer('pointermove', centerOf(cell('x')));
      pointer('pointerup', centerOf(cell('x')));
      expect(host.changes.map(pairs)).toEqual(['a-x']);
    });

    it('LM-41: a temporary line runs from the anchor to the pointer, over the lists as well', async () => {
      const { mapper, row, cell, loose, gutter, render } = await setup((host) => {
        host.links.set(links('b-y'));
        host.canLink.set(() => false);
      });

      for (const [from, to] of [
        ['a', 'z'],
        ['x', 'f'],
      ]) {
        pointer('pointerdown', centerOf(cell(from)), {}, cell(from));
        for (const at of [centerOf(gutter), centerOf(cell(to)), centerOf(cell(from))]) {
          pointer('pointermove', at);
          const [start, end] = endsOf(loose()!);
          expect(near(start, centerOf(anchorIn(row(from))))).withContext('starts at the anchor').toBeTrue();
          expect(near(end, at)).withContext('ends at the pointer').toBeTrue();
        }
        // Only the clipped part holds the lines of links; this one may leave the gutter.
        expect(loose()!.parentElement!.classList).toContain('mki-link-mapper-lines');
        expect(getComputedStyle(loose()!.parentElement!).overflow).toBe('visible');
        pointer('pointerup', centerOf(cell(from)));
        await render();
        expect(loose()).toBeNull();
      }
      expect(mapper.hasAttribute('data-dragging')).toBeFalse();
    });

    it('LM-41: the item under the pointer is marked when a release would link it', async () => {
      const { host, mapper, cell, gutter, list } = await setup((host) => {
        host.links.set(links('a-u'));
        host.canLink.set(({ target }) => target.id !== 'w');
      });
      const marked = (): string => Array.from(mapper.querySelectorAll('[data-drop]')).map(idOf).join('');

      pointer('pointerdown', centerOf(cell('a')), {}, cell('a'));
      const over = (at: At): string => {
        pointer('pointermove', at);
        return marked();
      };
      expect(over(centerOf(cell('x')))).toBe('x');
      expect(over(centerOf(cell('y')))).toBe('y');
      // Already linked, not possible, the own list, and no item at all.
      expect(over(centerOf(cell('u')))).toBe('');
      expect(over(centerOf(cell('w')))).toBe('');
      expect(over(centerOf(cell('b')))).toBe('');
      expect(over(centerOf(gutter))).toBe('');
      const box = list('target').getBoundingClientRect();
      expect(over({ x: box.left + 10, y: box.bottom + 5 })).toBe('');
      expect(over(centerOf(cell('z')))).toBe('z');
      pointer('pointercancel', centerOf(cell('z')));
      expect(marked()).toBe('');
      expect(host.changes).toEqual([]);
    });

    it('LM-41: the line ends at the anchor of the item under the pointer when a release would link it', async () => {
      const { host, row, cell, loose, gutter } = await setup((host) => {
        host.links.set(links('a-u'));
        host.canLink.set(({ target }) => target.id !== 'w');
      });
      const endAt = (at: At): At => {
        pointer('pointermove', at);
        return endsOf(loose()!)[1];
      };

      for (const [from, ...others] of ['axyz', 'xbcf']) {
        pointer('pointerdown', centerOf(cell(from)), {}, cell(from));
        expect(near(endAt(centerOf(gutter)), centerOf(gutter))).withContext('on the way').toBeTrue();
        for (const id of others) {
          // Wherever on the item the pointer is.
          const box = row(id).getBoundingClientRect();
          for (const at of [
            { x: box.left + 3, y: box.top + 3 },
            { x: box.right - 3, y: box.bottom - 3 },
          ]) {
            expect(near(endAt(at), centerOf(anchorIn(row(id))))).withContext(`${from} over ${id}`).toBeTrue();
            expect(near(endsOf(loose()!)[0], centerOf(anchorIn(row(from))))).toBeTrue();
          }
        }
        expect(near(endAt(centerOf(gutter)), centerOf(gutter))).withContext('back again').toBeTrue();
        pointer('pointercancel', centerOf(gutter));
      }

      // Already linked, not possible, and the own list.
      pointer('pointerdown', centerOf(cell('a')), {}, cell('a'));
      for (const id of ['u', 'w', 'b']) {
        expect(near(endAt(centerOf(cell(id))), centerOf(cell(id)))).withContext(`a over ${id}`).toBeTrue();
      }
      pointer('pointercancel', centerOf(gutter));
      expect(host.changes).toEqual([]);
    });

    it('LM-41: the line stops at the edge of a list while the anchor at that end is behind it', async () => {
      const { mapper, rows, list, gutter, loose } = await setup((host) => {
        host.sources.set(many('Source', 60));
        host.targets.set(many('Target', 60));
        host.height.set(300);
      });
      const [from, to] = [rows('source')[1], rows('target')[0]];
      const { top } = gutter.getBoundingClientRect();
      // Only the lowest quarter of the target item is left in view.
      list('target').scrollTop = to.offsetHeight * 0.75;
      await frame();
      await frame();
      expect(centerOf(anchorIn(to)).y).toBeLessThan(top - 5);

      pointer('pointerdown', centerOf(from), {}, contentOf(from));
      pointer('pointermove', { x: list('target').getBoundingClientRect().left + 60, y: to.getBoundingClientRect().bottom - 3 });
      expect(mapper.querySelector('[data-drop]')).toBe(to);
      expect(near(endsOf(loose()!)[1], { x: centerOf(anchorIn(to)).x, y: top })).toBeTrue();

      // The user scrolls the item the line starts from out of view.
      pointer('pointermove', centerOf(gutter));
      list('source').scrollTop = 200;
      await frame();
      await frame();
      expect(centerOf(anchorIn(from)).y).toBeLessThan(top - 5);
      expect(near(endsOf(loose()!)[0], { x: centerOf(anchorIn(from)).x, y: top })).toBeTrue();
      pointer('pointercancel', centerOf(gutter));
    });

    it('LM-42: a release anywhere else, Escape and a cancelled pointer end a drag without a change', async () => {
      const { host, mapper, cell, loose, gutter, list, live, drag, render } = await setup((host) => host.links.set([]));
      const box = list('target').getBoundingClientRect();

      await drag('a', centerOf(gutter));
      await drag('a', 'c');
      await drag('a', { x: box.right + 60, y: box.top + 10 });
      await drag('a', { x: box.left + 20, y: box.bottom + 40 });

      pointer('pointerdown', centerOf(cell('a')), {}, cell('a'));
      pointer('pointermove', centerOf(cell('x')));
      expect(loose()).not.toBeNull();
      const escape = key('Escape', document.body);
      expect(escape.defaultPrevented).toBeTrue();
      expect(loose()).toBeNull();
      await render();
      expect(mapper.hasAttribute('data-dragging')).toBeFalse();
      // Neither a further movement nor the release brings the drag back.
      pointer('pointermove', centerOf(cell('y')));
      expect(loose()).toBeNull();
      pointer('pointerup', centerOf(cell('x')));
      click(centerOf(cell('x')));
      await render();

      pointer('pointerdown', centerOf(cell('a')), {}, cell('a'));
      pointer('pointermove', centerOf(cell('x')));
      pointer('pointercancel', centerOf(cell('x')));
      expect(loose()).toBeNull();
      await render();
      expect(host.log).toEqual([]);
      expect(live()).toBe('');
      expect(mapper.hasAttribute('data-dragging')).toBeFalse();
    });

    it('LM-42: a mouse button that came up unnoticed ends the drag without a change', async () => {
      const { host, cell, loose } = await setup();

      pointer('pointerdown', centerOf(cell('a')), {}, cell('a'));
      pointer('pointermove', centerOf(cell('x')));
      pointer('pointermove', centerOf(cell('x')), { buttons: 0 });
      expect(loose()).toBeNull();
      pointer('pointerup', centerOf(cell('x')));
      expect(host.changes).toEqual([]);
    });

    it('LM-42: a drag ends when its item is no longer shown', async () => {
      const { host, mapper, cell, loose, render } = await setup((host) => host.links.set([]));

      pointer('pointerdown', centerOf(cell('b')), {}, cell('b'));
      pointer('pointermove', centerOf(cell('x')));
      await render();
      host.sources.set(named('Alpha Charlie'));
      await render();
      expect(loose()).toBeNull();
      expect(mapper.hasAttribute('data-dragging')).toBeFalse();
      expect(mapper.querySelector('[data-drop]')).toBeNull();
      pointer('pointermove', centerOf(cell('y')));
      pointer('pointerup', centerOf(cell('y')));
      click(centerOf(cell('y')));
      await render();
      expect(host.log).toEqual([]);
    });

    it('LM-43: a drag clears the selection when it starts and never ends in a press', async () => {
      const { host, mapper, cell, state, press, render } = await setup((host) => host.links.set([]));

      await press('a');
      pointer('pointerdown', centerOf(cell('b')), {}, cell('b'));
      pointer('pointermove', { x: centerOf(cell('b')).x + 30, y: centerOf(cell('b')).y });
      await render();
      expect(host.log).toEqual(['select', 'clear']);
      expect(mapper.querySelector('[data-selected]')).toBeNull();
      // Released on the item it started from, and on another item of the same list.
      pointer('pointerup', centerOf(cell('b')));
      click(centerOf(cell('b')), cell('b'));
      await render();
      expect(host.log).toEqual(['select', 'clear']);

      pointer('pointerdown', centerOf(cell('b')), {}, cell('b'));
      pointer('pointermove', centerOf(cell('x')));
      key('Escape');
      pointer('pointerup', centerOf(cell('x')));
      click(centerOf(cell('x')), cell('x'));
      await render();
      expect(host.log).toEqual(['select', 'clear']);

      // The next press counts again.
      await press('b');
      expect(state('b')).toBe('selected');
    });

    it('LM-43: the browser selects no text and drags no image during a drag', async () => {
      const { cell, gutter } = await setup();
      const prevented = (type: string): boolean => {
        const event = new Event(type, { bubbles: true, cancelable: true });
        cell('a').dispatchEvent(event);
        return event.defaultPrevented;
      };

      expect(prevented('selectstart')).toBeFalse();
      pointer('pointerdown', centerOf(cell('a')), {}, cell('a'));
      expect(prevented('selectstart')).toBeTrue();
      expect(prevented('dragstart')).toBeTrue();
      pointer('pointerup', centerOf(gutter));
      expect(prevented('selectstart')).toBeFalse();
    });

    it('LM-44: a list scrolls while the pointer rests near its edge, and the marked item follows (scenario 23)', async () => {
      const { host, mapper, rows, list, loose, render } = await setup((host) => {
        host.sources.set(many('Source', 3));
        host.targets.set(many('Target', 60));
        host.height.set(300);
      });
      const target = list('target');
      const box = target.getBoundingClientRect();
      const marked = (): number => rows('target').indexOf(mapper.querySelector<HTMLElement>('[data-drop]')!);

      pointer('pointerdown', centerOf(rows('source')[0]), {}, contentOf(rows('source')[0]));
      pointer('pointermove', { x: box.left + 60, y: (box.top + box.bottom) / 2 });
      await frame();
      await frame();
      expect(target.scrollTop).withContext('away from the edges').toBe(0);

      const edge = { x: box.left + 60, y: box.bottom - 4 };
      pointer('pointermove', edge);
      const first = marked();
      await waitFor(() => target.scrollTop > 200);
      expect(marked()).toBeGreaterThan(first);
      const row = rows('target')[marked()].getBoundingClientRect();
      expect(row.top <= edge.y && row.bottom >= edge.y).toBeTrue();
      // As far as it can.
      await waitFor(() => target.scrollTop + target.clientHeight >= target.scrollHeight - 1, 8000);
      expect(marked()).toBe(59);
      expect(near(endsOf(loose()!)[1], centerOf(anchorIn(rows('target')[59])))).withContext('the line').toBeTrue();

      pointer('pointermove', { x: box.left + 60, y: box.top + 4 });
      const from = target.scrollTop;
      await waitFor(() => target.scrollTop < from - 100);
      // It stops with the drag.
      pointer('pointerup', { x: box.left + 60, y: box.top + 4 });
      const at = target.scrollTop;
      await frame();
      await frame();
      expect(target.scrollTop).toBe(at);
      await render();
      expect(host.changes.length).toBe(1);
      expect(host.changes[0][0].source).toBe(0);
    });

    it('LM-45: a finger draws a line towards the other list and leaves a movement along the list to the browser (scenario 22)', async () => {
      const { host, row, cell, loose, lines, state, drag, render } = await setup((host) => host.links.set([]));

      for (const pointerType of ['touch', 'pen']) {
        const init = { pointerType, pointerId: 5 };
        const start = centerOf(cell('a'));
        pointer('pointerdown', start, init, cell('a'));
        pointer('pointermove', { x: start.x + 6, y: start.y + 40 }, init);
        expect(loose()).withContext(pointerType).toBeNull();
        // The browser scrolls the list now and tells the component that it did.
        pointer('pointercancel', { x: start.x + 6, y: start.y + 60 }, init);
        await render();
        expect(host.log).toEqual([]);
      }

      await drag('a', 'x', { pointerType: 'touch', pointerId: 6 });
      expect(lines()).toBe('a-x');
      await drag('y', 'b', { pointerType: 'pen', pointerId: 8 });
      expect(lines()).toBe('a-x b-y');

      // A tap selects.
      const at = centerOf(cell('c'));
      pointer('pointerdown', at, { pointerType: 'touch', pointerId: 9 }, cell('c'));
      pointer('pointerup', at, { pointerType: 'touch', pointerId: 9 }, cell('c'));
      click(at);
      await render();
      expect(state('c')).toBe('selected');

      // The browser keeps the gesture along the list, on every item a line can start from.
      expect(getComputedStyle(row('a')).touchAction).toBe('pan-y pinch-zoom');
    });

    it('LM-45: only an item a line can start from takes a gesture from the browser', async () => {
      const { host, row, list, render } = await setup((host) =>
        host.sources.set([{ id: 'a', label: 'Alpha' }, { id: 'b', label: 'Bravo', disabled: true }]),
      );

      expect(getComputedStyle(row('b')).touchAction).toBe('auto');
      expect(getComputedStyle(list('source')).touchAction).toBe('auto');
      host.readonly.set(true);
      await render();
      expect(getComputedStyle(row('a')).touchAction).toBe('auto');
    });

    it('LM-45: the browser cannot take the gesture over once a finger draws a line, at whatever slant (scenario 22)', async () => {
      const { cell, loose, lines, render } = await setup((host) => host.links.set([]));
      const prevented = (item: string, fingers?: number): boolean => touchMove(cell(item), fingers).defaultPrevented;
      const added = spyOn(EventTarget.prototype, 'addEventListener').and.callThrough();
      const prevent = spyOn(Event.prototype, 'preventDefault').and.callThrough();

      // From either list, because every event of the gesture goes to the item it started on.
      for (const [from, to, way] of [['a', 'x', 1], ['y', 'b', -1]] as const) {
        const init = { pointerType: 'touch', pointerId: 5 };
        const start = centerOf(cell(from));

        // Not a line yet: the browser may still scroll the list.
        pointer('pointerdown', start, init, cell(from));
        expect(prevented(from)).withContext(`${from}, resting`).toBeFalse();
        pointer('pointermove', { x: start.x + 2 * way, y: start.y + 9 }, init);
        expect(loose()).toBeNull();
        expect(prevented(from)).withContext(`${from}, along the list`).toBeFalse();

        pointer('pointermove', { x: start.x + 20 * way, y: start.y + 12 }, init);
        expect(loose()).not.toBeNull();
        expect(prevented(from)).withContext(`${from}, across`).toBeTrue();
        // The line goes on along the list.
        pointer('pointermove', { x: start.x + 24 * way, y: start.y + 70 }, init);
        expect(prevented(from)).withContext(`${from}, at a slant`).toBeTrue();

        // Two fingers zoom the page, wherever the second one is.
        expect(prevented(from, 2)).withContext(`${from}, two fingers`).toBeFalse();
        // A gesture that the browser has already taken over cannot be stopped, and trying to is an error in the console.
        prevent.calls.reset();
        touchMove(cell(from), 1, false);
        expect(prevent).not.toHaveBeenCalled();

        pointer('pointerup', centerOf(cell(to)), init);
        await render();
        expect(prevented(from)).withContext(`${from}, released`).toBeFalse();
      }
      expect(lines()).toBe('a-x b-y');
      // WebKit ignores a listener that is added while the finger is down.
      expect(added.calls.allArgs().map(([type]) => type)).not.toContain('touchmove');
    });
  });

  describe('selection', () => {
    it('LM-50: at most one item or one link is selected', async () => {
      const { mapper, line, state, press, render } = await setup((host) => host.links.set(links('a-x b-y')));
      const selected = (): number => mapper.querySelectorAll('[data-selected]').length;

      await press('a');
      expect(selected()).toBe(1);
      pressAt(halfway(line('b-y')));
      await render();
      expect(selected()).toBe(1);
      expect(state('a')).toBe('linked');
      await press('c');
      expect(selected()).toBe(1);
      expect(state('c')).toBe('selected');
    });

    it('LM-50: Escape and a press on an empty place in the gutter clear the selection', async () => {
      const { host, mapper, line, gutter, press, render } = await setup((host) => host.links.set(links('a-x')));
      const box = gutter.getBoundingClientRect();
      const empty = { x: (box.left + box.right) / 2, y: box.bottom - 4 };

      await press('b');
      expect(key('Escape').defaultPrevented).toBeTrue();
      await render();
      expect(mapper.querySelector('[data-selected]')).toBeNull();
      await press('b');
      pressAt(empty);
      await render();
      expect(mapper.querySelector('[data-selected]')).toBeNull();
      pressAt(halfway(line('a-x')));
      await render();
      expect(mapper.querySelector('[data-selected]')).not.toBeNull();
      pressAt(empty);
      await render();
      expect(mapper.querySelector('[data-selected]')).toBeNull();
      expect(host.log).toEqual(['select', 'clear', 'select', 'clear', 'select', 'clear']);
    });

    it('LM-51: the partners and lines of a selected item, and the ends of a selected link, are marked', async () => {
      const { mapper, state, line, lineState, press, render } = await setup((host) => {
        host.linksPerSource.set('unlimited');
        host.links.set(links('a-x a-y b-x c-z'));
      });

      await press('a');
      expect(['a', 'b', 'c', 'x', 'y', 'z'].map(state)).toEqual([
        'linked selected',
        'linked',
        'linked',
        'linked partner',
        'linked partner',
        'linked',
      ]);
      expect(['a-x', 'a-y', 'b-x', 'c-z'].map(lineState)).toEqual(['partner', 'partner', '', '']);
      // Drawn above the others: later in the document.
      const order = Array.from(mapper.querySelectorAll('.mki-link-mapper-line'));
      expect(order.slice(2)).toEqual(jasmine.arrayWithExactContents([line('a-x'), line('a-y')]));

      pressAt(halfway(line('c-z')));
      await render();
      expect(['a', 'b', 'c', 'x', 'y', 'z'].map(state)).toEqual([
        'linked',
        'linked',
        'linked partner',
        'linked',
        'linked',
        'linked partner',
      ]);
      expect(['a-x', 'a-y', 'b-x', 'c-z'].map(lineState)).toEqual(['', '', '', 'selected']);
      expect(Array.from(mapper.querySelectorAll('.mki-link-mapper-line')).at(-1)).toBe(line('c-z'));
    });

    it('LM-52: the other list scrolls to the first partner when none of them is in view (scenarios 12 and 30)', async () => {
      const { host, media, root, list, rows, render } = await setup((host) => {
        host.sources.set(many('Source', 60));
        host.targets.set(many('Target', 60));
        host.links.set([
          { source: 50, target: 1 },
          { source: 40, target: 1 },
          { source: 45, target: 1 },
          { source: 2, target: 3 },
          { source: 55, target: 3 },
        ]);
        host.height.set(300);
        host.spacer.set(400);
        host.scrollerHeight.set(500);
      });
      const scroller = root.querySelector<HTMLElement>('.scroller')!;
      scroller.scrollTop = 350;
      const page = [scroller.scrollTop, document.scrollingElement!.scrollTop];
      const scrollTo = spyOn(list('source'), 'scrollTo').and.callThrough();

      pressAt(contentOf(rows('target')[1]));
      await render();
      expect(inView(rows('source')[40])).toBeTrue();
      expect(list('source').scrollTop).toBeGreaterThan(0);
      expect((scrollTo.calls.mostRecent().args[0] as ScrollToOptions).behavior).toBe('instant');
      expect([scroller.scrollTop, document.scrollingElement!.scrollTop]).toEqual(page);

      // One partner in view is enough, and it need not be the first one.
      list('source').scrollTop = list('source').scrollHeight;
      await render();
      const end = list('source').scrollTop;
      expect([inView(rows('source')[2]), inView(rows('source')[55])]).toEqual([false, true]);
      pressAt(contentOf(rows('target')[3]));
      await render();
      expect(list('source').scrollTop).toBe(end);

      media.reduce = false;
      pressAt(contentOf(rows('target')[1]));
      expect((scrollTo.calls.mostRecent().args[0] as ScrollToOptions).behavior).toBe('smooth');
      await waitFor(() => inView(rows('source')[40]));
      expect(host.changes).toEqual([]);
    });

    it('LM-53: a press within 12 px of a line selects its link, and a second one clears it', async () => {
      const { host, line, lineState, lines, render } = await setup((host) => host.links.set(links('a-u d-x')));
      expect(lines()).toBe('a-u d-x');
      // The line between the two first items is level. The control in its middle is not in the way here.
      const at = along(line('a-u'), 0.2);

      for (const [distance, state] of [
        [11, 'selected'],
        [0, ''],
        [-11, 'selected'],
        [5, ''],
        [13, ''],
      ] as const) {
        pressAt({ x: at.x, y: at.y + distance });
        await render();
        expect(lineState('a-u')).withContext(`${distance} px away`).toBe(state);
      }
      expect(host.changes).toEqual([]);
    });

    it('LM-53: of two lines close to each other the closest one is taken (scenario 10)', async () => {
      const { line, lineState, press, state, render, lineRemove, lines } = await setup((host) => {
        host.linksPerSource.set('unlimited');
        host.links.set(links('a-u a-v'));
      });
      // The level line, and a place next to it where the other one is about 8 px away.
      const first = along(line('a-u'), 0.33);
      const second = Array.from({ length: 200 }, (_, step) => along(line('a-v'), step / 200)).find((at) => at.x >= first.x)!;
      expect(second.y - first.y).toBeGreaterThan(6);
      expect(second.y - first.y).toBeLessThan(10);
      const between = (share: number): At => ({ x: first.x, y: first.y + (second.y - first.y) * share });

      pressAt(between(0.4));
      await render();
      expect([lineState('a-u'), lineState('a-v')]).toEqual(['selected', '']);
      pressAt(between(0.6));
      await render();
      expect([lineState('a-u'), lineState('a-v')]).toEqual(['', 'selected']);
      expect([state('a'), state('u'), state('v')]).toEqual(['linked partner', 'linked', 'linked partner']);

      lineRemove()!.click();
      await render();
      expect(lines()).toBe('a-u');
      await press('b');
    });

    it('LM-53: the line a press would select is marked while the pointer is near it', async () => {
      const { mapper, line, lineState, cell, gutter } = await setup((host) => host.links.set(links('a-u d-x')));
      const at = halfway(line('a-u'));
      const hover = (y: number, init: PointerEventInit = {}): void => {
        pointer('pointermove', { x: at.x, y }, { buttons: 0, ...init });
      };

      hover(at.y + 10);
      expect(lineState('a-u')).toBe('near');
      hover(at.y + 30);
      expect(mapper.querySelector('[data-near]')).toBeNull();
      hover(at.y);
      expect(lineState('a-u')).toBe('near');
      pointer('pointerleave', at, { bubbles: false }, gutter);
      expect(mapper.querySelector('[data-near]')).toBeNull();
      // A finger does not hover.
      hover(at.y, { pointerType: 'touch' });
      expect(mapper.querySelector('[data-near]')).toBeNull();
      // During a drag a press selects nothing.
      pointer('pointerdown', centerOf(cell('b')), {}, cell('b'));
      pointer('pointermove', at);
      expect(mapper.querySelector('[data-near]')).toBeNull();
      pointer('pointerup', at);
    });

    it('LM-54: every change of the selection is reported with the items of the application', async () => {
      const { host, press, render, line } = await setup((host) => host.links.set(links('a-x')));
      const [sources, targets] = [host.sources() as Item[], host.targets() as Item[]];

      await press('a');
      expect(host.selections[0]).toEqual({ kind: 'source', item: sources[0] });
      expect((host.selections[0] as { item: Item }).item).toBe(sources[0]);
      await press('a');
      expect(host.selections[1]).toBeNull();
      await press('x');
      expect(host.selections[2]).toEqual({ kind: 'target', item: targets[3] });
      await press('a');
      const link = (host.links() as Link[])[0];
      expect(host.selections[3]).toEqual({ kind: 'link', link, source: sources[0], target: targets[3] });
      expect((host.selections[3] as { link: Link }).link).toBe(link);
      expect(Object.isFrozen(host.selections[3])).toBeTrue();
      pressAt(halfway(line('a-x')));
      await render();
      expect(host.selections[4]).toBeNull();
      expect(host.selections.length).toBe(5);
    });

    it('LM-55: the selection goes with its item or its link', async () => {
      const { host, mapper, press, render } = await setup((host) => host.links.set(links('a-x b-y')));

      await press('c');
      host.sources.set(named('Alpha Bravo'));
      await render();
      expect(host.log).toEqual(['select', 'clear']);
      // It does not come back with the item.
      host.sources.set(named(SOURCES));
      await render();
      expect(mapper.querySelector('[data-selected]')).toBeNull();

      await press('a', 'x');
      host.links.set(links('b-y'));
      await render();
      expect(host.log).toEqual(['select', 'clear', 'select', 'select', 'clear']);

      // An item that the filter hides is not shown either.
      await press('b');
      host.filter.set('unlinked');
      await render();
      expect(host.log.slice(5)).toEqual(['select', 'clear']);

      // An item that was disabled meanwhile cannot stay selected.
      await press('c');
      host.sources.set(named(SOURCES).map((item) => ({ ...item, disabled: true })));
      await render();
      expect(host.log.slice(7)).toEqual(['select', 'clear']);
      expect(host.changes).toEqual([]);
    });
  });

  describe('removing links', () => {
    it('LM-60: the control on the line, Delete and Backspace remove the selected link', async () => {
      const { host, lines, lineRemove, press, render } = await setup((host) => host.links.set(links('a-x b-y c-z')));
      expect(lineRemove()).toBeNull();

      await press('a', 'x');
      expect(lineRemove()!.getAttribute('aria-label')).toBe('Remove the link between "Alpha" and "Xray"');
      pressAt(lineRemove()!);
      await render();
      expect(lines()).toBe('b-y c-z');
      expect(lineRemove()).toBeNull();

      await press('b', 'y');
      expect(key('Delete').defaultPrevented).toBeTrue();
      await render();
      expect(lines()).toBe('c-z');
      await press('z', 'c');
      expect(key('Backspace').defaultPrevented).toBeTrue();
      await render();
      expect(lines()).toBe('');
      expect(host.edits.map((edit) => pairs(edit.removed))).toEqual(['a-x', 'b-y', 'c-z']);
      expect(host.edits.every((edit) => edit.added.length === 0)).toBeTrue();
    });

    it('LM-60: the keys work right after a press on the line, wherever the focus was', async () => {
      const { root, mapper, line, lines, render } = await setup((host) => host.links.set(links('a-x b-y')));

      root.querySelector<HTMLElement>('.after')!.focus();
      pressAt(halfway(line('a-x')));
      await render();
      expect(mapper.contains(document.activeElement)).toBeTrue();
      key('Delete');
      await render();
      expect(lines()).toBe('b-y');
      // The key goes nowhere without something to remove.
      expect(key('Delete', mapper).defaultPrevented).toBeFalse();
    });

    it('LM-61: the control stands at the middle of the line, or on the part that is in view (scenario 11)', async () => {
      const { host, gutter, lineRemove, list, rows, render } = await setup((host) => {
        host.sources.set(many('Source', 40));
        host.targets.set(many('Target', 40));
        host.links.set([{ source: 2, target: 4 }]);
        host.height.set(320);
      });
      pressAt(contentOf(rows('source')[2]));
      await render();
      pressAt(contentOf(rows('target')[4]));
      await render();
      const path = (): SVGPathElement => gutter.querySelector<SVGPathElement>('.mki-link-mapper-line')!;
      const visible = (): boolean => getComputedStyle(lineRemove()!).visibility === 'visible';
      expect(near(centerOf(lineRemove()!), halfway(path()), 1.5)).toBeTrue();

      // The source item and the middle of the line leave at the top, the target item stays.
      list('source').scrollTop = 420;
      await render();
      const control = lineRemove()!.getBoundingClientRect();
      const box = gutter.getBoundingClientRect();
      expect(visible()).toBeTrue();
      expect(control.top).toBeGreaterThanOrEqual(box.top - 0.5);
      expect(control.bottom).toBeLessThanOrEqual(box.bottom + 0.5);
      const length = path().getTotalLength();
      const distance = Math.min(
        ...Array.from({ length: 400 }, (_, step) => {
          const at = placeAt(path(), (length * step) / 399);
          const center = centerOf(lineRemove()!);
          return Math.hypot(at.x - center.x, at.y - center.y);
        }),
      );
      expect(distance).withContext('stands on the line').toBeLessThan(2);

      // No part of the line is in view: the control is out of sight and out of reach.
      list('target').scrollTop = 420;
      await render();
      expect(path()).toBeNull();
      expect(visible()).toBeFalse();
      list('source').scrollTop = 0;
      list('target').scrollTop = 0;
      await render();
      expect(visible()).toBeTrue();
      expect(near(centerOf(lineRemove()!), halfway(path()), 1.5)).toBeTrue();
      expect(host.changes).toEqual([]);
    });

    it('LM-62: the remove control of an item removes all of its links in one change', async () => {
      const { host, lines, removeOf, live, render } = await setup((host) => host.links.set(links('a-x b-x c-x d-y')));

      expect(removeOf('x')!.getAttribute('aria-label')).toBe('Remove the 3 links of "Xray"');
      expect(removeOf('d')!.getAttribute('aria-label')).toBe('Remove the link of "Delta"');
      expect(removeOf('e')).toBeNull();

      removeOf('x')!.click();
      await render();
      expect(lines()).toBe('d-y');
      expect(host.changes.length).toBe(1);
      expect(pairs(host.edits[0].removed)).toBe('a-x b-x c-x');
      expect(host.selections).toEqual([]);
      expect(live()).toBe('3 links removed.');
      removeOf('d')!.click();
      await render();
      expect(lines()).toBe('');
      expect(live()).toBe('Link removed.');
    });

    it('LM-63: the remove control of an item is in reach only while the item is selected, focused or hovered', async () => {
      const { root, removeOf, cell, press, render } = await setup((host) => host.links.set(links('a-x')));
      const visible = (): boolean => getComputedStyle(removeOf('a')!).visibility === 'visible';

      expect(visible()).toBeFalse();
      await press('a');
      root.querySelector<HTMLElement>('.after')!.focus();
      expect(visible()).withContext('selected').toBeTrue();
      cell('a').focus();
      await press('a');
      expect(visible()).withContext('focus on the item').toBeTrue();
      removeOf('a')!.focus();
      expect(document.activeElement).toBe(removeOf('a'));
      expect(visible()).withContext('focus on the control').toBeTrue();
      root.querySelector<HTMLElement>('.after')!.focus();
      await render();
      expect(visible()).toBeFalse();

      // Only a pointer that can hover brings it up: a tap must not hit something that was not there.
      const hovering = allRules().filter(
        (rule) => rule instanceof CSSStyleRule && /item:hover .*item-remove/.test(rule.selectorText),
      ) as CSSStyleRule[];
      expect(hovering.length).toBe(1);
      expect(hovering[0].style.visibility).toBe('visible');
      expect((hovering[0].parentRule as CSSMediaRule).conditionText).toContain('hover: hover');
    });

    it('LM-64: Delete and Backspace on an item remove its links, unless a link is selected', async () => {
      const { host, lines, cell, removeOf, press, render } = await setup((host) =>
        host.links.set(links('a-x b-x c-y d-z')),
      );

      // The selected link goes, although the focus is on an item with two links.
      await press('a', 'x');
      expect(document.activeElement).toBe(cell('x'));
      key('Delete');
      await render();
      expect(lines()).toBe('b-x c-y d-z');

      await press('b');
      key('Backspace');
      await render();
      expect(lines()).toBe('c-y d-z');
      expect(key('Delete', cell('a')).defaultPrevented).toBeFalse();

      // On its remove control the keys do the same.
      cell('c').focus();
      key('ArrowRight');
      expect(document.activeElement).toBe(removeOf('c'));
      key('Delete');
      await render();
      expect(lines()).toBe('d-z');
      expect(host.changes.length).toBe(3);
    });
  });

  describe('lines', () => {
    it('LM-70: a line runs from anchor to anchor, whatever the height of the items (scenario 13)', async () => {
      const { host, rows, row, line, lines, render } = await setup((host) => {
        host.links.set(links('a-x b-y c-z d-u'));
        host.sources.set(
          named(SOURCES).map((item) => (item.id === 'b' ? { ...item, detail: 'A second line of text' } : item)),
        );
      });
      expect(row('b').offsetHeight).toBeGreaterThan(row('a').offsetHeight);
      expect(lines()).toBe('a-x b-y c-z d-u');

      // An item over several lines, without the component being told.
      contentOf(row('b')).style.cssText = 'white-space: pre-line; line-height: 40px; height: 120px';
      await render();
      expect(row('b').offsetHeight).toBeGreaterThan(110);
      expect(lines()).toBe('a-x b-y c-z d-u');
      expect(rows('source').length).toBe(6);

      // Both ends leave straight towards the other list.
      const path = line('d-u');
      const total = path.getTotalLength();
      const [start, next] = [path.getPointAtLength(0), path.getPointAtLength(2)];
      const [before, end] = [path.getPointAtLength(total - 2), path.getPointAtLength(total)];
      expect(Math.abs(next.y - start.y)).toBeLessThan(0.3);
      expect(next.x - start.x).toBeGreaterThan(1.8);
      expect(Math.abs(end.y - before.y)).toBeLessThan(0.3);
      expect(end.x - before.x).toBeGreaterThan(1.8);
    });

    it('LM-70: the anchors are measured inside a scaled ancestor too', async () => {
      const { host, lines, line, lineState, lineRemove, loose, row, cell, gutter, drag, press, render } = await setup((host) => {
        host.transform.set('scale(0.6)');
        host.links.set(links('a-u c-z'));
      });

      expect(lines()).toBe('a-u c-z');
      pressAt(halfway(line('c-z')));
      await render();
      expect(lineState('c-z')).toBe('selected');
      expect(near(centerOf(lineRemove()!), halfway(line('c-z')))).toBeTrue();
      pointer('pointerdown', centerOf(cell('b')), {}, cell('b'));
      pointer('pointermove', centerOf(gutter));
      expect(near(endsOf(loose()!)[0], centerOf(anchorIn(row('b'))))).toBeTrue();
      expect(near(endsOf(loose()!)[1], centerOf(gutter))).toBeTrue();
      pointer('pointermove', centerOf(cell('x')));
      expect(near(endsOf(loose()!)[1], centerOf(anchorIn(row('x'))))).toBeTrue();
      pointer('pointerup', centerOf(cell('x')));
      await render();
      expect(lines()).toBe('a-u b-x c-z');

      host.transform.set('scale(1.5)');
      host.width.set(400);
      await render();
      expect(lines()).toBe('a-u b-x c-z');
      await press('f');
      await drag('d', 'w');
      expect(lines()).toBe('a-u b-x c-z d-w');
    });

    it('LM-71: the lines follow scrolling, new sizes, and changes of the lists, the links and the filter', async () => {
      const { host, list, row, lines, mapper, render } = await setup((host) => {
        host.links.set(links('a-u b-v c-w'));
        host.height.set(200);
      });
      expect(lines()).toContain('b-v');

      list('source').scrollTop = 40;
      await frame();
      await frame();
      expect(lines()).toContain('b-v');
      list('target').scrollTop = 25;
      await frame();
      await frame();
      expect(lines()).toContain('b-v');

      host.height.set(null);
      await render();
      expect(lines()).toBe('a-u b-v c-w');
      host.width.set(420);
      await render();
      expect(lines()).toBe('a-u b-v c-w');
      // Sizes that change without any binding.
      mapper.style.setProperty('--mki-link-mapper-gutter', '200px');
      await frame();
      await frame();
      expect(lines()).toBe('a-u b-v c-w');
      row('a').style.minHeight = '90px';
      await frame();
      await frame();
      expect(lines()).toBe('a-u b-v c-w');
      // The heading grows and moves the lists, none of which changes its size.
      mapper.querySelector<HTMLElement>('.mki-link-mapper-heading')!.style.paddingTop = '30px';
      await frame();
      await frame();
      expect(lines()).toBe('a-u b-v c-w');

      host.targets.set(named(TARGETS).reverse());
      await render();
      expect(lines()).toBe('a-u b-v c-w');
      host.links.set(links('a-z'));
      await render();
      expect(lines()).toBe('a-z');
      host.filter.set('unlinked');
      await render();
      expect(lines()).toBe('');
      host.filter.set('all');
      await render();
      expect(lines()).toBe('a-z');
    });

    it('LM-72: an item that is scrolled out of view keeps its line, cut off at the edge of the gutter', async () => {
      const { host, gutter, list, rows, render } = await setup((host) => {
        host.sources.set(many('Source', 40));
        host.targets.set(many('Target', 40));
        host.links.set([{ source: 0, target: 3 }]);
        host.height.set(300);
      });
      list('source').scrollTop = 500;
      await render();
      expect(inView(rows('source')[0])).toBeFalse();
      const path = gutter.querySelector<SVGPathElement>('.mki-link-mapper-line')!;
      const [from, to] = endsOf(path);
      expect(near(from, centerOf(anchorIn(rows('source')[0])))).toBeTrue();
      expect(near(to, centerOf(anchorIn(rows('target')[3])))).toBeTrue();
      // What is cut off cannot be hit either.
      const box = gutter.getBoundingClientRect();
      path.style.pointerEvents = 'stroke';
      const hit = Array.from({ length: 60 }, (_, step) => along(path, step / 60))
        .filter((at) => at.y > 0)
        .map((at) => ({ inside: at.y > box.top, hit: document.elementFromPoint(at.x, at.y) === path }));
      expect(hit.some((at) => !at.inside)).withContext('a part of the line is above the gutter').toBeTrue();
      expect(hit.filter((at) => at.hit !== at.inside)).toEqual([]);

      // The filter hides both items, and with them the line.
      host.filter.set('unlinked');
      await render();
      expect(gutter.querySelector('.mki-link-mapper-line')).toBeNull();
    });

    it('LM-73: only the lines that cross the visible part of the gutter are in the document (scenario 14)', async () => {
      const { gutter, list, render } = await setup((host) => {
        host.sources.set(many('Source', 500));
        host.targets.set(many('Target', 500));
        host.links.set(Array.from({ length: 500 }, (_, index) => ({ source: index, target: index })));
        host.height.set(300);
      });
      const drawn = (): number => gutter.querySelectorAll('.mki-link-mapper-line').length;
      expect(drawn()).toBeGreaterThan(4);
      expect(drawn()).toBeLessThan(20);

      list('source').scrollTop = 4000;
      await render();
      // The lines of the items passed over now cross the gutter from top to bottom.
      expect(drawn()).toBeGreaterThan(90);
      list('target').scrollTop = 4000;
      await render();
      expect(drawn()).toBeLessThan(20);
    });

    it('LM-75: outside a browser nothing is measured and no line is drawn (scenario 32)', async () => {
      const { host, mapper, state, press, lines, live } = await setup(
        (host) => host.links.set(links('a-x b-x')),
        [{ provide: PLATFORM_ID, useValue: 'server' }],
      );

      expect(['a', 'b', 'c', 'x'].map(state)).toEqual(['linked', 'linked', '', 'linked']);
      expect(mapper.textContent).toContain('4 of 6 not linked');
      expect(lines()).toBe('');
      expect(mapper.querySelector('.mki-link-mapper-lines')!.childElementCount).toBe(0);

      // Not that anybody could press there, but it must not fail either.
      await press('c', 'y');
      expect(host.changes.map(pairs)).toEqual(['a-x b-x c-y']);
      expect(live()).toBe('Linked "Charlie" and "Yankee".');
    });
  });

  describe('lists and filter', () => {
    it('LM-80: the lists stand side by side, and each scrolls on its own once the component has a height', async () => {
      const { host, mapper, list, gutter, rows, render } = await setup((host) => {
        host.sources.set(many('Source', 30));
        host.targets.set(many('Target', 3));
      });
      const [source, target] = [list('source'), list('target')];
      const boxes = (): DOMRect[] => [source, gutter, target].map((one) => one.getBoundingClientRect());
      let [first, middle, last] = boxes();
      expect(Math.abs(first.right - middle.left)).toBeLessThan(1);
      expect(Math.abs(middle.right - last.left)).toBeLessThan(1);
      expect(first.width).toBeCloseTo(last.width, 0);
      expect(middle.width).toBeCloseTo(96, 0);
      expect(first.top).toBe(last.top);
      // As tall as the items: nothing to scroll.
      expect(source.scrollHeight).toBe(source.clientHeight);
      expect(source.clientHeight).toBeGreaterThan(rows('source')[0].offsetHeight * 29);

      host.height.set(300);
      await render();
      [first, middle, last] = boxes();
      expect(mapper.offsetHeight).toBe(300);
      expect(first.bottom).toBeCloseTo(mapper.getBoundingClientRect().bottom, 0);
      expect(source.scrollHeight).toBeGreaterThan(source.clientHeight + 500);
      source.scrollTop = 100;
      expect(source.scrollTop).toBe(100);
      expect(target.scrollTop).toBe(0);
    });

    it('LM-81: a heading names the list and counts its items without a link, whatever the filter (scenario 27)', async () => {
      const { host, mapper, render } = await setup((host) => host.links.set(links('a-x b-x c-y d-z')));
      const headings = (): string[] =>
        Array.from(mapper.querySelectorAll('.mki-link-mapper-heading')).map((heading) => heading.textContent!.trim());

      expect(headings()).toEqual(['Sources2 of 6 not linked', 'Targets3 of 6 not linked']);
      host.filter.set('unlinked');
      host.sourcesLabel.set('Columns');
      host.targetsLabel.set('Fields');
      await render();
      expect(headings()).toEqual(['Columns2 of 6 not linked', 'Fields3 of 6 not linked']);
    });

    it('LM-82: the lists show every item or only those without a link, controlled or uncontrolled', async () => {
      const { host, mapper, shown, render } = await setup((host) => host.links.set(links('a-x b-y')));
      const [all, unlinked] = Array.from(mapper.querySelectorAll<HTMLElement>('.mki-link-mapper-filter-option'));
      expect(shown('source')).toBe('abcdef');
      expect(mapper.dataset['filter']).toBe('all');

      unlinked.click();
      await render();
      expect(shown('source')).toBe('cdef');
      expect(shown('target')).toBe('uvwz');
      expect(mapper.dataset['filter']).toBe('unlinked');
      expect(host.filters).toEqual(['unlinked']);
      all.click();
      await render();
      expect(shown('source')).toBe('abcdef');

      // Controlled: the application decides.
      host.passBack = false;
      host.filter.set('unlinked');
      await render();
      expect(shown('source')).toBe('cdef');
      all.click();
      await render();
      expect(host.filters).toEqual(['unlinked', 'all', 'all']);
      expect(shown('source')).toBe('cdef');
      host.filter.set(undefined);
      await render();
      expect(shown('source')).toBe('cdef');
    });

    it('LM-83: an item stays after its links were changed, until the filter is set again (scenario 15)', async () => {
      const { host, mapper, shown, lines, press, render } = await setup((host) => host.links.set(links('a-x')));
      const [, unlinked] = Array.from(mapper.querySelectorAll<HTMLElement>('.mki-link-mapper-filter-option'));

      unlinked.click();
      await render();
      expect(shown('source')).toBe('bcdef');
      await press('b', 'y');
      expect(shown('source')).toBe('bcdef');
      expect(shown('target')).toBe('uvwyz');
      expect(lines()).toBe('b-y');

      unlinked.click();
      await render();
      expect(shown('source')).toBe('cdef');
      expect(shown('target')).toBe('uvwz');
      // It was set already, so there is nothing to report.
      expect(host.filters).toEqual(['unlinked']);

      // The same when the application sets it.
      await press('c', 'z');
      expect(shown('source')).toBe('cdef');
      host.filter.set('all');
      await render();
      host.filter.set('unlinked');
      await render();
      expect(shown('source')).toBe('def');
    });

    it('LM-83: with original links the items that differ stay until these links are the original ones', async () => {
      const { host, mapper, shown, lines, press, render } = await setup((host) => {
        host.original.set(links('a-x'));
        host.links.set(links('a-x'));
        host.filter.set('unlinked');
      });
      const [, unlinked] = Array.from(mapper.querySelectorAll<HTMLElement>('.mki-link-mapper-filter-option'));

      await press('b', 'y');
      unlinked.click();
      await render();
      expect(shown('source')).toBe('bcdef');
      expect(shown('target')).toBe('uvwyz');
      expect(lines()).toBe('b-y');

      // Also an item that lost its link through a change of the application.
      host.links.set(links('b-y c-x'));
      await render();
      expect(shown('source')).toBe('abcdef');
      host.original.set(host.links() as Link[]);
      await render();
      expect(shown('source')).toBe('adef');
      expect(shown('target')).toBe('uvwz');
    });

    it('LM-84: the control for the filter can be left out, by input or by config', async () => {
      const { host, mapper, render } = await setup(undefined, [provideMkiLinkMapperConfig({ filterControl: false })]);
      const control = (): Element | null => mapper.querySelector('.mki-link-mapper-filter');
      expect(control()).toBeNull();

      host.filterControl.set(true);
      await render();
      expect(control()!.getAttribute('role')).toBe('group');
      expect(control()!.getAttribute('aria-label')).toBe('Items shown');
      const pressed = (): (string | null)[] =>
        Array.from(control()!.children).map((option) => option.getAttribute('aria-pressed'));
      expect(pressed()).toEqual(['true', 'false']);
      (control()!.children[1] as HTMLElement).click();
      await render();
      expect(pressed()).toEqual(['false', 'true']);

      host.filterControl.set(false);
      host.hint.set(false);
      await render();
      expect(mapper.querySelector('.mki-link-mapper-bar')).toBeNull();
    });

    it('LM-85: a list without an item to show says why', async () => {
      const { host, list, render } = await setup((host) => {
        host.sources.set([]);
        host.targets.set(named('Xray'));
      });
      const text = (side: MkiLinkMapperSide): string => list(side).textContent!.trim();
      expect(text('source')).toBe('No items.');
      expect(text('target')).toContain('Xray');

      host.sources.set(named('Alpha Bravo'));
      host.links.set(links('a-x b-x'));
      host.filter.set('unlinked');
      await render();
      expect(text('source')).toBe('Every item has a link.');
      expect(text('target')).toBe('Every item has a link.');
    });
  });

  describe('original links', () => {
    it('LM-90: lines and items that differ from the original links are marked (scenario 16)', async () => {
      const { host, mapper, state, lineState, press, render } = await setup((host) => {
        host.original.set(links('a-x b-y'));
        host.links.set(links('a-x b-y'));
      });
      const changed = (): string =>
        Array.from(mapper.querySelectorAll('.mki-link-mapper-item[data-changed]')).map(idOf).join('');
      expect(mapper.querySelector('[data-changed]')).toBeNull();

      await press('a', 'z');
      expect(changed()).toBe('axz');
      expect(lineState('a-z')).toBe('changed');
      expect(lineState('b-y')).toBe('');
      expect(state('x')).toBe('changed');
      expect(pairs(host.mapper().difference().added)).toBe('a-z');
      expect(pairs(host.mapper().difference().removed)).toBe('a-x');

      await press('a', 'x');
      expect(mapper.querySelector('[data-changed]')).toBeNull();
      expect(host.mapper().difference()).toEqual({ added: [], removed: [] });

      // The links are the new original ones: nothing differs any more.
      await press('c', 'z');
      expect(changed()).toBe('cz');
      host.original.set(host.links());
      await render();
      expect(mapper.querySelector('[data-changed]')).toBeNull();
    });

    it('LM-90: without original links nothing is marked, and without any link in them every link is', async () => {
      const { host, mapper, press, lineState, render } = await setup((host) => host.links.set(links('a-x')));

      await press('b', 'y');
      expect(mapper.querySelector('[data-changed]')).toBeNull();
      host.original.set([]);
      await render();
      expect([lineState('a-x'), lineState('b-y')]).toEqual(['changed', 'changed']);
      host.original.set(null);
      await render();
      expect(mapper.querySelector('[data-changed]')).toBeNull();
    });

    it('LM-91: only the pairs count, neither their order nor the objects', async () => {
      const { host, mapper, press } = await setup((host) => {
        host.original.set(links('a-x b-y c-z'));
        host.links.set(links('c-z a-x b-y').map((link) => ({ ...link, note: 'another object' })));
      });
      expect(mapper.querySelector('[data-changed]')).toBeNull();

      await press('a', 'x');
      key('Delete');
      await press('b', 'x');
      await press('b', 'y');
      await press('a', 'x');
      expect(pairs(host.links() as Link[])).toBe('c-z b-y a-x');
      expect(mapper.querySelector('[data-changed]')).toBeNull();
    });

    it('LM-92: the difference can be read at any time, and is empty without original links', async () => {
      const { host, render, fixture } = await setup((host) => host.links.set(links('a-x')));
      const mapper = host.mapper();
      expect(mapper.difference()).toEqual({ added: [], removed: [] });

      host.original.set(links('b-y'));
      // Before anything is drawn again.
      fixture.changeDetectorRef.detectChanges();
      expect(pairs(mapper.difference().added)).toBe('a-x');
      expect(pairs(mapper.difference().removed)).toBe('b-y');
      expect(Object.isFrozen(mapper.difference())).toBeTrue();
      expect('set' in mapper.difference).toBeFalse();
      await render();
    });
  });

  describe('read-only', () => {
    it('LM-100: nothing can be linked or removed, and selecting and the filter keep working (scenario 17)', async () => {
      const { host, mapper, lines, loose, gutter, state, line, lineState, lineRemove, removeOf, hint, cell, press, drag, render, shown } =
        await setup((host) => {
          host.links.set(links('a-x b-x'));
          host.readonly.set(true);
        });
      expect(mapper.hasAttribute('data-readonly')).toBeTrue();
      expect(removeOf('a')).toBeNull();
      expect(removeOf('x')).toBeNull();
      expect(hint()).toBe('Press an item to see what it is linked with.');

      await press('a');
      expect(state('x')).toBe('linked partner');
      expect(mapper.hasAttribute('data-linking')).toBeFalse();
      expect(mapper.querySelector('[data-unavailable]')).toBeNull();
      // Nothing can be linked, so this selects the other item.
      await press('y');
      expect(state('y')).toBe('selected');
      expect(state('a')).toBe('linked');
      await press('x');
      expect([state('a'), state('b')]).toEqual(['linked partner', 'linked partner']);

      pointer('pointerdown', centerOf(cell('c')), {}, cell('c'));
      pointer('pointermove', centerOf(gutter));
      expect(loose()).toBeNull();
      pointer('pointerup', centerOf(gutter));
      await drag('c', 'y');

      pressAt(halfway(line('a-x')));
      await render();
      expect(lineState('a-x')).toBe('selected');
      expect(lineRemove()).toBeNull();
      expect(key('Delete').defaultPrevented).toBeFalse();
      key('Escape');
      expect(key('Backspace', cell('a')).defaultPrevented).toBeFalse();
      expect(host.changes).toEqual([]);
      expect(lines()).toBe('a-x b-x');

      mapper.querySelectorAll<HTMLElement>('.mki-link-mapper-filter-option')[1].click();
      await render();
      expect(shown('source')).toBe('cdef');
    });

    it('LM-101: a drag ends without a change when the component becomes read-only', async () => {
      const { host, mapper, cell, loose, render } = await setup((host) => host.links.set([]));

      pointer('pointerdown', centerOf(cell('a')), {}, cell('a'));
      pointer('pointermove', centerOf(cell('x')));
      host.readonly.set(true);
      await render();
      expect(loose()).toBeNull();
      expect(mapper.hasAttribute('data-dragging')).toBeFalse();
      expect(mapper.querySelector('[data-drop]')).toBeNull();
      pointer('pointerup', centerOf(cell('x')));
      click(centerOf(cell('x')), cell('x'));
      await render();
      expect(host.log).toEqual([]);
    });
  });

  describe('keyboard', () => {
    it('LM-110: each list is one stop, and the arrow keys, Home, End and typing move inside it', async () => {
      const { host, mapper, cell, render } = await setup((host) =>
        host.sources.set([
          { id: 'a', label: 'Alpha' },
          { id: 'b', label: 'Bravo', disabled: true },
          { id: 'c', label: 'Charlie' },
          { id: 'd', label: 'Chase' },
          { id: 'e', label: 'Écho' },
        ]),
      );
      const stops = (): (string | null)[] =>
        Array.from(mapper.querySelectorAll<HTMLElement>('.mki-link-mapper-content[tabindex="0"]')).map(
          (one) => one.textContent!.trim(),
        );
      const focused = (): string => document.activeElement!.textContent!.trim();
      expect(stops()).toEqual(['Alpha', 'Uniform']);

      cell('a').focus();
      const pressed = (name: string): string => {
        expect(key(name).defaultPrevented).withContext(name).toBeTrue();
        return focused();
      };
      // Disabled items are reached too, so that they can be read.
      expect(pressed('ArrowDown')).toBe('Bravo');
      expect(pressed('ArrowDown')).toBe('Charlie');
      expect(pressed('ArrowUp')).toBe('Bravo');
      expect(pressed('End')).toBe('Écho');
      expect(pressed('ArrowDown')).toBe('Écho');
      expect(pressed('Home')).toBe('Alpha');
      expect(pressed('ArrowUp')).toBe('Alpha');
      expect(host.log).toEqual([]);

      // Characters typed one after the other are one text.
      expect(pressed('c')).toBe('Charlie');
      expect(pressed('h')).toBe('Charlie');
      expect(pressed('a')).toBe('Charlie');
      expect(pressed('s')).toBe('Chase');
      await new Promise((resolve) => setTimeout(resolve, 750));
      // The same character again goes on to the next item that starts with it.
      expect(pressed('C')).toBe('Charlie');
      expect(pressed('C')).toBe('Chase');
      await render();
      // The list remembers the item for the next time the Tab key comes along.
      expect(stops()).toEqual(['Chase', 'Uniform']);

      host.sources.set([{ id: 'n', label: 'New' }, { id: 'a', label: 'Alpha' }]);
      await render();
      expect(stops().length).toBe(2);
    });

    it('LM-110: keys with a modifier are left to the browser', async () => {
      const { cell } = await setup();
      cell('b').focus();

      for (const init of [{ ctrlKey: true }, { metaKey: true }, { altKey: true }]) {
        for (const name of ['c', 'ArrowDown', 'Home', 'Enter', 'Delete']) {
          expect(key(name, cell('b'), init).defaultPrevented).withContext(name).toBeFalse();
        }
      }
      expect(document.activeElement).toBe(cell('b'));
    });

    it('LM-111: linking, selecting a link and removing it need no pointer (scenario 20)', async () => {
      const { host, mapper, cell, removeOf, lineRemove, lines, state, render } = await setup((host) => host.links.set([]));

      cell('a').focus();
      key('ArrowDown');
      expect(key('Enter').defaultPrevented).toBeTrue();
      await render();
      expect(state('b')).toBe('selected');
      cell('u').focus();
      key('ArrowDown');
      expect(key(' ').defaultPrevented).toBeTrue();
      await render();
      expect(lines()).toBe('b-v');

      key('Delete');
      await render();
      expect(lines()).toBe('');

      // Both ends again select the link, and its control can be focused.
      key('Enter');
      cell('b').focus();
      key('Enter');
      await render();
      expect(lines()).toBe('b-v');
      key('Enter');
      cell('v').focus();
      key('Enter');
      await render();
      expect(mapper.querySelector('.mki-link-mapper-line[data-selected]')).not.toBeNull();
      expect(lineRemove()!.tabIndex).toBe(0);
      key('Escape');
      await render();

      // The way to the remove control of an item and back.
      cell('b').focus();
      expect(key('ArrowLeft').defaultPrevented).toBeFalse();
      expect(key('ArrowRight').defaultPrevented).toBeTrue();
      expect(document.activeElement).toBe(removeOf('b'));
      expect(key('ArrowRight').defaultPrevented).toBeFalse();
      expect(key('ArrowLeft').defaultPrevented).toBeTrue();
      expect(document.activeElement).toBe(cell('b'));
      cell('c').focus();
      expect(key('ArrowRight').defaultPrevented).toBeFalse();
      // The keys that press the control are left to the browser, which turns them into a click.
      cell('b').focus();
      key('ArrowRight');
      expect(key('Enter').defaultPrevented).toBeFalse();
      expect(key(' ').defaultPrevented).toBeFalse();
      expect(host.changes.length).toBe(3);
      expect(mapper.querySelector('.mki-link-mapper-item[data-selected]')).toBeNull();
    });

    it('LM-111: a key that is held down presses once', async () => {
      const { host, cell, render } = await setup();

      cell('a').focus();
      key('Enter');
      expect(key('Enter', cell('a'), { repeat: true }).defaultPrevented).toBeTrue();
      await render();
      expect(host.log).toEqual(['select']);
    });

    it('LM-112: an item that takes the focus by keyboard is brought into view by its list alone', async () => {
      const { host, root, list, rows, render } = await setup((host) => {
        host.sources.set(many('Source', 60));
        host.height.set(300);
        host.spacer.set(400);
        host.scrollerHeight.set(500);
      });
      const scroller = root.querySelector<HTMLElement>('.scroller')!;
      // The lower part of the component is outside the visible part of the page.
      scroller.scrollTop = 80;
      const at = scroller.scrollTop;

      contentOf(rows('source')[0]).focus({ preventScroll: true });
      key('End');
      await render();
      expect(document.activeElement).toBe(contentOf(rows('source')[59]));
      expect(inView(rows('source')[59])).toBeTrue();
      for (let step = 0; step < 12; step++) {
        key('ArrowUp');
        expect(inView(rows('source')[58 - step])).withContext(`${step} steps up`).toBeTrue();
      }
      key('Home');
      expect(inView(rows('source')[0])).toBeTrue();
      expect(list('source').scrollTop).toBeLessThanOrEqual(1);
      expect(scroller.scrollTop).toBe(at);
      expect(host.log).toEqual([]);
    });

    it('LM-113: a key the component acts on goes no further, and Escape without anything to clear does (scenario 21)', async () => {
      const { root, cell, press, line, render } = await setup((host) => host.links.set(links('a-x')));
      const heard: string[] = [];
      root.addEventListener('keydown', (event) => heard.push(event.key));

      await press('b');
      key('Escape');
      expect(heard).toEqual([]);
      await render();
      expect(key('Escape').defaultPrevented).toBeFalse();
      expect(heard).toEqual(['Escape']);

      cell('a').focus();
      for (const name of ['ArrowDown', 'ArrowUp', 'End', 'Home', 'Enter', 'Enter', 'c']) {
        key(name);
      }
      expect(heard).toEqual(['Escape']);
      pressAt(halfway(line('a-x')));
      await render();
      key('Escape');
      expect(heard).toEqual(['Escape']);
      await render();
      key('F2', cell('a'));
      key('Tab', cell('a'));
      expect(heard).toEqual(['Escape', 'F2', 'Tab']);
    });

    it('LM-113: a key in a form field inside an item is left alone', async () => {
      const { host, root, row, press, lines, render } = await setup((host) => {
        host.itemTemplate.set(true);
        host.links.set(links('a-x'));
      });
      const heard: string[] = [];
      root.addEventListener('keydown', (event) => heard.push(event.key));
      const field = row('a').querySelector<HTMLElement>('.own-field')!;

      await press('a', 'x');
      field.focus();
      const names = ['Backspace', 'Delete', 'Escape', 'Enter', 'a', 'Home', 'ArrowDown'];
      expect(names.some((name) => key(name, field).defaultPrevented)).toBeFalse();
      expect(heard).toEqual(names);
      await render();
      expect(lines()).toBe('a-x');
      expect(host.changes).toEqual([]);
    });

    it('LM-114: the focus goes to the item when its remove control goes away (scenario 28)', async () => {
      const { cell, removeOf, render, lines } = await setup((host) => host.links.set(links('a-x b-y')));

      cell('b').focus();
      key('ArrowRight');
      // What the browser makes of the Enter key.
      (document.activeElement as HTMLElement).click();
      await render();
      expect(lines()).toBe('a-x');
      expect(removeOf('b')).toBeNull();
      expect(document.activeElement).toBe(cell('b'));
    });

    it('LM-114: the focus goes to the source item when the control on the line goes away', async () => {
      const { cell, lineRemove, press, render } = await setup((host) => host.links.set(links('a-x b-y')));

      await press('y', 'b');
      lineRemove()!.focus();
      lineRemove()!.click();
      await render();
      expect(document.activeElement).toBe(cell('b'));

      // The same when the selection is cleared.
      await press('a', 'x');
      lineRemove()!.focus();
      key('Escape');
      await render();
      expect(lineRemove()).toBeNull();
      expect(document.activeElement).toBe(cell('a'));
    });

    it('LM-114: the focus goes to the source item when the line is scrolled out of view, and the list stays', async () => {
      const { rows, list, lineRemove, render } = await setup((host) => {
        host.sources.set(many('Source', 40));
        host.targets.set(many('Target', 40));
        host.links.set([{ source: 1, target: 1 }]);
        host.height.set(300);
      });
      pressAt(contentOf(rows('source')[1]));
      await render();
      pressAt(contentOf(rows('target')[1]));
      await render();
      lineRemove()!.focus();

      list('source').scrollTop = 600;
      await frame();
      await frame();
      expect(document.activeElement).toBe(lineRemove());
      list('target').scrollTop = 600;
      await frame();
      await frame();
      expect(document.activeElement).toBe(contentOf(rows('source')[1]));
      expect(list('source').scrollTop).toBe(600);
    });

    it('LM-114: the focus goes to the closest item that is shown, or to the component', async () => {
      const { host, root, mapper, cell, render } = await setup();

      cell('c').focus();
      host.sources.set(named('Alpha Bravo Delta Echo'));
      await render();
      expect(document.activeElement).toBe(cell('d'));
      host.sources.set(named('Alpha Bravo'));
      await render();
      expect(document.activeElement).toBe(cell('b'));
      host.sources.set([]);
      await render();
      expect(document.activeElement).toBe(mapper);

      // Nothing is taken from another element.
      host.sources.set(named(SOURCES));
      await render();
      root.querySelector<HTMLElement>('.after')!.focus();
      host.sources.set([]);
      await render();
      expect(document.activeElement).toBe(root.querySelector('.after'));
    });

    it('LM-114: the focus is not taken from what got it while the items changed', async () => {
      const { host, row, cell, render } = await setup((host) => host.itemTemplate.set(true));

      cell('a').focus();
      host.waiting.set('n');
      host.sources.set(named('November Bravo Charlie'));
      await render();
      expect(document.activeElement).toBe(row('n').querySelector('.own-field'));
    });

    /**
     * Replaces the focused item by one whose field takes the focus and hands it on to another
     * element, the way a field that opens a dialog does.
     */
    const handOn = async ({ host, mapper, cell, render }: Harness, next: HTMLElement): Promise<void> => {
      host.itemTemplate.set(true);
      host.sources.set(named(SOURCES));
      await render();
      cell('a').focus();
      mapper.addEventListener('focusin', () => next.focus(), { once: true });
      host.waiting.set('n');
      host.sources.set(named('November Bravo Charlie'));
      await render();
    };

    it('LM-114: the focus is not taken from an element outside of the component either', async () => {
      const harness = await setup();
      const after = harness.root.querySelector<HTMLElement>('.after')!;

      await handOn(harness, after);
      expect(document.activeElement).toBe(after);
    });

    it('LM-114: in a shadow root too, the focus goes to the closest item that is shown, or to the component', async () => {
      TestBed.overrideComponent(Host, { set: { encapsulation: ViewEncapsulation.ShadowDom } });
      const { host, root, mapper, cell, render } = await setup();
      const shadow = root.shadowRoot!;

      cell('c').focus();
      host.sources.set(named('Alpha Bravo Delta Echo'));
      await render();
      expect(shadow.activeElement).toBe(cell('d'));
      host.sources.set([]);
      await render();
      expect(shadow.activeElement).toBe(mapper);
    });

    it('LM-114: in a shadow root too, the focus is not taken from what got it, inside that root or outside of it', async () => {
      TestBed.overrideComponent(Host, { set: { encapsulation: ViewEncapsulation.ShadowDom } });
      const harness = await setup();
      const shadow = harness.root.shadowRoot!;
      const inside = shadow.querySelector<HTMLElement>('.after')!;
      const outside = document.createElement('button');
      document.body.append(outside);

      await handOn(harness, inside);
      expect(shadow.activeElement).toBe(inside);
      await handOn(harness, outside);
      expect(document.activeElement).toBe(outside);
      outside.remove();
    });

    it('LM-114: in a shadow root of the body, the focus is not taken from what got it inside that root', async () => {
      const harness = await setup();
      const page = document.createElement('iframe');
      document.body.append(page);
      // The document of the page names its body, whether something in this root has the focus or nothing at all.
      const shadow = page.contentDocument!.body.attachShadow({ mode: 'open' });
      shadow.append(harness.root);
      const inside = shadow.querySelector<HTMLElement>('.after')!;

      await handOn(harness, inside);
      expect(shadow.activeElement).toBe(inside);
      page.remove();
    });

    it('LM-114: the focus stays on an item that moves to another place', async () => {
      const { host, cell, render } = await setup();

      for (const id of ['a', 'c', 'f']) {
        cell(id).focus();
        host.sources.update((items) => [...(items as Item[])].reverse());
        await render();
        expect(document.activeElement).withContext(id).toBe(cell(id));
      }
    });
  });

  describe('texts and templates', () => {
    it('LM-120: every text comes from the labels setting', async () => {
      const labels: MkiLinkMapperLabels = {
        sources: '[sources]',
        targets: '[targets]',
        unlinkedCount: (unlinked, total) => `[count ${unlinked}/${total}]`,
        filter: '[filter]',
        filterAll: '[all]',
        filterUnlinked: '[unlinked]',
        hintIdle: '[idle]',
        hintItem: (label) => `[item ${label}]`,
        hintLink: (removable) => `[link ${removable}]`,
        hintReadonly: '[readonly]',
        linkCount: (count) => `[${count}]`,
        unlinked: '[none]',
        linkedWith: (partners) => `[with ${partners.join('+')}]`,
        changed: '[changed]',
        unavailable: '[unavailable]',
        removeLinks: (label, count) => `[remove ${count} of ${label}]`,
        removeLink: (source, target) => `[remove ${source}-${target}]`,
        noItems: '[no items]',
        allLinked: '[all linked]',
        announceSelected: (label) => `[selected ${label}]`,
        announceLinkSelected: (source, target) => `[selected ${source}-${target}]`,
        announceLinked: (source, target, replaced) =>
          `[linked ${source}-${target} for ${replaced.map((link) => `${link.source}-${link.target}`).join()}]`,
        announceRemoved: (count) => `[removed ${count}]`,
        announceRefused: (source, target) => `[refused ${source}-${target}]`,
      };
      const { host, mapper, live, hint, press, removeOf, lineRemove, list, render } = await setup(
        (host) => {
          host.original.set([]);
          host.links.set(links('a-x b-x'));
          host.canLink.set(({ target }) => target.id !== 'z');
        },
        [provideMkiLinkMapperConfig({ labels })],
      );
      /** Every text of the component that comes from neither the items nor the setting. */
      const foreign = (): string[] => {
        const texts: string[] = [];
        const walker = document.createTreeWalker(mapper, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
        for (let node: Node | null = walker.currentNode; node; node = walker.nextNode()) {
          if (node instanceof Element) {
            texts.push(...['title', 'aria-label'].map((name) => (node as Element).getAttribute(name) ?? ''));
          } else {
            texts.push(node.textContent!);
          }
        }
        const own = new Set([...`${SOURCES} ${TARGETS} Mapping`.split(' '), '']);
        return texts
          .flatMap((text) => text.replace(/\[[^\]]*\]/g, '\n').split('\n'))
          .map((text) => text.trim())
          .filter((text) => !own.has(text));
      };

      expect(foreign()).toEqual([]);
      expect(mapper.textContent).toContain('[count 4/6]');
      expect(hint()).toBe('[idle]');
      expect(mapper.querySelector('.mki-link-mapper-link-count')!.textContent).toBe('[2]');
      expect(removeOf('x')!.title).toBe('[remove 2 of Xray]');
      await press('c');
      expect(hint()).toBe('[item Charlie]');
      expect(live()).toBe('[selected Charlie] [item Charlie]');
      expect(foreign()).toEqual([]);
      await press('z');
      expect(live()).toBe('[refused Charlie-Zulu]');
      await press('x');
      expect(live()).toBe('[linked Charlie-Xray for ]');
      await press('c', 'x');
      expect(hint()).toBe('[link true]');
      expect(live()).toBe('[selected Charlie-Xray] [link true]');
      expect(lineRemove()!.getAttribute('aria-label')).toBe('[remove Charlie-Xray]');
      key('Delete');
      await render();
      expect(live()).toBe('[removed 1]');
      host.readonly.set(true);
      host.sources.set([]);
      await render();
      expect(hint()).toBe('[readonly]');
      expect(list('source').textContent!.trim()).toBe('[no items]');
      expect(foreign()).toEqual([]);
    });

    it('LM-120: texts that are left out keep their default', async () => {
      const { mapper, hint } = await setup(undefined, [provideMkiLinkMapperConfig({ labels: { sources: 'Columns' } })]);

      expect(mapper.textContent).toContain('Columns');
      expect(mapper.textContent).toContain('Targets');
      expect(hint()).toBe('To link two items, press both or drag a line between them.');
    });

    it('LM-121: a text that does not fit is cut off, and the tooltip has all of it with the partners', async () => {
      const long = 'A label that is far too long for the room it has in a list of this width';
      const { host, cell, render } = await setup((host) => {
        host.sources.set([{ id: 'a', label: long, detail: `Second line: ${long}` }, { id: 'b', label: 'Bravo' }]);
        host.linksPerSource.set(3);
        host.links.set(links('a-z a-x'));
      });

      for (const part of ['.mki-link-mapper-label', '.mki-link-mapper-detail']) {
        const text = cell('a').querySelector<HTMLElement>(part)!;
        expect(text.scrollWidth).toBeGreaterThan(text.clientWidth);
        expect(getComputedStyle(text).textOverflow).toBe('ellipsis');
      }
      // The partners in the order of their list.
      expect(cell('a').title).toBe(`${long}\nSecond line: ${long}\nLinked with Xray, Zulu.`);
      expect(cell('b').title).toBe('Bravo');
      host.links.set([]);
      await render();
      expect(cell('a').title).toBe(`${long}\nSecond line: ${long}`);
    });

    it('LM-122: a template replaces the content of the items and nothing else', async () => {
      const { host, row, cell, removeOf, lines, press, render } = await setup((host) => {
        host.itemTemplate.set(true);
        host.targets.set([{ id: 'x', label: 'Xray', group: 'own' }, ...named('Yankee Zulu')]);
        host.linksPerSource.set('unlimited');
        host.original.set([]);
        host.links.set(links('a-y a-x b-x'));
      });
      const own = (id: string): string => cell(id).querySelector('.own')!.textContent!.replace(/\s+/g, ' ').trim();

      expect(own('a')).toBe('Alpha source [Xray,Yankee] true');
      expect(own('x')).toBe('Xray target own [Alpha,Bravo] true');
      expect(own('c')).toBe('Charlie source [] false');
      expect(cell('a').querySelector('.mki-link-mapper-label')).toBeNull();
      expect(anchorIn(row('a'))).not.toBeNull();
      expect(row('a').querySelector('.mki-link-mapper-link-count')!.textContent).toBe('2');
      expect(removeOf('a')).not.toBeNull();
      expect(lines()).toBe('a-x a-y b-x');

      await press('c', 'z');
      expect(own('c')).toBe('Charlie source [Zulu] true');
      host.itemTemplate.set(false);
      await render();
      expect(cell('a').querySelector('.mki-link-mapper-label')!.textContent).toBe('Alpha');
    });

    it('LM-123: an item with more than one link shows their number', async () => {
      const { row } = await setup((host) => host.links.set(links('a-x b-x c-y')));
      const count = (id: string): string | undefined =>
        row(id).querySelector('.mki-link-mapper-link-count')?.textContent ?? undefined;

      expect([count('x'), count('y'), count('z'), count('a')]).toEqual(['2', undefined, undefined, undefined]);
    });

    it('LM-124: a template replaces the text of a list that shows no item', async () => {
      const { host, list, render } = await setup((host) => {
        host.emptyTemplate.set(true);
        host.sources.set([]);
        host.targets.set(named('Xray'));
      });
      const text = (side: MkiLinkMapperSide): string | undefined =>
        list(side).querySelector('.own-empty')?.textContent ?? undefined;
      expect(text('source')).toBe('source no-items');
      expect(text('target')).toBeUndefined();

      host.sources.set(named('Alpha'));
      host.links.set(links('a-x'));
      host.filter.set('unlinked');
      await render();
      expect(text('source')).toBe('source all-linked');
      expect(text('target')).toBe('target all-linked');
    });

    it('LM-125: the hint line follows the state, and can be left out', async () => {
      const { host, mapper, hint, cell, gutter, press, render } = await setup((host) => host.links.set(links('a-x')));
      const idle = 'To link two items, press both or drag a line between them.';
      const item = 'Choose its partner in the other list.';
      expect(hint()).toBe(idle);

      await press('b');
      expect(hint()).toBe(item);
      await press('b');
      expect(hint()).toBe(idle);
      pointer('pointerdown', centerOf(cell('b')), {}, cell('b'));
      pointer('pointermove', centerOf(gutter));
      await render();
      expect(hint()).toBe(item);
      pointer('pointerup', centerOf(gutter));
      await render();
      expect(hint()).toBe(idle);
      await press('a', 'x');
      expect(hint()).toBe('Press Delete or the button on the line to remove the link.');
      host.readonly.set(true);
      await render();
      expect(hint()).toBe('Press an item to see what it is linked with.');

      host.hint.set(false);
      await render();
      expect(hint()).toBeNull();
      expect(mapper.querySelector('.mki-link-mapper-filter')).not.toBeNull();
    });

    it('LM-125: the config leaves the hint line out unless an input asks for it', async () => {
      const { host, hint, render } = await setup(undefined, [provideMkiLinkMapperConfig({ hint: false })]);
      expect(hint()).toBeNull();

      host.hint.set(true);
      await render();
      expect(hint()).not.toBeNull();
    });
  });

  describe('direction', () => {
    it('LM-130: right to left, the lists, the lines and the arrow keys are mirrored (scenario 26)', async () => {
      const { host, list, row, cell, removeOf, lines, line, drag, render } = await setup((host) => {
        host.dir.set('rtl');
        host.links.set(links('a-u b-x'));
      });
      const left = (element: Element): number => element.getBoundingClientRect().left;

      expect(left(list('source'))).toBeGreaterThan(left(list('target')));
      // Each anchor is on the side of the gutter.
      expect(left(anchorIn(row('a')))).toBeLessThan(left(cell('a')));
      expect(left(anchorIn(row('u')))).toBeGreaterThan(left(cell('u')));
      expect(lines()).toBe('a-u b-x');
      const [from, to] = endsOf(line('a-u'));
      expect(from.x).toBeGreaterThan(to.x);

      await drag('c', 'z');
      expect(lines()).toBe('a-u b-x c-z');
      cell('b').focus();
      expect(key('ArrowRight').defaultPrevented).toBeFalse();
      expect(key('ArrowLeft').defaultPrevented).toBeTrue();
      expect(document.activeElement).toBe(removeOf('b'));
      expect(key('ArrowRight').defaultPrevented).toBeTrue();
      expect(document.activeElement).toBe(cell('b'));

      // The lists change places without any of them changing its size.
      host.dir.set('ltr');
      await render();
      expect(left(list('source'))).toBeLessThan(left(list('target')));
      expect(lines()).toBe('a-u b-x c-z');
      host.dir.set('rtl');
      await render();
      expect(lines()).toBe('a-u b-x c-z');
    });

    it('LM-130: the scroll bar of the source list is on its outer side in both directions', async () => {
      const { host, list, row, render } = await setup((host) => host.height.set(200));
      const textDirection = (): string => getComputedStyle(row('a')).direction;

      expect(getComputedStyle(list('source')).direction).toBe('rtl');
      expect(textDirection()).toBe('ltr');
      expect(getComputedStyle(list('target')).direction).toBe('ltr');
      host.dir.set('rtl');
      await render();
      expect(getComputedStyle(list('source')).direction).toBe('ltr');
      expect(textDirection()).toBe('rtl');
      expect(getComputedStyle(list('target')).direction).toBe('rtl');
    });
  });

  describe('accessibility', () => {
    it('is a named group with two grids, one row for each item', async () => {
      const { host, mapper, list, rows, row, cell, removeOf, render } = await setup((host) => {
        host.sources.set([...named('Alpha Bravo'), { id: 'c', label: 'Charlie', disabled: true }]);
        host.links.set(links('a-x'));
      });

      expect(mapper.getAttribute('role')).toBe('group');
      expect(mapper.getAttribute('aria-label')).toBe('Mapping');
      for (const [side, name, count] of [
        ['source', 'Sources', '2 of 3 not linked'],
        ['target', 'Targets', '5 of 6 not linked'],
      ] as const) {
        expect(list(side).getAttribute('role')).toBe('grid');
        expect(document.getElementById(list(side).getAttribute('aria-labelledby')!)!.textContent).toBe(name);
        expect(document.getElementById(list(side).getAttribute('aria-describedby')!)!.textContent).toBe(count);
        expect(rows(side).every((one) => one.getAttribute('role') === 'row')).toBeTrue();
      }
      expect(cell('a').getAttribute('role')).toBe('gridcell');
      expect(removeOf('a')!.parentElement!.getAttribute('role')).toBe('gridcell');
      expect(cell('a').getAttribute('aria-selected')).toBe('false');
      expect(cell('c').getAttribute('aria-disabled')).toBe('true');
      expect(cell('c').hasAttribute('aria-selected')).toBeFalse();
      // What says nothing new to a screen reader is hidden from it.
      expect(mapper.querySelector('.mki-link-mapper-lines')!.getAttribute('aria-hidden')).toBe('true');
      expect(anchorIn(row('a')).getAttribute('aria-hidden')).toBe('true');

      host.label.set(undefined);
      host.sources.set([]);
      await render();
      expect(mapper.hasAttribute('aria-label')).toBeFalse();
      // A grid without a row would be broken.
      expect(list('source').getAttribute('role')).toBe('group');
    });

    it('the description of an item says what it is linked with, that it was changed, and that it cannot be linked', async () => {
      const { cell, press } = await setup((host) => {
        host.original.set(links('a-x'));
        host.links.set(links('a-x b-x c-y'));
        host.linksPerTarget.set(2);
      });
      const description = (id: string): string =>
        document.getElementById(cell(id).getAttribute('aria-describedby')!)!.textContent!;

      expect(description('a')).toBe('Linked with Xray.');
      expect(description('x')).toBe('Linked with Alpha, Bravo. Changed.');
      expect(description('d')).toBe('Not linked.');
      await press('d');
      expect(description('x')).toBe('Linked with Alpha, Bravo. Changed. Cannot be linked with the selected item.');
      expect(description('y')).toBe('Linked with Charlie. Changed.');
    });

    it('the Tab key goes to the filter, the two lists and the control on the line, in this order', async () => {
      const { mapper, cell, lineRemove, press } = await setup((host) => host.links.set(links('b-x')));

      await press('b', 'x');
      const stops = Array.from(mapper.querySelectorAll<HTMLElement>('button, [tabindex]')).filter((one) => one.tabIndex === 0);
      expect(stops).toEqual([
        ...Array.from(mapper.querySelectorAll<HTMLElement>('.mki-link-mapper-filter-option')),
        cell('b'),
        cell('x'),
        lineRemove()!,
      ]);
    });

    it('announces what was done in a polite live region, and a repeated text again', async () => {
      const { host, mapper, live, press, render } = await setup((host) => host.links.set([]));
      const region = mapper.querySelector('.mki-link-mapper-live')!;
      expect(region.getAttribute('aria-live')).toBe('polite');
      expect(live()).toBe('');

      await press('a');
      expect(live()).toBe('"Alpha" selected. Choose its partner in the other list.');
      const first = region.firstElementChild;
      await press('a', 'a');
      expect(live()).toBe('"Alpha" selected. Choose its partner in the other list.');
      expect(region.firstElementChild).not.toBe(first);
      await press('x');
      expect(live()).toBe('Linked "Alpha" and "Xray".');
      await press('a', 'x');
      expect(live()).toBe(
        'Link between "Alpha" and "Xray" selected. Press Delete or the button on the line to remove the link.',
      );
      key('Delete');
      await render();
      expect(live()).toBe('Link removed.');

      // Asked for now, shown later: it is announced when it is true.
      host.passBack = false;
      await press('b', 'y');
      expect(live()).not.toContain('Linked');
      host.links.set(host.changes.at(-1));
      await render();
      expect(live()).toBe('Linked "Bravo" and "Yankee".');
    });

    /** The latest announcement as long as the user has only asked for `a-x` to be removed. */
    const asked = 'Link between "Alpha" and "Xray" selected. Press Delete or the button on the line to remove the link.';

    /**
     * Asks for `a-x` to be removed from the links `a-x b-y`. The application provides `data` first, and
     * what was asked for after that. Returns the latest announcement after each of the two.
     */
    const announcedAfter = async (
      { fixture, host, live, press }: Harness,
      data: readonly [Item[], Item[], Link[]],
    ): Promise<string[]> => {
      const provide = (...[sources, targets, given]: typeof data): string => {
        host.sources.set(sources);
        host.targets.set(targets);
        host.links.set(given);
        fixture.detectChanges();
        return live();
      };

      host.passBack = false;
      provide(named(SOURCES), named(TARGETS), links('a-x b-y'));
      await press('a', 'x');
      key('Delete');
      fixture.detectChanges();
      expect(pairs(host.changes.at(-1)!)).toBe('b-y');
      expect(live()).toBe(asked);
      return [provide(...data), provide(named(SOURCES), named(TARGETS), links('b-y'))];
    };

    it('LM-12: a change is forgotten once the application provides other links or items', async () => {
      const harness = await setup();
      const [sources, targets, given] = [named(SOURCES), named(TARGETS), links('a-x b-y')];

      const rows: [string, Item[], Item[], Link[]][] = [
        // The link is missing here as well, but the user did not remove it.
        ['no links', sources, targets, []],
        ['another link instead', sources, targets, links('b-y c-z')],
        ['other items and links', named('Golf Hotel'), named('Papa Quebec'), links('g-p')],
        ['one link more', sources, targets, links('a-x b-y c-z')],
        ['one source more', named(`${SOURCES} Golf`), targets, given],
        ['one target less', sources, targets.slice(1), given],
        ['a source with another label', named(SOURCES.replace('Delta', 'Dakota')), targets, given],
        ['a target with another label', sources, named(TARGETS.replace('Zulu', 'Zebra')), given],
        ['other items along with the links asked for', named(`${SOURCES} Golf`), targets, links('b-y')],
      ];
      for (const [what, ...data] of rows) {
        expect(await announcedAfter(harness, data)).withContext(what).toEqual([asked, asked]);
      }
    });

    it('LM-12: a change that is passed back later is announced, also after new arrays with the same content', async () => {
      const harness = await setup();
      const more = (item: Item): Item => ({ ...item, detail: 'New', disabled: true });
      const noted = links('a-x b-y').map((link): Link => ({ ...link, note: 'new' }));

      const rows: [string, Item[], Item[], Link[]][] = [
        ['the same', named(SOURCES), named(TARGETS), links('a-x b-y')],
        ['another order', named(SOURCES).reverse(), named(TARGETS).reverse(), links('b-y a-x')],
        ['other fields', named(SOURCES).map(more), named(TARGETS).map(more), noted],
      ];
      for (const [what, ...data] of rows) {
        expect(await announcedAfter(harness, data)).withContext(what).toEqual([asked, 'Link removed.']);
      }
    });

    it('LM-10: a change of uncontrolled links is announced at once, with and without original links', async () => {
      const { host, live, lines, cell, press, render } = await setup();

      await press('a', 'x');
      expect(live()).toBe('Linked "Alpha" and "Xray".');
      host.original.set(links('b-y c-z'));
      await render();
      expect(lines()).toBe('b-y c-z');
      expect(live()).toBe('Linked "Alpha" and "Xray".');
      key('Delete', cell('b'));
      await render();
      expect(live()).toBe('Link removed.');

      // An application that saves every change at once: the original links follow in the same step.
      await press('d');
      pressAt(cell('u'));
      host.original.set(host.changes.at(-1));
      await render();
      expect(lines()).toBe('c-z d-u');
      expect(live()).toBe('Linked "Delta" and "Uniform".');
    });

    it('LM-10: a change of uncontrolled links is announced whatever the application does with the items', async () => {
      const { host, live, press, render } = await setup();
      // The labels say how many links there are.
      host.onLinks = (given) =>
        host.sources.set(named(SOURCES).map((item) => ({ ...item, label: `${item.label} ${given.length}` })));
      await press('a', 'x');
      expect(live()).toBe('Linked "Alpha" and "Xray".');
      await press('a', 'x');
      key('Delete');
      await render();
      expect(live()).toBe('Link removed.');

      // What is linked leaves the list.
      host.onLinks = (given) => host.targets.set(named(TARGETS).filter(({ id }) => given.every((link) => link.target !== id)));
      await press('b', 'y');
      expect(live()).toBe('Linked "Bravo 0" and "Yankee".');
    });
  });

  describe('style contract', () => {
    it('a component without the bar, the parts in their places', async () => {
      const { host, mapper, render } = await setup((host) => host.links.set(links('a-x')));
      const body = mapper.querySelector('.mki-link-mapper-body')!;

      expect(Array.from(mapper.children).map((one) => one.classList[0])).toEqual([
        'mki-link-mapper-bar',
        'mki-link-mapper-body',
        'mki-link-mapper-live',
      ]);
      expect(Array.from(body.children).map((one) => one.classList[0])).toEqual([
        'mki-link-mapper-heading',
        'mki-link-mapper-list',
        'mki-link-mapper-heading',
        'mki-link-mapper-list',
        'mki-link-mapper-gutter',
      ]);
      host.hint.set(false);
      host.filterControl.set(false);
      await render();
      expect(mapper.firstElementChild).toBe(body);
    });

    it('linked, not linked and changed differ in the shape of the anchor, not only in its color', async () => {
      const { row } = await setup((host) => {
        host.original.set(links('b-y c-z'));
        host.links.set(links('a-x b-y'));
      });
      const shape = (id: string): string => {
        const style = getComputedStyle(anchorIn(row(id)));
        const filled = parseFloat(style.borderTopWidth) * 2 >= parseFloat(style.width);
        return `${filled ? 'filled' : 'hollow'} ${style.borderTopLeftRadius === '50%' ? 'round' : 'square'}`;
      };

      expect(shape('b')).toBe('filled round');
      expect(shape('d')).toBe('hollow round');
      expect(shape('a')).toBe('filled square');
      expect(shape('c')).toBe('hollow square');
    });

    it('an item, a remove control and a button of the filter are at least 24 by 24 pixels, in the small size too', async () => {
      const { mapper, row, removeOf, lineRemove, press, render } = await setup((host) => host.links.set(links('a-x')));
      await press('a', 'x');

      for (const [small, height] of [
        [false, 36],
        [true, 28],
      ] as const) {
        mapper.classList.toggle('mki-link-mapper-sm', small);
        await render();
        const parts = [
          row('a'),
          row('x'),
          removeOf('a')!,
          lineRemove()!,
          ...Array.from(mapper.querySelectorAll('.mki-link-mapper-filter-option')),
        ];
        for (const part of parts) {
          const box = part.getBoundingClientRect();
          expect(Math.min(box.width, box.height)).withContext(`${part.className}, small: ${small}`).toBeGreaterThanOrEqual(24);
        }
        // An item is as tall with a link, and so with a remove control, as without one.
        expect([row('a').offsetHeight, row('b').offsetHeight]).toEqual([height, height]);
      }
    });

    it('the variables of the contract set the sizes', async () => {
      const { mapper, gutter, row, lines, render } = await setup((host) => host.links.set(links('a-x')));

      mapper.style.setProperty('--mki-link-mapper-gutter', '150px');
      mapper.style.setProperty('--mki-link-mapper-item-height', '50px');
      mapper.style.setProperty('--mki-link-mapper-anchor-size', '20px');
      await render();
      expect(gutter.offsetWidth).toBe(150);
      expect(row('a').offsetHeight).toBe(50);
      expect((anchorIn(row('a')) as HTMLElement).offsetWidth).toBe(20);
      expect(lines()).toBe('a-x');
    });

    it('a stylesheet may leave out the anchor: the lines end at the middle of the gutter side of the item', async () => {
      const { mapper, gutter, row } = await setup((host) => {
        host.links.set(links('a-z'));
      });
      const style = document.createElement('style');
      style.textContent = '.mki-link-mapper-anchor { display: none; }';
      mapper.append(style);
      row('a').style.minHeight = '60px';
      await frame();
      await frame();

      const [from, to] = endsOf(gutter.querySelector<SVGPathElement>('.mki-link-mapper-line')!);
      const [source, target] = [row('a').getBoundingClientRect(), row('z').getBoundingClientRect()];
      expect(near(from, { x: source.right, y: (source.top + source.bottom) / 2 })).toBeTrue();
      expect(near(to, { x: target.left, y: (target.top + target.bottom) / 2 })).toBeTrue();
      style.remove();
    });

    it('LM-51: a partner is filled like the selected item, also when it is disabled or under the pointer (scenario 8)', async () => {
      const { mapper, row, press } = await setup((host) => {
        host.linksPerSource.set('unlimited');
        host.targets.set(named(TARGETS).map((item) => (item.id === 'y' ? { ...item, disabled: true } : item)));
        host.links.set(links('a-x a-y'));
      });
      mapper.style.setProperty('--mki-link-mapper-duration', '0s');
      const fill = (id: string) => getComputedStyle(row(id)).backgroundColor;
      const plain = fill('x');

      await press('a');
      expect(fill('a')).not.toBe(plain);
      expect(['x', 'y', 'z'].map(fill)).toEqual([fill('a'), fill('a'), plain]);

      // No test can move the pointer. The two rules weigh the same, so the later one wins.
      const filling = allRules()
        .filter((rule): rule is CSSStyleRule => rule instanceof CSSStyleRule && !!rule.style.background)
        .map((rule) => rule.selectorText);
      const [hover, partner] = [':hover', '[data-partner]'].map((state) => filling.indexOf(`.mki-link-mapper-item${state}`));
      expect(hover).toBeGreaterThanOrEqual(0);
      expect(partner).toBeGreaterThan(hover);
    });

    it('LM-52: with reduced motion the stylesheet animates nothing', () => {
      const reduced = allRules()
        .filter((rule): rule is CSSMediaRule => rule instanceof CSSMediaRule)
        .filter((rule) => rule.conditionText.includes('prefers-reduced-motion'))
        .flatMap((rule) => Array.from(rule.cssRules))
        .filter((rule): rule is CSSStyleRule => rule instanceof CSSStyleRule)
        .filter((rule) => rule.selectorText.includes('mki-link-mapper'))
        .map((rule) => rule.selectorText);
      const animated = allRules()
        .filter((rule): rule is CSSStyleRule => rule instanceof CSSStyleRule)
        .filter((rule) => rule.selectorText.includes('mki-link-mapper') && !!rule.style.transition)
        .filter((rule) => !rule.style.transition.startsWith('none'))
        .map((rule) => rule.selectorText);

      expect(animated.length).toBeGreaterThan(0);
      for (const selector of animated) {
        expect(reduced.join()).toContain(selector);
      }
    });

    it('works without the stylesheet (scenario 31)', async () => {
      const restore = withoutStylesheet();
      try {
        const { host, mapper, list, gutter, lineRemove, removeOf, cell, state, shown, press, drag, render } = await setup((host) =>
          host.links.set(links('b-y')),
        );
        const [source, middle, target] = [list('source'), gutter, list('target')].map((one) => one.getBoundingClientRect());
        expect(source.right).toBeLessThanOrEqual(middle.left + 1);
        expect(middle.right).toBeLessThanOrEqual(target.left + 1);
        expect(source.width).toBeCloseTo(target.width, 0);

        const [from, to] = endsOf(gutter.querySelector<SVGPathElement>('.mki-link-mapper-line')!);
        expect(from.x).toBeLessThanOrEqual(middle.left + 1);
        expect(to.x).toBeGreaterThanOrEqual(middle.right - 1);
        const paint = getComputedStyle(gutter.querySelector('.mki-link-mapper-line')!);
        expect(paint.stroke).not.toBe('none');
        expect(paint.fill).toBe('none');

        await press('a', 'x');
        expect(pairs(host.links() as Link[])).toBe('b-y a-x');
        await drag('c', 'z');
        expect(pairs(host.links() as Link[])).toBe('b-y a-x c-z');
        expect(gutter.querySelectorAll('.mki-link-mapper-line').length).toBe(3);

        await press('a', 'x');
        expect(gutter.querySelectorAll('[data-selected]').length).toBe(1);
        const control = lineRemove()!.getBoundingClientRect();
        expect(control.left).toBeGreaterThan(middle.left);
        expect(control.right).toBeLessThan(middle.right);
        lineRemove()!.click();
        await render();
        expect(pairs(host.links() as Link[])).toBe('b-y c-z');

        cell('b').focus();
        key('ArrowRight');
        expect(document.activeElement).toBe(removeOf('b'));
        key('Delete');
        await render();
        expect(pairs(host.links() as Link[])).toBe('c-z');
        expect(state('b')).toBe('');
        mapper.querySelectorAll<HTMLElement>('.mki-link-mapper-filter-option')[1].click();
        await render();
        expect(shown('source')).toBe('abdef');
        expect(gutter.querySelector('.mki-link-mapper-line')).toBeNull();
      } finally {
        restore();
      }
    });
  });

  describe('settings', () => {
    it('an inner provider adds to the outer one, key by key, and undefined counts as left out', async () => {
      @Component({
        selector: 'inner-scope',
        imports: [MkiLinkMapper],
        providers: [
          provideMkiLinkMapperConfig({
            hint: undefined,
            linksPerTarget: 1,
            labels: { targets: 'Inner targets', filterAll: undefined },
          }),
        ],
        template: `<mki-link-mapper [sources]="sources" [targets]="targets" />`,
      })
      class InnerScope {
        readonly sources = named(SOURCES);
        readonly targets = named(TARGETS);
      }
      TestBed.configureTestingModule({
        providers: [
          { provide: MediaMatcher, useValue: new FakeMedia() },
          provideMkiLinkMapperConfig({ hint: false, labels: { sources: 'Outer sources', targets: 'Outer targets' } }),
        ],
      });
      const fixture = TestBed.createComponent(InnerScope);
      fixture.detectChanges();
      await settle(fixture);
      const root = fixture.nativeElement as HTMLElement;

      expect(Array.from(root.querySelectorAll('.mki-link-mapper-title')).map((one) => one.textContent)).toEqual([
        'Outer sources',
        'Inner targets',
      ]);
      expect(root.querySelector('.mki-link-mapper-hint')).toBeNull();
      expect(root.querySelector('.mki-link-mapper-filter-option')!.textContent).toBe('All');
      for (const label of ['Alpha', 'Xray', 'Bravo', 'Xray']) {
        pressAt(Array.from(root.querySelectorAll('.mki-link-mapper-content')).find((one) => one.textContent!.includes(label))!);
        fixture.detectChanges();
      }
      expect(root.querySelectorAll('[data-side="source"][data-linked]').length).toBe(1);
    });

    it('LM-20: a limit that is no whole number from 1 counts as the closest one', async () => {
      const { host, lines, press, render } = await setup((host) => {
        host.links.set([]);
        host.linksPerSource.set(0);
      });
      await press('a', 'x');
      await press('a', 'y');
      expect(lines()).toBe('a-y');

      host.linksPerSource.set(2.9);
      await render();
      await press('a', 'x');
      await press('a', 'z');
      expect(lines()).toBe('a-x a-y');
    });
  });

  describe('change detection', () => {
    /** Runs change detection by itself, as an application does, so a pass that should not happen shows up. */
    async function running(configure: (host: Host) => void, providers: (Provider | EnvironmentProviders)[] = []): Promise<Harness> {
      const media = new FakeMedia();
      TestBed.configureTestingModule({ providers: [{ provide: MediaMatcher, useValue: media }, ...providers] });
      const fixture = TestBed.createComponent(Host);
      configure(fixture.componentInstance);
      fixture.autoDetectChanges();
      await fixture.whenStable();
      await frame();
      await frame();
      await fixture.whenStable();
      return harnessOf(fixture, media);
    }

    const long = (host: Host): void => {
      host.sources.set(many('Source', 500));
      host.targets.set(many('Target', 500));
      host.links.set(Array.from({ length: 500 }, (_, index) => ({ source: index, target: index })));
      host.linksPerSource.set('unlimited');
      host.height.set(300);
    };

    it('LM-46, LM-74: scrolling and moving the pointer start no change detection of the application', async () => {
      const { fixture, host, mapper, list, rows, loose, gutter } = await running(long);
      let turns = 0;
      TestBed.inject(NgZone).onUnstable.subscribe(() => turns++);
      let checks = host.checks;
      const targetLines = (): string[] =>
        Array.from(gutter.querySelectorAll('.mki-link-mapper-line')).map((path) => path.getAttribute('d')!);

      // Scrolling.
      const before = targetLines();
      list('source').scrollTop = 90;
      list('target').scrollTop = 90;
      await frame();
      await frame();
      expect(targetLines()).not.toEqual(before);
      const path = gutter.querySelector<SVGPathElement>('.mki-link-mapper-line')!;
      expect(rows('source').some((row) => near(centerOf(anchorIn(row)), endsOf(path)[0]))).toBeTrue();
      // Hovering over the gutter.
      const middle = halfway(gutter.querySelectorAll<SVGPathElement>('.mki-link-mapper-line')[4]);
      pointer('pointermove', middle, { buttons: 0 });
      expect(mapper.querySelector('[data-near]')).not.toBeNull();
      expect(turns).toBe(0);
      expect(host.checks).toBe(checks);

      // The start of a drag shows in the hint line, so it is a pass.
      const start = rows('source')[4];
      pointer('pointerdown', centerOf(contentOf(start)), {}, contentOf(start));
      pointer('pointermove', centerOf(gutter));
      await fixture.whenStable();
      expect(mapper.hasAttribute('data-dragging')).toBeTrue();
      expect(turns).toBeGreaterThan(0);
      [turns, checks] = [0, host.checks];
      const target = list('target').getBoundingClientRect();
      for (let y = target.top + 60; y < target.bottom - 60; y += 7) {
        const at = { x: target.left + 40, y };
        pointer('pointermove', at);
        const marked = mapper.querySelector('[data-drop]');
        expect(near(endsOf(loose()!)[1], marked ? centerOf(anchorIn(marked)) : at)).toBeTrue();
        const box = marked?.getBoundingClientRect();
        expect(!box || (box.top <= y && box.bottom >= y)).toBeTrue();
      }
      expect(touchMove(contentOf(start)).defaultPrevented).toBeTrue();
      // The list scrolls under the resting pointer.
      pointer('pointermove', { x: target.left + 40, y: target.bottom - 3 });
      await waitFor(() => list('target').scrollTop > 200);
      expect(turns).toBe(0);
      expect(host.checks).toBe(checks);

      pointer('pointerup', { x: target.left + 40, y: target.bottom - 3 });
      await fixture.whenStable();
      expect(turns).toBeGreaterThan(0);
      expect(host.checks).toBeGreaterThan(checks);
      expect(host.changes.length).toBe(1);
    });

    it('a pointer that only presses starts no pass before the click', async () => {
      const { fixture, host, cell, state } = await running(() => undefined);
      let turns = 0;
      TestBed.inject(NgZone).onUnstable.subscribe(() => turns++);

      pointer('pointerdown', centerOf(cell('a')), {}, cell('a'));
      pointer('pointerup', centerOf(cell('a')), {}, cell('a'));
      expect(turns).toBe(0);
      click(centerOf(cell('a')), cell('a'));
      await fixture.whenStable();
      expect(state('a')).toBe('selected');
      expect(host.log).toEqual(['select']);
    });

    it('without zone.js every change shows by itself', async () => {
      const { fixture, host, lines, state, cell, gutter, mapper, loose, hint, shown } = await running(
        (host) => host.links.set([]),
        [provideExperimentalZonelessChangeDetection()],
      );
      const shownNow = async (): Promise<void> => {
        await fixture.whenStable();
        await frame();
        await frame();
        await fixture.whenStable();
      };

      pressAt(cell('a'));
      await shownNow();
      expect(state('a')).toBe('selected');
      pressAt(cell('x'));
      await shownNow();
      expect(lines()).toBe('a-x');

      pointer('pointerdown', centerOf(cell('b')), {}, cell('b'));
      pointer('pointermove', centerOf(gutter));
      expect(loose()).not.toBeNull();
      await shownNow();
      expect(mapper.hasAttribute('data-dragging')).toBeTrue();
      expect(hint()).toBe('Choose its partner in the other list.');
      pointer('pointermove', centerOf(cell('y')));
      expect(state('y')).toBe('drop');
      pointer('pointerup', centerOf(cell('y')));
      await shownNow();
      expect(lines()).toBe('a-x b-y');
      expect(mapper.hasAttribute('data-dragging')).toBeFalse();

      pointer('pointerdown', centerOf(cell('c')), {}, cell('c'));
      pointer('pointermove', centerOf(gutter));
      key('Escape');
      await shownNow();
      expect(mapper.hasAttribute('data-dragging')).toBeFalse();

      host.links.set(links('f-u'));
      await shownNow();
      expect(lines()).toBe('f-u');
      host.sources.set(named('Foxtrot Golf'));
      await shownNow();
      expect(shown('source')).toBe('fg');
      expect(lines()).toBe('f-u');
      host.filter.set('unlinked');
      await shownNow();
      expect(shown('source')).toBe('g');
    });
  });

  describe('life cycle', () => {
    it('stops following the pointer, the scrolling and the sizes when it is destroyed', async () => {
      const { host, fixture, cell, gutter, list, press } = await setup((host) => {
        host.links.set([]);
        host.height.set(200);
      });

      await press('a');
      pointer('pointerdown', centerOf(cell('b')), {}, cell('b'));
      pointer('pointermove', centerOf(gutter));
      const source = list('source');
      const draw = spyOn(LinkDrawing.prototype, 'draw').and.callThrough();
      source.scrollTop = 30;
      source.dispatchEvent(new Event('scroll'));
      expect(draw).toHaveBeenCalledTimes(1);

      fixture.destroy();
      draw.calls.reset();
      pointer('pointermove', { x: 10, y: 10 });
      pointer('pointerup', { x: 10, y: 10 });
      key('Escape', document.body);
      // A browser can send the event of the last scrolling after this.
      source.dispatchEvent(new Event('scroll'));
      await frame();
      await frame();
      await later();
      expect(draw).not.toHaveBeenCalled();
      expect(host.changes).toEqual([]);
    });

    it('reports nothing more when the application destroys it on hearing of a change', async () => {
      const warn = spyOn(console, 'warn');
      const error = spyOn(console, 'error');
      /** Does something with the component, whose events end its life as soon as `last` arrives. */
      const heardUntil = async (last: string, act: (harness: Harness) => void): Promise<string[]> => {
        const harness = await setup((host) => host.height.set(100));
        const { fixture, host } = harness;
        await harness.press('a');
        host.log.length = 0;
        const push = host.log.push.bind(host.log);
        host.log.push = (...entries) => {
          const length = push(...entries);
          if (entries.includes(last)) {
            fixture.destroy();
          }
          return length;
        };
        act(harness);
        await later();
        TestBed.resetTestingModule();
        return [...host.log];
      };
      const link = ({ cell }: Harness): void => pressAt(cell('x'));
      const drag = ({ cell, gutter }: Harness): void => {
        pointer('pointerdown', centerOf(cell('b')), {}, cell('b'));
        pointer('pointermove', centerOf(gutter));
        pointer('pointerup', centerOf(gutter));
      };

      expect(await heardUntil('links', link)).toEqual(['links']);
      expect(await heardUntil('edit', link)).toEqual(['links', 'edit']);
      expect(await heardUntil('clear', link)).toEqual(['links', 'edit', 'clear']);
      expect(await heardUntil('select', ({ cell }) => pressAt(cell('b')))).toEqual(['select']);
      // The start of a drag clears the selection.
      expect(await heardUntil('clear', drag)).toEqual(['clear']);
      expect(warn).not.toHaveBeenCalled();
      expect(error).not.toHaveBeenCalled();
    });

    it('LM-42: a drag ends without a change when the component is taken out of the document', async () => {
      const { host, root, cell, gutter, list, lines, loose } = await setup((host) => {
        host.links.set(links('a-u'));
        host.height.set(200);
      });
      const place = root.parentElement!;

      pointer('pointerdown', centerOf(cell('b')), {}, cell('b'));
      pointer('pointermove', centerOf(gutter));
      list('source').scrollTop = 30;
      root.remove();
      await frame();
      await frame();
      pointer('pointermove', { x: 10, y: 10 });
      pointer('pointerup', { x: 10, y: 10 });
      expect(host.log).toEqual([]);

      place.append(root);
      await frame();
      await frame();
      expect(loose()).toBeNull();
      expect(lines()).toBe('a-u');
    });

    it('draws the lines once it is displayed', async () => {
      const { root, lines, render } = await setup((host) => host.links.set(links('a-x')));
      const frameElement = root.querySelector<HTMLElement>('.frame')!;

      frameElement.style.display = 'none';
      await render();
      expect(lines()).toBe('');
      frameElement.style.display = '';
      await frame();
      await frame();
      expect(lines()).toBe('a-x');
    });
  });
});
