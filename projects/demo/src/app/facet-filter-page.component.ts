import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, DoCheck, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import {
  MkiFacetFilter,
  MkiFacetFilterFacet,
  MkiFacetFilterLimit,
  MkiFacetFilterOptionTemplate,
  MkiFacetFilterSelection,
  MkiFacetFilterUnavailable,
} from '@mki-ng/components/facet-filter';

import { PageSwitchComponent } from './navigation';

type Theme = 'system' | 'light' | 'dark';

interface Book {
  readonly title: string;
  readonly genre: string;
  /** `null`: a book without words. */
  readonly language: string | null;
  readonly authors: readonly string[];
  readonly year: number;
  readonly formats: readonly string[];
}

interface Paint {
  readonly name: string;
  readonly color: string;
  readonly finish: string;
  readonly liters: number;
}

interface Part {
  readonly id: number;
  readonly category: string;
  readonly material: string;
  readonly supplier: string;
}

const BOOKS: readonly Book[] = (
  [
    ['The Last Ferry', 'Crime', 'English', 'Ida Brandt', 2019, 'print ebook'],
    ['Cold Harbor Road', 'Crime', 'English', 'Tom Ashby', 2021, 'print ebook audio'],
    ['Der stille Kanal', 'Crime', 'German', 'Ida Brandt', 2017, 'print'],
    ['Nebel im Hafen', 'Crime', 'German', 'Ida Brandt, Jonas Keller', 2022, 'print ebook'],
    ['Le quai des brumes', 'Crime', 'French', 'Luc Moreau', 2018, 'print'],
    ['A Knife in the Orchard', 'Crime', 'English', 'Priya Nair', 2023, 'ebook audio'],
    ['Small Rivers', 'Poetry', 'English', 'Hannah Cole', 2016, 'print'],
    ['Feldwege', 'Poetry', 'German', 'Jonas Keller', 2020, 'print'],
    ['Cuadernos de agua', 'Poetry', 'Spanish', 'Marta Rios', 2015, 'print ebook'],
    ['Across the Salt Plain', 'Travel', 'English', 'Tom Ashby', 2015, 'print audio'],
    ['Slow Trains North', 'Travel', 'English', 'Hannah Cole', 2018, 'print ebook'],
    ['Carnets de Dakar', 'Travel', 'French', 'Awa Diop', 2021, 'print'],
    ['Rutas del sur', 'Travel', 'Spanish', 'Marta Rios', 2019, 'print ebook'],
    ['Zwei Wochen Regen', 'Travel', 'German', 'Lena Vogt', 2023, 'ebook'],
    ['A Short History of Bridges', 'History', 'English', 'Samuel Okoro', 2016, 'print ebook audio'],
    ['The Paper Empire', 'History', 'English', 'Priya Nair', 2020, 'print'],
    ['Die Stadt vor der Stadt', 'History', 'German', 'Lena Vogt', 2018, 'print ebook'],
    ['Storia di un porto', 'History', 'Italian', 'Carla Neri', 2017, 'print'],
    ['What Bees Know', 'Science', 'English', 'Samuel Okoro', 2022, 'print ebook audio'],
    ['Counting Stars', 'Science', 'English', 'Priya Nair, Samuel Okoro', 2019, 'print ebook'],
    ['Unter dem Eis', 'Science', 'German', 'Lena Vogt', 2021, 'print'],
    ['La forma del suono', 'Science', 'Italian', 'Carla Neri', 2020, 'ebook'],
    ['The Clockmaker of Lisbon', 'Romance', 'English', 'Grace Lindqvist', 2017, 'print ebook'],
    ['Un hiver a deux', 'Romance', 'French', 'Awa Diop', 2016, 'print'],
    ['Lettere mai spedite', 'Romance', 'Italian', 'Carla Neri', 2022, 'print ebook'],
    ['The Glass Dragon', 'Fantasy', 'English', 'Grace Lindqvist', 2018, 'print ebook audio'],
    ['Song of the Ninth Gate', 'Fantasy', 'English', 'Grace Lindqvist', 2021, 'print ebook audio'],
    ['Die Schattenweber', 'Fantasy', 'German', 'Jonas Keller', 2019, 'ebook'],
    ['El mapa de ceniza', 'Fantasy', 'Spanish', 'Diego Salas', 2023, 'print'],
    ['Beyond the Reef', 'Adventure', 'English', 'Tom Ashby', 2017, 'print'],
    ['La isla de los relojes', 'Adventure', 'Spanish', 'Diego Salas', 2020, 'print ebook'],
    ['Le dernier phare', 'Adventure', 'French', 'Luc Moreau', 2022, 'ebook'],
    ['On Doing Nothing', 'Essays', 'English', 'Hannah Cole', 2023, 'print ebook'],
    ['Ensayos desde la cocina', 'Essays', 'Spanish', 'Marta Rios', 2018, 'print'],
    ['Carla Neri: A Life in Maps', 'Biography', 'English', 'Yusuf Demir', 2024, 'print ebook'],
    ['Mein Vater, der Uhrmacher', 'Biography', 'German', 'Yusuf Demir', 2020, 'print'],
    ['The Red Umbrella', 'Picture book', null, 'Mina Falk', 2021, 'print'],
    ['Night Garden', 'Picture book', null, 'Mina Falk', 2024, 'print'],
  ] as const
).map(([title, genre, language, authors, year, formats]) => ({
  title,
  genre,
  language,
  authors: authors.split(', '),
  year,
  formats: formats.split(' '),
}));

const BOOK_FACETS: readonly MkiFacetFilterFacet<Book>[] = [
  { id: 'genre', label: 'Genre', value: (book) => book.genre },
  { id: 'language', label: 'Language', value: (book) => book.language },
  { id: 'author', label: 'Author', value: (book) => book.authors },
  {
    id: 'format',
    label: 'Format',
    value: (book) => book.formats,
    options: [
      { value: 'print', label: 'Printed book' },
      { value: 'ebook', label: 'E-book' },
      { value: 'audio', label: 'Audiobook, read by the author or by a professional' },
    ],
  },
  { id: 'year', label: 'Year', value: (book) => book.year },
];

const PAINTS: readonly Paint[] = (
  [
    ['Harbor', 'Blue', 'Matt', 1],
    ['Harbor', 'Blue', 'Matt', 5],
    ['Cornflower', 'Blue', 'Gloss', 1],
    ['Moss', 'Green', 'Matt', 5],
    ['Fern', 'Green', 'Satin', 1],
    ['Brick', 'Red', 'Matt', 10],
    ['Cherry', 'Red', 'Gloss', 1],
    ['Straw', 'Yellow', 'Satin', 5],
    ['Lemon', 'Yellow', 'Gloss', 1],
    ['Slate', 'Gray', 'Matt', 10],
  ] as const
).map(([name, color, finish, liters]) => ({ name, color, finish, liters }));

const PAINT_FACETS: readonly MkiFacetFilterFacet<Paint>[] = [
  { id: 'color', label: 'Color', value: (paint) => paint.color },
  {
    id: 'finish',
    label: 'Finish',
    value: (paint) => paint.finish,
    options: [{ value: 'Matt' }, { value: 'Satin' }, { value: 'Gloss' }],
  },
  {
    id: 'liters',
    label: 'Size',
    value: (paint) => paint.liters,
    options: [1, 5, 10].map((liters) => ({ value: liters, label: liters === 1 ? '1 liter' : `${liters} liters` })),
  },
];

const CATEGORIES = ['Bearing', 'Bolt', 'Bracket', 'Cable', 'Gear', 'Hinge', 'Nut', 'Pipe', 'Screw', 'Spring', 'Valve', 'Washer'];
const MATERIALS = ['Aluminum', 'Brass', 'Bronze', 'Copper', 'Nylon', 'Rubber', 'Steel', 'Titanium', 'Zinc'];

const PARTS: readonly Part[] = Array.from({ length: 5000 }, (_, index) => {
  const category = (index * 7) % CATEGORIES.length;
  return {
    id: index + 1,
    category: CATEGORIES[category],
    // Every category comes in a few materials only, and every supplier has a few categories.
    material: MATERIALS[(category + (index % 4)) % MATERIALS.length],
    supplier: `Supplier ${1 + ((category * 5 + (index % 11)) % 60)}`,
  };
});

/** Acceptance page of the facet filter: books with choices the page keeps, a template, a narrow panel, and many items. */
@Component({
  selector: 'demo-facet-filter-page',
  imports: [MkiFacetFilter, MkiFacetFilterOptionTemplate, PageSwitchComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './facet-filter-page.component.html',
  styleUrls: ['./window-page.component.css', './facet-filter-page.component.css'],
})
export class FacetFilterPageComponent implements DoCheck {
  private readonly document = inject(DOCUMENT);
  private readonly checks = viewChild<ElementRef<HTMLElement>>('checks');
  private readonly reads = viewChild<ElementRef<HTMLElement>>('reads');
  private checked = 0;
  private read = 0;

  // ---------------------------------------------------------------- settings

  protected readonly theme = signal<Theme>(
    (this.document.documentElement.getAttribute('data-mki-theme') as Theme | null) ?? 'system',
  );
  protected readonly direction = signal<'ltr' | 'rtl'>('ltr');
  protected readonly small = signal(false);
  protected readonly counts = signal(true);
  protected readonly clearControl = signal(true);
  protected readonly unavailable = signal<MkiFacetFilterUnavailable>('hide');
  protected readonly limit = signal<MkiFacetFilterLimit>(8);
  /** Width of the first component in pixels. */
  protected readonly width = signal(240);
  /** The most the first component may take of the height, in pixels. `null`: as tall as its content. */
  protected readonly height = signal<number | null>(null);
  protected readonly collapsible = signal<boolean | string>(false);
  /** Whether the page gives the first component the choices the user asked for. */
  protected readonly passBack = signal(true);

  // ---------------------------------------------------------------- data, owned by the page

  protected readonly facets = BOOK_FACETS;
  private readonly source = signal<'all' | 'recent' | null>('all');
  /** `null`: the books have not arrived yet. */
  protected readonly books = computed(() => {
    const source = this.source();
    return source === 'recent' ? BOOKS.filter(({ year }) => year >= 2020) : source && BOOKS;
  });
  protected readonly selection = signal<MkiFacetFilterSelection>({});

  protected readonly paints = PAINTS;
  protected readonly paintFacets = PAINT_FACETS;

  protected readonly parts = PARTS;
  /** Every reading of a value is counted: a choice must not cause any. */
  protected readonly partFacets: readonly MkiFacetFilterFacet<Part>[] = [
    { id: 'category', label: 'Category', value: (part) => this.count(part.category) },
    { id: 'material', label: 'Material', value: (part) => this.count(part.material) },
    { id: 'supplier', label: 'Supplier', value: (part) => this.count(part.supplier) },
  ];

  protected readonly narrow = '(max-width: 60rem)';
  protected readonly log = signal<readonly string[]>([]);

  ngDoCheck(): void {
    // Written directly: a binding would need a check of its own to show the numbers.
    this.checked++;
    this.write(this.checks(), this.checked);
    this.write(this.reads(), this.read);
  }

  // ---------------------------------------------------------------- handlers

  protected setTheme(theme: Theme): void {
    this.theme.set(theme);
    const root = this.document.documentElement;
    if (theme === 'system') {
      root.removeAttribute('data-mki-theme');
    } else {
      root.setAttribute('data-mki-theme', theme);
    }
  }

  protected value(event: Event): string {
    return (event.target as HTMLInputElement | HTMLSelectElement).value;
  }

  protected isChecked(event: Event): boolean {
    return (event.target as HTMLInputElement).checked;
  }

  protected setLimit(event: Event): void {
    const value = this.value(event);
    this.limit.set(value === 'unlimited' ? value : Number(value));
  }

  protected setCollapsible(event: Event): void {
    const value = this.value(event);
    this.collapsible.set(value === 'narrow' ? this.narrow : value === 'always');
  }

  /** The user asked for other choices in the first component. */
  protected onSelection(selection: MkiFacetFilterSelection): void {
    if (this.passBack()) {
      this.selection.set(selection);
    }
    this.record('books', selection);
  }

  protected record(name: string, what: unknown): void {
    this.log.update((log) => [`${name}: ${JSON.stringify(what)}`, ...log].slice(0, 12));
  }

  /** Choices as they come out of an address: all of them are text, and some of them lead nowhere. */
  protected openOldLink(): void {
    this.selection.set({ genre: ['Crime', 'Cooking'], year: ['2019', '2021'], shelf: ['A3'] });
  }

  /** The books go away and come back a moment later, as if they were loaded again. */
  protected reload(): void {
    this.source.set(null);
    this.document.defaultView?.setTimeout(() => this.source.set('all'), 1200);
  }

  protected toggleRecent(): void {
    this.source.update((source) => (source === 'recent' ? 'all' : 'recent'));
  }

  protected reset(): void {
    this.source.set('all');
    this.selection.set({});
    this.log.set([]);
  }

  private count<V>(value: V): V {
    this.read++;
    return value;
  }

  private write(output: ElementRef<HTMLElement> | undefined, count: number): void {
    if (output) {
      output.nativeElement.textContent = String(count);
    }
  }
}
