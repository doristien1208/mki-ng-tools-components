import { MediaMatcher } from '@angular/cdk/layout';
import {
  ChangeDetectionStrategy,
  Component,
  Directive,
  EnvironmentProviders,
  LOCALE_ID,
  NgZone,
  OnDestroy,
  PLATFORM_ID,
  Provider,
  ViewEncapsulation,
  input,
  provideExperimentalZonelessChangeDetection,
  signal,
  viewChild,
} from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideMkiFacetFilterConfig } from './config';
import { MkiFacetFilterLabels } from './core/labels';
import {
  MkiFacetFilterFacet,
  MkiFacetFilterLimit,
  MkiFacetFilterSelection,
  MkiFacetFilterUnavailable,
  MkiFacetFilterValues,
} from './core/types';
import { MkiFacetFilter } from './facet-filter';
import { MkiFacetFilterOptionTemplate } from './templates';

// ------------------------------------------------------------------ fixtures

interface Book {
  readonly name: string;
  readonly genre?: MkiFacetFilterValues;
  readonly language?: MkiFacetFilterValues;
  readonly series?: MkiFacetFilterValues;
  readonly number?: number;
}

/** The books of the acceptance scenarios. */
const BOOKS: readonly Book[] = [
  { name: 'A', genre: 'Crime', language: 'English' },
  { name: 'B', genre: 'Crime', language: 'German' },
  { name: 'C', genre: 'Poetry', language: 'German' },
  { name: 'D', genre: 'Travel', language: 'French' },
  { name: 'E', genre: 'Travel', language: 'English' },
];

/** Two books belong to a series, and none of them is in French. */
const SERIES: readonly Book[] = [
  { name: 'A', genre: 'Crime', series: 'First', language: 'English' },
  { name: 'B', genre: 'Crime', series: 'Second', language: 'German' },
  { name: 'C', genre: 'Poetry', language: 'French' },
];

const GENRE: MkiFacetFilterFacet<Book> = { id: 'genre', label: 'Genre', value: (book) => book.genre };
const LANGUAGE: MkiFacetFilterFacet<Book> = { id: 'language', label: 'Language', value: (book) => book.language };
const IN_SERIES: MkiFacetFilterFacet<Book> = { id: 'series', label: 'Series', value: (book) => book.series };
const NUMBER: MkiFacetFilterFacet<Book> = { id: 'number', label: 'Number', value: (book) => book.number };

/** Books with the numbers 1, 2, 3, … Every fourth one is in French, the others are in English. */
const numbered = (count: number): Book[] =>
  Array.from({ length: count }, (_, index) => ({
    name: `${index + 1}`,
    number: index + 1,
    language: index % 4 ? 'English' : 'French',
  }));

/** Stands in for the media queries of the device. */
class FakeMedia {
  readonly #matching = new Set<string>();
  readonly listeners = new Map<string, Set<() => void>>();

  matchMedia(query: string): MediaQueryList {
    const matching = this.#matching;
    const listeners = this.listeners.get(query) ?? new Set();
    this.listeners.set(query, listeners);
    return {
      media: query,
      get matches(): boolean {
        return matching.has(query);
      },
      addEventListener: (_: string, listener: () => void) => listeners.add(listener),
      removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
    } as unknown as MediaQueryList;
  }

  set(query: string, matches: boolean): void {
    this.#matching[matches ? 'add' : 'delete'](query);
    this.listeners.get(query)?.forEach((listener) => listener());
  }
}

@Component({
  imports: [MkiFacetFilter, MkiFacetFilterOptionTemplate],
  // At the top of the window, whatever the test runner shows above.
  styles: `:host { position: fixed; top: 0; left: 0; }`,
  template: `
    <button class="before">before</button>
    <form
      class="frame"
      [attr.dir]="dir()"
      [style.width.px]="width()"
      [style.transform]="transform()"
      [style.transform-origin]="'0 0'"
      [style.--mki-facet-filter-duration]="duration()"
      (submit)="submits = submits + 1; $event.preventDefault()"
    >
      <mki-facet-filter
        #filter="mkiFacetFilter"
        [style.max-height.px]="height()"
        [items]="items()"
        [facets]="facets()"
        [selection]="selection()"
        [unavailable]="unavailable()"
        [limit]="limit()"
        [counts]="counts()"
        [clearControl]="clearControl()"
        [collapsible]="collapsible()"
        [open]="open()"
        [label]="label()"
        (selectionChange)="onSelection($event)"
        (openChange)="onOpen($event)"
      >
        @if (optionTemplate()) {
          <ng-template
            mkiFacetFilterOption
            let-value
            let-label="label"
            let-count="count"
            let-chosen="chosen"
            let-available="available"
            let-facet="facet"
          >
            <i class="dot">o</i>
            <span class="own">{{ facet.id }} {{ value }} {{ label }} {{ count }} {{ chosen }} {{ available }}</span>
          </ng-template>
        }
      </mki-facet-filter>
      <button class="send">send</button>
    </form>
    <button class="after">after</button>
    <span class="matches">{{ names(filter.matches()) }}</span>
    <span class="checks">{{ check() }}</span>
  `,
})
class Host {
  readonly items = signal<readonly (Book | null | undefined)[] | null | undefined>(BOOKS);
  readonly facets = signal<readonly (MkiFacetFilterFacet<Book> | null | undefined)[] | null | undefined>([GENRE, LANGUAGE]);
  readonly selection = signal<Readonly<Record<string, MkiFacetFilterValues>> | null | undefined>(undefined);
  readonly unavailable = signal<MkiFacetFilterUnavailable | undefined>(undefined);
  readonly limit = signal<MkiFacetFilterLimit | undefined>(undefined);
  readonly counts = signal<boolean | undefined>(undefined);
  readonly clearControl = signal<boolean | undefined>(undefined);
  readonly collapsible = signal<boolean | string | undefined>(undefined);
  readonly open = signal<boolean | undefined>(undefined);
  readonly label = signal<string | undefined>(undefined);
  readonly optionTemplate = signal(false);
  readonly dir = signal<'ltr' | 'rtl' | null>(null);
  readonly width = signal(240);
  readonly height = signal<number | null>(null);
  readonly transform = signal<string | null>(null);
  /** Without an animation a test can check the layout at once. */
  readonly duration = signal('0s');
  readonly filter = viewChild.required<MkiFacetFilter<Book>>('filter');

  /** What the component reported. */
  readonly changes: MkiFacetFilterSelection[] = [];
  readonly opens: boolean[] = [];
  /** What the matching items were when a change arrived. */
  readonly matchesThen: string[] = [];
  /** Whether a controlled test gives the component what the user asked for. */
  passBack = true;
  /** Whether the application closes the panel with every choice. */
  closesOnChoice = false;
  submits = 0;
  /** How often change detection ran over this component. */
  checks = 0;

  onSelection(selection: MkiFacetFilterSelection): void {
    this.changes.push(selection);
    this.matchesThen.push(this.names(this.filter().matches()));
    if (this.passBack && this.selection() !== undefined) {
      this.selection.set(selection);
    }
    if (this.closesOnChoice) {
      this.open.set(false);
    }
  }

  onOpen(open: boolean): void {
    this.opens.push(open);
    if (this.passBack && this.open() !== undefined) {
      this.open.set(open);
    }
  }

  names(books: readonly Book[]): string {
    return books.map((book) => book.name).join('');
  }

  check(): string {
    this.checks++;
    return '';
  }
}

/** The shortest way to use the component, and the shortest way to keep its choices. */
@Component({
  imports: [MkiFacetFilter],
  template: `
    <mki-facet-filter #filter="mkiFacetFilter" [items]="books" [facets]="facets" />
    <p>@for (book of filter.matches(); track book.name) {{{ book.name }}}</p>
    <mki-facet-filter collapsible [items]="books" [facets]="facets" [(selection)]="selection" [(open)]="open" />
  `,
})
class ShortHost {
  readonly books = BOOKS;
  readonly facets = [GENRE, LANGUAGE];
  readonly selection = signal<MkiFacetFilterSelection>({});
  readonly open = signal(false);
}

const frame = (): Promise<void> => new Promise((resolve) => requestAnimationFrame(() => resolve()));

async function waitFor(condition: () => boolean, timeout = 3000): Promise<void> {
  const until = performance.now() + timeout;
  while (!condition() && performance.now() < until) {
    await frame();
  }
  expect(condition()).withContext('waited for a condition').toBeTrue();
}

const wait = (duration: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, duration));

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

/** Sends a pointer event the way a browser does: to what lies under the pointer. */
function pointer(type: string, at: At, pointerType = 'mouse'): void {
  const target = document.elementFromPoint(at.x, at.y) ?? document.body;
  target.dispatchEvent(
    new PointerEvent(type, {
      bubbles: true,
      cancelable: true,
      composed: true,
      pointerId: 1,
      pointerType,
      isPrimary: true,
      clientX: at.x,
      clientY: at.y,
    }),
  );
}

/** Presses what lies at a place in the window. */
function pressAt(at: At, pointerType = 'mouse'): void {
  pointer('pointerdown', at, pointerType);
  pointer('pointerup', at, pointerType);
  const target = document.elementFromPoint(at.x, at.y)!;
  target.dispatchEvent(
    new MouseEvent('click', { bubbles: true, cancelable: true, composed: true, detail: 1, clientX: at.x, clientY: at.y }),
  );
}

const key = (name: string): void => {
  (document.activeElement ?? document.body).dispatchEvent(
    new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true, composed: true }),
  );
};

// ------------------------------------------------------------------ the component under test

const all = (root: Element, selector: string): HTMLElement[] => Array.from(root.querySelectorAll<HTMLElement>(selector));
const textOf = (element: Element | null): string => element?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
const labelOf = (option: Element): string => textOf(option.querySelector('.mki-facet-filter-label'));
const checkboxIn = (option: Element): HTMLInputElement => option.querySelector('input')!;

/** The option at a place in the window. */
const under = (at: At): string => {
  const option = document.elementFromPoint(at.x, at.y)?.closest('.mki-facet-filter-option');
  return option ? labelOf(option) : '';
};

/** What a facet shows, as a text like `Genre: Crime 2, +Poetry 1, -Travel 0 (Show 3 more)`: `+` is chosen, `-` disabled. */
function describeFacet(facet: Element): string {
  const options = all(facet, '.mki-facet-filter-option').map((option) => {
    const checkbox = checkboxIn(option);
    const count = textOf(option.querySelector('.mki-facet-filter-count'));
    expect(option.hasAttribute('data-chosen')).withContext(`data-chosen of ${labelOf(option)}`).toBe(checkbox.checked);
    if (count) {
      expect(option.hasAttribute('data-unavailable')).withContext(`data-unavailable of ${labelOf(option)}`).toBe(count === '0');
    }
    return `${checkbox.checked ? '+' : ''}${checkbox.disabled ? '-' : ''}${labelOf(option)}${count && ` ${count}`}`;
  });
  const more = textOf(facet.querySelector('.mki-facet-filter-more'));
  return `${textOf(facet.querySelector('.mki-facet-filter-heading'))}: ${options.join(', ')}${more && ` (${more})`}`;
}

function harnessOf(fixture: ComponentFixture<Host>, media: FakeMedia) {
  const root = fixture.nativeElement as HTMLElement;
  const element = root.querySelector<HTMLElement>('mki-facet-filter')!;
  const find = (selector: string): HTMLElement | null => element.querySelector<HTMLElement>(selector);
  const facet = (label: string): HTMLElement =>
    all(element, '.mki-facet-filter-facet').find((one) => textOf(one.querySelector('.mki-facet-filter-heading')) === label)!;
  const option = (label: string): HTMLElement =>
    all(element, '.mki-facet-filter-option').find((one) => labelOf(one) === label)!;
  /** Lets Angular and the browser finish what they have to do. */
  const render = async (): Promise<void> => {
    await fixture.whenStable();
    await frame();
    await fixture.whenStable();
  };
  return {
    fixture,
    host: fixture.componentInstance,
    component: fixture.componentInstance.filter(),
    media,
    root,
    element,
    facet,
    option,
    render,
    list: find('.mki-facet-filter-facets')!,
    panel: find('.mki-facet-filter-panel')!,
    checkbox: (label: string) => checkboxIn(option(label)),
    more: (label: string) => facet(label).querySelector<HTMLElement>('.mki-facet-filter-more'),
    /** The clear control, while it can be seen. */
    clear: () => {
      const control = find('.mki-facet-filter-clear');
      return control && getComputedStyle(control).visibility === 'visible' ? control : null;
    },
    toggle: () => find('.mki-facet-filter-toggle'),
    live: () => textOf(find('.mki-facet-filter-live')),
    /** What the component shows, as a text. */
    shown: () => all(element, '.mki-facet-filter-facet').map(describeFacet).join(' | '),
    /** The names of the matching books, as the template of the application shows them. */
    matches: () => textOf(root.querySelector('.matches')),
    /** The height a facet has, and whether the component sets it. */
    heightOf: (label: string) => facet(label).getBoundingClientRect().height,
    isHeld: (label: string) => facet(label).style.height !== '',
    /** Presses options without a pointer resting on them. */
    press: async (...labels: string[]) => {
      for (const label of labels) {
        checkboxIn(option(label)).click();
        await render();
      }
    },
    /** Moves the mouse to an option and presses it. */
    mouse: async (label: string): Promise<At> => {
      const at = centerOf(option(label));
      pointer('pointermove', at);
      pressAt(at);
      await render();
      return at;
    },
    tap: async (label: string): Promise<At> => {
      const at = centerOf(option(label));
      pressAt(at, 'touch');
      await render();
      return at;
    },
    leave: async (pointerType = 'mouse') => {
      element.dispatchEvent(new PointerEvent('pointerleave', { pointerType }));
      await render();
    },
  };
}

async function setup(
  configure: (host: Host, media: FakeMedia) => void = () => undefined,
  providers: (Provider | EnvironmentProviders)[] = [],
) {
  const media = new FakeMedia();
  TestBed.configureTestingModule({ providers: [{ provide: MediaMatcher, useValue: media }, ...providers] });
  const fixture = TestBed.createComponent(Host);
  configure(fixture.componentInstance, media);
  fixture.autoDetectChanges();
  const harness = harnessOf(fixture, media);
  await harness.render();
  return harness;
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

/** Turns the stylesheet of the component off. Returns the function that turns it on again. */
function withoutStylesheet(): () => void {
  const sheets = Array.from(document.styleSheets).filter((sheet) => {
    try {
      return Array.from(sheet.cssRules).some((rule) => rule.cssText.includes('.mki-facet-filter-option'));
    } catch {
      return false;
    }
  });
  expect(sheets.length).withContext('the stylesheet of the component is loaded').toBeGreaterThan(0);
  sheets.forEach((sheet) => (sheet.disabled = true));
  return () => sheets.forEach((sheet) => (sheet.disabled = false));
}

const EVERYTHING = 'Genre: Crime 2, Poetry 1, Travel 2 | Language: English 2, French 1, German 2';

// ------------------------------------------------------------------ tests

describe('MkiFacetFilter', () => {
  describe('items and facets', () => {
    it('FF-01, FF-60: needs the items and the facets only (scenario 1)', async () => {
      const fixture = TestBed.createComponent(ShortHost);
      fixture.autoDetectChanges();
      await fixture.whenStable();
      const [first] = all(fixture.nativeElement, 'mki-facet-filter');

      expect(all(first, '.mki-facet-filter-facet').map(describeFacet).join(' | ')).toBe(EVERYTHING);
      expect(textOf(fixture.nativeElement.querySelector('p'))).toBe('ABCDE');
      expect(getComputedStyle(first.querySelector('.mki-facet-filter-clear')!).visibility).toBe('hidden');

      all(first, 'input')[1].click();
      await fixture.whenStable();
      expect(textOf(fixture.nativeElement.querySelector('p'))).toBe('C');
    });

    it('FF-22, FF-72: choices and the panel bind both ways', async () => {
      const fixture = TestBed.createComponent(ShortHost);
      fixture.autoDetectChanges();
      await fixture.whenStable();
      const { selection, open } = fixture.componentInstance;
      const [, second] = all(fixture.nativeElement, 'mki-facet-filter');

      second.querySelector<HTMLElement>('.mki-facet-filter-toggle')!.click();
      all(second, 'input')[1].click();
      await fixture.whenStable();
      expect(open()).toBeTrue();
      expect(selection()).toEqual({ genre: ['Poetry'] });

      selection.set({ language: ['French'] });
      open.set(false);
      await fixture.whenStable();
      expect(all(second, '.mki-facet-filter-facet').map(describeFacet).join(' | ')).toBe(
        'Genre: Travel 1 | Language: English 2, +French 1, German 2',
      );
      expect(second.querySelector<HTMLElement>('.mki-facet-filter-panel')!.hidden).toBeTrue();
    });

    it('FF-01: any number of facets, one is enough', async () => {
      const { host, shown, press, matches, render } = await setup((host) => host.facets.set([GENRE]));
      expect(shown()).toBe('Genre: Crime 2, Poetry 1, Travel 2');
      await press('Crime', 'Poetry');
      expect(matches()).toBe('ABC');

      host.items.set(SERIES);
      host.facets.set([LANGUAGE, IN_SERIES, GENRE]);
      await render();
      expect(shown()).toBe('Language: English 1, French 1, German 1 | Series: First 1, Second 1 | Genre: +Crime 2, +Poetry 1');
    });

    it('FF-02: books with two authors, and one without a language (scenarios 21 and 22)', async () => {
      const { shown, press, matches } = await setup((host) =>
        host.items.set([
          { name: 'A', genre: ['Crime', 'Travel'], language: 'English' },
          { name: 'B', genre: 'Crime', language: null },
          { name: 'C', genre: 'Travel', language: '' },
        ]),
      );
      expect(shown()).toBe('Genre: Crime 2, Travel 2 | Language: English 1');
      await press('Crime', 'Travel');
      expect(matches()).toBe('ABC');
      await press('English');
      expect(matches()).toBe('A');
    });

    it('FF-03: a provided text finds a number (scenario 15)', async () => {
      const { shown, matches } = await setup((host) => {
        host.items.set(numbered(3));
        host.facets.set([NUMBER]);
        host.selection.set({ number: ['2'] });
      });
      expect(shown()).toBe('Number: 1 1, +2 1, 3 1');
      expect(matches()).toBe('2');
    });

    it('FF-04: empty entries are ignored, and a repeated facet too, with a warning for the developer', async () => {
      const warn = spyOn(console, 'warn');
      const { host, shown, render } = await setup((host) => {
        host.items.set([null, ...BOOKS, undefined]);
        host.facets.set([null, GENRE, { ...LANGUAGE, id: 'genre' }, undefined, LANGUAGE]);
      });

      expect(shown()).toBe(EVERYTHING);
      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn.calls.first().args[0]).toContain('genre');
      host.limit.set(5);
      await render();
      expect(warn).toHaveBeenCalledTimes(1);
      host.facets.set(null);
      await render();
      expect(shown()).toBe('');
    });

    it('FF-05: other items and other facets change everything but the choices (scenario 20)', async () => {
      const { host, shown, matches, press, render } = await setup();
      await press('Poetry', 'German');

      host.items.set(BOOKS.filter((book) => book.name !== 'C'));
      await render();
      expect(shown()).toBe('Genre: Crime 1, +Poetry 0 | Language: +German 0');
      expect(matches()).toBe('');
      host.items.set([...BOOKS, { name: 'F', genre: 'Poetry', language: 'German' }]);
      await render();
      expect(shown()).toBe('Genre: Crime 1, +Poetry 2 | Language: +German 2');
      expect(matches()).toBe('CF');

      host.facets.set([LANGUAGE]);
      await render();
      expect(shown()).toBe('Language: English 2, French 1, +German 3');
      expect(matches()).toBe('BCF');
      host.facets.set([GENRE, LANGUAGE]);
      await render();
      expect(matches()).toBe('CF');
      expect(host.changes.length).toBe(2);
    });

    it('FF-05: the data of the application is not changed', async () => {
      const items = Object.freeze(BOOKS.map((book) => Object.freeze({ ...book })));
      const facets = Object.freeze([Object.freeze({ ...GENRE }), Object.freeze({ ...LANGUAGE })]);
      const selection = Object.freeze({ genre: Object.freeze(['Crime']) });
      const { host, press, clear, matches } = await setup((host) => {
        host.items.set(items);
        host.facets.set(facets);
        host.selection.set(selection);
      });
      await press('German');
      expect(matches()).toBe('B');
      clear()!.click();
      expect(host.changes.at(-1)).toEqual({});
      expect(selection).toEqual({ genre: ['Crime'] });
    });

    it('FF-06: a choice does not read the values of the items again (scenario 28)', async () => {
      let reads = 0;
      const counted = (facet: MkiFacetFilterFacet<Book>): MkiFacetFilterFacet<Book> => ({
        ...facet,
        value: (book) => (reads++, facet.value(book)),
      });
      const items = Array.from({ length: 5000 }, (_, index) => ({ ...BOOKS[index % 5], number: index % 7 }));
      const { host, press, render, component } = await setup((host) => {
        host.items.set(items);
        host.facets.set([GENRE, LANGUAGE, NUMBER].map(counted));
      });
      expect(reads).toBe(15000);

      await press('Crime', 'German');
      host.limit.set(3);
      host.counts.set(false);
      await render();
      expect(component.matches().length).toBe(1000);
      expect(reads).toBe(15000);
      // New lists with the same entries are the same lists.
      host.items.set([...items]);
      host.facets.update((facets) => [...facets!]);
      await render();
      expect(reads).toBe(15000);
      host.items.set(items.slice(1));
      await render();
      expect(reads).toBe(15000 + 14997);
    });

    it('FF-07: without items nothing is shown and nothing matches, and the choices wait (scenario 19)', async () => {
      const { host, element, shown, matches, component, clear, render } = await setup((host) => {
        host.items.set(null);
        host.selection.set({ language: ['German'] });
      });
      expect(shown()).toBe('');
      expect(matches()).toBe('');
      expect(element.hasAttribute('data-loading')).toBeTrue();
      expect(component.choiceCount()).toBe(1);
      expect(clear()).not.toBeNull();

      host.items.set(BOOKS);
      await render();
      expect(element.hasAttribute('data-loading')).toBeFalse();
      expect(shown()).toBe('Genre: Crime 1, Poetry 1 | Language: English 2, French 1, +German 2');
      expect(matches()).toBe('BC');

      host.items.set(undefined);
      await render();
      expect(shown()).toBe('');
      expect(element.hasAttribute('data-loading')).toBeTrue();
      host.items.set([]);
      await render();
      expect(element.hasAttribute('data-loading')).toBeFalse();
      expect(shown()).toBe('Language: +German 0');
    });
  });

  describe('options', () => {
    it('FF-11: a facet with a list of options (scenario 23)', async () => {
      const { shown } = await setup((host) =>
        host.facets.set([
          GENRE,
          {
            ...LANGUAGE,
            unavailable: 'disable',
            options: [{ value: 'German', label: 'Deutsch' }, { value: 'English' }, { value: 'Danish', label: 'Dansk' }],
          },
        ]),
      );
      expect(shown()).toBe('Genre: Crime 2, Poetry 1, Travel 2 | Language: Deutsch 2, English 2, -Dansk 0, French 1');
    });

    it('FF-10, FF-12: the labels are in the order of the language, and numbers by size (scenario 24)', async () => {
      const { shown } = await setup((host) => {
        host.items.set(['apple', 'Zebra', 'banana', '10', '9'].map((genre) => ({ name: genre, genre })));
        host.facets.set([GENRE]);
      });
      expect(shown()).toBe('Genre: 9 1, 10 1, apple 1, banana 1, Zebra 1');
    });

    for (const [locale, order] of [
      ['de', 'a\u0308 b z'],
      ['sv', 'b z a\u0308'],
    ]) {
      it(`FF-12: the order follows the language of the application (${locale})`, async () => {
        const { shown } = await setup(
          (host) => {
            host.items.set(['z', 'a\u0308', 'b'].map((genre) => ({ name: genre, genre })));
            host.facets.set([GENRE]);
            host.counts.set(false);
          },
          [{ provide: LOCALE_ID, useValue: locale }],
        );
        expect(shown()).toBe(`Genre: ${order.split(' ').join(', ')}`);
      });
    }

    it('FF-13: choices do not change the order', async () => {
      const { shown, press } = await setup((host) => host.unavailable.set('disable'));
      await press('Travel', 'Poetry', 'German');
      expect(shown()).toBe('Genre: Crime 1, +Poetry 1, +Travel 0 | Language: English 1, French 1, +German 1');
    });

    it('FF-14: a facet without an option to show is left out, with its heading', async () => {
      const { host, shown, press, list, render } = await setup((host) => {
        host.items.set(SERIES);
        host.facets.set([GENRE, IN_SERIES, LANGUAGE]);
      });
      expect(shown()).toBe('Genre: Crime 2, Poetry 1 | Series: First 1, Second 1 | Language: English 1, French 1, German 1');
      await press('French');
      expect(shown()).toBe('Genre: Poetry 1 | Language: English 1, +French 1, German 1');
      expect(list.childElementCount).toBe(2);
      host.unavailable.set('disable');
      await render();
      expect(shown()).toContain('Series: -First 0, -Second 0');
    });
  });

  describe('choices', () => {
    it('FF-20, FF-21: pressing an option chooses it, and pressing it again removes the choice', async () => {
      const { shown, matches, press, option } = await setup();
      await press('Crime');
      expect(shown()).toBe('Genre: +Crime 2, Poetry 1, Travel 2 | Language: English 1, German 1');
      expect(matches()).toBe('AB');
      await press('Travel');
      expect(matches()).toBe('ABDE');
      await press('English');
      expect(matches()).toBe('AE');
      await press('Crime', 'Travel', 'English');
      expect(shown()).toBe(EVERYTHING);
      expect(matches()).toBe('ABCDE');

      // The whole row is the target, not only the box.
      for (const part of ['.mki-facet-filter-label', '.mki-facet-filter-count', '.mki-facet-filter-content']) {
        option('Poetry').querySelector<HTMLElement>(part)!.click();
      }
      await press('Poetry', 'Poetry');
      expect(matches()).toBe('C');
    });

    it('FF-22, FF-24: every change is reported once, with the complete choices as plain data', async () => {
      const { host, press } = await setup();
      await press('Travel', 'Crime', 'English', 'Travel', 'Travel', 'English');

      expect(host.changes).toEqual([
        { genre: ['Travel'] },
        { genre: ['Travel', 'Crime'] },
        { genre: ['Travel', 'Crime'], language: ['English'] },
        { genre: ['Crime'], language: ['English'] },
        { genre: ['Crime', 'Travel'], language: ['English'] },
        { genre: ['Crime', 'Travel'] },
      ]);
      expect(JSON.parse(JSON.stringify(host.changes.at(-1)))).toEqual(host.changes.at(-1));
      expect(Object.isFrozen(host.changes.at(-1))).toBeTrue();
    });

    it('FF-22: the choices stay when the application stops providing them', async () => {
      const { host, shown, press, render } = await setup((host) => host.selection.set({ genre: 'Poetry' }));
      expect(shown()).toBe('Genre: Crime 2, +Poetry 1, Travel 2 | Language: German 1');
      host.selection.set(undefined);
      await render();
      await press('German');
      expect(shown()).toBe('Genre: Crime 1, +Poetry 1 | Language: +German 1');

      // And `null` means that there is no choice.
      host.selection.set(null);
      await render();
      expect(shown()).toBe(EVERYTHING);
      await press('Crime');
      expect(host.selection()).toEqual({ genre: ['Crime'] });
    });

    it('FF-23: a request has no effect when the application answers it by no longer providing choices', async () => {
      const { host, shown, press } = await setup((host) => host.selection.set({ genre: 'Poetry' }));
      host.passBack = false;
      host.filter().selectionChange.subscribe(() => host.selection.set(undefined));
      await press('German');
      expect(host.changes).toEqual([{ genre: ['Poetry'], language: ['German'] }]);
      expect(shown()).toBe('Genre: Crime 2, +Poetry 1, Travel 2 | Language: German 1');
    });

    it('FF-23: a change the application does not pass back has no effect (scenario 18)', async () => {
      const { host, shown, matches, press, live, checkbox, render } = await setup((host) => {
        host.selection.set({ genre: ['Crime'] });
        host.passBack = false;
      });
      const before = shown();
      await press('Poetry', 'Crime', 'German');

      expect(host.changes).toEqual([
        { genre: ['Crime', 'Poetry'] },
        {},
        { genre: ['Crime'], language: ['German'] },
      ]);
      expect(shown()).toBe(before);
      expect(['Crime', 'Poetry', 'German'].map((label) => checkbox(label).checked)).toEqual([true, false, false]);
      expect(matches()).toBe('AB');
      await wait(700);
      expect(live()).toBe('');

      // It can come later, for example after a question to the user.
      host.selection.set(host.changes[0]);
      await render();
      expect(matches()).toBe('ABC');
      expect(checkbox('Poetry').checked).toBeTrue();
    });

    it('FF-25: a provided choice that no item has is shown and can be removed (scenario 16)', async () => {
      const { host, shown, matches, clear } = await setup((host) => host.selection.set({ language: ['Klingon'] }));
      expect(shown()).toBe('Language: English 2, French 1, German 2, +Klingon 0');
      expect(matches()).toBe('');

      clear()!.click();
      await wait(0);
      expect(shown()).toBe(EVERYTHING);
      expect(matches()).toBe('ABCDE');
      expect(host.changes).toEqual([{}]);
    });

    it('FF-26: choices of a facet the component does not have have no effect and are not lost (scenario 17)', async () => {
      const { host, shown, matches, component, press, clear, render } = await setup((host) =>
        host.selection.set({ color: ['red'] }),
      );
      expect(shown()).toBe(EVERYTHING);
      expect(matches()).toBe('ABCDE');
      expect(component.choiceCount()).toBe(0);
      expect(clear()).toBeNull();

      await press('Poetry');
      expect(host.changes.at(-1)).toEqual({ color: ['red'], genre: ['Poetry'] });
      clear()!.click();
      await render();
      expect(host.changes.at(-1)).toEqual({ color: ['red'] });
      expect(host.changes.length).toBe(2);
    });

    it('FF-27, FF-33: choices without a result stay, are marked and can be removed (scenario 5)', async () => {
      const { host, shown, matches, option, press } = await setup();
      await press('Crime', 'Travel', 'French', 'Travel');

      expect(matches()).toBe('');
      expect(shown()).toContain('+Crime 0');
      expect(shown()).toContain('+French 0');
      for (const label of ['Crime', 'French']) {
        expect(option(label).hasAttribute('data-unavailable')).toBeTrue();
        expect(checkboxIn(option(label)).disabled).toBeFalse();
      }
      expect(host.changes.length).toBe(4);
      await press('Crime');
      expect(matches()).toBe('D');
      expect(option('French').hasAttribute('data-unavailable')).toBeFalse();
    });

    it('FF-28: the clear control removes every choice in one change (scenario 25)', async () => {
      const { host, shown, clear, element, press, render } = await setup();
      expect(clear()).toBeNull();
      expect(element.hasAttribute('data-active')).toBeFalse();
      await press('Crime', 'German');
      expect(element.hasAttribute('data-active')).toBeTrue();
      expect(textOf(clear())).toBe('Clear all');

      clear()!.focus();
      clear()!.click();
      await render();
      expect(host.changes.length).toBe(3);
      expect(host.changes.at(-1)).toEqual({});
      expect(shown()).toBe(EVERYTHING);
      expect(clear()).toBeNull();
      expect(document.activeElement).toBe(element);
    });

    it('FF-28: the application can do the same, and hide the control', async () => {
      const { host, component, element, shown, press, render } = await setup((host) => host.clearControl.set(false));
      await press('Crime', 'German');
      expect(element.querySelector('.mki-facet-filter-clear')).toBeNull();

      component.clear();
      await render();
      expect(shown()).toBe(EVERYTHING);
      expect(host.changes.length).toBe(3);
      // Nothing to remove, nothing to report.
      component.clear();
      await render();
      expect(host.changes.length).toBe(3);
    });
  });

  describe('narrowing each other', () => {
    it('FF-30, FF-31, FF-32: choices in one facet narrow the other, in either order (scenarios 2 and 3)', async () => {
      const { shown, matches, press } = await setup();
      await press('Poetry');
      expect(shown()).toBe('Genre: Crime 2, +Poetry 1, Travel 2 | Language: German 1');
      await press('German');
      const result = 'Genre: Crime 1, +Poetry 1 | Language: +German 1';
      expect(shown()).toBe(result);
      expect(matches()).toBe('C');

      await press('Poetry', 'German', 'German', 'Poetry');
      expect(shown()).toBe(result);
      expect(matches()).toBe('C');
    });

    it('FF-30: the choices of a facet do not narrow the facet itself (scenario 4)', async () => {
      const { shown, matches, press } = await setup();
      await press('German');
      expect(shown()).toBe('Genre: Crime 1, Poetry 1 | Language: English 2, French 1, +German 2');
      await press('English');
      expect(shown()).toBe('Genre: Crime 2, Poetry 1, Travel 1 | Language: +English 2, French 1, +German 2');
      expect(matches()).toBe('ABCE');
    });

    it('FF-31: options without an item can stay in their place, for one facet, a component or an application (scenario 14)', async () => {
      const { host, shown, press, checkbox, render } = await setup(undefined, [
        provideMkiFacetFilterConfig({ unavailable: 'disable' }),
      ]);
      await press('German');
      const kept = 'Genre: Crime 1, Poetry 1, -Travel 0 | Language: English 2, French 1, +German 2';
      expect(shown()).toBe(kept);
      checkbox('Travel').click();
      expect(host.changes.length).toBe(1);

      host.unavailable.set('hide');
      await render();
      expect(shown()).toBe(kept.replace(', -Travel 0', ''));
      host.facets.set([{ ...GENRE, unavailable: 'disable' }, LANGUAGE]);
      await render();
      expect(shown()).toBe(kept);
    });
  });

  describe('calm layout', () => {
    it('FF-40: a pressed option stays under the mouse while the facet above needs less room (scenario 6)', async () => {
      const { shown, option, facet, heightOf, isHeld, mouse, leave } = await setup();
      const height = heightOf('Genre');
      const at = await mouse('French');

      expect(shown()).toBe('Genre: Travel 1 | Language: English 2, +French 1, German 2');
      expect(under(at)).toBe('French');
      expect(heightOf('Genre')).toBeCloseTo(height, 1);
      const empty = facet('Genre').getBoundingClientRect().bottom - option('Travel').getBoundingClientRect().bottom;
      expect(empty).toBeCloseTo(option('Travel').offsetHeight * 2, 0);

      await leave();
      expect(heightOf('Genre')).toBeCloseTo(height - empty, 0);
      expect(isHeld('Genre')).toBeFalse();
      expect(under(at)).not.toBe('French');
    });

    it('FF-40: a pressed option stays under the mouse while the facet above needs more room (scenario 7)', async () => {
      const { shown, facet, option, heightOf, isHeld, mouse, leave, render } = await setup();
      const full = heightOf('Genre');
      await mouse('French');
      await leave();
      const short = heightOf('Genre');
      const at = await mouse('French');

      expect(shown()).toBe(EVERYTHING);
      expect(under(at)).toBe('French');
      expect(heightOf('Genre')).toBeCloseTo(short, 1);
      expect(getComputedStyle(facet('Genre')).overflowY).toBe('clip');
      // Cut off, so what lies there is the next facet.
      expect(under(centerOf(option('Travel')))).not.toBe('Travel');

      pointer('pointermove', { x: at.x, y: facet('Genre').getBoundingClientRect().top + 5 });
      await render();
      expect(heightOf('Genre')).toBeCloseTo(full, 1);
      expect(isHeld('Genre')).toBeFalse();
      expect(under(centerOf(option('Travel')))).toBe('Travel');
    });

    it('FF-40: moving on below a facet does not change it, and further choices do not either', async () => {
      const { heightOf, option, mouse, shown, render } = await setup();
      const height = heightOf('Genre');
      await mouse('French');
      pointer('pointermove', centerOf(option('German')));
      await render();
      expect(heightOf('Genre')).toBeCloseTo(height, 1);
      const at = await mouse('German');
      expect(shown()).toBe('Genre: Crime 1, Poetry 1, Travel 1 | Language: English 2, +French 1, +German 2');
      expect(under(at)).toBe('German');
      expect(heightOf('Genre')).toBeCloseTo(height, 1);
    });

    it('FF-40: the facet under the pointer and the ones below it take their height at once', async () => {
      const { heightOf, isHeld, mouse, option } = await setup();
      const height = heightOf('Language');
      await mouse('Poetry');
      expect(heightOf('Language')).toBeCloseTo(height - option('German').offsetHeight * 2, 0);
      expect(isHeld('Language')).toBeFalse();
      expect(isHeld('Genre')).toBeFalse();
    });

    it('FF-40, FF-14: the place of a facet above that has nothing left stays empty, and closes afterwards', async () => {
      const { shown, list, option, mouse, leave } = await setup((host) => {
        host.items.set(SERIES);
        host.facets.set([GENRE, IN_SERIES, LANGUAGE]);
      });
      const at = await mouse('French');
      expect(shown()).toBe('Genre: Poetry 1 | Language: English 1, +French 1, German 1');
      expect(under(at)).toBe('French');
      expect(list.childElementCount).toBe(3);
      // Nothing that could be read out or reached.
      expect(list.children[1].outerHTML).not.toMatch(/role|aria|tabindex/);
      expect(list.children[1].childElementCount).toBe(0);

      // Removing the choice brings the facet back into its place.
      const again = await mouse('French');
      expect(again).toEqual(at);
      expect(under(at)).toBe('French');
      expect(shown()).toContain('Series: First 1, Second 1');

      await mouse('French');
      await leave();
      expect(list.childElementCount).toBe(2);
      expect(centerOf(option('French')).y).toBeLessThan(at.y - 60);
    });

    it('FF-40, FF-14: a facet that would come in above the pointer waits until there is room for it', async () => {
      const { shown, mouse, leave } = await setup((host) => {
        host.items.set(SERIES);
        host.facets.set([GENRE, IN_SERIES, LANGUAGE]);
        host.selection.set({ language: ['French'] });
      });
      const at = await mouse('French');
      expect(shown()).toBe('Genre: Crime 2, Poetry 1 | Language: English 1, French 1, German 1');
      expect(under(at)).toBe('French');
      await leave();
      expect(shown()).toBe('Genre: Crime 2, Poetry 1 | Series: First 1, Second 1 | Language: English 1, French 1, German 1');
    });

    it('FF-40: a facet that waits comes in once the pointer has moved up to its place', async () => {
      const { shown, facet, mouse, render } = await setup((host) => {
        host.items.set(SERIES);
        host.facets.set([GENRE, IN_SERIES, LANGUAGE]);
        host.selection.set({ language: ['French'] });
      });
      const { x } = await mouse('French');
      expect(shown()).not.toContain('Series');
      pointer('pointermove', { x, y: facet('Genre').getBoundingClientRect().bottom - 5 });
      await render();
      expect(shown()).toContain('Series');
    });

    it('FF-40: a facet that comes in at the end waits only while the pointer is below all of them', async () => {
      const { host, shown, clear, facet, render } = await setup((host) => {
        host.items.set(SERIES);
        host.facets.set([GENRE, LANGUAGE, IN_SERIES]);
        host.selection.set({ language: ['French'] });
      });
      const at = centerOf(clear()!);
      pointer('pointermove', at);
      // The application changes the choices while the mouse rests on the clear control.
      host.selection.set({ genre: ['Crime', 'Poetry'] });
      await render();
      expect(shown()).toBe('Genre: +Crime 2, +Poetry 1 | Language: English 1, French 1, German 1');
      expect(document.elementFromPoint(at.x, at.y)).toBe(clear());

      pointer('pointermove', centerOf(facet('Language')));
      await render();
      expect(shown()).toContain('Series: First 1, Second 1');
    });

    it('FF-40: a scrolled list does not move under the pointer when the facets below need less room', async () => {
      const { list, shown, mouse, leave, render } = await setup((host) => {
        host.items.set([
          ...numbered(20).map((book) => ({ ...book, genre: 'Crime', series: `Part ${book.number}` })),
          { name: 'X', genre: 'Poetry', series: 'Alone', language: 'German' },
        ]);
        host.facets.set([GENRE, LANGUAGE, IN_SERIES]);
        host.limit.set('unlimited');
        host.height.set(200);
      });
      list.scrollTop = 190;
      await render();
      const at = await mouse('German');
      expect(shown()).toBe('Genre: Poetry 1 | Language: English 15, French 5, +German 1 | Series: Alone 1');
      expect(list.scrollTop).toBe(190);
      expect(under(at)).toBe('German');
      // Exactly as much room as the scroll position needs.
      expect(list.scrollHeight - list.clientHeight).toBe(190);

      await leave();
      expect(list.scrollTop).toBeLessThan(150);
      expect(Array.from(list.children, (one) => (one as HTMLElement).style.height)).toEqual(['', '', '']);
    });

    it('FF-40: the room at the end is given back as well when nothing else was held', async () => {
      const { list, isHeld, mouse, leave } = await setup((host) => {
        host.items.set([...numbered(20), { name: 'X', number: 1, language: 'German' }]);
        host.facets.set([LANGUAGE, NUMBER]);
        host.limit.set('unlimited');
        host.height.set(200);
      });
      list.scrollTop = 80;
      const at = await mouse('German');
      expect(under(at)).toBe('German');
      expect(list.scrollTop).toBe(80);
      expect([isHeld('Language'), isHeld('Number')]).toEqual([false, true]);

      await leave();
      expect(isHeld('Number')).toBeFalse();
      expect(list.scrollTop).toBeLessThan(80);
    });

    it('FF-40, FF-28: inside a limited height the clear control does not push itself under the pointer', async () => {
      const { option, element, list, clear, mouse } = await setup((host) => host.height.set(220));
      const height = list.clientHeight;
      list.scrollTop = option('French').offsetTop + option('French').offsetHeight - height;
      const at = await mouse('French');
      expect(clear()).not.toBeNull();
      expect(element.offsetHeight).toBe(220);
      expect(list.clientHeight).toBe(height);
      expect(under(at)).toBe('French');
    });

    it('FF-40: a facet that is scrolled down to the pointer takes the height it needs', async () => {
      const { list, option, isHeld, mouse, render } = await setup((host) => {
        host.items.set(numbered(40).map((book) => ({ ...book, genre: `Kind ${(book.number! - 1) % 20}` })));
        host.facets.set([GENRE, LANGUAGE, NUMBER]);
        host.limit.set('unlimited');
        host.height.set(200);
      });
      list.scrollTop = option('French').offsetTop - 100;
      await render();
      const at = await mouse('French');
      expect(under(at)).toBe('French');
      expect(isHeld('Genre')).toBeTrue();

      list.scrollTop -= 20;
      await render();
      expect(isHeld('Genre')).toBeTrue();
      list.scrollTop -= 80;
      await render();
      expect(isHeld('Genre')).toBeFalse();
    });

    it('FF-41: with a finger or the keyboard the facets change their height right away (scenario 8)', async () => {
      const { heightOf, isHeld, checkbox, tap, render } = await setup();
      const full = heightOf('Genre');
      await tap('French');
      expect(heightOf('Genre')).toBeLessThan(full - 40);
      expect(isHeld('Genre')).toBeFalse();
      await tap('French');
      expect(heightOf('Genre')).toBeCloseTo(full, 1);

      checkbox('French').focus();
      key(' ');
      checkbox('French').click();
      await render();
      expect(heightOf('Genre')).toBeLessThan(full - 40);
      expect(isHeld('Genre')).toBeFalse();
    });

    it('FF-41: a key or a finger that is used after the mouse counts, and the resting mouse does not come back by itself', async () => {
      const { heightOf, isHeld, checkbox, mouse, tap, render } = await setup();
      const full = heightOf('Genre');
      const at = await mouse('French');
      expect(isHeld('Genre')).toBeTrue();
      checkbox('French').focus();
      key('Tab');
      await render();
      expect(isHeld('Genre')).toBeFalse();
      const short = heightOf('Genre');

      // The layout has moved under the pointer. Browsers report that as a move to the same place.
      pointer('pointermove', at);
      checkbox('French').click();
      await render();
      expect(heightOf('Genre')).toBeCloseTo(full, 1);
      // A press is no accident.
      pointer('pointerdown', at);
      checkbox('French').click();
      await render();
      expect(isHeld('Genre')).toBeTrue();

      await tap('English');
      expect(isHeld('Genre')).toBeFalse();
      expect(heightOf('Genre')).toBeGreaterThan(short);
    });

    it('FF-41: a finger that leaves the component is not the mouse that leaves it', async () => {
      const { isHeld, mouse, leave } = await setup();
      await mouse('French');
      await leave('touch');
      expect(isHeld('Genre')).toBeTrue();
      await leave();
      expect(isHeld('Genre')).toBeFalse();
    });

    it('FF-40: the focus never goes to something that is cut off', async () => {
      const { isHeld, option, checkbox, mouse, leave, render } = await setup();
      await mouse('French');
      await leave();
      await mouse('French');
      expect(isHeld('Genre')).toBeTrue();
      checkbox('Travel').focus();
      await render();
      expect(isHeld('Genre')).toBeFalse();
      expect(under(centerOf(option('Travel')))).toBe('Travel');
    });

    it('FF-42: a choice removed with the mouse can be made again until pointer and focus have left (scenario 9)', async () => {
      const { root, shown, option, checkbox, mouse, press, leave, render } = await setup();
      await press('Crime', 'Travel', 'French');
      expect(shown()).toContain('Genre: +Crime 0, +Travel 1');
      const at = await mouse('Crime');
      expect(shown()).toContain('Genre: Crime 0, +Travel 1');
      expect(under(at)).toBe('Crime');
      expect(checkbox('Crime').disabled).toBeFalse();

      pressAt(at);
      await render();
      expect(shown()).toContain('Genre: +Crime 0, +Travel 1');
      pressAt(at);
      await render();
      // Most browsers give the focus to a checkbox that is pressed. Safari does not.
      checkbox('Crime').focus();
      await leave();
      expect(option('Crime')).toBeDefined();
      root.querySelector<HTMLElement>('.after')!.focus();
      await render();
      expect(option('Crime')).toBeUndefined();
    });

    it('FF-42: while the pointer is over the component the option stays, whatever has the focus', async () => {
      const { host, root, shown, option, press, mouse, leave, render } = await setup();
      await press('Crime', 'Travel', 'French');
      await mouse('Crime');
      root.querySelector<HTMLElement>('.after')!.focus();
      host.label.set('Books');
      await render();
      expect(shown()).toContain('Genre: Crime 0, +Travel 1');
      await leave();
      expect(option('Crime')).toBeUndefined();
    });

    it('FF-42: a choice removed with the keyboard can be made again until the focus has left (scenario 10)', async () => {
      const { shown, option, checkbox, press } = await setup();
      await press('Crime', 'Travel', 'French');
      checkbox('Crime').focus();
      key(' ');
      await press('Crime');
      expect(shown()).toContain('Genre: Crime 0, +Travel 1');
      expect(document.activeElement).toBe(checkbox('Crime'));
      await press('Crime');
      expect(shown()).toContain('Genre: +Crime 0, +Travel 1');
      await press('Crime');

      checkbox('Travel').focus();
      await waitFor(() => !option('Crime'));
      expect(document.activeElement).toBe(checkbox('Travel'));
    });

    it('FF-42: it also holds for a choice beyond the limit', async () => {
      const { host, shown, mouse, leave } = await setup((host) => {
        host.items.set(numbered(20));
        host.facets.set([NUMBER]);
        host.limit.set(2);
        host.selection.set({ number: [15, 17] });
      });
      expect(shown()).toBe('Number: 1 1, 2 1, +15 1, +17 1 (Show 16 more)');
      const at = await mouse('15');
      expect(shown()).toBe('Number: 1 1, 2 1, 15 1, +17 1 (Show 16 more)');
      expect(under(at)).toBe('15');
      (document.activeElement as HTMLElement).blur();
      await leave();
      expect(shown()).toBe('Number: 1 1, 2 1, +17 1 (Show 17 more)');
      expect(host.changes).toEqual([{ number: [17] }]);
    });

    it('FF-43: a change of height is animated, and leaves nothing behind', async () => {
      const { host, facet, heightOf, isHeld, tap, render } = await setup((host) => host.duration.set('120ms'));
      const full = heightOf('Genre');
      // Nothing moves when the facets show for the first time.
      expect(facet('Genre').getAnimations()).toEqual([]);

      await tap('French');
      const [animation] = facet('Genre').getAnimations() as CSSTransition[];
      expect(animation.transitionProperty).toBe('height');
      expect(heightOf('Genre')).toBeLessThan(full + 0.1);
      expect(heightOf('Genre')).toBeGreaterThan(full - 60);
      await animation.finished;
      await render();
      const short = heightOf('Genre');
      expect(short).toBeLessThan(full - 60);
      expect(isHeld('Genre')).toBeFalse();
      expect(facet('Genre').style.overflowY).toBe('');

      // Turned around halfway: it goes on from where it is.
      host.duration.set('400ms');
      await tap('French');
      await waitFor(() => heightOf('Genre') > short + 20);
      const halfway = heightOf('Genre');
      await tap('French');
      expect(heightOf('Genre')).toBeLessThan(full - 1);
      expect(heightOf('Genre')).toBeGreaterThan(short);
      expect(halfway).toBeLessThan(full);
      await waitFor(() => !isHeld('Genre'));
      expect(heightOf('Genre')).toBeCloseTo(short, 1);
    });

    it('FF-43: facets that show when the items arrive are not animated', async () => {
      const { host, facet, isHeld, render } = await setup((host) => {
        host.duration.set('400ms');
        host.items.set(null);
      });
      host.items.set(BOOKS);
      await render();
      expect(facet('Genre').getAnimations()).toEqual([]);
      expect(isHeld('Genre')).toBeFalse();
    });

    it('FF-43, FF-14: a facet that goes and one that comes are animated too, without a jump', async () => {
      const { list, option, shown, tap, render } = await setup((host) => {
        host.items.set(SERIES);
        host.facets.set([GENRE, IN_SERIES, LANGUAGE]);
        host.duration.set('300ms');
      });
      const before = option('French').getBoundingClientRect().top;
      await tap('French');
      const place = list.children[1] as HTMLElement;
      expect(place.childElementCount).toBe(0);
      const [animation] = place.getAnimations() as CSSTransition[];
      // Its first and its last picture.
      animation.currentTime = 0;
      place.previousElementSibling!.getAnimations()[0].currentTime = 0;
      expect(option('French').getBoundingClientRect().top).toBeCloseTo(before, 0);
      animation.finish();
      place.previousElementSibling!.getAnimations().forEach((one) => one.finish());
      const last = option('French').getBoundingClientRect().top;
      await render();
      await waitFor(() => list.childElementCount === 2);
      expect(option('French').getBoundingClientRect().top).toBeCloseTo(last, 0);

      await tap('French');
      expect(shown()).toContain('Series');
      expect((list.children[1] as HTMLElement).getAnimations().length).toBe(1);
      await waitFor(() => (list.children[1] as HTMLElement).style.height === '');
      expect(option('French').getBoundingClientRect().top).toBeCloseTo(before, 0);
    });

    it('FF-43: a panel that closes in the middle of an animation leaves nothing behind', async () => {
      const { host, facet, heightOf, isHeld, tap, render } = await setup((host) => {
        host.collapsible.set(true);
        host.open.set(true);
        host.duration.set('150ms');
      });
      await tap('French');
      expect(isHeld('Genre')).toBeTrue();
      host.open.set(false);
      await render();
      await waitFor(() => !isHeld('Genre'));
      host.open.set(true);
      await render();
      expect(facet('Genre').getAnimations()).toEqual([]);
      expect(heightOf('Genre')).toBeGreaterThan(40);
    });

    it('FF-43: a panel that the application closes in the same step as the choice leaves nothing behind', async () => {
      const { host, list, option, press, leave, render } = await setup((host) => {
        host.items.set(SERIES);
        host.facets.set([GENRE, IN_SERIES, LANGUAGE]);
        host.collapsible.set(true);
        host.open.set(true);
        host.duration.set('150ms');
        host.closesOnChoice = true;
      });
      // With a mouse the facets above the option would keep their height, and the one that goes its room.
      const at = centerOf(option('French'));
      for (const pointerType of ['touch', 'mouse']) {
        pointer('pointermove', at, pointerType);
        pressAt(at, pointerType);
        await render();
        expect(host.open()).toBeFalse();
        expect(list.offsetHeight).toBe(0);
        host.open.set(true);
        await render();
        const places = [...list.children].map((place) => [textOf(place.querySelector('.mki-facet-filter-heading')), place.getAttribute('style') || '']);
        expect(places).toEqual([['Genre', ''], ['Language', '']]);
        // Back to the start.
        host.closesOnChoice = false;
        await leave();
        await press('French');
        await waitFor(() => [...list.children].every((place) => !place.getAttribute('style')));
        host.closesOnChoice = true;
      }
    });

    it('FF-43: with reduced motion the stylesheet animates nothing (scenario 31)', () => {
      const own = (rules: readonly CSSRule[]): CSSStyleRule[] =>
        rules.filter((rule): rule is CSSStyleRule => rule instanceof CSSStyleRule && rule.selectorText.includes('mki-facet-filter'));
      const reduced = allRules()
        .filter((rule): rule is CSSMediaRule => rule instanceof CSSMediaRule)
        .filter((rule) => rule.conditionText.includes('prefers-reduced-motion'))
        .flatMap((rule) => own(Array.from(rule.cssRules)))
        .map((rule) => rule.selectorText);
      const animated = own(allRules())
        .filter((rule) => !!rule.style.transition && !rule.style.transition.startsWith('none'))
        .flatMap((rule) => rule.selectorText.split(',').map((selector) => selector.trim()));

      expect(animated).toContain('.mki-facet-filter-facet');
      for (const selector of animated) {
        expect(reduced.join()).toContain(selector);
      }
    });
  });

  describe('long facets', () => {
    const long = (host: Host): void => {
      host.items.set(numbered(20));
      host.facets.set([NUMBER, LANGUAGE]);
    };
    const first = (count: number): string => Array.from({ length: count }, (_, index) => `${index + 1} 1`).join(', ');

    it('FF-50, FF-51: the first 8 options, a button for the others, and choices among them (scenario 11)', async () => {
      const { shown, facet, more, press, render } = await setup(long);
      expect(shown()).toBe(`Number: ${first(8)} (Show 12 more) | Language: English 15, French 5`);
      expect(facet('Number').hasAttribute('data-expanded')).toBeFalse();
      expect(more('Language')).toBeNull();

      more('Number')!.click();
      await render();
      expect(shown()).toContain(`Number: ${first(20)} (Show fewer)`);
      expect(facet('Number').hasAttribute('data-expanded')).toBeTrue();
      await press('15');
      (document.activeElement as HTMLElement).blur();
      more('Number')!.click();
      await render();
      expect(shown()).toContain(`Number: ${first(8)}, +15 1 (Show 11 more)`);
    });

    it('FF-50: the limit of a facet, a component and an application (setting `limit`)', async () => {
      const { host, shown, render } = await setup(long, [provideMkiFacetFilterConfig({ limit: 3 })]);
      expect(shown()).toContain(`Number: ${first(3)} (Show 17 more)`);
      host.limit.set(5);
      await render();
      expect(shown()).toContain(`Number: ${first(5)} (Show 15 more)`);
      host.facets.set([{ ...NUMBER, limit: 'unlimited' }, LANGUAGE]);
      await render();
      expect(shown()).toContain(`Number: ${first(20)} |`);
    });

    it('FF-50: the button is there only while it has something to show or to hide (scenario 13)', async () => {
      const { shown, facet, more, press, render } = await setup(long);
      await press('French');
      expect(shown()).toBe('Number: 1 1, 5 1, 9 1, 13 1, 17 1 | Language: English 15, +French 5');
      expect(more('Number')).toBeNull();
      await press('French');
      more('Number')!.click();
      await render();
      await press('French');
      expect(more('Number')).toBeNull();
      expect(facet('Number').hasAttribute('data-expanded')).toBeFalse();
    });

    it('FF-52: the focus goes to the first option that was added, and back to the button (scenario 12)', async () => {
      const { more, checkbox, list, render } = await setup((host) => {
        long(host);
        // So much comes after the facet that the browser does not scroll back by itself.
        host.facets.set([NUMBER, { ...NUMBER, id: 'again', label: 'Again', limit: 'unlimited' }]);
        host.height.set(200);
      });
      more('Number')!.focus();
      more('Number')!.click();
      await render();
      expect(document.activeElement).toBe(checkbox('9'));

      // Down to the button, so far that it is out of view once the facet is shorter.
      more('Number')!.scrollIntoView({ block: 'start' });
      expect(list.scrollTop).toBeGreaterThan(300);
      // Not every browser gives the focus to a button that is pressed.
      checkbox('9').blur();
      more('Number')!.click();
      await render();
      expect(document.activeElement).toBe(more('Number'));
      expect(textOf(more('Number'))).toBe('Show 12 more');
      const [box, view] = [more('Number')!, list].map((one) => one.getBoundingClientRect());
      expect(box.top).toBeGreaterThanOrEqual(view.top - 1);
      expect(box.bottom).toBeLessThanOrEqual(view.bottom + 1);
    });

    it('FF-52: a choice beyond the limit is not one that was added, and neither is a disabled option', async () => {
      const { more, checkbox, render } = await setup((host) => {
        long(host);
        host.unavailable.set('disable');
        host.selection.set({ number: [9], language: ['French'] });
      });
      more('Number')!.click();
      await render();
      expect(checkbox('10').disabled).toBeTrue();
      expect(document.activeElement).toBe(checkbox('13'));
    });

    it('FF-52: the button stays in view on a page that scrolls as a whole', async () => {
      const { root, more, render } = await setup((host) => {
        host.items.set(numbered(200));
        host.facets.set([NUMBER]);
      });
      root.style.cssText = 'position: static; display: block; padding-bottom: 300vh';
      more('Number')!.click();
      await render();
      more('Number')!.focus();
      more('Number')!.click();
      await render();
      const box = more('Number')!.getBoundingClientRect();
      expect(box.top).toBeGreaterThanOrEqual(0);
      expect(box.bottom).toBeLessThanOrEqual(window.innerHeight);
    });

    it('FF-53: whether a facet shows all options does not change with the choices', async () => {
      const { shown, more, press, render } = await setup(long);
      more('Number')!.click();
      await render();
      await press('French', '1', 'French', '1');
      expect(shown()).toContain(`Number: ${first(20)} (Show fewer)`);
    });
  });

  describe('result', () => {
    it('FF-60: the matching items are the objects of the list, in its order', async () => {
      const items = [...BOOKS].reverse();
      const { host, component, press, render } = await setup((host) => host.items.set(items));
      expect(component.matches()).toEqual(items);
      expect(Object.isFrozen(component.matches())).toBeTrue();
      await press('German', 'Crime', 'Poetry');
      expect(component.matches()).toEqual([items[2], items[3]]);
      expect(component.matches()[0]).toBe(items[2]);
      expect([component.matches(), items, items[2]].map(Object.isFrozen)).toEqual([true, false, false]);

      // The same result is the same list, so nothing that depends on it runs again.
      const matches = component.matches();
      host.items.set([...items]);
      host.facets.set([{ ...GENRE }, { ...LANGUAGE }]);
      await render();
      expect(component.matches()).toBe(matches);
    });

    it('FF-61: the application can read how many options are chosen', async () => {
      const { component, press } = await setup();
      expect(component.choiceCount()).toBe(0);
      await press('German', 'Crime', 'Poetry');
      expect(component.choiceCount()).toBe(3);
    });

    it('FF-62: choices and matching items belong together at any time', async () => {
      const { host, component, press, render } = await setup();
      // Read while the change is reported, before anything is rendered again.
      await press('Poetry');
      expect(host.matchesThen).toEqual(['C']);
      host.selection.set({ genre: ['Poetry'] });
      await render();
      await press('Crime');
      // Controlled: still the old ones, together with the old choices.
      expect(host.matchesThen).toEqual(['C', 'C']);
      expect(component.matches().length).toBe(3);
      component.clear();
      expect(host.matchesThen.at(-1)).toBe('ABC');
    });

    it('an application that creates new but equal choices in every pass does not keep Angular busy', async () => {
      @Component({
        imports: [MkiFacetFilter],
        template: `
          <mki-facet-filter #filter="mkiFacetFilter" [items]="items()" [facets]="facets" [selection]="selection()" />
          <p>{{ filter.matches().length }} {{ version() }}</p>
        `,
      })
      class NewEveryTime {
        readonly facets = [GENRE, LANGUAGE];
        readonly version = signal(0);
        calls = 0;
        items(): Book[] {
          return this.version() ? [...BOOKS] : [];
        }
        selection(): MkiFacetFilterSelection {
          this.calls++;
          return this.version() ? { genre: ['Crime'] } : {};
        }
      }
      const fixture = TestBed.createComponent(NewEveryTime);
      fixture.autoDetectChanges(false);
      fixture.componentRef.changeDetectorRef.detach();
      fixture.componentInstance.version.set(1);
      fixture.componentRef.changeDetectorRef.detectChanges();
      expect(textOf(fixture.nativeElement.querySelector('p'))).toBe('2 1');
      expect(fixture.componentInstance.calls).toBeLessThan(5);
    });
  });

  describe('panel', () => {
    it('FF-70: it takes the width it is given, and scrolls its facets inside a limited height (scenario 27)', async () => {
      const { host, element, list, clear, more, press, render } = await setup((host) => {
        host.items.set(numbered(40));
        host.facets.set([NUMBER, LANGUAGE]);
        host.width.set(300);
      });
      expect(element.offsetWidth).toBe(300);
      expect(list.scrollHeight).toBe(list.clientHeight);
      const natural = element.offsetHeight;
      await press('French');
      host.height.set(220);
      more('Number')!.click();
      await render();
      expect(natural).toBeGreaterThan(300);
      expect(element.offsetHeight).toBe(220);
      expect(list.scrollHeight).toBeGreaterThan(list.clientHeight + 200);
      const inside = (): boolean => clear()!.getBoundingClientRect().bottom <= element.getBoundingClientRect().bottom + 0.5;
      expect(inside()).toBeTrue();
      list.scrollTop = 1000;
      await render();
      expect(list.scrollTop).toBeGreaterThan(200);
      expect(inside()).toBeTrue();
      expect(element.scrollWidth).toBeLessThanOrEqual(300);
    });

    it('FF-71, FF-72, FF-74: a panel that can be closed, with its toggle', async () => {
      const { host, element, panel, toggle, press, shown, matches, render } = await setup((host) => host.collapsible.set(true));
      expect(textOf(toggle())).toBe('Filter');
      expect(element.firstElementChild).toBe(toggle());
      expect(panel.hidden).toBeTrue();
      expect(panel.offsetHeight).toBe(0);
      expect(toggle()!.getAttribute('aria-expanded')).toBe('false');
      expect(toggle()!.getAttribute('aria-controls')).toBe(panel.id);
      expect(element.hasAttribute('data-collapsible')).toBeTrue();
      expect(element.hasAttribute('data-open')).toBeFalse();

      toggle()!.click();
      await render();
      expect(panel.hidden).toBeFalse();
      expect(toggle()!.getAttribute('aria-expanded')).toBe('true');
      expect(element.hasAttribute('data-open')).toBeTrue();
      await press('Crime', 'Travel');
      expect(panel.hidden).toBeFalse();
      expect(textOf(toggle())).toBe('Filter 2');
      expect(toggle()!.getAttribute('aria-label')).toBe('Filter, 2 chosen');

      toggle()!.click();
      await render();
      expect(panel.hidden).toBeTrue();
      expect(host.opens).toEqual([true, false]);
      expect(matches()).toBe('ABDE');
      expect(shown()).toContain('+Crime 2');
    });

    it('FF-71, FF-73: a media query decides whether it can be closed (scenario 26)', async () => {
      const narrow = '(max-width: 60rem)';
      const { host, media, element, panel, toggle, press, render } = await setup((host, media) => {
        media.set(narrow, true);
        host.collapsible.set(narrow);
      });
      expect(panel.hidden).toBeTrue();
      toggle()!.click();
      await render();
      await press('Crime');
      expect(panel.hidden).toBeFalse();
      expect(textOf(toggle())).toBe('Filter 1');

      media.set(narrow, false);
      await render();
      expect(toggle()).toBeNull();
      expect(panel.hidden).toBeFalse();
      expect(element.hasAttribute('data-collapsible')).toBeFalse();
      expect(element.hasAttribute('data-open')).toBeFalse();

      // Another query replaces the first one.
      host.collapsible.set('(orientation: portrait)');
      await render();
      expect(media.listeners.get(narrow)!.size).toBe(0);
      media.set('(orientation: portrait)', true);
      await render();
      expect(toggle()).not.toBeNull();
      host.collapsible.set(false);
      await render();
      expect(media.listeners.get('(orientation: portrait)')!.size).toBe(0);
      expect(toggle()).toBeNull();
    });

    it('FF-72: whether it is open can be controlled', async () => {
      const { host, panel, toggle, render } = await setup((host) => {
        host.collapsible.set(true);
        host.open.set(true);
      });
      expect(panel.hidden).toBeFalse();
      host.passBack = false;
      toggle()!.click();
      await render();
      expect(host.opens).toEqual([false]);
      expect(panel.hidden).toBeFalse();
      host.passBack = true;
      toggle()!.click();
      await render();
      expect(panel.hidden).toBeTrue();
      // It stays as it is when the application stops deciding.
      host.open.set(true);
      await render();
      host.open.set(undefined);
      await render();
      expect(panel.hidden).toBeFalse();
      // A request has no effect, also when that is the answer to it.
      host.open.set(false);
      await render();
      host.onOpen = () => host.open.set(undefined);
      toggle()!.click();
      await render();
      expect(panel.hidden).toBeTrue();
    });

    it('FF-73: a panel that cannot be closed is shown, whatever `open` says', async () => {
      const { host, panel, toggle, render } = await setup((host) => host.open.set(false));
      expect(toggle()).toBeNull();
      expect(panel.hidden).toBeFalse();
      host.collapsible.set(true);
      await render();
      expect(panel.hidden).toBeTrue();
    });
  });

  describe('keyboard and focus', () => {
    /** What `Tab` goes to, in this order. */
    const stops = (root: Element): string[] =>
      all(root, 'button, input, a, [tabindex]')
        .filter((one) => one.tabIndex >= 0 && !one.matches(':disabled') && getComputedStyle(one).visibility === 'visible')
        .map((one) => one.getAttribute('aria-label') ?? textOf(one));

    it('FF-80: every option and every button is a stop, in reading order', async () => {
      const { host, element, press, render } = await setup((host) => {
        host.items.set(numbered(6));
        host.facets.set([NUMBER, LANGUAGE]);
        host.limit.set(2);
        host.collapsible.set(true);
        host.open.set(true);
      });
      const options = ['Filter', '1, 1 item', '2, 1 item', 'Show 4 more', 'English, 4 items', 'French, 2 items'];
      expect(stops(element)).toEqual(options);
      await press('French');
      expect(stops(element)).toEqual(['Filter, 1 chosen', '1, 1 item', '5, 1 item', ...options.slice(4), 'Clear all']);
      host.unavailable.set('disable');
      host.limit.set('unlimited');
      await render();
      expect(stops(element)).toEqual(['Filter, 1 chosen', '1, 1 item', '5, 1 item', ...options.slice(4), 'Clear all']);
    });

    it('FF-81: when the focused option goes, the focus moves to the closest one of its facet', async () => {
      const { host, checkbox, render } = await setup((host) => {
        host.items.set(numbered(8));
        host.facets.set([NUMBER, LANGUAGE]);
      });
      const without = async (...numbers: number[]): Promise<void> => {
        host.items.set(numbered(8).filter((book) => !numbers.includes(book.number!)));
        await render();
      };
      checkbox('4').focus();
      await without(4);
      expect(document.activeElement).toBe(checkbox('5'));
      await without(4, 5, 6, 7, 8);
      expect(document.activeElement).toBe(checkbox('3'));
      await without(1, 2, 3);
      expect(document.activeElement).toBe(checkbox('4'));
    });

    it('FF-81: when the facet shows no option any more, the focus moves to the component', async () => {
      const { host, element, checkbox, list, render } = await setup((host) => {
        host.items.set(SERIES);
        host.facets.set([GENRE, IN_SERIES, LANGUAGE]);
      });
      checkbox('First').focus();
      host.items.set(SERIES.slice(2));
      await render();
      expect(list.childElementCount).toBe(2);
      expect(document.activeElement).toBe(element);
    });

    it('FF-81: a focused option that is disabled passes the focus on', async () => {
      const { host, checkbox, render } = await setup((host) => {
        host.unavailable.set('disable');
        host.selection.set({});
      });
      checkbox('Poetry').focus();
      host.selection.set({ language: ['French'] });
      await render();
      expect(checkbox('Poetry').disabled).toBeTrue();
      expect(document.activeElement).toBe(checkbox('Travel'));
    });

    it('FF-81: when the button of a facet goes, the focus moves to its last option', async () => {
      const { host, more, checkbox, render } = await setup((host) => {
        host.items.set(numbered(20));
        host.facets.set([NUMBER, LANGUAGE]);
      });
      more('Number')!.focus();
      host.items.set(numbered(5));
      await render();
      expect(document.activeElement).toBe(checkbox('5'));
    });

    it('FF-81: a panel that closes with the focus inside gives it to the toggle', async () => {
      const narrow = '(max-width: 60rem)';
      const { host, media, toggle, element, checkbox, clear, press, render } = await setup((host) => {
        host.collapsible.set(narrow);
      });
      checkbox('Crime').focus();
      media.set(narrow, true);
      await render();
      expect(document.activeElement).toBe(toggle());

      // The toggle goes when there is enough room, and the focus stays in the component.
      media.set(narrow, false);
      await render();
      expect(toggle()).toBeNull();
      expect(document.activeElement).toBe(element);

      await press('Crime');
      clear()!.focus();
      host.collapsible.set(true);
      await render();
      expect(document.activeElement).toBe(toggle());
    });

    it('FF-81: a clear control that has something left to do keeps the focus', async () => {
      const { host, clear } = await setup((host) => {
        host.selection.set({ genre: ['Crime'] });
        host.passBack = false;
      });
      clear()!.focus();
      clear()!.click();
      await wait(50);
      expect(host.changes).toEqual([{}]);
      expect(document.activeElement).toBe(clear());
    });

    it('FF-81: the focus is not taken back from something else that has it', async () => {
      const { host, root, checkbox, render } = await setup();
      const after = root.querySelector<HTMLElement>('.after')!;
      checkbox('Travel').focus();
      host.items.set(BOOKS.slice(0, 3));
      after.focus();
      await render();
      expect(document.activeElement).toBe(after);
      host.items.set(BOOKS);
      await render();
      expect(document.activeElement).toBe(after);
    });

    it('FF-81: the same inside a shadow root', async () => {
      const outside = document.body.appendChild(document.createElement('button'));

      /** Gives the focus away when it goes, like the trigger of a dialog. */
      @Directive({ selector: '[handOver]' })
      class HandOver implements OnDestroy {
        readonly handOver = input(false);
        ngOnDestroy(): void {
          if (this.handOver()) {
            outside.focus();
          }
        }
      }

      @Component({
        imports: [HandOver, MkiFacetFilter, MkiFacetFilterOptionTemplate],
        encapsulation: ViewEncapsulation.ShadowDom,
        template: `
          <mki-facet-filter [items]="items()" [facets]="facets">
            <ng-template mkiFacetFilterOption let-label="label"><i [handOver]="handsOver()">{{ label }}</i></ng-template>
          </mki-facet-filter>
          <button>inside</button>
        `,
      })
      class Shadow {
        readonly items = signal(BOOKS);
        readonly facets = [GENRE, LANGUAGE];
        readonly handsOver = signal(false);
      }
      const fixture = TestBed.createComponent(Shadow);
      fixture.autoDetectChanges();
      await fixture.whenStable();
      const root = (fixture.nativeElement as HTMLElement).shadowRoot!;
      const checkbox = (name: string): HTMLElement => root.querySelector<HTMLElement>(`[aria-label^="${name}"]`)!;

      checkbox('Travel').focus();
      expect(root.activeElement).toBe(checkbox('Travel'));
      fixture.componentInstance.items.set(BOOKS.slice(0, 3));
      await fixture.whenStable();
      expect(root.activeElement).toBe(checkbox('Poetry'));

      // Something else has the focus by the time the option goes: in the same root, or outside of it.
      for (const other of [root.querySelector<HTMLElement>('button:not([class])')!, outside]) {
        fixture.componentInstance.items.set(BOOKS);
        await fixture.whenStable();
        checkbox('Travel').focus();
        fixture.componentInstance.items.set(BOOKS.slice(0, 3));
        other.focus();
        await fixture.whenStable();
        expect((other.getRootNode() as Document | ShadowRoot).activeElement).toBe(other);
      }

      // And something outside takes it at the very moment.
      fixture.componentInstance.items.set(BOOKS);
      fixture.componentInstance.handsOver.set(true);
      await fixture.whenStable();
      checkbox('Travel').focus();
      fixture.componentInstance.items.set(BOOKS.slice(0, 3));
      await fixture.whenStable();
      expect(document.activeElement).toBe(outside);
      outside.remove();
    });
  });

  describe('texts and templates', () => {
    it('FF-90: every text comes from one setting', async () => {
      const labels: MkiFacetFilterLabels = {
        filter: 'F',
        choiceCount: (count) => `c${count}`,
        toggleName: (label, count) => `t ${label} ${count}`,
        optionCount: (count) => `n${count}`,
        optionName: (label, count) => `o ${label} ${count}`,
        showAll: (hidden) => `all ${hidden}`,
        showFewer: 'fewer',
        clear: 'x',
        announceMatches: (count) => `m${count}`,
      };
      const { host, element, toggle, clear, more, checkbox, live, press, render } = await setup(
        (host) => {
          host.items.set(numbered(3));
          host.facets.set([NUMBER]);
          host.limit.set(1);
          host.collapsible.set(true);
          host.open.set(true);
        },
        [provideMkiFacetFilterConfig({ labels })],
      );
      expect(textOf(toggle())).toBe('F');
      expect(element.getAttribute('aria-label')).toBe('F');
      expect(textOf(more('Number'))).toBe('all 2');
      await press('1');
      expect(textOf(toggle())).toBe('F c1');
      expect(toggle()!.getAttribute('aria-label')).toBe('t F 1');
      expect(checkbox('1').getAttribute('aria-label')).toBe('o 1 1');
      expect(textOf(element.querySelector('.mki-facet-filter-count'))).toBe('n1');
      expect(textOf(clear())).toBe('x');
      more('Number')!.click();
      host.label.set('Books');
      await render();
      expect(textOf(more('Number'))).toBe('fewer');
      expect(textOf(toggle())).toBe('Books c1');
      expect(element.getAttribute('aria-label')).toBe('Books');
      await waitFor(() => live() === 'm1');
    });

    it('FF-91: a label wraps instead of being cut off, and the numbers can be turned off', async () => {
      const name = 'A rather long name of a genre that does not fit into one line';
      const { host, option, checkbox, shown, render } = await setup((host) => {
        host.items.set([{ name: 'A', genre: name }, { name: 'B', genre: 'Donaudampfschifffahrtsgesellschaftskapitaen' }]);
        host.facets.set([GENRE]);
        host.width.set(180);
      });
      for (const label of [name, 'Donaudampfschifffahrtsgesellschaftskapitaen']) {
        const row = option(label);
        const text = row.querySelector<HTMLElement>('.mki-facet-filter-label')!;
        expect(text.scrollWidth).toBeLessThanOrEqual(text.clientWidth + 1);
        expect(text.offsetHeight).toBeGreaterThan(35);
        expect(row.scrollWidth).toBeLessThanOrEqual(180);
        // The box and the number stand in the first line.
        const [line, box, count] = ['.mki-facet-filter-label', 'input', '.mki-facet-filter-count'].map((one) =>
          row.querySelector(one)!.getBoundingClientRect(),
        );
        expect(box.bottom).toBeLessThan(line.top + 22);
        expect(count.bottom).toBeLessThan(line.top + 22);
      }
      expect(checkbox(name).getAttribute('aria-label')).toBe(`${name}, 1 item`);

      host.counts.set(false);
      await render();
      expect(option(name).querySelector('.mki-facet-filter-count')).toBeNull();
      expect(checkbox(name).getAttribute('aria-label')).toBe(name);
      expect(shown()).toBe(`Genre: ${name}, Donaudampfschifffahrtsgesellschaftskapitaen`);
    });

    it('FF-92: a template draws the content of the options, and the checkbox stays (scenario 29)', async () => {
      const { host, element, matches, render } = await setup((host) => {
        host.optionTemplate.set(true);
        host.unavailable.set('disable');
      });
      const drawn = (): string[] => all(element, '.own').map(textOf);
      expect(drawn()[0]).toBe('genre Crime Crime 2 false true');
      expect(element.querySelector('.mki-facet-filter-label')).toBeNull();
      expect(all(element, 'input').length).toBe(6);

      const [, poetry] = all(element, '.mki-facet-filter-option');
      const dot = poetry.querySelector<HTMLElement>('.dot')!;
      dot.click();
      await render();
      expect(matches()).toBe('C');
      expect(checkboxIn(poetry).checked).toBeTrue();
      expect(checkboxIn(poetry).getAttribute('aria-label')).toBe('Poetry, 1 item');
      expect(drawn()).toEqual([
        'genre Crime Crime 2 false true',
        'genre Poetry Poetry 1 true true',
        'genre Travel Travel 2 false true',
        'language English English 0 false false',
        'language French French 0 false false',
        'language German German 1 false true',
      ]);
      // The same elements, so an animation in a template can go on.
      expect(poetry.querySelector('.dot')).toBe(dot);
      host.optionTemplate.set(false);
      await render();
      expect(element.querySelector('.own')).toBeNull();
      expect(labelOf(poetry)).toBe('Poetry');
    });

    it('FF-93: the number of matching items is announced once the choices have settled', async () => {
      const { element, live, press, component, render } = await setup();
      const region = element.querySelector('.mki-facet-filter-live')!;
      expect(region.getAttribute('aria-live')).toBe('polite');
      const said: string[] = [];
      new MutationObserver(() => said.push(live())).observe(region, { childList: true });

      await press('Crime', 'German');
      await wait(300);
      await press('Poetry');
      await wait(300);
      expect(said).toEqual([]);
      await waitFor(() => said.length > 0);
      expect(said).toEqual(['2 items match.']);

      // The same text again is a new announcement.
      await press('Crime', 'German');
      component.clear();
      await render();
      await press('Poetry', 'Travel', 'French', 'Poetry');
      await waitFor(() => said.length > 1);
      expect(said.at(-1)).toBe('1 item matches.');
      await press('French', 'English');
      await waitFor(() => said.length > 2);
      expect(said).toEqual(['2 items match.', '1 item matches.', '1 item matches.']);
    });

    it('FF-93: nothing is announced for the first rendering, for other items, or before there are items', async () => {
      const { host, live, press, render } = await setup((host) => host.selection.set({ genre: ['Crime'] }));
      host.items.set([...BOOKS, { name: 'F', genre: 'Crime', language: 'Danish' }]);
      await wait(700);
      expect(live()).toBe('');

      host.items.set(null);
      host.selection.set({ genre: ['Travel'] });
      await wait(700);
      expect(live()).toBe('');
      host.items.set(BOOKS);
      await render();
      await waitFor(() => live() === '2 items match.');
      await press('Crime', 'French', 'Travel');
      await waitFor(() => live() === 'No items match.');

      // The items go away before the result is announced.
      await press('French');
      host.items.set(null);
      await wait(700);
      expect(live()).toBe('No items match.');
      host.items.set(BOOKS);
      await waitFor(() => live() === '2 items match.');
    });
  });

  describe('direction, and outside a browser', () => {
    it('FF-95: right to left, the checkboxes are on the right and the numbers on the left (scenario 32)', async () => {
      const { host, option, toggle, render } = await setup((host) => {
        host.collapsible.set(true);
        host.open.set(true);
      });
      const order = (): string[] => {
        const parts = ['.mki-facet-filter-checkbox', '.mki-facet-filter-label', '.mki-facet-filter-count'];
        return parts
          .map((part) => ({ part, x: centerOf(option('Crime').querySelector(part)!).x }))
          .sort((a, b) => a.x - b.x)
          .map(({ part }) => part.slice('.mki-facet-filter-'.length));
      };
      expect(order()).toEqual(['checkbox', 'label', 'count']);
      host.dir.set('rtl');
      await render();
      expect(order()).toEqual(['count', 'label', 'checkbox']);
      const row = option('Crime').getBoundingClientRect();
      expect(option('Crime').querySelector('.mki-facet-filter-count')!.getBoundingClientRect().left).toBeLessThan(row.left + 12);
      expect(getComputedStyle(toggle()!).textAlign).toBe('start');
    });

    it('FF-96: outside a browser the facets are in the markup, and the result can be read (scenario 34)', async () => {
      const { host, media, element, component, shown, panel, toggle, press, mouse, facet, render } = await setup(
        (host, media) => {
          media.set('(max-width: 60rem)', true);
          host.collapsible.set('(max-width: 60rem)');
          host.selection.set({ language: ['German'] });
        },
        [{ provide: PLATFORM_ID, useValue: 'server' }],
      );
      expect(shown()).toBe('Genre: Crime 1, Poetry 1 | Language: English 2, French 1, +German 2');
      expect(component.matches().length).toBe(2);
      // The media query is not even asked.
      expect(media.listeners.size).toBe(0);
      expect(toggle()).toBeNull();
      expect(panel.hidden).toBeFalse();

      host.collapsible.set(true);
      await render();
      expect(toggle()).not.toBeNull();
      expect(panel.hidden).toBeTrue();
      await press('Poetry');
      expect(component.matches().length).toBe(1);
      expect(element.querySelector('.mki-facet-filter-live')!.childElementCount).toBe(0);

      // And nothing is measured.
      host.collapsible.set(false);
      await render();
      await mouse('German');
      expect(facet('Genre').style.cssText).toBe('');
    });
  });

  describe('style contract', () => {
    it('the parts are where the contract says', async () => {
      const { element, panel, facet, option } = await setup((host) => {
        host.collapsible.set(true);
        host.open.set(true);
        host.limit.set(2);
        host.selection.set({ genre: ['Crime'] });
      });
      const childrenOf = (one: Element): string[] => Array.from(one.children, (child) => child.className);
      const name = (part: string): string => `mki-facet-filter-${part}`;
      expect(childrenOf(element)).toEqual(['toggle', 'panel', 'live'].map(name));
      expect(childrenOf(panel)).toEqual(['facets', 'clear'].map(name));
      expect(childrenOf(facet('Genre'))).toEqual(['heading', 'options', 'more'].map(name));
      expect(childrenOf(facet('Genre').children[1])).toEqual(['option', 'option'].map(name));
      expect(childrenOf(option('Crime'))).toEqual(['checkbox', 'content'].map(name));
      expect(childrenOf(option('Crime').children[1])).toEqual(['label', 'count'].map(name));
      expect(element.querySelector('.mki-facet-filter-toggle-count')).not.toBeNull();
      expect(facet('Genre').hasAttribute('data-active')).toBeTrue();
      expect(facet('Language').hasAttribute('data-active')).toBeFalse();
    });

    it('names and roles for assistive technologies', async () => {
      const { element, facet, more, option, checkbox } = await setup((host) => host.limit.set(2));
      expect(element.getAttribute('role')).toBe('search');
      expect(element.getAttribute('aria-label')).toBe('Filter');
      const byId = (id: string | null): HTMLElement => document.getElementById(id!)!;
      const genre = facet('Genre');
      expect(genre.getAttribute('role')).toBe('group');
      expect(textOf(byId(genre.getAttribute('aria-labelledby')))).toBe('Genre');
      expect(option('Crime').tagName).toBe('LABEL');
      expect(checkbox('Crime').type).toBe('checkbox');
      expect(checkbox('Crime').getAttribute('aria-label')).toBe('Crime, 2 items');
      const button = more('Genre')!;
      expect(button.getAttribute('aria-labelledby')!.split(' ').map((id) => textOf(byId(id)))).toEqual(['Genre', 'Show 1 more']);
      expect(button.getAttribute('aria-expanded')).toBe('false');
      expect(byId(button.getAttribute('aria-controls'))).toBe(genre.querySelector<HTMLElement>('.mki-facet-filter-options')!);
      const ids = all(document.body, '[id]').map((one) => one.id);
      expect(new Set(ids).size).toBe(ids.length);
    });

    it('chosen, not chosen and not available differ in more than color', async () => {
      const { option, press } = await setup((host) => host.unavailable.set('disable'));
      await press('Crime', 'Travel', 'French');
      const look = (label: string): string => {
        const checkbox = checkboxIn(option(label));
        const mark = getComputedStyle(checkbox, '::before').visibility === 'visible' ? 'mark' : 'empty';
        return `${mark} ${getComputedStyle(checkbox).borderTopStyle}`;
      };
      expect(['English', 'Travel', 'Poetry', 'Crime'].map(look)).toEqual([
        'empty solid',
        'mark solid',
        'empty dashed',
        'mark dashed',
      ]);
    });

    it('the `hidden` attribute hides the component', async () => {
      const { element } = await setup();
      expect(element.offsetHeight).toBeGreaterThan(100);
      element.hidden = true;
      expect(element.offsetHeight).toBe(0);
    });

    it('options and buttons are at least 24 by 24 pixels, also in the small density', async () => {
      const { element, render, press } = await setup((host) => {
        host.collapsible.set(true);
        host.open.set(true);
        host.limit.set(1);
      });
      await press('Crime');
      element.classList.add('mki-facet-filter-sm');
      await render();
      const targets = all(element, 'button, .mki-facet-filter-option');
      expect(targets.length).toBe(6);
      for (const target of targets) {
        const { width, height } = target.getBoundingClientRect();
        expect(Math.min(width, height)).withContext(target.className).toBeGreaterThanOrEqual(24);
      }
    });

    it('custom properties change the size of the parts', async () => {
      const { element, facet, option, render } = await setup();
      element.style.setProperty('--mki-facet-filter-gap', '50px');
      element.style.setProperty('--mki-facet-filter-option-height', '60px');
      element.style.setProperty('--mki-facet-filter-checkbox-size', '30px');
      await render();
      const [genre, language] = ['Genre', 'Language'].map((label) => facet(label).getBoundingClientRect());
      expect(language.top - genre.bottom).toBeCloseTo(50, 1);
      expect(option('Crime').offsetHeight).toBe(60);
      const [box, row] = [checkboxIn(option('Crime')), option('Crime')].map((one) => one.getBoundingClientRect());
      expect(box.width).toBe(30);
      expect((box.top + box.bottom) / 2).toBeCloseTo((row.top + row.bottom) / 2, 0);
    });

    it('works without the stylesheet (scenario 33)', async () => {
      const restore = withoutStylesheet();
      try {
        const { host, shown, matches, more, panel, toggle, clear, press, mouse, heightOf, render } = await setup((host) => {
          host.collapsible.set(true);
          host.limit.set(2);
        });
        expect(panel.offsetHeight).toBe(0);
        toggle()!.click();
        await render();
        expect(panel.offsetHeight).toBeGreaterThan(50);
        expect(shown()).toBe('Genre: Crime 2, Poetry 1 (Show 1 more) | Language: English 2, French 1 (Show 1 more)');
        more('Genre')!.click();
        await render();
        expect(shown()).toContain('Genre: Crime 2, Poetry 1, Travel 2 (Show fewer)');

        const height = heightOf('Genre');
        const at = await mouse('French');
        expect(under(at)).toBe('French');
        expect(heightOf('Genre')).toBeCloseTo(height, 1);
        expect(matches()).toBe('D');
        await press('Travel');
        expect(textOf(toggle())).toBe('Filter 2');
        clear()!.click();
        await render();
        expect(matches()).toBe('ABCDE');
        expect(clear()).toBeNull();
        toggle()!.click();
        await render();
        expect(panel.offsetHeight).toBe(0);
      } finally {
        restore();
      }
    });

    it('inside a form neither a choice nor a button submits it, and nothing is sent along (scenario 30)', async () => {
      const { host, root, toggle, clear, more, press, render } = await setup((host) => {
        host.collapsible.set(true);
        host.open.set(true);
        host.limit.set(1);
      });
      await press('Crime');
      more('Genre')!.click();
      await render();
      clear()!.click();
      await render();
      toggle()!.click();
      await render();
      expect(host.submits).toBe(0);
      const form = root.querySelector('form')!;
      expect(Array.from(new FormData(form).keys())).toEqual([]);
      root.querySelector<HTMLElement>('.send')!.click();
      expect(host.submits).toBe(1);
    });
  });

  describe('settings', () => {
    it('an inner provider adds to the outer one, key by key, and undefined counts as left out', async () => {
      @Component({
        selector: 'inner-scope',
        imports: [MkiFacetFilter],
        providers: [
          provideMkiFacetFilterConfig({ limit: undefined, collapsible: true, labels: { clear: 'Reset', filter: undefined } }),
        ],
        template: `<mki-facet-filter open [items]="books" [facets]="facets" [selection]="{ genre: ['Crime'] }" />`,
      })
      class InnerScope {
        readonly books = numbered(5).map((book) => ({ ...book, genre: 'Crime' }));
        readonly facets = [GENRE, NUMBER];
      }
      TestBed.configureTestingModule({
        providers: [
          provideMkiFacetFilterConfig({ limit: 2, counts: false, collapsible: false, labels: { filter: 'Outer', clear: 'Outer clear' } }),
        ],
      });
      const fixture = TestBed.createComponent(InnerScope);
      fixture.autoDetectChanges();
      await fixture.whenStable();
      const element = fixture.nativeElement as HTMLElement;
      expect(textOf(element.querySelector('.mki-facet-filter-toggle'))).toBe('Outer 1');
      expect(textOf(element.querySelector('.mki-facet-filter-clear'))).toBe('Reset');
      expect(all(element, '.mki-facet-filter-facet').map(describeFacet)[1]).toBe('Number: 1, 2 (Show 3 more)');
    });

    it('written as attributes, `collapsible` takes no value, a word or a media query', async () => {
      const { host, media, toggle, render } = await setup((host) => host.collapsible.set(''));
      expect(toggle()).not.toBeNull();
      host.collapsible.set('true');
      await render();
      expect(toggle()).not.toBeNull();
      host.collapsible.set('false');
      await render();
      expect(toggle()).toBeNull();
      expect(media.listeners.has('')).toBeFalse();
    });

    it('an instance wins over the config', async () => {
      const { host, element, clear, shown, press, render } = await setup(undefined, [
        provideMkiFacetFilterConfig({ counts: false, clearControl: false, collapsible: true }),
      ]);
      await press('Crime');
      expect(shown()).toBe('Genre: +Crime, Poetry, Travel | Language: English, German');
      expect(element.querySelector('.mki-facet-filter-clear')).toBeNull();
      host.counts.set(true);
      host.clearControl.set(true);
      host.collapsible.set(false);
      await render();
      expect(shown()).toContain('+Crime 2');
      expect(clear()).not.toBeNull();
      expect(element.hasAttribute('data-collapsible')).toBeFalse();
    });
  });

  describe('change detection', () => {
    it('moving the mouse and scrolling start no pass of the application', async () => {
      const { host, element, list, option, isHeld, mouse, leave } = await setup((host) => host.height.set(200));
      let turns = 0;
      TestBed.inject(NgZone).onUnstable.subscribe(() => turns++);
      const { checks } = host;
      for (let y = 10; y < 180; y += 10) {
        pointer('pointermove', { x: 60 + (y % 20), y: element.getBoundingClientRect().top + y });
      }
      list.scrollTop = 40;
      await frame();
      await frame();
      await leave();
      option('French').querySelector('input')!.focus();
      expect(turns).toBe(0);
      expect(host.checks).toBe(checks);

      // It takes one when a facet changes its height. Not every browser scrolls to what has the focus.
      option('French').scrollIntoView({ block: 'nearest' });
      await mouse('French');
      expect(isHeld('Genre')).toBeTrue();
      [turns] = [0];
      await leave();
      expect(turns).toBeGreaterThan(0);
      expect(isHeld('Genre')).toBeFalse();
    });

    it('without zone.js every change shows by itself', async () => {
      const narrow = '(max-width: 60rem)';
      const { host, media, component, shown, matches, more, toggle, live, clear, isHeld, mouse, leave, press, render } =
        await setup(
          (host) => {
            host.limit.set(2);
            host.collapsible.set(narrow);
          },
          [provideExperimentalZonelessChangeDetection()],
        );
      more('Genre')!.click();
      await render();
      await mouse('French');
      expect(matches()).toBe('D');
      expect(shown()).toBe('Genre: Travel 1 | Language: English 2, +French 1 (Show 1 more)');
      expect(isHeld('Genre')).toBeTrue();
      await leave();
      expect(isHeld('Genre')).toBeFalse();
      await waitFor(() => live() === '1 item matches.');

      component.clear();
      await render();
      expect(matches()).toBe('ABCDE');
      expect(clear()).toBeNull();
      media.set(narrow, true);
      await render();
      expect(toggle()).not.toBeNull();
      host.selection.set({ genre: ['Poetry'] });
      await render();
      expect(matches()).toBe('C');
      host.passBack = false;
      await press('Crime');
      expect(shown()).toContain('Genre: Crime 2, +Poetry 1');
    });

    it('a change from code is complete as well when the application shows nothing of the component', async () => {
      @Component({
        imports: [MkiFacetFilter],
        changeDetection: ChangeDetectionStrategy.OnPush,
        template: `<mki-facet-filter [items]="books" [facets]="facets" />`,
      })
      class Quiet {
        readonly books = BOOKS;
        readonly facets = [GENRE, LANGUAGE];
        readonly filter = viewChild.required(MkiFacetFilter);
      }
      TestBed.configureTestingModule({ providers: [provideExperimentalZonelessChangeDetection()] });
      const fixture = TestBed.createComponent(Quiet);
      fixture.autoDetectChanges();
      await fixture.whenStable();
      const root = fixture.nativeElement as HTMLElement;
      const live = (): string => textOf(root.querySelector('.mki-facet-filter-live'));
      root.querySelector('input')!.click();
      await waitFor(() => live() === '2 items match.');
      fixture.componentInstance.filter().clear();
      await waitFor(() => live() === '5 items match.');
    });

    it('a facet can read a signal of the application, and everything goes on working', async () => {
      const language = signal<'en' | 'de'>('en');
      const words: Record<string, string> = { Crime: 'Krimi', Poetry: 'Lyrik', Travel: 'Reise' };
      const { shown, checkbox, press, render } = await setup((host) =>
        host.facets.set([
          {
            ...GENRE,
            value: (book) => (language() === 'de' ? (book.genre === 'Poetry' ? null : words[book.genre as string]) : book.genre),
          },
          LANGUAGE,
        ]),
      );
      checkbox('Travel').focus();
      language.set('de');
      await render();
      expect(shown()).toBe('Genre: Krimi 2, Reise 2 | Language: English 2, French 1, German 2');
      await press('Reise');
      expect(shown()).toBe('Genre: Krimi 2, +Reise 2 | Language: English 1, French 1');
      language.set('en');
      await render();
      checkbox('Poetry').focus();
      await press('Poetry');
      expect(shown()).toContain('+Poetry 1');
    });
  });

  describe('life cycle', () => {
    it('leaves no listener and no timer behind when it is destroyed', async () => {
      const { host, fixture, media, press, tap } = await setup((host) => {
        host.collapsible.set('(max-width: 60rem)');
        host.duration.set('100ms');
      });
      const errors = spyOn(console, 'error');
      await press('Crime');
      await tap('English');
      expect(media.listeners.get('(max-width: 60rem)')!.size).toBe(1);
      fixture.destroy();
      expect(media.listeners.get('(max-width: 60rem)')!.size).toBe(0);
      document.dispatchEvent(new Event('scroll'));
      await wait(700);
      expect(errors).not.toHaveBeenCalled();
      expect(host.changes.length).toBe(2);
    });

    it('can be removed by what it reports', async () => {
      const errors = spyOn(console, 'error');
      const warnings = spyOn(console, 'warn');
      @Component({
        imports: [MkiFacetFilter],
        template: `@if (shown()) {<mki-facet-filter [items]="books" [facets]="facets" (selectionChange)="shown.set(false)" />}`,
      })
      class Once {
        readonly shown = signal(true);
        readonly books = BOOKS;
        readonly facets = [GENRE, LANGUAGE];
      }
      const fixture = TestBed.createComponent(Once);
      fixture.autoDetectChanges();
      await fixture.whenStable();
      const checkbox = fixture.nativeElement.querySelector('input') as HTMLInputElement;
      const at = centerOf(checkbox);
      checkbox.dispatchEvent(new PointerEvent('pointermove', { pointerType: 'mouse', bubbles: true, clientX: at.x, clientY: at.y }));
      checkbox.focus();
      checkbox.click();
      await fixture.whenStable();
      await wait(50);
      expect(fixture.nativeElement.querySelector('mki-facet-filter')).toBeNull();
      expect(errors).not.toHaveBeenCalled();
      expect(warnings).not.toHaveBeenCalled();
    });
  });
});
