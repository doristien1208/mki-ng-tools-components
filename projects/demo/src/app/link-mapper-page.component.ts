import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, DoCheck, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import {
  MkiLinkMapper,
  MkiLinkMapperCanLink,
  MkiLinkMapperEdit,
  MkiLinkMapperFilter,
  MkiLinkMapperItem,
  MkiLinkMapperItemTemplate,
  MkiLinkMapperLink,
  MkiLinkMapperSelection,
} from '@mki-ng/components/link-mapper';

import { PageSwitchComponent } from './navigation';

type Theme = 'system' | 'light' | 'dark';

/** An item of the page with a field of its own. */
interface TypedItem extends MkiLinkMapperItem {
  readonly type: 'text' | 'number' | 'date';
}

/** The columns of an imported file, with the value of the first row. */
const COLUMNS: readonly MkiLinkMapperItem[] = [
  { id: 1, label: 'Full name', detail: 'Anna Meyer' },
  { id: 2, label: 'E-mail', detail: 'anna@example.com' },
  { id: 3, label: 'Phone (work)', detail: '+49 30 5550100' },
  { id: 4, label: 'Phone (mobile)', detail: '+49 170 5550101' },
  { id: 5, label: 'Street and number', detail: 'Lindenallee 12' },
  { id: 6, label: 'Postcode', detail: '10115' },
  { id: 7, label: 'City', detail: 'Berlin' },
  { id: 8, label: 'Country', detail: 'Germany' },
  { id: 9, label: 'Birthday', detail: '1984-03-17' },
  { id: 10, label: 'Remarks', detail: 'Prefers to be called in the morning, never on a Friday' },
  { id: 11, label: 'Imported on', detail: '2024-11-02', disabled: true },
];

/** The fields of a contact. Their identifiers start at 1 as well: the two lists are independent. */
const FIELDS: readonly MkiLinkMapperItem[] = [
  { id: 1, label: 'Name' },
  { id: 2, label: 'E-mail address' },
  { id: 3, label: 'Phone numbers' },
  { id: 4, label: 'Address' },
  { id: 5, label: 'Date of birth' },
  { id: 6, label: 'Notes' },
  { id: 7, label: 'Tags' },
  { id: 8, label: 'Created on', detail: 'Filled in by the system', disabled: true },
];

/** What is saved at first. The last link names a column that the file does not have. */
const SAVED: readonly MkiLinkMapperLink[] = [
  { source: 1, target: 1 },
  { source: 2, target: 2 },
  { source: 3, target: 3 },
  { source: 5, target: 4 },
  { source: 6, target: 4 },
  { source: 7, target: 4 },
  { source: 11, target: 8 },
  { source: 99, target: 7 },
];

const COUNTRIES: readonly MkiLinkMapperItem[] = ['Austria', 'Chile', 'Japan', 'Kenya', 'Norway'].map((label) => ({
  id: label,
  label,
}));

const CAPITALS: readonly MkiLinkMapperItem[] = ['Nairobi', 'Oslo', 'Santiago', 'Tokyo', 'Vienna'].map((label) => ({
  id: label,
  label,
}));

const SENSORS: readonly TypedItem[] = [
  { id: 'name', label: 'Name of the sensor', type: 'text' },
  { id: 'temperature', label: 'Temperature', type: 'number' },
  { id: 'humidity', label: 'Humidity', type: 'number' },
  { id: 'pressure', label: 'Air pressure', type: 'number' },
  { id: 'taken', label: 'Taken at', type: 'date' },
];

const AXES: readonly TypedItem[] = [
  { id: 'title', label: 'Title', type: 'text' },
  { id: 'left', label: 'Left axis (two at most)', type: 'number' },
  { id: 'right', label: 'Right axis (two at most)', type: 'number' },
  { id: 'time', label: 'Time axis', type: 'date' },
];

const LONG = 500;
const long = (name: string): readonly MkiLinkMapperItem[] =>
  Array.from({ length: LONG }, (_, index) => ({ id: index, label: `${name} ${index + 1}` }));

/** Acceptance page of the link mapper: a mapping that is saved, a pairing exercise, rules, and long lists. */
@Component({
  selector: 'demo-link-mapper-page',
  imports: [MkiLinkMapper, MkiLinkMapperItemTemplate, PageSwitchComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './link-mapper-page.component.html',
  styleUrls: ['./window-page.component.css', './link-mapper-page.component.css'],
})
export class LinkMapperPageComponent implements DoCheck {
  private readonly document = inject(DOCUMENT);
  private readonly checks = viewChild<ElementRef<HTMLElement>>('checks');
  private checked = 0;

  // ---------------------------------------------------------------- settings

  protected readonly theme = signal<Theme>(
    (this.document.documentElement.getAttribute('data-mki-theme') as Theme | null) ?? 'system',
  );
  /** Height of the first component in pixels. `null`: as tall as its items. */
  protected readonly height = signal<number | null>(340);
  /** Width of the frame around every component, in percent. */
  protected readonly width = signal(100);
  protected readonly direction = signal<'ltr' | 'rtl'>('ltr');
  protected readonly readonly = signal(false);
  protected readonly small = signal(false);
  protected readonly hint = signal(true);
  protected readonly filterControl = signal(true);
  /** Whether the page gives the first component the links the user asked for. */
  protected readonly passBack = signal(true);

  // ---------------------------------------------------------------- data, owned by the page

  protected readonly columns = signal(COLUMNS);
  protected readonly fields = FIELDS;
  protected readonly saved = signal(SAVED);
  protected readonly links = signal(SAVED);
  protected readonly filter = signal<MkiLinkMapperFilter>('all');

  protected readonly countries = COUNTRIES;
  protected readonly capitals = CAPITALS;

  protected readonly sensors = SENSORS;
  protected readonly axes = AXES;
  protected readonly sameType: MkiLinkMapperCanLink<TypedItem, TypedItem> = ({ source, target }) =>
    source.type === target.type;
  protected readonly starred = signal<ReadonlySet<string>>(new Set());

  protected readonly longSources = long('Source');
  protected readonly longTargets = long('Target');
  protected readonly longLinks = signal<readonly MkiLinkMapperLink[]>(
    Array.from({ length: LONG }, (_, index) => ({ source: index, target: (index * 7) % LONG })),
  );

  protected readonly log = signal<readonly string[]>([]);
  protected readonly countOfLinks = computed(() => this.links().length);

  ngDoCheck(): void {
    // Written directly: a binding would need a check of its own to show the number.
    this.checked++;
    const output = this.checks()?.nativeElement;
    if (output) {
      output.textContent = String(this.checked);
    }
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

  /** The user changed a link of the first component. */
  protected onLinks(links: readonly MkiLinkMapperLink[]): void {
    if (this.passBack()) {
      this.links.set(links);
    }
  }

  protected onEdit(name: string, { added, removed }: MkiLinkMapperEdit): void {
    this.record(`${name}: added ${this.text(added)}, removed ${this.text(removed)}`);
  }

  protected onSelection(name: string, selection: MkiLinkMapperSelection | null): void {
    const what =
      selection === null
        ? 'nothing'
        : selection.kind === 'link'
          ? `${selection.source.label} with ${selection.target.label}`
          : `${selection.kind} ${selection.item.label}`;
    this.record(`${name}: selected ${what}`);
  }

  protected save(): void {
    this.saved.set(this.links());
    this.record('columns: saved');
  }

  protected revert(): void {
    this.links.set(this.saved());
  }

  protected toggleRemarks(): void {
    this.columns.update((columns) =>
      columns.some((column) => column.id === 10) ? columns.filter((column) => column.id !== 10) : COLUMNS,
    );
  }

  protected star(id: string): void {
    this.starred.update((starred) => new Set(starred.has(id) ? [...starred].filter((one) => one !== id) : [...starred, id]));
    this.record(`rules: star of ${id}`);
  }

  protected reset(): void {
    this.columns.set(COLUMNS);
    this.saved.set(SAVED);
    this.links.set(SAVED);
    this.filter.set('all');
    this.starred.set(new Set());
    this.log.set([]);
  }

  private text(links: readonly MkiLinkMapperLink[]): string {
    return links.map((link) => `${link.source}-${link.target}`).join(' ') || 'nothing';
  }

  private record(entry: string): void {
    this.log.update((log) => [entry, ...log].slice(0, 12));
  }
}
