import { MediaMatcher } from '@angular/cdk/layout';
import {
  ChangeDetectionStrategy,
  Component,
  EnvironmentProviders,
  ErrorHandler,
  NgZone,
  PLATFORM_ID,
  Provider,
  TemplateRef,
  provideExperimentalZonelessChangeDetection,
  signal,
  viewChild,
} from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideMkiOverflowTabConfig } from './config';
import {
  MkiOverflowTabLayoutContext,
  MkiOverflowTabStrategy,
  OVERFLOW_TAB_SPARE,
  compactOverflow,
  menuOverflow,
  slideOverflow,
} from './core/layout';
import {
  MkiOverflowTabActivation,
  MkiOverflowTabEdgeButtons,
  MkiOverflowTabId,
  MkiOverflowTabItem,
  MkiOverflowTabItems,
} from './core/types';
import { MkiOverflowTab } from './overflow-tab';
import { MkiOverflowTabPanel } from './panel';
import { MkiOverflowTabIconTemplate } from './templates';

// ------------------------------------------------------------------ fixtures

interface Tab extends MkiOverflowTabItem {
  readonly glyph?: string;
}

/** Two tabs with icons, the second with a badge. */
const pair = (): Tab[] => [
  { id: 'a', label: 'Alpha', icon: 'A' },
  { id: 'b', label: 'Bravo', icon: 'B', badge: 25 },
];

const NAMES = ['Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo', 'Foxtrot', 'Golf', 'Hotel', 'India', 'Juliett'];

/** Tabs `a`, `b`, `c`, … with icons. */
const many = (count: number): Tab[] =>
  NAMES.slice(0, count).map((label) => ({ id: label[0].toLowerCase(), label, icon: label[0] }));

/** Stands in for the media queries of the device, so a test decides what the device is. */
class FakeMedia {
  /** Whether a pointer of the device can hover. A strip reads it when it is created and listens for changes. */
  hover: boolean;
  /** Whether the user asked for reduced motion. Sliding is then instant, which tests can check at once. */
  reduce = true;
  readonly #listeners = new Set<(event: MediaQueryListEvent) => void>();

  constructor(hover = true) {
    this.hover = hover;
  }

  matchMedia(query: string): MediaQueryList {
    const isHover = query.includes('hover');
    const media = this;
    const listeners = this.#listeners;
    return {
      media: query,
      get matches(): boolean {
        return isHover ? media.hover : media.reduce;
      },
      addEventListener: (_type: string, listener: (event: MediaQueryListEvent) => void): void => {
        if (isHover) {
          listeners.add(listener);
        }
      },
      removeEventListener: (_type: string, listener: (event: MediaQueryListEvent) => void): void => {
        listeners.delete(listener);
      },
    } as unknown as MediaQueryList;
  }

  setHover(hover: boolean): void {
    this.hover = hover;
    this.#listeners.forEach((listener) => listener({ matches: hover } as MediaQueryListEvent));
  }
}

@Component({
  imports: [MkiOverflowTab, MkiOverflowTabIconTemplate, MkiOverflowTabPanel],
  styles: `
    .scroller { position: relative; }
    .frame { box-sizing: content-box; }
    .big .mki-overflow-tab { font-size: 22px; }
    .glyph { display: inline-block; width: 16px; font-style: normal; }
  `,
  template: `
    <button class="before">before</button>
    <div class="scroller" [style.height]="scrollerHeight()" [style.overflow]="scrollerHeight() ? 'auto' : null">
      <div [style.height.px]="spacer()"></div>
      <div
        class="frame"
        [class.big]="big()"
        [attr.dir]="dir()"
        [attr.data-mki-theme]="theme()"
        [style.width.px]="width()"
        [style.--mki-overflow-tab-duration]="animate() ? null : '0s'"
      >
        <mki-overflow-tab
          #strip="mkiOverflowTab"
          [class]="stripClass()"
          [label]="label()"
          [tabs]="tabs()"
          [selected]="selected()"
          [overflow]="overflow()"
          [edgeButtons]="edgeButtons()"
          [activation]="activation()"
          (selectedChange)="onChange($event)"
        >
          @if (iconTemplate()) {
            <ng-template mkiOverflowTabIcon let-tab let-selected="selected">
              <i class="glyph" [attr.data-for]="tab.id" [attr.data-selected]="selected ? '' : null">{{ tab.glyph ?? '*' }}</i>
            </ng-template>
          }
        </mki-overflow-tab>
        @if (panel() === 'named') {
          <div class="view" id="my-view" [mkiOverflowTabPanel]="strip">view</div>
        } @else if (panel()) {
          <div class="view" [mkiOverflowTabPanel]="strip">view</div>
        }
      </div>
      <div [style.height.px]="spacer()"></div>
    </div>
    <ng-template #own let-tab><i class="own" [attr.data-for]="tab.id">o</i></ng-template>
    <span class="checks">{{ check() }}</span>
  `,
})
class Host {
  readonly width = signal(1000);
  readonly dir = signal<'ltr' | 'rtl' | null>(null);
  readonly theme = signal<string | null>(null);
  readonly big = signal(false);
  readonly animate = signal(false);
  readonly spacer = signal(0);
  readonly scrollerHeight = signal<string | null>(null);
  readonly stripClass = signal('');
  readonly label = signal<string | undefined>('Sections');
  readonly tabs = signal<MkiOverflowTabItems | null | undefined>(pair());
  readonly selected = signal<MkiOverflowTabId | null | undefined>(undefined);
  readonly overflow = signal<MkiOverflowTabStrategy | undefined>(undefined);
  readonly edgeButtons = signal<MkiOverflowTabEdgeButtons | undefined>(undefined);
  readonly activation = signal<MkiOverflowTabActivation | undefined>(undefined);
  readonly iconTemplate = signal(false);
  readonly panel = signal<false | 'plain' | 'named'>(false);
  readonly own = viewChild.required<TemplateRef<unknown>>('own');

  /** Every identifier the strip reported. */
  readonly changes: (MkiOverflowTabId | null)[] = [];
  /** Whether a controlled test gives the strip the tab the user asked for. */
  passBack = true;
  /** How often change detection ran over this component. */
  checks = 0;

  onChange(id: MkiOverflowTabId | null): void {
    this.changes.push(id);
    if (this.passBack && this.selected() !== undefined) {
      this.selected.set(id);
    }
  }

  check(): string {
    this.checks++;
    return '';
  }
}

/** The shortest way to use the strip: a list of tabs and one value bound both ways. */
@Component({
  imports: [MkiOverflowTab],
  template: `<mki-overflow-tab label="Sections" [tabs]="tabs" [(selected)]="view" />`,
})
class TwoWayHost {
  readonly tabs = pair();
  readonly view = signal<MkiOverflowTabId | null | undefined>(undefined);
}

/** One element for the view, tied to one of two strips. */
@Component({
  imports: [MkiOverflowTab, MkiOverflowTabPanel],
  template: `
    <mki-overflow-tab #one="mkiOverflowTab" class="one" label="One" [tabs]="tabs" />
    <mki-overflow-tab #two="mkiOverflowTab" class="two" label="Two" [tabs]="tabs" />
    <div class="view" [mkiOverflowTabPanel]="second() ? two : one">view</div>
    <span class="checks">{{ check() }}</span>
  `,
  // Named, because later versions of Angular have another default: every pass counts here.
  changeDetection: ChangeDetectionStrategy.Default,
})
class TwoStripsHost {
  readonly tabs = pair();
  readonly second = signal(false);
  /** How often change detection ran over this component. */
  checks = 0;

  check(): string {
    this.checks++;
    return '';
  }
}

const frame = (): Promise<void> => new Promise((resolve) => requestAnimationFrame(() => resolve()));

/** Lets the browser lay out, report sizes and draw, a few times over. */
async function settle(fixture: ComponentFixture<unknown>, rounds = 3): Promise<void> {
  for (let round = 0; round < rounds; round++) {
    await frame();
    fixture.detectChanges();
  }
  await Promise.resolve();
  fixture.detectChanges();
}

async function waitFor(fixture: ComponentFixture<unknown>, condition: () => boolean, timeout = 2000): Promise<void> {
  const until = performance.now() + timeout;
  while (!condition() && performance.now() < until) {
    await frame();
    fixture.detectChanges();
  }
  expect(condition()).withContext('waited for a condition').toBeTrue();
}

interface Harness {
  readonly fixture: ComponentFixture<Host>;
  readonly host: Host;
  readonly media: FakeMedia;
  readonly root: HTMLElement;
  readonly strip: HTMLElement;
  readonly list: HTMLElement;
  /** The elements of the tabs, in the order of the list. */
  readonly tabs: () => HTMLElement[];
  readonly tab: (label: string) => HTMLElement;
  /** The form of every tab: `full`, `compact` or `menu`. */
  readonly forms: () => string;
  readonly selected: () => string[];
  readonly more: () => HTMLElement;
  readonly edge: (edge: 'start' | 'end') => HTMLElement | null;
  /** The state attributes of the strip that are present. */
  readonly state: () => string;
  readonly setWidth: (width: number) => Promise<void>;
  readonly render: () => Promise<void>;
}

const labelOf = (tab: Element): HTMLElement => tab.querySelector<HTMLElement>(':scope > .mki-overflow-tab-label')!;
const width = (element: Element): number => element.getBoundingClientRect().width;
const formOf = (tab: HTMLElement): string =>
  tab.style.visibility === 'hidden' ? 'menu' : tab.hasAttribute('data-compact') ? 'compact' : 'full';
const isShown = (element: HTMLElement | null): boolean => !!element && getComputedStyle(element).visibility !== 'hidden';
const menu = (): HTMLElement | null => document.querySelector<HTMLElement>('.mki-overflow-tab-menu');
const menuItems = (): HTMLElement[] => Array.from(document.querySelectorAll<HTMLElement>('.mki-overflow-tab-menu-item'));
const key = (target: Element, name: string): KeyboardEvent => {
  const event = new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true });
  target.dispatchEvent(event);
  return event;
};

async function setup(
  configure: (host: Host, media: FakeMedia) => void = () => undefined,
  providers: (Provider | EnvironmentProviders)[] = [],
  media = new FakeMedia(),
): Promise<Harness> {
  TestBed.configureTestingModule({ providers: [{ provide: MediaMatcher, useValue: media }, ...providers] });
  const fixture = TestBed.createComponent(Host);
  const host = fixture.componentInstance;
  configure(host, media);
  fixture.detectChanges();
  await settle(fixture);
  const root = fixture.nativeElement as HTMLElement;
  const strip = root.querySelector<HTMLElement>('mki-overflow-tab')!;
  const list = strip.querySelector<HTMLElement>('.mki-overflow-tab-list')!;
  const tabs = (): HTMLElement[] => Array.from(list.children) as HTMLElement[];
  const render = async (): Promise<void> => {
    fixture.detectChanges();
    await settle(fixture);
  };
  return {
    fixture,
    host,
    media,
    root,
    strip,
    list,
    tabs,
    tab: (label) => tabs().find((tab) => labelOf(tab).textContent === label)!,
    forms: () => tabs().map(formOf).join(' '),
    selected: () => tabs().filter((tab) => tab.getAttribute('aria-selected') === 'true').map((tab) => labelOf(tab).textContent ?? ''),
    more: () => strip.querySelector<HTMLElement>('.mki-overflow-tab-more')!,
    edge: (edge) => strip.querySelector<HTMLElement>(`.mki-overflow-tab-edge[data-edge="${edge}"]`),
    state: () =>
      ['data-ready', 'data-sliding', 'data-overflow-start', 'data-overflow-end']
        .filter((name) => strip.hasAttribute(name))
        .map((name) => name.replace('data-', ''))
        .join(' '),
    setWidth: async (value) => {
      host.width.set(value);
      await render();
    },
    render,
  };
}

/** The widths the plan is made from, read from a strip that shows every tab in its full form. */
function sizes(harness: Harness): { full: number[]; compact: number[]; gap: number; all: number } {
  const tabs = harness.tabs();
  expect(harness.forms()).withContext('sizes are read from full forms').toMatch(/^(full ?)+$/);
  const full = tabs.map(width);
  const compact = tabs.map((tab) => width(tab) - width(labelOf(tab)));
  const gap = tabs.length > 1 ? tabs[1].getBoundingClientRect().left - tabs[0].getBoundingClientRect().right : 0;
  return { full, compact, gap, all: full.reduce((sum, value) => sum + value, 0) + gap * (tabs.length - 1) };
}

/** Whether a tab lies completely inside the part of the list that is in view. */
function inView(harness: Harness, tab: HTMLElement): boolean {
  const list = harness.list.getBoundingClientRect();
  const box = tab.getBoundingClientRect();
  return box.left >= list.left - 0.5 && box.right <= list.right + 0.5;
}

/** Turns the stylesheet of the component off. Returns the function that turns it on again. */
function withoutStylesheet(): () => void {
  const sheets = Array.from(document.styleSheets).filter((sheet) => {
    try {
      return Array.from(sheet.cssRules).some((rule) => rule.cssText.includes('.mki-overflow-tab-item'));
    } catch {
      return false;
    }
  });
  expect(sheets.length).withContext('the stylesheet of the component is loaded').toBeGreaterThan(0);
  sheets.forEach((sheet) => (sheet.disabled = true));
  return () => sheets.forEach((sheet) => (sheet.disabled = false));
}

/** A strategy that keeps what it is given and answers like the strategy it wraps. */
function probe(inner: MkiOverflowTabStrategy = compactOverflow()): {
  readonly strategy: MkiOverflowTabStrategy;
  readonly seen: MkiOverflowTabLayoutContext[];
  readonly last: () => MkiOverflowTabLayoutContext;
} {
  const seen: MkiOverflowTabLayoutContext[] = [];
  return {
    seen,
    last: () => seen[seen.length - 1],
    strategy: (context) => {
      seen.push(context);
      return inner(context);
    },
  };
}

const wheel = (target: Element, init: WheelEventInit): WheelEvent => {
  const event = new WheelEvent('wheel', { bubbles: true, cancelable: true, ...init });
  target.dispatchEvent(event);
  return event;
};

/** Ten tabs under the slide strategy in a strip of 300 pixels: the row is much wider than the strip. */
function slide(
  configure: (host: Host, media: FakeMedia) => void = () => undefined,
  providers: (Provider | EnvironmentProviders)[] = [],
  device = new FakeMedia(),
): Promise<Harness> {
  return setup(
    (host, media) => {
      host.tabs.set(many(10));
      host.overflow.set(slideOverflow());
      host.width.set(300);
      configure(host, media);
    },
    providers,
    device,
  );
}

/** Six tabs under the menu strategy in a strip with room for the first `count` of them and the more control. */
async function menuStrip(
  count: number,
  configure: (host: Host, media: FakeMedia) => void = () => undefined,
  providers: (Provider | EnvironmentProviders)[] = [],
): Promise<Harness & { readonly context: () => MkiOverflowTabLayoutContext }> {
  const spy = probe(menuOverflow());
  const harness = await setup((host, media) => {
    host.tabs.set(many(6));
    host.overflow.set(spy.strategy);
    configure(host, media);
  }, providers);
  const { tabs, gap, moreWidth } = spy.last();
  const room = tabs.slice(0, count).reduce((sum, tab) => sum + tab.fullWidth, 0) + gap * Math.max(0, count - 1) + moreWidth;
  await harness.setWidth(room + 1);
  return { ...harness, context: spy.last };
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

const transitions = (element: Element): string[] =>
  element
    .getAnimations({ subtree: true })
    .map((animation) => (animation as CSSTransition).transitionProperty)
    .filter((property) => !!property);

// ------------------------------------------------------------------ tests

describe('MkiOverflowTab', () => {
  describe('tabs', () => {
    it('OT-01: draws a tab for every entry, with its label, icon and badge', async () => {
      const { tabs, list } = await setup((host) =>
        host.tabs.set([
          { id: 'a', label: 'Alpha' },
          { id: 'b', label: 'Bravo', icon: 'B', badge: 25 },
          { id: 'c', label: 'Charlie', badge: 0, disabled: true, ariaLabel: 'Charlie, locked' },
        ]),
      );

      expect(list.getAttribute('role')).toBe('tablist');
      expect(list.getAttribute('aria-label')).toBe('Sections');
      expect(tabs().map((tab) => tab.getAttribute('role'))).toEqual(['tab', 'tab', 'tab']);
      const [alpha, bravo, charlie] = tabs();
      expect(labelOf(alpha).textContent).toBe('Alpha');
      expect(alpha.querySelector('.mki-overflow-tab-icon')).toBeNull();
      expect(alpha.querySelector('.mki-overflow-tab-badge')).toBeNull();
      expect(alpha.hasAttribute('aria-label')).toBeFalse();
      expect(bravo.querySelector('.mki-overflow-tab-icon')!.textContent).toBe('B');
      expect(bravo.querySelector('.mki-overflow-tab-icon')!.getAttribute('aria-hidden')).toBe('true');
      expect(bravo.querySelector('.mki-overflow-tab-badge')!.textContent).toBe('25');
      // The accessible name is the label followed by the badge.
      expect(bravo.getAttribute('aria-label')).toBe('Bravo 25');
      expect(charlie.querySelector('.mki-overflow-tab-badge')!.textContent).toBe('0');
      expect(charlie.getAttribute('aria-label')).toBe('Charlie, locked');
      expect(charlie.getAttribute('aria-disabled')).toBe('true');
      expect(charlie.hasAttribute('data-disabled')).toBeTrue();
    });

    it('OT-02: selection uses identifiers, and 1 and "1" are different tabs', async () => {
      const { host, tabs, selected, render } = await setup((host) =>
        host.tabs.set([
          { id: 1, label: 'Number' },
          { id: '1', label: 'Text' },
          { id: 'same', label: 'Twin' },
          { id: 'other', label: 'Twin' },
        ]),
      );

      expect(selected()).toEqual(['Number']);
      tabs()[1].click();
      await render();
      expect(tabs().map((tab) => tab.getAttribute('aria-selected'))).toEqual(['false', 'true', 'false', 'false']);
      // Two tabs with one label are two tabs.
      tabs()[3].click();
      await render();
      expect(tabs().map((tab) => tab.getAttribute('aria-selected'))).toEqual(['false', 'false', 'false', 'true']);
      expect(host.changes).toEqual([1, '1', 'other']);
    });

    it('OT-03: skips empty entries and repeated identifiers without failing', async () => {
      const warn = spyOn(console, 'warn');
      const { tabs } = await setup((host) =>
        host.tabs.set([null, { id: 'a', label: 'First' }, undefined, { id: 'a', label: 'Second' }, { id: 'b', label: 'Bravo' }]),
      );

      expect(tabs().map((tab) => labelOf(tab).textContent)).toEqual(['First', 'Bravo']);
      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn.calls.mostRecent().args[0]).toContain('identifiers must be unique');
    });

    it('OT-03: shows an empty strip for no tabs at all', async () => {
      for (const value of [null, undefined, []]) {
        TestBed.resetTestingModule();
        const { tabs, host, state } = await setup((host) => host.tabs.set(value));

        expect(tabs().length).toBe(0);
        expect(host.changes).toEqual([]);
        expect(state()).toBe('ready');
      }
    });

    it('OT-04: works on frozen input and leaves it as it was', async () => {
      const input = Object.freeze([
        Object.freeze({ id: 'a', label: 'Alpha', icon: 'A' }),
        Object.freeze({ id: 'b', label: 'Bravo', icon: 'B', badge: 25 }),
      ]);
      const before = JSON.stringify(input);
      const { tab, setWidth, render } = await setup((host) => host.tabs.set(input));

      tab('Bravo').click();
      await render();
      await setWidth(60);

      expect(JSON.stringify(input)).toBe(before);
    });

    it('OT-05: shows the tabs in the order of the list, in the strip and in the menu', async () => {
      const harness = await setup((host) => {
        host.tabs.set(many(6));
        host.overflow.set(menuOverflow());
      });
      const { tabs, more, host, setWidth, render } = harness;
      const { full, gap } = sizes(harness);

      expect(tabs().map((tab) => labelOf(tab).textContent)).toEqual(NAMES.slice(0, 6));
      await setWidth(full[0] + full[1] + gap + 60);
      more().click();
      await render();

      const inMenu = menuItems().map((item) => item.querySelector('.mki-overflow-tab-label')!.textContent);
      expect(inMenu.length).toBeGreaterThan(1);
      expect(inMenu).toEqual(NAMES.slice(6 - inMenu.length, 6));
      host.tabs.set([...many(6)].reverse());
      await render();
      expect(tabs().map((tab) => labelOf(tab).textContent)).toEqual(NAMES.slice(0, 6).reverse());
    });

    it('OT-06: a list that changes keeps the selection, and the layout is worked out again', async () => {
      const harness = await setup();
      const { host, selected, forms, tab, render, setWidth } = harness;
      const { all } = sizes(harness);
      tab('Bravo').click();
      await render();
      await setWidth(Math.ceil(all) + 2);
      expect(forms()).toBe('full full');

      // A third tab: no other trigger than the new list.
      host.tabs.set([...pair(), { id: 'c', label: 'Charlie', icon: 'C' }]);
      await render();

      expect(selected()).toEqual(['Bravo']);
      expect(forms()).toBe('compact full compact');
      // A longer label changes the size of a tab that exists: not even the selected tab keeps its label.
      host.tabs.set([{ id: 'a', label: 'Alpha' }, { id: 'b', label: 'Bravo with a much longer label', icon: 'B' }]);
      await render();
      expect(selected()).toEqual(['Bravo with a much longer label']);
      expect(forms()).toBe('full compact');
    });
  });

  describe('selection', () => {
    it('OT-10: at most one tab is selected', async () => {
      const { tabs, tab, render } = await setup((host) => host.tabs.set(many(5)));

      for (const label of ['Charlie', 'Echo', 'Alpha']) {
        tab(label).click();
        await render();
        expect(tabs().filter((element) => element.getAttribute('aria-selected') === 'true').length).toBe(1);
        expect(tabs().filter((element) => element.hasAttribute('data-selected')).length).toBe(1);
        expect(tab(label).hasAttribute('data-selected')).toBeTrue();
      }
    });

    it('OT-11: without a provided tab the strip manages the selection and reports every change', async () => {
      const { host, selected, tab, render } = await setup();

      expect(selected()).toEqual(['Alpha']);
      tab('Bravo').click();
      await render();

      expect(selected()).toEqual(['Bravo']);
      expect(host.changes).toEqual(['a', 'b']);
    });

    it('OT-11: with a provided tab the strip shows it and follows the application', async () => {
      const { host, selected, render } = await setup((host) => host.selected.set('b'));

      expect(selected()).toEqual(['Bravo']);
      host.selected.set('a');
      await render();

      expect(selected()).toEqual(['Alpha']);
      // The application changed it: there is nothing to report.
      expect(host.changes).toEqual([]);
    });

    it('OT-11: a two-way binding keeps a value of the application in step with the strip', async () => {
      TestBed.configureTestingModule({ providers: [{ provide: MediaMatcher, useValue: new FakeMedia() }] });
      const fixture = TestBed.createComponent(TwoWayHost);
      const host = fixture.componentInstance;
      fixture.detectChanges();
      await settle(fixture);
      const tabs = Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('.mki-overflow-tab-item'),
      );
      const selected = (): (string | null)[] =>
        tabs.filter((tab) => tab.getAttribute('aria-selected') === 'true').map((tab) => labelOf(tab).textContent);

      // The value starts at undefined: the strip picks the first tab and says so.
      expect(host.view()).toBe('a');
      expect(selected()).toEqual(['Alpha']);

      tabs[1].click();
      fixture.detectChanges();
      await settle(fixture);
      expect(host.view()).toBe('b');
      expect(selected()).toEqual(['Bravo']);

      host.view.set('a');
      fixture.detectChanges();
      await settle(fixture);
      expect(selected()).toEqual(['Alpha']);

      // From now on the application controls the selection: null shows no tab as selected.
      host.view.set(null);
      fixture.detectChanges();
      await settle(fixture);
      expect(selected()).toEqual([]);
      expect(host.view()).toBeNull();
    });

    it('OT-12: starts with the first tab that is not disabled and reports it', async () => {
      const { host, selected } = await setup((host) =>
        host.tabs.set([{ id: 'a', label: 'Alpha', disabled: true }, { id: 'b', label: 'Bravo' }, { id: 'c', label: 'Charlie' }]),
      );

      expect(selected()).toEqual(['Bravo']);
      expect(host.changes).toEqual(['b']);
    });

    it('OT-12: the next tab takes over when the selected tab is removed, and the change is reported', async () => {
      const { host, selected, tab, render } = await setup((host) => host.tabs.set(many(4)));
      tab('Bravo').click();
      await render();
      host.changes.length = 0;

      host.tabs.set(many(4).filter((entry) => entry.id !== 'b'));
      await render();

      expect(selected()).toEqual(['Charlie']);
      expect(host.changes).toEqual(['c']);
    });

    it('OT-12: the previous tab takes over when there is none after it', async () => {
      const { host, selected, tab, render } = await setup((host) => host.tabs.set(many(3)));
      tab('Charlie').click();
      await render();
      host.changes.length = 0;

      host.tabs.set(many(3).map((entry) => (entry.id === 'c' ? { ...entry, disabled: true } : entry)));
      await render();

      expect(selected()).toEqual(['Bravo']);
      expect(host.changes).toEqual(['b']);
    });

    it('OT-12: reports that no tab is selected when none is left to select, and starts again later', async () => {
      const { host, selected, render } = await setup();
      host.changes.length = 0;

      host.tabs.set(pair().map((entry) => ({ ...entry, disabled: true })));
      await render();
      expect(selected()).toEqual([]);
      expect(host.changes).toEqual([null]);

      host.tabs.set(many(2));
      await render();
      expect(selected()).toEqual(['Alpha']);
      expect(host.changes).toEqual([null, 'a']);
    });

    describe('a selection the strip made itself, before its report went out', () => {
      /** A strip after its first pass: it selected Alpha, and the report waits for the end of the pass. */
      function firstPass(): { fixture: ComponentFixture<Host>; host: Host; tab: (label: string) => HTMLElement } {
        TestBed.configureTestingModule({ providers: [{ provide: MediaMatcher, useValue: new FakeMedia() }] });
        const fixture = TestBed.createComponent(Host);
        const host = fixture.componentInstance;
        host.tabs.set(many(3));
        fixture.detectChanges();
        const tabs = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('.mki-overflow-tab-item'));
        expect(tabs.map((tab) => tab.getAttribute('aria-selected'))).toEqual(['true', 'false', 'false']);
        expect(host.changes).withContext('nothing is reported during the pass').toEqual([]);
        return { fixture, host, tab: (label) => tabs.find((tab) => labelOf(tab).textContent === label)! };
      }
      const selectedOf = (fixture: ComponentFixture<Host>): (string | null)[] =>
        Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('.mki-overflow-tab-item[aria-selected="true"]')).map(
          (tab) => labelOf(tab).textContent,
        );

      it('OT-11, OT-12: is not reported once the application has taken the selection over', async () => {
        const { fixture, host } = firstPass();

        // In the same task, as an application does that restores the tab it showed last.
        host.selected.set('c');
        fixture.detectChanges();
        await settle(fixture);

        // A report of Alpha now would be passed back, and undo the choice of the application.
        expect(host.changes).toEqual([]);
        expect(host.selected()).toBe('c');
        expect(selectedOf(fixture)).toEqual(['Charlie']);
      });

      it('OT-11, OT-13: is not reported when the application provides the same tab: a controlled strip reports requests of the user only', async () => {
        const { fixture, host } = firstPass();

        host.selected.set('a');
        fixture.detectChanges();
        await settle(fixture);

        expect(host.changes).toEqual([]);
        expect(selectedOf(fixture)).toEqual(['Alpha']);
      });

      it('OT-12: is not reported after a selection of the user that came first', async () => {
        const { fixture, host, tab } = firstPass();

        tab('Bravo').click();
        fixture.detectChanges();
        await settle(fixture);

        // Alpha after Bravo would leave the application on a view the strip does not show.
        expect(host.changes).toEqual(['b']);
        expect(selectedOf(fixture)).toEqual(['Bravo']);
      });

      it('OT-12: is not reported once another tab has taken over', async () => {
        const { fixture, host } = firstPass();

        host.tabs.set(many(3).slice(1));
        fixture.detectChanges();
        await settle(fixture);

        expect(host.changes).toEqual(['b']);
        expect(selectedOf(fixture)).toEqual(['Bravo']);
      });

      it('OT-12: is reported when nothing happened in between', async () => {
        const { fixture, host } = firstPass();

        await settle(fixture);

        expect(host.changes).toEqual(['a']);
        expect(selectedOf(fixture)).toEqual(['Alpha']);
      });
    });

    it('OT-13: a controlled strip reports a request and changes only when the application passes it back', async () => {
      const { host, selected, tab, render } = await setup((host) => {
        host.selected.set('a');
        host.passBack = false;
      });

      tab('Bravo').click();
      await render();
      expect(host.changes).toEqual(['b']);
      expect(selected()).toEqual(['Alpha']);

      host.selected.set('b');
      await render();
      expect(selected()).toEqual(['Bravo']);
    });

    it('OT-13: a provided identifier that cannot be selected means that no tab is selected', async () => {
      const { host, selected, tabs, render } = await setup((host) => {
        host.tabs.set([{ id: 'a', label: 'Alpha' }, { id: 'b', label: 'Bravo', disabled: true }]);
        host.selected.set('unknown');
      });

      expect(selected()).toEqual([]);
      // The first tab that can be selected is the one in the Tab order.
      expect(tabs().map((tab) => tab.getAttribute('tabindex'))).toEqual(['0', '-1']);
      for (const value of ['b', null]) {
        host.selected.set(value);
        await render();
        expect(selected()).toEqual([]);
      }
      expect(host.changes).toEqual([]);
    });

    it('OT-14: selecting the selected tab reports nothing', async () => {
      const { host, tab, render } = await setup();
      host.changes.length = 0;

      tab('Alpha').click();
      key(tab('Alpha'), 'Home');
      await render();

      expect(host.changes).toEqual([]);
    });

    it('OT-15: a disabled tab cannot be selected with a pointer or with the keyboard', async () => {
      const { host, selected, tab, render } = await setup((host) =>
        host.tabs.set([{ id: 'a', label: 'Alpha' }, { id: 'b', label: 'Bravo', disabled: true }, { id: 'c', label: 'Charlie' }]),
      );
      host.changes.length = 0;

      tab('Bravo').click();
      await render();
      expect(selected()).toEqual(['Alpha']);

      // The arrow key passes over it.
      tab('Alpha').focus();
      key(tab('Alpha'), 'ArrowRight');
      await render();
      expect(selected()).toEqual(['Charlie']);
      expect(document.activeElement).toBe(tab('Charlie'));
      expect(host.changes).toEqual(['c']);
    });

    it('OT-16: moving to a tab with the keyboard selects it at once by default', async () => {
      const { host, selected, tab, render } = await setup((host) => host.tabs.set(many(3)));
      host.changes.length = 0;
      tab('Alpha').focus();

      const event = key(tab('Alpha'), 'ArrowRight');
      await render();

      expect(event.defaultPrevented).toBeTrue();
      expect(document.activeElement).toBe(tab('Bravo'));
      expect(selected()).toEqual(['Bravo']);
      expect(host.changes).toEqual(['b']);
    });

    it('OT-16: with manual activation the arrow keys move the focus and a press selects', async () => {
      const { host, selected, tab, render } = await setup((host) => {
        host.tabs.set(many(3));
        host.activation.set('manual');
      });
      host.changes.length = 0;
      tab('Alpha').focus();

      key(tab('Alpha'), 'ArrowRight');
      key(tab('Bravo'), 'ArrowRight');
      await render();
      expect(document.activeElement).toBe(tab('Charlie'));
      expect(selected()).toEqual(['Alpha']);
      expect(host.changes).toEqual([]);
      // Only the selected tab is in the Tab order, wherever the focus is.
      expect(tab('Alpha').getAttribute('tabindex')).toBe('0');
      expect(tab('Charlie').getAttribute('tabindex')).toBe('-1');

      // Enter and Space press a button: the browser turns them into a click.
      tab('Charlie').click();
      await render();
      expect(selected()).toEqual(['Charlie']);
      expect(host.changes).toEqual(['c']);
    });

    it('OT-16: the activation of the config applies, and the input of a strip wins over it', async () => {
      const first = await setup((host) => host.tabs.set(many(3)), [provideMkiOverflowTabConfig({ activation: 'manual' })]);
      first.tab('Alpha').focus();
      key(first.tab('Alpha'), 'ArrowRight');
      await first.render();
      expect(first.selected()).toEqual(['Alpha']);

      TestBed.resetTestingModule();
      const second = await setup(
        (host) => {
          host.tabs.set(many(3));
          host.activation.set('auto');
        },
        [provideMkiOverflowTabConfig({ activation: 'manual' })],
      );
      second.tab('Alpha').focus();
      key(second.tab('Alpha'), 'ArrowRight');
      await second.render();
      expect(second.selected()).toEqual(['Bravo']);
    });
  });

  describe('keyboard', () => {
    it('OT-25: the arrow keys wrap around, and Home and End go to the first and the last tab', async () => {
      const { selected, tab, render } = await setup((host) => host.tabs.set(many(4)));
      const press = async (name: string): Promise<string[]> => {
        key(document.activeElement!, name);
        await render();
        return selected();
      };
      tab('Alpha').focus();

      expect(await press('ArrowLeft')).toEqual(['Delta']);
      expect(await press('ArrowRight')).toEqual(['Alpha']);
      expect(await press('End')).toEqual(['Delta']);
      expect(await press('Home')).toEqual(['Alpha']);
      expect(document.activeElement).toBe(tab('Alpha'));
    });

    it('OT-25: only one tab is in the Tab order: the selected one', async () => {
      const { tabs, tab, render } = await setup((host) => host.tabs.set(many(4)));

      expect(tabs().map((element) => element.getAttribute('tabindex'))).toEqual(['0', '-1', '-1', '-1']);
      tab('Charlie').click();
      await render();
      expect(tabs().map((element) => element.getAttribute('tabindex'))).toEqual(['-1', '-1', '0', '-1']);
    });

    it('OT-25: keys with a modifier and other keys are left alone', async () => {
      const { host, tab, render } = await setup((host) => host.tabs.set(many(3)));
      host.changes.length = 0;
      tab('Alpha').focus();

      const modified = new KeyboardEvent('keydown', { key: 'ArrowRight', ctrlKey: true, bubbles: true, cancelable: true });
      tab('Alpha').dispatchEvent(modified);
      const other = key(tab('Alpha'), 'a');
      await render();

      expect(modified.defaultPrevented).toBeFalse();
      expect(other.defaultPrevented).toBeFalse();
      expect(host.changes).toEqual([]);
    });
  });

  describe('layout', () => {
    it('OT-20: the points where the plan changes follow the sizes as drawn, not a fixed width', async () => {
      const harness = await setup();
      const { host, forms, setWidth, render } = harness;
      const normal = sizes(harness);
      await setWidth(normal.all + 10);
      expect(forms()).toBe('full full');

      // The same tabs in a bigger font need more room. Nothing else changed.
      host.big.set(true);
      await render();
      expect(forms()).not.toBe('full full');

      await setWidth(1000);
      const big = sizes(harness);
      expect(big.all).toBeGreaterThan(normal.all + 10);
      await setWidth(big.all - 2);
      expect(forms()).toBe('full compact');
      await setWidth(big.all + OVERFLOW_TAB_SPARE + 1);
      expect(forms()).toBe('full full');
    });

    it('OT-21: the plan is worked out again when the width, the selection, a tab or the strategy changes', async () => {
      const harness = await setup();
      const { host, forms, tab, setWidth, render, state } = harness;
      const { all } = sizes(harness);

      // The available width.
      await setWidth(all - 2);
      expect(forms()).toBe('full compact');
      // The selected tab.
      tab('Bravo').click();
      await render();
      expect(forms()).toBe('compact full');
      // The size of a tab: its badge gets longer.
      await setWidth(all + OVERFLOW_TAB_SPARE + 1);
      expect(forms()).toBe('full full');
      host.tabs.set([pair()[0], { ...pair()[1], badge: '1,250,000' }]);
      await render();
      expect(forms()).toBe('compact full');
      // The strategy.
      host.overflow.set(slideOverflow());
      await render();
      expect(forms()).toBe('full full');
      expect(state()).toContain('sliding');
    });

    it('OT-22: the strategy is the input of the strip, else the one of the config, else the compact strategy', async () => {
      const narrow = (host: Host): void => {
        host.tabs.set(many(6));
        host.width.set(200);
      };
      const first = await setup(narrow);
      expect(first.forms()).toContain('compact');
      expect(first.forms()).not.toContain('menu');

      TestBed.resetTestingModule();
      const second = await setup(narrow, [provideMkiOverflowTabConfig({ overflow: slideOverflow() })]);
      expect(second.forms()).toBe('full full full full full full');

      TestBed.resetTestingModule();
      const third = await setup(
        (host) => {
          narrow(host);
          host.overflow.set(menuOverflow());
        },
        [provideMkiOverflowTabConfig({ overflow: slideOverflow() })],
      );
      expect(third.forms()).toContain('menu');
    });

    it('OT-23: a new size is measured without drawing a state that only exists to be measured', async () => {
      const withBadge = (badge: number): Tab[] => many(6).map((tab, index) => (index === 1 ? { ...tab, badge } : tab));
      const harness = await menuStrip(3, (host) => host.tabs.set(withBadge(5)));
      const { host, strip, tabs, forms, more, render } = harness;
      expect(forms()).toBe('full full full menu menu menu');
      const records: MutationRecord[] = [];
      const observer = new MutationObserver((list) => records.push(...list));
      observer.observe(strip, {
        subtree: true,
        attributes: true,
        attributeFilter: ['style', 'data-compact', 'aria-hidden', 'data-sliding'],
      });

      // One digit becomes four. No other change.
      host.tabs.set(withBadge(5000));
      await render();
      records.push(...observer.takeRecords());
      observer.disconnect();

      // The third tab had to go, so the plan was made again...
      expect(forms()).toBe('full full menu menu menu menu');
      // ...and nothing else was touched on the way: no tab was put back to be measured.
      const touched = new Set(records.map((record) => record.target));
      const [alpha, bravo, charlie, delta, echo, foxtrot] = tabs();
      expect(touched.has(charlie)).toBeTrue();
      for (const untouched of [alpha, bravo, delta, echo, foxtrot, more(), strip]) {
        expect(touched.has(untouched)).withContext(untouched.textContent ?? '').toBeFalse();
      }
    });

    it('OT-24: a width that moves one pixel back and forth across a point of change changes the plan once at most', async () => {
      const harness = await setup();
      const { forms, setWidth } = harness;
      const { all } = sizes(harness);
      const plans = [forms()];
      for (let round = 0; round < 4; round++) {
        for (const next of [all - 0.5, all + 0.5]) {
          await setWidth(next);
          if (forms() !== plans[plans.length - 1]) {
            plans.push(forms());
          }
        }
      }
      expect(plans).toEqual(['full full', 'full compact']);

      // The labels come back only once there is room to spare.
      await setWidth(all + OVERFLOW_TAB_SPARE - 1);
      expect(forms()).toBe('full compact');
      await setWidth(all + OVERFLOW_TAB_SPARE + 1);
      expect(forms()).toBe('full full');
    });

    it('OT-25: under every plan every tab that is not disabled can be reached and selected', async () => {
      for (const strategy of [compactOverflow(), slideOverflow(), menuOverflow()]) {
        TestBed.resetTestingModule();
        const harness = await setup((host) => {
          host.tabs.set(many(8).map((tab, index) => (index === 3 ? { ...tab, disabled: true } : tab)));
          host.overflow.set(strategy);
          host.width.set(150);
        });
        const { selected, more, render } = harness;
        for (const { id, label } of many(8)) {
          if (id === 'a' || id === 'd') {
            continue;
          }
          const element = harness.tab(label);
          if (formOf(element) === 'menu') {
            more().click();
            await render();
            menuItems().find((item) => item.querySelector('.mki-overflow-tab-label')!.textContent === label)!.click();
          } else {
            element.click();
          }
          await render();
          expect(selected()).withContext(label).toEqual([label]);
          expect(inView(harness, harness.tab(label))).withContext(`${label} is in view`).toBeTrue();
        }
        expect(harness.host.changes).toEqual(['a', 'b', 'c', 'e', 'f', 'g', 'h']);
      }
    });

    it('OT-25: the keyboard alone reaches the tabs of the strip and the tabs of the menu', async () => {
      const harness = await menuStrip(3);
      const { tab, more, selected, render } = harness;

      // In the strip the arrow keys pass over the tabs that are in the menu.
      tab('Alpha').focus();
      key(tab('Alpha'), 'End');
      await render();
      expect(selected()).toEqual(['Charlie']);
      key(tab('Charlie'), 'ArrowRight');
      await render();
      expect(selected()).toEqual(['Alpha']);

      // The more control is a button with its own place in the Tab order. Enter and Space press it.
      expect(more().tabIndex).toBe(0);
      more().focus();
      more().click();
      await render();
      expect(document.activeElement).toBe(menuItems()[0]);
      key(menuItems()[0], 'ArrowDown');
      expect(document.activeElement).toBe(menuItems()[1]);
      menuItems()[1].click();
      await render();
      expect(selected()).toEqual(['Echo']);
      expect(document.activeElement).toBe(tab('Echo'));
    });

    it('OT-25: in the menu the arrow keys move and wrap, Home and End go to the ends, and disabled tabs are passed over', async () => {
      const harness = await menuStrip(2, (host) =>
        host.tabs.set(many(6).map((tab, index) => (index === 3 ? { ...tab, disabled: true } : tab))),
      );
      harness.more().click();
      await harness.render();
      const press = (name: string): string | null => {
        const event = key(document.activeElement!, name);
        expect(event.defaultPrevented).toBeTrue();
        return document.activeElement!.querySelector('.mki-overflow-tab-label')?.textContent ?? null;
      };

      expect(menuItems().length).toBe(4);
      expect(document.activeElement).toBe(menuItems()[0]);
      expect(press('ArrowDown')).toBe('Echo');
      expect(press('ArrowDown')).toBe('Foxtrot');
      expect(press('ArrowDown')).toBe('Charlie');
      expect(press('ArrowUp')).toBe('Foxtrot');
      expect(press('Home')).toBe('Charlie');
      expect(press('End')).toBe('Foxtrot');
    });

    it('OT-26: a strip whose tabs are wider than its room under the plan slides, whatever the strategy', async () => {
      const everything: MkiOverflowTabStrategy = (context) => context.tabs.map((tab) => ({ id: tab.id, form: 'full' }));
      for (const strategy of [compactOverflow(), menuOverflow(), everything]) {
        TestBed.resetTestingModule();
        // Without icons no tab has a compact form.
        const harness = await setup((host) => {
          host.tabs.set(many(5).map(({ id, label }) => ({ id, label })));
          host.overflow.set(strategy);
          host.width.set(60);
        });
        const { list, state } = harness;

        expect(state()).toContain('sliding');
        expect(list.scrollWidth).toBeGreaterThan(list.clientWidth + 1);
        list.scrollLeft = list.scrollWidth;
        expect(list.scrollLeft).toBeGreaterThan(0);
      }
    });

    it('OT-27: a label the plan hides stays in the document and is only clipped', async () => {
      const wide = await setup();
      const names = wide.tabs().map((tab) => tab.getAttribute('aria-label'));

      await wide.setWidth(40);
      expect(wide.forms()).toBe('compact compact');
      wide.tabs().forEach((tab, index) => {
        const label = labelOf(tab);
        const style = getComputedStyle(label);
        expect(label.textContent).toBe(pair()[index].label);
        expect(style.display).not.toBe('none');
        expect(style.visibility).toBe('visible');
        expect(style.overflow).toBe('hidden');
        expect(width(label)).toBeLessThan(0.5);
        // The name of the tab is the same in both forms: its text, or the name it was given.
        expect(tab.getAttribute('aria-label')).toBe(names[index]);
        expect(tab.textContent).toContain(pair()[index].label);
      });
    });

    it('OT-28: the first plan is applied without animation, and a later change of plan is animated', async () => {
      TestBed.configureTestingModule({ providers: [{ provide: MediaMatcher, useValue: new FakeMedia() }] });
      const fixture = TestBed.createComponent(Host);
      const host = fixture.componentInstance;
      host.animate.set(true);
      host.width.set(40);
      fixture.detectChanges();
      const strip = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('mki-overflow-tab')!;
      const list = strip.querySelector<HTMLElement>('.mki-overflow-tab-list')!;
      const tabs = Array.from(list.children) as HTMLElement[];

      // A strip that is created narrow: the first drawing is the plan, with nothing on its way.
      expect(tabs.map(formOf).join(' ')).toBe('compact compact');
      expect(strip.hasAttribute('data-ready')).toBeTrue();
      expect(tabs.map((tab) => width(labelOf(tab)) < 0.5)).toEqual([true, true]);
      expect(transitions(list)).toEqual([]);
      await frame();
      expect(transitions(list)).toEqual([]);

      // Later the labels open in a transition.
      host.width.set(1000);
      fixture.detectChanges();
      await waitFor(fixture, () => transitions(list).includes('grid-template-columns'));
      expect(tabs.map(formOf).join(' ')).toBe('full full');
      await Promise.all(list.getAnimations({ subtree: true }).map((animation) => animation.finished));
      await settle(fixture);
      expect(strip.hasAttribute('data-sliding')).toBeFalse();
    });

    it('OT-24, OT-28: a plan is not made from sizes that are on their way, and labels that are closing are not sliding', async () => {
      const harness = await setup((host) => host.animate.set(true));
      const { strip, list, forms, setWidth, render } = harness;
      const { full, compact, gap, all } = sizes(harness);
      const seen = new Set<string>();
      const sliding: boolean[] = [];
      const observer = new MutationObserver(() => {
        seen.add(forms());
        sliding.push(strip.hasAttribute('data-sliding'));
      });
      observer.observe(strip, { subtree: true, attributes: true, attributeFilter: ['data-compact', 'data-sliding'] });

      // Room for the second step only. The label of the other tab closes over several frames.
      await setWidth(full[0] + compact[1] + gap + 4);
      expect(transitions(list)).toContain('grid-template-columns');
      expect(list.scrollWidth).withContext('the closing label still takes room').toBeGreaterThan(list.clientWidth);
      await Promise.all(list.getAnimations({ subtree: true }).map((animation) => animation.finished));
      await render();
      observer.disconnect();

      expect(all).toBeGreaterThan(full[0] + compact[1] + gap + 4);
      expect(forms()).toBe('full compact');
      expect([...seen]).toEqual(['full compact']);
      expect(sliding).not.toContain(true);
      expect(list.scrollWidth).toBeLessThanOrEqual(list.clientWidth);
      expect(harness.state()).toBe('ready');
    });

    it('OT-28: the first drawing slides to the selected tab without animation', async () => {
      const scrollTo = spyOn(Element.prototype, 'scrollTo').and.callThrough();

      const harness = await slide((host, media) => {
        media.reduce = false;
        host.selected.set('j');
      });

      expect(inView(harness, harness.tab('Juliett'))).toBeTrue();
      expect(scrollTo).toHaveBeenCalled();
      for (const call of scrollTo.calls.all()) {
        expect((call.args[0] as ScrollToOptions).behavior).toBe('instant');
      }
    });

    it('OT-28: with reduced motion the stylesheet animates no change of plan', () => {
      const reduced = allRules()
        .filter((rule): rule is CSSMediaRule => rule instanceof CSSMediaRule)
        .filter((rule) => rule.conditionText.includes('prefers-reduced-motion'))
        .flatMap((rule) => Array.from(rule.cssRules))
        .filter((rule): rule is CSSStyleRule => rule instanceof CSSStyleRule)
        .filter((rule) => rule.selectorText.includes('.mki-overflow-tab-label'));

      expect(reduced.length).toBe(1);
      expect(reduced[0].style.transitionProperty).toBe('none');
    });

    it('OT-29: outside a browser nothing is measured: every tab is in its full form and selection works', async () => {
      const harness = await setup(
        (host) => {
          host.tabs.set(many(6));
          host.width.set(60);
        },
        [{ provide: PLATFORM_ID, useValue: 'server' }],
      );
      const { host, forms, state, edge, more, tab, selected, render } = harness;

      expect(forms()).toBe('full full full full full full');
      expect(state()).toBe('');
      expect(edge('start')).toBeNull();
      expect(more().style.visibility).toBe('hidden');
      expect(selected()).toEqual(['Alpha']);

      tab('Charlie').click();
      await render();
      expect(selected()).toEqual(['Charlie']);
      expect(host.changes).toEqual(['a', 'c']);
      expect(forms()).toBe('full full full full full full');
    });
  });

  describe('compact strategy', () => {
    it('OT-30: a tab without an icon has no compact form and always shows its label', async () => {
      const harness = await setup((host) => {
        host.tabs.set([
          { id: 'a', label: 'Alpha', icon: 'A' },
          { id: 'b', label: 'Bravo' },
          { id: 'c', label: 'Charlie', icon: 'C' },
          { id: 'd', label: 'Delta', icon: '' },
        ]);
        host.width.set(50);
      });
      const { forms, tab, state } = harness;

      expect(forms()).toBe('compact full compact full');
      expect(width(labelOf(tab('Bravo')))).toBeGreaterThan(10);
      // Nothing is left to give up, so the strip slides.
      expect(state()).toContain('sliding');
    });

    it('OT-31: the plan is the first step that fits: all full, all but the selected tab compact, all compact', async () => {
      const harness = await setup();
      const { list, forms, state, setWidth } = harness;
      const { full, compact, gap, all } = sizes(harness);
      const fitsInside = (): boolean => list.scrollWidth <= list.clientWidth;

      await setWidth(all + 1);
      expect(forms()).toBe('full full');
      expect(fitsInside()).toBeTrue();

      await setWidth(all - 1);
      expect(forms()).toBe('full compact');
      expect(fitsInside()).toBeTrue();
      await setWidth(full[0] + compact[1] + gap + 1);
      expect(forms()).toBe('full compact');
      expect(fitsInside()).toBeTrue();

      await setWidth(full[0] + compact[1] + gap - 1);
      expect(forms()).toBe('compact compact');
      expect(fitsInside()).toBeTrue();
      await setWidth(compact[0] + compact[1] + gap + 1);
      expect(forms()).toBe('compact compact');
      expect(state()).toBe('ready');

      // Not even the last step fits: it is used, and the strip slides.
      await setWidth(compact[0] + compact[1] + gap - 3);
      expect(forms()).toBe('compact compact');
      expect(state()).toContain('sliding');
    });

    it('OT-31: selecting a compact tab gives it its label, and the tab selected before gives its own up', async () => {
      const harness = await setup();
      const { list, forms, tab, setWidth, render } = harness;
      const { all } = sizes(harness);
      await setWidth(all - 1);
      expect(forms()).toBe('full compact');

      tab('Bravo').click();
      await render();

      expect(forms()).toBe('compact full');
      expect(list.scrollWidth).toBeLessThanOrEqual(list.clientWidth);
    });

    it('OT-32: the badge is shown in every step', async () => {
      const harness = await setup();
      const { tab, forms, setWidth } = harness;
      const { compact, gap, all } = sizes(harness);
      const steps: [number, string][] = [
        [all + 1, 'full full'],
        [all - 1, 'full compact'],
        [compact[0] + compact[1] + gap + 1, 'compact compact'],
      ];

      for (const [next, plan] of steps) {
        await setWidth(next);
        expect(forms()).toBe(plan);
        const badge = tab('Bravo').querySelector<HTMLElement>('.mki-overflow-tab-badge')!;
        const box = badge.getBoundingClientRect();
        const around = tab('Bravo').getBoundingClientRect();
        expect(badge.textContent).toBe('25');
        expect(box.width).withContext(plan).toBeGreaterThan(8);
        expect(box.left >= around.left && box.right <= around.right).withContext(plan).toBeTrue();
      }
    });

    it('OT-33: a tab in its compact form offers its label as a tooltip', async () => {
      const harness = await setup();
      const { tab, setWidth } = harness;
      const { all } = sizes(harness);
      expect(tab('Bravo').hasAttribute('title')).toBeFalse();

      await setWidth(all - 1);

      expect(tab('Bravo').getAttribute('title')).toBe('Bravo');
      expect(tab('Alpha').hasAttribute('title')).toBeFalse();
      // A compact tab is still big enough to press.
      const box = tab('Bravo').getBoundingClientRect();
      expect(box.width).toBeGreaterThanOrEqual(24);
      expect(box.height).toBeGreaterThanOrEqual(24);
    });
  });

  describe('sliding', () => {
    it('OT-40: the slide strategy keeps every tab in the strip in its full form, at every width', async () => {
      const harness = await slide();

      for (const next of [2000, 300, 120, 30]) {
        await harness.setWidth(next);
        expect(harness.forms()).withContext(`${next} px`).toBe(Array(10).fill('full').join(' '));
      }
    });

    it('OT-41: the row of tabs slides: by the means of the platform, and with a vertical wheel over the strip', async () => {
      const { list } = await slide();

      // One row that scrolls along the inline axis is what a finger, a trackpad and a horizontal wheel move.
      expect(list.style.overflowX).toBe('auto');
      expect(list.style.whiteSpace).toBe('nowrap');
      expect(getComputedStyle(list).overflowX).toBe('auto');
      expect(list.scrollWidth).toBeGreaterThan(list.clientWidth * 2);
      list.scrollLeft = 120;
      expect(list.scrollLeft).toBe(120);

      // A vertical wheel is turned sideways.
      expect(wheel(list.children[2], { deltaY: 60 }).defaultPrevented).toBeTrue();
      expect(list.scrollLeft).toBe(180);
      expect(wheel(list, { deltaY: -3, deltaMode: WheelEvent.DOM_DELTA_LINE }).defaultPrevented).toBeTrue();
      expect(list.scrollLeft).toBe(132);
      // A horizontal one already slides the strip, and zooming with the wheel is not sliding.
      expect(wheel(list, { deltaX: 60, deltaY: 5 }).defaultPrevented).toBeFalse();
      expect(wheel(list, { deltaY: 60, ctrlKey: true }).defaultPrevented).toBeFalse();
      expect(list.scrollLeft).toBe(132);
    });

    it('OT-42: a wheel movement that cannot slide the strip any further is left to the page', async () => {
      const { list, setWidth } = await slide();

      // At the start.
      expect(wheel(list, { deltaY: -60 }).defaultPrevented).toBeFalse();
      expect(wheel(list, { deltaY: 60 }).defaultPrevented).toBeTrue();
      // At the end.
      list.scrollLeft = list.scrollWidth;
      expect(wheel(list, { deltaY: 60 }).defaultPrevented).toBeFalse();
      expect(wheel(list, { deltaY: -60 }).defaultPrevented).toBeTrue();
      // A strip that does not slide takes no wheel movement at all.
      await setWidth(2000);
      expect(wheel(list, { deltaY: 60 }).defaultPrevented).toBeFalse();
      expect(wheel(list, { deltaY: -60 }).defaultPrevented).toBeFalse();
    });

    it('OT-43: sliding changes no selection, and a touch that slides selects no tab', async () => {
      const { host, list, selected, render } = await slide();
      host.changes.length = 0;
      const under = list.children[3];

      // A finger goes down on a tab, moves, and the platform takes the touch over to slide.
      for (const type of ['pointerdown', 'pointermove', 'pointercancel']) {
        under.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerType: 'touch' }));
      }
      for (const type of ['touchstart', 'touchmove', 'touchend']) {
        under.dispatchEvent(new Event(type, { bubbles: true, cancelable: true }));
      }
      list.scrollLeft = 200;
      wheel(list, { deltaY: 60 });
      await render();

      expect(host.changes).toEqual([]);
      expect(selected()).toEqual(['Alpha']);
      // And the strip stays where the user left it: the selected tab is not brought back.
      expect(list.scrollLeft).toBe(260);
    });

    it('OT-44: a tab the user selects is brought completely into view', async () => {
      const harness = await slide();
      const { list, tabs, setWidth, render } = harness;
      const cut = tabs()[3];
      const origin = list.getBoundingClientRect().left;
      // The right end of the strip runs through the middle of the fourth tab.
      await setWidth(Math.round(cut.getBoundingClientRect().left - origin + width(cut) / 2));
      expect(inView(harness, cut)).toBeFalse();

      cut.click();
      await render();

      expect(cut.getAttribute('aria-selected')).toBe('true');
      expect(inView(harness, cut)).toBeTrue();
    });

    it('OT-44: a tab the application selects is brought into view, and so is the selected tab after a change of layout', async () => {
      const harness = await slide((host) => host.selected.set('a'));
      const { host, tab, render, setWidth } = harness;

      host.selected.set('j');
      await render();
      expect(inView(harness, tab('Juliett'))).toBeTrue();
      host.selected.set('e');
      await render();
      expect(inView(harness, tab('Echo'))).toBeTrue();

      // The last tab sits at the right end of the strip. A narrower strip would cut it off.
      host.selected.set('j');
      await render();
      await setWidth(160);
      expect(inView(harness, tab('Juliett'))).toBeTrue();
    });

    it('OT-45: a tab that takes the keyboard focus is brought completely into view', async () => {
      const harness = await slide((host) => host.activation.set('manual'));
      const { host, tab, selected, render } = harness;
      tab('Alpha').focus();
      expect(tab('Alpha').matches(':focus-visible')).withContext('focus given by a script counts as keyboard focus').toBeTrue();

      for (const label of NAMES.slice(1)) {
        key(document.activeElement!, 'ArrowRight');
        await render();
        expect(document.activeElement).toBe(tab(label));
        expect(inView(harness, tab(label))).withContext(label).toBeTrue();
      }

      expect(selected()).toEqual(['Alpha']);
      expect(host.changes).toEqual(['a']);
    });

    it('OT-46: bringing a tab into view moves the strip only, not the page and not a scrolling ancestor', async () => {
      const harness = await slide((host) => {
        host.selected.set('a');
        host.scrollerHeight.set('100px');
        host.spacer.set(600);
      });
      const { host, root, strip, list, tab, render } = harness;
      const scroller = root.querySelector<HTMLElement>('.scroller')!;
      const page = [window.scrollX, window.scrollY];
      // The strip is out of sight, below the part of its scrolling ancestor that shows.
      expect(scroller.scrollHeight).toBeGreaterThan(1000);
      expect(strip.getBoundingClientRect().top).toBeGreaterThan(scroller.getBoundingClientRect().bottom);

      // The application selects a tab that is out of view.
      host.selected.set('j');
      await render();
      expect(list.scrollLeft).toBeGreaterThan(100);
      expect(inView(harness, tab('Juliett'))).toBeTrue();
      expect(scroller.scrollTop).toBe(0);
      expect([window.scrollX, window.scrollY]).toEqual(page);

      // The keyboard goes to a tab that is out of view.
      tab('Juliett').focus({ preventScroll: true });
      key(tab('Juliett'), 'Home');
      await render();
      expect(document.activeElement).toBe(tab('Alpha'));
      expect(inView(harness, tab('Alpha'))).toBeTrue();
      expect(scroller.scrollTop).toBe(0);
      expect([window.scrollX, window.scrollY]).toEqual(page);
    });

    it('OT-47: sliding that the component starts is animated, and instant when reduced motion is asked for', async () => {
      const harness = await slide((host, media) => {
        media.reduce = false;
        host.selected.set('a');
      });
      const { host, media, list, edge, render } = harness;
      const scrollTo = spyOn(list, 'scrollTo').and.callThrough();
      /** How the strip was made to slide since the last time. */
      const behaviors = (): unknown[] => {
        const calls = scrollTo.calls.allArgs().map(([options]) => (options as unknown as ScrollToOptions).behavior);
        scrollTo.calls.reset();
        return calls;
      };

      host.selected.set('j');
      await render();
      expect(behaviors()).toEqual(['smooth']);
      edge('start')!.click();
      expect(behaviors()).toEqual(['smooth']);

      media.reduce = true;
      host.selected.set('a');
      await render();
      expect(behaviors()).toEqual(['instant']);
      edge('end')!.click();
      expect(behaviors()).toEqual(['instant']);
    });
  });

  describe('edges', () => {
    it('OT-50: each edge reports whether tabs lie beyond it, and the report follows sliding, resizing and the tabs', async () => {
      const { host, list, state, setWidth, render } = await slide();

      expect(state()).toBe('ready sliding overflow-end');
      list.scrollLeft = 150;
      await render();
      expect(state()).toBe('ready sliding overflow-start overflow-end');
      list.scrollLeft = list.scrollWidth;
      await render();
      expect(state()).toBe('ready sliding overflow-start');

      await setWidth(2000);
      expect(state()).toBe('ready');
      await setWidth(300);
      expect(state()).toBe('ready sliding overflow-end');

      host.tabs.set(many(2));
      await render();
      expect(state()).toBe('ready');
      host.tabs.set(many(10));
      await render();
      expect(state()).toBe('ready sliding overflow-end');
    });

    it('OT-51: an edge button slides the strip by about one strip width, and never past the last tab', async () => {
      const { list, edge, render } = await slide();
      const start = edge('start')!;
      const end = edge('end')!;
      const range = list.scrollWidth - list.clientWidth;

      // Only an edge with tabs beyond it shows its button.
      expect(isShown(start)).toBeFalse();
      expect(isShown(end)).toBeTrue();
      // The buttons are named, and the keyboard does not need them.
      expect(start.getAttribute('aria-label')).toBe('Show the tabs before');
      expect(end.getAttribute('aria-label')).toBe('Show the tabs after');
      expect([start.tabIndex, end.tabIndex]).toEqual([-1, -1]);

      end.click();
      await render();
      expect(list.scrollLeft).toBeGreaterThan(list.clientWidth * 0.5);
      expect(list.scrollLeft).toBeLessThanOrEqual(list.clientWidth);
      expect(isShown(start)).toBeTrue();

      for (let press = 0; press < 8; press++) {
        end.click();
        await render();
      }
      expect(list.scrollLeft).toBeCloseTo(range, 0);
      expect(isShown(end)).toBeFalse();

      start.click();
      await render();
      expect(list.scrollLeft).toBeLessThan(range - list.clientWidth * 0.5);
      expect(isShown(end)).toBeTrue();
    });

    it('OT-52: by default the edge buttons exist only where a pointer can hover', async () => {
      const { media, edge, state, render } = await slide(undefined, [], new FakeMedia(false));

      // A touch-only device: the finger slides the strip, and the hints alone are shown.
      expect(edge('start')).toBeNull();
      expect(edge('end')).toBeNull();
      expect(state()).toBe('ready sliding overflow-end');

      // A mouse is connected.
      media.setHover(true);
      await render();
      expect(isShown(edge('end'))).toBeTrue();
      expect(isShown(edge('start'))).toBeFalse();
      media.setHover(false);
      await render();
      expect(edge('end')).toBeNull();
    });

    it('OT-52: the setting shows the edge buttons always or never, from the input or from the config', async () => {
      const always = await slide((host) => host.edgeButtons.set('always'), [], new FakeMedia(false));
      expect(isShown(always.edge('end'))).toBeTrue();

      TestBed.resetTestingModule();
      const never = await slide((host) => host.edgeButtons.set('never'));
      expect(never.edge('end')).toBeNull();
      expect(never.state()).toBe('ready sliding overflow-end');

      TestBed.resetTestingModule();
      const configured = await slide(undefined, [provideMkiOverflowTabConfig({ edgeButtons: 'never' })]);
      expect(configured.edge('end')).toBeNull();

      TestBed.resetTestingModule();
      const overruled = await slide((host) => host.edgeButtons.set('auto'), [provideMkiOverflowTabConfig({ edgeButtons: 'never' })]);
      expect(isShown(overruled.edge('end'))).toBeTrue();
    });

    it('OT-51: the distance is the same in a browser that goes twice as far with `scrollBy`', async () => {
      const { list, edge, render } = await slide();
      const scrollBy = list.scrollBy.bind(list) as (options?: ScrollToOptions) => void;
      // What Safari on iPadOS 26 does when the movement is not animated.
      spyOn(list, 'scrollBy').and.callFake(((options?: ScrollToOptions) => {
        scrollBy(options);
        scrollBy(options);
      }) as typeof list.scrollBy);

      edge('end')!.click();
      await render();
      expect(list.scrollLeft).toBeGreaterThan(list.clientWidth * 0.5);
      expect(list.scrollLeft).toBeLessThanOrEqual(list.clientWidth);
    });

    it('OT-53: a tab that is brought into view does not end under an edge button', async () => {
      const harness = await slide((host) => host.selected.set('a'));
      const { host, tab, edge, render } = harness;

      for (const id of ['e', 'j', 'f', 'b', 'a', 'h', 'c']) {
        host.selected.set(id);
        await render();
        const label = NAMES.find((name) => name[0].toLowerCase() === id)!;
        const box = tab(label).getBoundingClientRect();
        expect(inView(harness, tab(label))).withContext(label).toBeTrue();
        for (const button of [edge('start')!, edge('end')!]) {
          if (isShown(button)) {
            const cover = button.getBoundingClientRect();
            expect(box.right <= cover.left + 0.5 || box.left >= cover.right - 0.5)
              .withContext(`${label} is clear of the ${button.dataset['edge']} button`)
              .toBeTrue();
          }
        }
      }
    });

    it('OT-53: the end of a tab is clear of the edge button in a browser that drops parts of a pixel', async () => {
      const { host, list, tab, edge, render } = await slide((host) => host.selected.set('a'));
      const scrollTo = list.scrollTo.bind(list) as (options?: ScrollToOptions) => void;
      // What Safari does with a position that is not a whole number.
      spyOn(list, 'scrollTo').and.callFake(((options?: ScrollToOptions) =>
        scrollTo({ ...options, left: Math.trunc(options!.left!) })) as typeof list.scrollTo);

      for (const [id, label] of [['d', 'Delta'], ['e', 'Echo'], ['f', 'Foxtrot'], ['g', 'Golf']]) {
        host.selected.set(id);
        await render();
        expect(isShown(edge('end'))).toBeTrue();
        expect(tab(label).getBoundingClientRect().right)
          .withContext(label)
          .toBeLessThanOrEqual(edge('end')!.getBoundingClientRect().left + 0.01);
      }
    });
  });

  describe('menu strategy', () => {
    it('OT-60: tabs stay in the strip in the order of the list as long as they fit, and the others go to the menu', async () => {
      const { tabs, forms, list, more } = await menuStrip(3);
      const [alpha, bravo, charlie, delta] = tabs();
      const right = (element: Element): number => element.getBoundingClientRect().right;
      const left = (element: Element): number => element.getBoundingClientRect().left;

      expect(forms()).toBe('full full full menu menu menu');
      expect(list.scrollWidth).toBeLessThanOrEqual(list.clientWidth);
      expect(right(alpha)).toBeLessThanOrEqual(left(bravo) + 0.5);
      expect(right(bravo)).toBeLessThanOrEqual(left(charlie) + 0.5);
      expect(right(charlie)).toBeLessThanOrEqual(left(more()) + 0.5);
      // A tab in the menu is in the strip for no one: not seen, not announced, not focusable.
      expect(isShown(delta)).toBeFalse();
      expect(delta.getAttribute('aria-hidden')).toBe('true');
      expect(delta.tabIndex).toBe(-1);
      delta.focus();
      expect(document.activeElement).not.toBe(delta);
    });

    it('OT-61: the selected tab is always in the strip, and the room that is left goes to the others in order', async () => {
      const harness = await menuStrip(3, (host) => host.selected.set('a'));
      const { host, forms, state, render, setWidth, context } = harness;
      const others = (index: number): string =>
        forms()
          .split(' ')
          .filter((_form, at) => at !== index)
          .join(' ');

      host.selected.set('f');
      await render();
      expect(forms().split(' ')[5]).toBe('full');
      expect(others(5)).toMatch(/^(full ?)+(menu ?)+$/);

      // The last tab is selected and the strip gets narrower: it stays, in the end alone.
      const { tabs, moreWidth } = context();
      await setWidth(tabs[5].fullWidth + moreWidth + 1);
      expect(forms()).toBe('menu menu menu menu menu full');
      expect(state()).toBe('ready');
    });

    it('OT-62: the more control is there only while a tab is in the menu, and its width counts in the plan', async () => {
      const { host, strip, list, more, forms, setWidth } = await menuStrip(3);

      expect(isShown(more())).toBeTrue();
      expect(more().hasAttribute('aria-hidden')).toBeFalse();
      // A button in the Tab order, after the tabs.
      expect(more().hasAttribute('tabindex')).toBeFalse();
      expect(more().tabIndex).toBe(0);
      expect(more().getBoundingClientRect().right).toBeLessThanOrEqual(strip.getBoundingClientRect().right + 0.5);
      expect(list.getBoundingClientRect().right).toBeLessThanOrEqual(more().getBoundingClientRect().left + 0.5);
      // Three tabs and the more control fit exactly. Two pixels less, and the third tab goes.
      await setWidth(host.width() - 2);
      expect(forms()).toBe('full full menu menu menu menu');

      // Room for every tab: no more control, and no room is kept for it.
      await setWidth(2000);
      expect(forms()).toBe('full full full full full full');
      expect(isShown(more())).toBeFalse();
      expect(more().getAttribute('aria-hidden')).toBe('true');
      // Hidden from assistive technology, so out of the Tab order by itself too, whatever a stylesheet shows.
      expect(more().getAttribute('tabindex')).toBe('-1');
      expect(width(list)).toBeCloseTo(2000, 0);
    });

    it('OT-63: the more control shows the number of tabs in the menu', async () => {
      const { more, setWidth, context } = await menuStrip(3);
      const shown = (): string | null => more().querySelector('.mki-overflow-tab-more-count')!.textContent;

      expect(shown()).toBe('+3');
      expect(more().getAttribute('aria-label')).toBe('3 more tabs');
      expect(more().getAttribute('aria-haspopup')).toBe('menu');
      expect(more().getAttribute('aria-expanded')).toBe('false');

      const { tabs, gap, moreWidth } = context();
      const five = tabs.slice(0, 5).reduce((sum, tab) => sum + tab.fullWidth, 0) + gap * 4 + moreWidth;
      await setWidth(five + OVERFLOW_TAB_SPARE + 1);
      expect(shown()).toBe('+1');
      expect(more().getAttribute('aria-label')).toBe('1 more tab');
    });

    it('OT-64: the menu lists the tabs that are not in the strip, in order, each with its icon, label and badge', async () => {
      const { host, more, tab, selected, render } = await menuStrip(3, (strip) =>
        strip.tabs.set(
          many(6).map((entry, index) =>
            index === 1
              ? { ...entry, badge: 3 }
              : index === 4
                ? { ...entry, badge: 7, disabled: true }
                : index === 5
                  ? { ...entry, badge: 12 }
                  : entry,
          ),
        ),
      );
      more().click();
      await render();
      const items = menuItems();
      const part = (name: string): (string | null)[] =>
        items.map((item) => item.querySelector(`.mki-overflow-tab-${name}`)?.textContent ?? null);

      expect(menu()!.getAttribute('role')).toBe('menu');
      expect(menu()!.getAttribute('aria-label')).toBe('More tabs');
      expect(items.map((item) => item.getAttribute('role'))).toEqual(['menuitem', 'menuitem', 'menuitem']);
      expect(part('label')).toEqual(['Delta', 'Echo', 'Foxtrot']);
      expect(part('icon')).toEqual(['D', 'E', 'F']);
      expect(part('badge')).toEqual([null, '7', '12']);
      expect(items[2].getAttribute('aria-label')).toBe('Foxtrot 12');
      // The menu is drawn outside the strip, and a badge looks the same in both places.
      const inStrip = getComputedStyle(tab('Bravo').querySelector('.mki-overflow-tab-badge')!);
      const inMenu = getComputedStyle(items[2].querySelector('.mki-overflow-tab-badge')!);
      expect(inMenu.backgroundColor).toBe(inStrip.backgroundColor);
      expect(inMenu.backgroundColor).not.toBe('rgba(0, 0, 0, 0)');
      expect(inMenu.color).toBe(inStrip.color);

      // A disabled tab is listed and cannot be chosen.
      expect(items[1].getAttribute('aria-disabled')).toBe('true');
      host.changes.length = 0;
      items[1].click();
      await render();
      expect(host.changes).toEqual([]);
      expect(selected()).toEqual(['Alpha']);
      expect(menu()).not.toBeNull();
    });

    it('OT-64: the menu takes over the theme of the strip', async () => {
      const { more, render } = await menuStrip(3, (host) => host.theme.set('dark'));

      more().click();
      await render();

      const pane = document.querySelector('.mki-overflow-tab-menu-pane')!;
      expect(pane.contains(menu())).toBeTrue();
      expect(pane.getAttribute('data-mki-theme')).toBe('dark');
    });

    it('OT-64: a theme set on an element that holds the menu too is not repeated on the menu, so variables set there apply', async () => {
      const root = document.documentElement;
      const style = document.createElement('style');
      // Not in a layer, as the override of an application: it wins over the theme rules for the root element.
      style.textContent = ':root { --mki-color-surface: rgb(1, 2, 3); }';
      document.head.appendChild(style);
      root.setAttribute('data-mki-theme', 'dark');
      try {
        const { strip, more, render } = await menuStrip(3);
        expect(getComputedStyle(strip).getPropertyValue('--mki-color-surface').trim()).toBe('rgb(1, 2, 3)');

        more().click();
        await render();

        const pane = document.querySelector<HTMLElement>('.mki-overflow-tab-menu-pane')!;
        expect(root.contains(pane)).toBeTrue();
        // The attribute on the menu would match the theme rule there, and declare the variable again.
        expect(pane.hasAttribute('data-mki-theme')).toBeFalse();
        expect(getComputedStyle(pane).getPropertyValue('--mki-color-surface').trim()).toBe('rgb(1, 2, 3)');
        expect(getComputedStyle(menu()!).backgroundColor).toBe('rgb(1, 2, 3)');
      } finally {
        root.removeAttribute('data-mki-theme');
        style.remove();
      }
    });

    it('OT-64: a theme set between the root element and the strip is still taken over when the root element has one', async () => {
      const root = document.documentElement;
      root.setAttribute('data-mki-theme', 'dark');
      try {
        const { more, render } = await menuStrip(3, (host) => host.theme.set('light'));

        more().click();
        await render();

        // The nearest element with a theme does not hold the menu, so the menu would get the theme of the root element.
        expect(document.querySelector('.mki-overflow-tab-menu-pane')!.getAttribute('data-mki-theme')).toBe('light');
      } finally {
        root.removeAttribute('data-mki-theme');
      }
    });

    it('OT-65: choosing a tab in the menu selects it, closes the menu and moves the focus to it in the strip', async () => {
      const harness = await menuStrip(3);
      const { host, more, tab, forms, selected, render } = harness;
      more().click();
      await render();
      host.changes.length = 0;

      menuItems()[1].click();
      await render();

      expect(host.changes).toEqual(['e']);
      expect(selected()).toEqual(['Echo']);
      expect(menu()).toBeNull();
      expect(formOf(tab('Echo'))).toBe('full');
      expect(inView(harness, tab('Echo'))).toBeTrue();
      expect(document.activeElement).toBe(tab('Echo'));
      // Another tab made room for it.
      expect(forms()).toBe('full full menu menu full menu');
    });

    it('OT-65: with a controlled selection the focus moves once the application passes the choice back', async () => {
      const { host, more, tab, selected, render } = await menuStrip(3, (strip) => {
        strip.selected.set('a');
        strip.passBack = false;
      });
      more().click();
      await render();

      menuItems()[1].click();
      await render();
      expect(host.changes).toEqual(['e']);
      expect(selected()).toEqual(['Alpha']);
      expect(menu()).toBeNull();
      expect(document.activeElement).toBe(more());

      host.selected.set('e');
      await render();
      expect(selected()).toEqual(['Echo']);
      expect(document.activeElement).toBe(tab('Echo'));
    });

    it('OT-66: the menu has an explicit open state and closes on Escape, Tab, a press outside and a new plan', async () => {
      const { host, root, more, setWidth, render } = await menuStrip(3);
      const open = async (): Promise<void> => {
        more().click();
        await render();
        expect(menu()).not.toBeNull();
        expect(more().getAttribute('aria-expanded')).toBe('true');
        expect(more().hasAttribute('data-open')).toBeTrue();
        expect(document.activeElement).toBe(menuItems()[0]);
      };
      const closed = (how: string): void => {
        expect(menu()).withContext(how).toBeNull();
        expect(more().getAttribute('aria-expanded')).withContext(how).toBe('false');
        expect(more().hasAttribute('data-open')).withContext(how).toBeFalse();
        // Closing without a choice returns the focus to the more control.
        expect(document.activeElement).withContext(how).toBe(more());
      };
      host.changes.length = 0;

      await open();
      key(menuItems()[0], 'Escape');
      await render();
      closed('Escape');

      await open();
      key(menuItems()[0], 'Tab');
      await render();
      closed('Tab');

      await open();
      document.querySelector<HTMLElement>('.cdk-overlay-backdrop')!.click();
      await render();
      closed('a press outside');

      // Focus that goes elsewhere is not a reason to close.
      await open();
      root.querySelector<HTMLElement>('.before')!.focus();
      await render();
      expect(menu()).not.toBeNull();

      await setWidth(host.width() - 60);
      closed('a new plan');
      expect(host.changes).toEqual([]);
    });

    it('OT-66: a menu in which no entry can be chosen takes the focus itself, and Escape and Tab close it', async () => {
      // An error in a handler of the strip does not stop the test by itself, so it is collected here.
      const errors: unknown[] = [];
      const { host, root, more, render } = await menuStrip(
        3,
        (strip) => strip.tabs.set(many(6).map((entry, index) => (index > 2 ? { ...entry, disabled: true } : entry))),
        [{ provide: ErrorHandler, useValue: { handleError: (error: unknown) => errors.push(error) } }],
      );
      // What holds the strip, a window that closes on Escape for example, must not hear the keys of the menu.
      const heard: string[] = [];
      root.addEventListener('keydown', (event) => heard.push(event.key));
      const open = async (): Promise<void> => {
        more().focus();
        more().click();
        await render();
        expect(menu()).not.toBeNull();
        expect(menuItems().map((item) => item.getAttribute('aria-disabled'))).toEqual(['true', 'true', 'true']);
        expect(document.activeElement).withContext('no entry can take the focus').toBe(menu());
      };
      host.changes.length = 0;

      for (const name of ['Escape', 'Tab']) {
        await open();
        const event = key(document.activeElement!, name);
        await render();
        expect(menu()).withContext(name).toBeNull();
        expect(more().getAttribute('aria-expanded')).withContext(name).toBe('false');
        expect(event.defaultPrevented).withContext(name).toBeTrue();
        expect(document.activeElement).withContext(name).toBe(more());
      }

      // The keys that move between the entries have nowhere to go, and fail on nothing.
      await open();
      for (const name of ['ArrowDown', 'ArrowUp', 'Home', 'End']) {
        expect(key(menu()!, name).defaultPrevented).withContext(name).toBeTrue();
        expect(key(menuItems()[0], name).defaultPrevented).withContext(name).toBeTrue();
      }
      expect(menu()).not.toBeNull();
      expect(document.activeElement).toBe(menu());
      expect(heard).toEqual([]);
      expect(host.changes).toEqual([]);
      expect(errors).toEqual([]);
    });

    it('OT-66: Escape and Tab close the menu wherever the focus is, and no handler for the whole document acts on the key too', async () => {
      const { root, more, render } = await menuStrip(3);
      const before = root.querySelector<HTMLElement>('.before')!;
      const heard: string[] = [];
      const listener = (event: KeyboardEvent): void => void heard.push(event.key);
      document.addEventListener('keydown', listener);
      try {
        for (const name of ['Escape', 'Tab']) {
          more().click();
          await render();
          before.focus();
          expect(menu()).withContext(name).not.toBeNull();

          const event = key(before, name);
          await render();

          expect(menu()).withContext(name).toBeNull();
          expect(event.defaultPrevented).withContext(name).toBeTrue();
          expect(document.activeElement).withContext(name).toBe(more());
        }
        expect(heard).toEqual([]);

        // With the menu closed the keys are not the strip's.
        const event = key(before, 'Escape');
        expect(event.defaultPrevented).toBeFalse();
        expect(heard).toEqual(['Escape']);
      } finally {
        document.removeEventListener('keydown', listener);
      }
    });

    it('OT-64: the arrow keys move between the entries that can be chosen, from an entry that cannot too', async () => {
      const { more, render } = await menuStrip(3, (strip) =>
        strip.tabs.set(many(6).map((entry, index) => (index === 4 ? { ...entry, disabled: true } : entry))),
      );
      more().click();
      await render();
      const [delta, echo, foxtrot] = menuItems();
      expect(document.activeElement).toBe(delta);

      key(delta, 'ArrowDown');
      expect(document.activeElement).withContext('the disabled entry is passed over').toBe(foxtrot);
      key(foxtrot, 'ArrowDown');
      expect(document.activeElement).withContext('wraps around').toBe(delta);
      key(delta, 'ArrowUp');
      expect(document.activeElement).toBe(foxtrot);
      key(foxtrot, 'Home');
      expect(document.activeElement).toBe(delta);
      key(delta, 'End');
      expect(document.activeElement).toBe(foxtrot);

      // A pointer press can put the focus on the entry that cannot be chosen.
      echo.focus();
      key(echo, 'ArrowUp');
      expect(document.activeElement).withContext('up from outside the entries').toBe(foxtrot);
      echo.focus();
      key(echo, 'ArrowDown');
      expect(document.activeElement).withContext('down from outside the entries').toBe(delta);
    });

    it('OT-67: when the selected tab and the more control alone do not fit, both stay and the strip slides', async () => {
      const { strip, list, more, forms, state, setWidth } = await menuStrip(1);

      await setWidth(50);

      expect(forms()).toBe('full menu menu menu menu menu');
      expect(isShown(more())).toBeTrue();
      expect(more().getBoundingClientRect().right).toBeLessThanOrEqual(strip.getBoundingClientRect().right + 0.5);
      expect(state()).toContain('sliding');
      expect(list.scrollWidth).toBeGreaterThan(list.clientWidth);
    });
  });

  describe('custom strategies', () => {
    it('OT-70: a strategy receives the measured sizes of the strip and of every tab', async () => {
      const spy = probe();
      const { tabs } = await setup((host) => {
        host.tabs.set([
          { id: 'a', label: 'Alpha', icon: 'A' },
          { id: 'b', label: 'Bravo', icon: 'B', badge: 25, disabled: true },
          { id: 'c', label: 'Charlie' },
        ]);
        host.selected.set('c');
        host.overflow.set(spy.strategy);
        host.width.set(640);
      });
      const context = spy.last();
      const elements = tabs();

      expect(context.availableWidth).toBeCloseTo(640, 0);
      expect(context.gap).toBeCloseTo(
        elements[1].getBoundingClientRect().left - elements[0].getBoundingClientRect().right,
        0,
      );
      expect(context.gap).toBeGreaterThan(0);
      expect(context.moreWidth).toBeGreaterThan(20);
      expect(context.tabs.map((tab) => [tab.id, tab.selected, tab.disabled])).toEqual([
        ['a', false, false],
        ['b', false, true],
        ['c', true, false],
      ]);
      context.tabs.forEach((tab, index) => {
        expect(tab.fullWidth).withContext(`full form of ${tab.id}`).toBeCloseTo(width(elements[index]), 0);
      });
      for (const index of [0, 1]) {
        expect(context.tabs[index].compactWidth)
          .withContext(`compact form of ${context.tabs[index].id}`)
          .toBeCloseTo(width(elements[index]) - width(labelOf(elements[index])), 0);
      }
      // No icon: no compact form.
      expect(context.tabs[2].compactWidth).toBeNull();
    });

    it('OT-71: the built-in strategies are made by functions, and a function of the application takes their place', async () => {
      for (const builtIn of [compactOverflow, slideOverflow, menuOverflow]) {
        expect(typeof builtIn()).toBe('function');
      }
      // Every tab that can be compact is, at every width.
      const always: MkiOverflowTabStrategy = (context) =>
        context.tabs.map((tab) => ({ id: tab.id, form: tab.compactWidth === null ? 'full' : 'compact' }));
      const { host, forms, render } = await setup((strip) => {
        strip.tabs.set([...pair(), { id: 'c', label: 'Charlie' }]);
        strip.overflow.set(always);
      });

      expect(forms()).toBe('compact compact full');
      host.overflow.set(menuOverflow());
      await render();
      expect(forms()).toBe('full full full');
    });

    it('OT-71: a strategy of the application can be built from the built-in ones', async () => {
      /** Compact first. A menu only once not even the compact tabs fit. */
      function compactThenMenu(): MkiOverflowTabStrategy {
        const compact = compactOverflow();
        const menuOf = menuOverflow();
        return (context) => {
          const plan = compact(context);
          const forms = new Map(plan.map((placement) => [placement.id, placement.form]));
          const needed =
            context.tabs.reduce(
              (sum, tab) => sum + (forms.get(tab.id) === 'compact' ? (tab.compactWidth ?? tab.fullWidth) : tab.fullWidth),
              0,
            ) +
            context.gap * Math.max(0, context.tabs.length - 1);
          return needed <= context.availableWidth ? plan : menuOf(context);
        };
      }
      const harness = await setup((host) => {
        host.tabs.set(many(6));
        host.overflow.set(compactThenMenu());
      });
      const { forms, state, list, setWidth } = harness;
      const { compact, gap } = sizes(harness);
      const everyTabCompact = compact.reduce((sum, value) => sum + value, 0) + gap * 5;

      await setWidth(everyTabCompact + 2);
      expect(forms()).toBe('compact compact compact compact compact compact');

      await setWidth(everyTabCompact - 2);
      expect(forms()).toContain('menu');
      expect(forms()).not.toContain('compact');
      expect(forms().startsWith('full')).toBeTrue();
      expect(state()).toBe('ready');
      expect(list.scrollWidth).toBeLessThanOrEqual(list.clientWidth);
    });

    it('OT-72: the answer of a strategy is corrected, not trusted', async () => {
      const careless = (() => [
        { id: 'a', form: 'menu' }, // the selected tab
        { id: 'c', form: 'compact' }, // has no compact form
        { id: 'd', form: 'menu' },
        { id: 'zzz', form: 'menu' }, // no such tab
        { id: 'e', form: 'sideways' }, // no such form
        null,
        // and nothing about b
      ]) as unknown as MkiOverflowTabStrategy;
      const { host, forms, selected, render } = await setup((strip) => {
        strip.tabs.set([
          { id: 'a', label: 'Alpha', icon: 'A' },
          { id: 'b', label: 'Bravo', icon: 'B' },
          { id: 'c', label: 'Charlie' },
          { id: 'd', label: 'Delta', icon: 'D' },
          { id: 'e', label: 'Echo', icon: 'E' },
        ]);
        strip.overflow.set(careless);
      });

      expect(forms()).toBe('full full full menu full');
      expect(selected()).toEqual(['Alpha']);

      // An answer that is no list at all.
      host.overflow.set((() => 'nonsense') as unknown as MkiOverflowTabStrategy);
      await render();
      expect(forms()).toBe('full full full full full');
    });

    it('OT-73: a strategy cannot change what it receives, and may be asked more than once', async () => {
      const spy = probe();
      const { host, setWidth } = await setup((strip) => strip.overflow.set(spy.strategy));
      const context = spy.last();

      expect(Object.isFrozen(context)).toBeTrue();
      expect(Object.isFrozen(context.tabs)).toBeTrue();
      expect(context.tabs.every((tab) => Object.isFrozen(tab))).toBeTrue();
      expect(() => ((context.tabs[0] as { fullWidth: number }).fullWidth = 1)).toThrowError(TypeError);

      // A wider strip asks twice: once for the width as it is, once with room to spare.
      const calls = spy.seen.length;
      const all = context.tabs.reduce((sum, tab) => sum + tab.fullWidth, 0) + context.gap;
      await setWidth(all - 2);
      const narrow = spy.seen.length;
      expect(narrow).toBeGreaterThan(calls);
      await setWidth(host.width() + 20);
      expect(spy.seen.length).toBeGreaterThan(narrow + 1);
    });
  });

  describe('the view of a tab', () => {
    it('OT-80: the strip draws the tabs and no view', async () => {
      const { strip, tabs } = await setup();

      expect(Array.from(strip.children).map((child) => child.className)).toEqual([
        'mki-overflow-tab-edge',
        'mki-overflow-tab-list',
        'mki-overflow-tab-edge',
        'mki-overflow-tab-more',
      ]);
      expect(strip.querySelector('[role="tabpanel"]')).toBeNull();
      // Without an element tied to the strip the selected tab refers to none.
      expect(tabs().some((tab) => tab.hasAttribute('aria-controls'))).toBeFalse();
    });

    it('OT-81: an element tied to the strip is the tab panel, named by the selected tab, and that tab refers to it', async () => {
      const { host, root, tab, tabs, render } = await setup((strip) => strip.panel.set('plain'));
      const view = root.querySelector<HTMLElement>('.view')!;

      expect(view.getAttribute('role')).toBe('tabpanel');
      expect(view.classList.contains('mki-overflow-tab-panel')).toBeTrue();
      expect(view.id).toMatch(/^mki-overflow-tab-panel-\d+$/);
      expect(view.getAttribute('aria-labelledby')).toBe(tab('Alpha').id);
      expect(tab('Alpha').getAttribute('aria-controls')).toBe(view.id);
      expect(tab('Bravo').hasAttribute('aria-controls')).toBeFalse();

      tab('Bravo').click();
      await render();
      expect(view.getAttribute('aria-labelledby')).toBe(tab('Bravo').id);
      expect(tab('Bravo').getAttribute('aria-controls')).toBe(view.id);
      expect(tab('Alpha').hasAttribute('aria-controls')).toBeFalse();

      // No tab is selected: no tab names the view.
      host.tabs.set(pair().map((entry) => ({ ...entry, disabled: true })));
      await render();
      expect(view.hasAttribute('aria-labelledby')).toBeFalse();

      // The view is gone: no tab refers to it.
      host.tabs.set(pair());
      host.panel.set(false);
      await render();
      expect(tabs().some((element) => element.hasAttribute('aria-controls'))).toBeFalse();
    });

    it('OT-81: an element that is given another strip is tied to that strip, and the first one lets go of it', async () => {
      TestBed.configureTestingModule({ providers: [{ provide: MediaMatcher, useValue: new FakeMedia() }] });
      const fixture = TestBed.createComponent(TwoStripsHost);
      fixture.detectChanges();
      await settle(fixture);
      const root = fixture.nativeElement as HTMLElement;
      const view = root.querySelector<HTMLElement>('.view')!;
      const selectedOf = (strip: string): HTMLElement => root.querySelector<HTMLElement>(`.${strip} [aria-selected="true"]`)!;
      const controls = (strip: string): (string | null)[] =>
        Array.from(root.querySelectorAll(`.${strip} .mki-overflow-tab-item`)).map((tab) => tab.getAttribute('aria-controls'));

      expect(view.getAttribute('aria-labelledby')).toBe(selectedOf('one').id);
      expect(controls('one')).toEqual([view.id, null]);
      expect(controls('two')).toEqual([null, null]);

      fixture.componentInstance.second.set(true);
      fixture.detectChanges();
      await settle(fixture);

      expect(view.getAttribute('aria-labelledby')).toBe(selectedOf('two').id);
      expect(controls('one')).toEqual([null, null]);
      expect(controls('two')).toEqual([view.id, null]);

      // Passes in which the strip of the element stays the same change nothing.
      const checks = fixture.componentInstance.checks;
      fixture.detectChanges();
      fixture.detectChanges();
      expect(fixture.componentInstance.checks).toBeGreaterThan(checks);
      expect(controls('two')).toEqual([view.id, null]);
      expect(controls('one')).toEqual([null, null]);
    });

    it('OT-81: the element keeps an identifier of its own', async () => {
      const { root, tab } = await setup((strip) => strip.panel.set('named'));
      const view = root.querySelector<HTMLElement>('.view')!;

      expect(view.id).toBe('my-view');
      expect(tab('Alpha').getAttribute('aria-controls')).toBe('my-view');
      expect(view.getAttribute('aria-labelledby')).toBe(tab('Alpha').id);
    });
  });

  describe('texts and templates', () => {
    it('OT-90: every text of the component comes from the text setting', async () => {
      const { more, edge, render } = await menuStrip(3, undefined, [
        provideMkiOverflowTabConfig({
          labels: {
            more: (count) => `${count} hidden`,
            moreCount: (count) => `${count}`,
            menu: 'Hidden tabs',
            edgeStart: 'Back',
            edgeEnd: 'Forward',
          },
        }),
      ]);

      expect(more().getAttribute('aria-label')).toBe('3 hidden');
      expect(more().textContent!.trim()).toBe('3');
      expect(edge('start')!.getAttribute('aria-label')).toBe('Back');
      expect(edge('end')!.getAttribute('aria-label')).toBe('Forward');
      more().click();
      await render();
      expect(menu()!.getAttribute('aria-label')).toBe('Hidden tabs');
    });

    it('OT-90: a text that is not replaced keeps its built-in value', async () => {
      const { more, edge, render } = await menuStrip(3, undefined, [
        provideMkiOverflowTabConfig({ labels: { menu: 'Hidden tabs', edgeEnd: undefined } }),
      ]);

      expect(more().getAttribute('aria-label')).toBe('3 more tabs');
      expect(more().textContent!.trim()).toBe('+3');
      expect(edge('end')!.getAttribute('aria-label')).toBe('Show the tabs after');
      more().click();
      await render();
      expect(menu()!.getAttribute('aria-label')).toBe('Hidden tabs');
    });

    it('OT-91: the icon of a tab is a text or a template set on that tab', async () => {
      const { host, tab, render } = await setup();
      const icon = (label: string): HTMLElement | null => tab(label).querySelector<HTMLElement>('.mki-overflow-tab-icon');

      expect(icon('Alpha')!.textContent).toBe('A');
      expect(icon('Alpha')!.getAttribute('aria-hidden')).toBe('true');

      host.tabs.set([
        { id: 'a', label: 'Alpha', icon: host.own() },
        { id: 'b', label: 'Bravo' },
      ]);
      await render();
      expect(icon('Alpha')!.querySelector('.own')!.getAttribute('data-for')).toBe('a');
      expect(icon('Bravo')).toBeNull();
    });

    it('OT-91: one icon template for the whole strip receives the tab, and every tab then counts as having an icon', async () => {
      const { host, tab, forms, more, render, setWidth } = await setup((strip) => {
        strip.iconTemplate.set(true);
        strip.tabs.set([
          { id: 'a', label: 'Alpha', glyph: 'x' } as Tab,
          { id: 'b', label: 'Bravo', icon: 'ignored as a text', glyph: 'y' } as Tab,
          { id: 'c', label: 'Charlie' },
        ]);
      });
      const glyph = (label: string): HTMLElement => tab(label).querySelector<HTMLElement>('.mki-overflow-tab-icon .glyph')!;

      expect(glyph('Alpha').textContent).toBe('x');
      expect(glyph('Bravo').textContent).toBe('y');
      expect(glyph('Charlie').textContent).toBe('*');
      expect(glyph('Bravo').getAttribute('data-for')).toBe('b');
      // The template knows which tab is selected.
      expect(glyph('Alpha').hasAttribute('data-selected')).toBeTrue();
      expect(glyph('Bravo').hasAttribute('data-selected')).toBeFalse();
      tab('Bravo').click();
      await render();
      expect(glyph('Alpha').hasAttribute('data-selected')).toBeFalse();
      expect(glyph('Bravo').hasAttribute('data-selected')).toBeTrue();

      // A tab that names no icon has one all the same, so it has a compact form.
      await setWidth(40);
      expect(forms()).toBe('compact compact compact');

      // A template of a tab wins over the template of the strip, and the menu draws icons too.
      host.tabs.set([{ id: 'a', label: 'Alpha', icon: host.own() }, ...many(6).slice(1)]);
      host.overflow.set(menuOverflow());
      await setWidth(200);
      expect(tab('Alpha').querySelector('.mki-overflow-tab-icon .own')).not.toBeNull();
      expect(tab('Alpha').querySelector('.mki-overflow-tab-icon .glyph')).toBeNull();
      more().click();
      await render();
      expect(menuItems().length).toBeGreaterThan(0);
      expect(menuItems().every((item) => !!item.querySelector('.mki-overflow-tab-icon .glyph'))).toBeTrue();
    });

    it('OT-91: taking the icon template of the strip away is followed', async () => {
      const { host, tab, forms, render } = await setup((strip) => {
        strip.iconTemplate.set(true);
        strip.tabs.set([{ id: 'a', label: 'Alpha' }, { id: 'b', label: 'Bravo' }]);
        strip.width.set(40);
      });
      expect(forms()).toBe('compact compact');

      host.iconTemplate.set(false);
      await render();

      expect(tab('Alpha').querySelector('.mki-overflow-tab-icon')).toBeNull();
      expect(forms()).toBe('full full');
    });
  });

  describe('direction', () => {
    it('OT-100: in a right-to-left context the first tab is on the right and the arrow keys swap', async () => {
      const { list, tab, selected, render } = await slide((host) => host.dir.set('rtl'));
      const first = tab('Alpha').getBoundingClientRect();

      expect(first.right).toBeCloseTo(list.getBoundingClientRect().right, 0);
      expect(tab('Bravo').getBoundingClientRect().right).toBeLessThanOrEqual(first.left + 0.5);

      tab('Alpha').focus();
      key(tab('Alpha'), 'ArrowLeft');
      await render();
      expect(selected()).toEqual(['Bravo']);
      key(tab('Bravo'), 'ArrowRight');
      await render();
      expect(selected()).toEqual(['Alpha']);
      // Home and End keep their meaning: the first and the last tab of the list.
      key(tab('Alpha'), 'End');
      await render();
      expect(selected()).toEqual(['Juliett']);
    });

    it('OT-100: the edges swap sides, and sliding, the wheel and bringing a tab into view follow the reading direction', async () => {
      const harness = await slide((host) => host.dir.set('rtl'));
      const { strip, list, tab, edge, state, render } = harness;
      const box = strip.getBoundingClientRect();

      // The start is on the right. Only the end edge, on the left, has more tabs.
      expect(state()).toBe('ready sliding overflow-end');
      expect(isShown(edge('end'))).toBeTrue();
      expect(isShown(edge('start'))).toBeFalse();
      expect(edge('end')!.getBoundingClientRect().left - box.left).toBeLessThan(10);
      expect(box.right - edge('start')!.getBoundingClientRect().right).toBeLessThan(10);

      // The position of the strip counts from the start edge and is negative here.
      edge('end')!.click();
      await render();
      expect(list.scrollLeft).toBeLessThan(-100);
      expect(state()).toBe('ready sliding overflow-start overflow-end');
      const position = list.scrollLeft;
      expect(wheel(list, { deltaY: 60 }).defaultPrevented).toBeTrue();
      expect(list.scrollLeft).toBe(position - 60);

      tab('Alpha').focus({ preventScroll: true });
      key(tab('Alpha'), 'End');
      await render();
      expect(inView(harness, tab('Juliett'))).toBeTrue();
      expect(state()).toBe('ready sliding overflow-start');
      expect(wheel(list, { deltaY: 60 }).defaultPrevented).toBeFalse();
      expect(wheel(list, { deltaY: -60 }).defaultPrevented).toBeTrue();
    });

    it('OT-100: a count and a badge keep the order of their characters in a right-to-left context', async () => {
      const { tab, more } = await menuStrip(3, (host) => {
        host.dir.set('rtl');
        host.tabs.set(many(6).map((entry, index) => (index === 1 ? { ...entry, badge: '99+' } : entry)));
      });
      const count = more().querySelector<HTMLElement>('.mki-overflow-tab-more-count')!;
      const badge = tab('Bravo').querySelector<HTMLElement>('.mki-overflow-tab-badge')!;

      expect(getComputedStyle(more()).direction).toBe('rtl');
      // Digits and signs have no direction of their own: "+3" must not be drawn as "3+".
      expect(count.textContent).toBe('+3');
      expect(getComputedStyle(count.firstElementChild!).direction).toBe('ltr');
      expect(badge.textContent).toBe('99+');
      expect(getComputedStyle(badge.firstElementChild!).direction).toBe('ltr');
      // The parts themselves follow the context: the badge comes after the label, with its space between them.
      expect(getComputedStyle(badge).direction).toBe('rtl');
      const space = labelOf(tab('Bravo')).getBoundingClientRect().left - badge.getBoundingClientRect().right;
      expect(space).toBeGreaterThan(2);
    });

    it('OT-21, OT-100: a text direction that changes later is followed', async () => {
      const harness = await slide((host) => host.selected.set('j'));
      const { host, list, tab, edge, selected, state, render } = harness;
      expect(state()).toBe('ready sliding overflow-start');
      const arrow = (): string | null => edge('start')!.querySelector('path')!.getAttribute('d');
      const pointing = arrow();

      host.dir.set('rtl');
      await render();

      // The tabs run the other way, and the selected tab is in view again, at the other end.
      expect(tab('Alpha').getBoundingClientRect().left).toBeGreaterThan(tab('Juliett').getBoundingClientRect().left);
      expect(inView(harness, tab('Juliett'))).toBeTrue();
      expect(list.scrollLeft).toBeLessThan(-100);
      expect(state()).toBe('ready sliding overflow-start');
      expect(arrow()).not.toBe(pointing);
      tab('Juliett').focus({ preventScroll: true });
      key(tab('Juliett'), 'ArrowRight');
      await render();
      expect(selected()).toEqual(['India']);
    });
  });

  describe('without the stylesheet', () => {
    let restore: () => void;

    beforeEach(() => (restore = withoutStylesheet()));
    afterEach(() => restore());

    it('OT-11, OT-25: selection and the keyboard work', async () => {
      const { host, tab, selected, render } = await setup((strip) => strip.tabs.set(many(4)));
      expect(getComputedStyle(tab('Alpha')).display).not.toBe('flex');

      tab('Charlie').click();
      await render();
      expect(selected()).toEqual(['Charlie']);
      tab('Charlie').focus();
      key(tab('Charlie'), 'ArrowRight');
      await render();
      expect(selected()).toEqual(['Delta']);
      expect(document.activeElement).toBe(tab('Delta'));
      key(tab('Delta'), 'Home');
      await render();
      expect(selected()).toEqual(['Alpha']);
      expect(host.changes).toEqual(['a', 'c', 'd', 'a']);
    });

    it('OT-26, OT-41, OT-44: the tabs stay on one row that slides, and the selected tab is brought into view', async () => {
      const harness = await slide((host) => host.selected.set('a'));
      const { host, list, tabs, tab, state, render } = harness;
      const tops = new Set(tabs().map((element) => Math.round(element.getBoundingClientRect().top)));

      expect(tops.size).toBe(1);
      expect(list.scrollWidth).toBeGreaterThan(list.clientWidth + 100);
      expect(state()).toBe('ready sliding overflow-end');
      expect(wheel(list, { deltaY: 60 }).defaultPrevented).toBeTrue();
      expect(list.scrollLeft).toBe(60);

      host.selected.set('j');
      await render();
      expect(inView(harness, tab('Juliett'))).toBeTrue();
      expect(state()).toBe('ready sliding overflow-start');
    });

    it('OT-27: a compact plan hides nothing without the stylesheet: the labels stay readable and the strip slides', async () => {
      const { forms, tab, list } = await setup((host) => {
        host.tabs.set(many(6));
        host.width.set(120);
      });

      expect(forms()).toContain('compact');
      expect(width(labelOf(tab('Bravo')))).toBeGreaterThan(10);
      expect(list.scrollWidth).toBeGreaterThan(list.clientWidth);
    });

    it('OT-60, OT-65, OT-66: the menu works', async () => {
      const harness = await setup((host) => {
        host.tabs.set(many(6));
        host.overflow.set(menuOverflow());
        host.width.set(260);
      });
      const { more, tab, forms, selected, render } = harness;
      const inMenu = forms().split(' ').filter((form) => form === 'menu').length;

      expect(inMenu).toBeGreaterThan(0);
      expect(isShown(more())).toBeTrue();
      expect(isShown(tab('Foxtrot'))).toBeFalse();
      more().click();
      await render();
      expect(menuItems().length).toBe(inMenu);

      key(menuItems()[0], 'Escape');
      await render();
      expect(menu()).toBeNull();
      expect(document.activeElement).toBe(more());

      more().click();
      await render();
      menuItems()[menuItems().length - 1].click();
      await render();
      expect(selected()).toEqual(['Foxtrot']);
      expect(isShown(tab('Foxtrot'))).toBeTrue();
      expect(document.activeElement).toBe(tab('Foxtrot'));
    });
  });

  describe('change detection', () => {
    it('OT-41, OT-50: sliding, the wheel and a new width inside one plan start no change detection of the application', async () => {
      TestBed.configureTestingModule({ providers: [{ provide: MediaMatcher, useValue: new FakeMedia() }] });
      const fixture = TestBed.createComponent(Host);
      const host = fixture.componentInstance;
      host.tabs.set(many(10));
      host.overflow.set(slideOverflow());
      host.width.set(300);
      // Change detection runs by itself, as in an application, so a pass that should not happen shows up.
      fixture.autoDetectChanges();
      await fixture.whenStable();
      await frame();
      await frame();
      await fixture.whenStable();
      const root = fixture.nativeElement as HTMLElement;
      const strip = root.querySelector<HTMLElement>('mki-overflow-tab')!;
      const list = strip.querySelector<HTMLElement>('.mki-overflow-tab-list')!;
      let turns = 0;
      TestBed.inject(NgZone).onUnstable.subscribe(() => turns++);
      const checks = host.checks;
      expect(strip.hasAttribute('data-overflow-start')).toBeFalse();

      list.scrollLeft = 120;
      await frame();
      await frame();
      expect(strip.hasAttribute('data-overflow-start')).toBeTrue();
      wheel(list, { deltaY: 40 });
      await frame();
      expect(list.scrollLeft).toBe(160);
      // Set on the element itself: a binding would need a pass of its own.
      root.querySelector<HTMLElement>('.frame')!.style.width = '340px';
      await frame();
      await frame();
      expect(list.clientWidth).toBe(340);
      expect(strip.hasAttribute('data-overflow-end')).toBeTrue();

      expect(turns).toBe(0);
      expect(host.checks).toBe(checks);

      // A press is handled inside the zone, like every listener of a template.
      (list.children[2] as HTMLElement).click();
      await fixture.whenStable();
      expect(turns).toBeGreaterThan(0);
      expect(host.checks).toBeGreaterThan(checks);
      expect(host.changes).toEqual(['a', 'c']);
    });
  });

  describe('zoneless', () => {
    it('OT-11, OT-21: without zone.js a press, a new width and new tabs show by themselves', async () => {
      TestBed.configureTestingModule({
        providers: [provideExperimentalZonelessChangeDetection(), { provide: MediaMatcher, useValue: new FakeMedia() }],
      });
      const fixture = TestBed.createComponent(Host);
      const host = fixture.componentInstance;
      const shown = async (): Promise<void> => {
        await fixture.whenStable();
        await frame();
        await frame();
        await fixture.whenStable();
      };
      await shown();
      const root = fixture.nativeElement as HTMLElement;
      const list = root.querySelector<HTMLElement>('.mki-overflow-tab-list')!;
      const tabs = (): HTMLElement[] => Array.from(list.children) as HTMLElement[];
      const forms = (): string => tabs().map(formOf).join(' ');
      const selected = (): (string | null)[] =>
        tabs()
          .filter((tab) => tab.getAttribute('aria-selected') === 'true')
          .map((tab) => labelOf(tab).textContent);
      const all = tabs().reduce((sum, tab) => sum + width(tab), 0) + 2;

      expect(root.querySelector('mki-overflow-tab')!.hasAttribute('data-ready')).toBeTrue();
      expect(selected()).toEqual(['Alpha']);
      expect(host.changes).toEqual(['a']);

      tabs()[1].click();
      await shown();
      expect(selected()).toEqual(['Bravo']);
      expect(host.changes).toEqual(['a', 'b']);

      host.width.set(all - 10);
      await shown();
      expect(forms()).toBe('compact full');

      host.tabs.set(many(3));
      await shown();
      expect(tabs().length).toBe(3);
      expect(selected()).toEqual(['Bravo']);
      expect(forms()).toBe('compact full compact');

      host.selected.set('c');
      await shown();
      expect(selected()).toEqual(['Charlie']);
      expect(forms()).toBe('compact compact full');
    });

    it('OT-65: without zone.js the menu opens, and a choice selects, closes and moves the focus', async () => {
      TestBed.configureTestingModule({
        providers: [provideExperimentalZonelessChangeDetection(), { provide: MediaMatcher, useValue: new FakeMedia() }],
      });
      const fixture = TestBed.createComponent(Host);
      const host = fixture.componentInstance;
      host.tabs.set(many(6));
      host.overflow.set(menuOverflow());
      host.width.set(260);
      const shown = async (): Promise<void> => {
        await fixture.whenStable();
        await frame();
        await frame();
        await fixture.whenStable();
      };
      await shown();
      const root = fixture.nativeElement as HTMLElement;
      const more = root.querySelector<HTMLElement>('.mki-overflow-tab-more')!;
      const last = root.querySelector<HTMLElement>('.mki-overflow-tab-list')!.lastElementChild as HTMLElement;
      expect(formOf(last)).toBe('menu');

      more.click();
      await shown();
      expect(more.getAttribute('aria-expanded')).toBe('true');
      menuItems()[menuItems().length - 1].click();
      await shown();

      expect(menu()).toBeNull();
      expect(more.getAttribute('aria-expanded')).toBe('false');
      expect(last.getAttribute('aria-selected')).toBe('true');
      expect(formOf(last)).toBe('full');
      expect(document.activeElement).toBe(last);
      expect(host.changes).toEqual(['a', 'f']);
    });
  });
});
