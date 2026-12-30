import { MediaMatcher } from '@angular/cdk/layout';
import { Platform } from '@angular/cdk/platform';
import { NgTemplateOutlet } from '@angular/common';
import {
  AfterContentChecked,
  AfterViewChecked,
  AfterViewInit,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  ElementRef,
  LOCALE_ID,
  NgZone,
  OnDestroy,
  Signal,
  computed,
  contentChild,
  inject,
  input,
  isDevMode,
  output,
  signal,
  viewChild,
} from '@angular/core';

import { MKI_FACET_FILTER_CONFIG } from './config';
import {
  Choices,
  FacetColumn,
  FacetResult,
  NO_VALUES,
  OptionView,
  choicesOf,
  countChoices,
  evaluate,
  identicalChoices,
  limitOf,
  orderBy,
  readChoices,
  readFacets,
  readItems,
  readTable,
  sameChoices,
  sameItems,
  viewOptions,
  withChoice,
  writeChoices,
} from './core/facets';
import {
  MkiFacetFilterFacet,
  MkiFacetFilterLimit,
  MkiFacetFilterSelection,
  MkiFacetFilterUnavailable,
  MkiFacetFilterValues,
} from './core/types';
import { FacetRooms } from './rooms';
import { MkiFacetFilterOptionContext, MkiFacetFilterOptionTemplate } from './templates';

/** An option as the template draws it. */
interface ShownOption extends OptionView {
  /** The accessible name. */
  readonly name: string;
  readonly context: MkiFacetFilterOptionContext;
}

/** A facet as the template draws it. */
interface FacetView {
  readonly id: string;
  /** What the identifiers of its elements start with. */
  readonly uid: string;
  readonly label: string;
  /** Empty: the facet is left out. */
  readonly options: readonly ShownOption[];
  readonly active: boolean;
  /** Whether it shows options beyond the limit because the user asked for them. */
  readonly expanded: boolean;
  /** The text of the button for these options. `null`: there is no button. */
  readonly more: string | null;
}

/** An option, or another control of a facet (`key` is `null`), or of the component (`id` is `null`). */
interface Spot {
  readonly id: string | null;
  readonly key: string | null;
}

/** What has the focus, and the options of its facet, before a rendering. */
interface FocusMark extends Spot {
  readonly element: HTMLElement;
  readonly keys: readonly string[];
}

/** How long the choices have to stay as they are before the result is announced. */
const ANNOUNCE_DELAY_MS = 500;

const NOWHERE: Spot = { id: null, key: null };
const NO_CHOICES: Choices = new Map();
const NO_VIEWS: readonly FacetView[] = [];
const NO_RESULT: FacetResult<never> = { matches: Object.freeze([]), counts: [] };
const NO_IDS: ReadonlySet<string> = new Set();

const sameIds = (a: ReadonlySet<string>, b: ReadonlySet<string>): boolean =>
  a.size === b.size && [...a].every((id) => b.has(id));

let nextFilterId = 0;

/**
 * Filters a list by several properties of its items at once. Every property is a facet: a group
 * of options with checkboxes. The facets narrow each other in every direction, so the user is
 * offered only what still leads to an item.
 *
 * ```html
 * <mki-facet-filter #filter="mkiFacetFilter" [items]="books" [facets]="facets" />
 * @for (book of filter.matches(); track book.id) { … }
 * ```
 */
@Component({
  selector: 'mki-facet-filter',
  exportAs: 'mkiFacetFilter',
  imports: [NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (isCollapsible()) {
      <button
        #toggle
        type="button"
        class="mki-facet-filter-toggle"
        [attr.aria-expanded]="isOpen()"
        [attr.aria-controls]="uid + '-panel'"
        [attr.aria-label]="choiceCount() ? labels.toggleName(name(), choiceCount()) : null"
        (click)="onToggle()"
      >
        {{ name() }}
        @if (choiceCount(); as count) {
          <span class="mki-facet-filter-toggle-count">{{ labels.choiceCount(count) }}</span>
        }
      </button>
    }
    <div #panel class="mki-facet-filter-panel" [id]="uid + '-panel'" [hidden]="isCollapsible() && !isOpen()">
      <div #list class="mki-facet-filter-facets">
        @for (facet of render(); track facet.id) {
          @if (facet.options.length) {
            <div
              class="mki-facet-filter-facet"
              role="group"
              [attr.aria-labelledby]="facet.uid"
              [attr.data-active]="facet.active ? '' : null"
              [attr.data-expanded]="facet.expanded ? '' : null"
            >
              <div class="mki-facet-filter-heading" [id]="facet.uid">{{ facet.label }}</div>
              <div class="mki-facet-filter-options" [id]="facet.uid + '-options'">
                @for (option of facet.options; track option.key) {
                  <label
                    class="mki-facet-filter-option"
                    [attr.data-chosen]="option.chosen ? '' : null"
                    [attr.data-unavailable]="option.available ? null : ''"
                  >
                    <input
                      type="checkbox"
                      class="mki-facet-filter-checkbox"
                      [checked]="option.chosen"
                      [disabled]="option.disabled"
                      [attr.aria-label]="option.name"
                      (change)="onPress(facet, option, $event)"
                    />
                    <span class="mki-facet-filter-content">
                      @if (optionTemplate(); as slot) {
                        <ng-container [ngTemplateOutlet]="slot.template" [ngTemplateOutletContext]="option.context" />
                      } @else {
                        <span class="mki-facet-filter-label">{{ option.label }}</span>
                        @if (countsShown()) {
                          <span class="mki-facet-filter-count">{{ labels.optionCount(option.count) }}</span>
                        }
                      }
                    </span>
                  </label>
                }
              </div>
              @if (facet.more) {
                <button
                  type="button"
                  class="mki-facet-filter-more"
                  [id]="facet.uid + '-more'"
                  [attr.aria-labelledby]="facet.uid + ' ' + facet.uid + '-more'"
                  [attr.aria-expanded]="facet.expanded"
                  [attr.aria-controls]="facet.uid + '-options'"
                  (click)="onMore(facet)"
                >
                  {{ facet.more }}
                </button>
              }
            </div>
          } @else {
            <div class="mki-facet-filter-room"></div>
          }
        }
      </div>
      @if (clearShown()) {
        <button
          type="button"
          class="mki-facet-filter-clear"
          [style.visibility]="choiceCount() ? null : 'hidden'"
          (click)="onClear()"
        >
          {{ labels.clear }}
        </button>
      }
    </div>
    <div
      class="mki-facet-filter-live"
      aria-live="polite"
      style="position: absolute; width: 1px; height: 1px; margin: -1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap"
    >
      @for (message of messages(); track message.id) {
        <span>{{ message.text }}</span>
      }
    </div>
  `,
  host: {
    class: 'mki-facet-filter',
    role: 'search',
    tabindex: '-1',
    '[attr.aria-label]': 'name()',
    '[attr.data-active]': 'choiceCount() ? "" : null',
    '[attr.data-collapsible]': 'isCollapsible() ? "" : null',
    '[attr.data-open]': 'isCollapsible() && isOpen() ? "" : null',
    '[attr.data-loading]': 'isLoading() ? "" : null',
  },
})
export class MkiFacetFilter<T = any> implements AfterContentChecked, AfterViewInit, AfterViewChecked, OnDestroy {
  // ---------------------------------------------------------------- inputs

  /** The items to filter. While there is no list yet (`null` or `undefined`), nothing is shown and nothing matches. */
  readonly items = input<readonly (T | null | undefined)[] | null | undefined>();
  /** The properties the items are filtered by, in the order they are shown. */
  readonly facets = input<readonly (MkiFacetFilterFacet<T> | null | undefined)[] | null | undefined>();
  /**
   * The choices, when the application keeps them: the chosen values under the identifier of
   * their facet. Changes of the user are only requests then (`selectionChange`). Not set: the
   * component keeps the choices itself, and starts without one.
   */
  readonly selection = input<Readonly<Record<string, MkiFacetFilterValues>> | null | undefined>();
  /** What happens to options that lead to no item. Default: the config, ultimately `'hide'`. */
  readonly unavailable = input<MkiFacetFilterUnavailable | undefined>();
  /** How many options a facet shows at first. Default: the config, ultimately `8`. */
  readonly limit = input<MkiFacetFilterLimit | undefined>();
  /** Whether the options show how many items they lead to. Default: the config, ultimately `true`. */
  readonly counts = input<boolean | undefined>();
  /** Whether the component shows its control that removes every choice. Default: the config, ultimately `true`. */
  readonly clearControl = input<boolean | undefined>();
  /**
   * Whether the panel can be closed: always, never, or while a media query matches, for example
   * `'(max-width: 60rem)'`. Default: the config, ultimately `false`.
   */
  readonly collapsible = input<boolean | string | undefined>();
  /**
   * Whether the panel is open, when the application decides. The toggle is only a request then
   * (`openChange`). Not set: the component decides, and starts with a closed panel. It has no
   * effect while the panel cannot be closed.
   */
  readonly open = input<boolean | undefined>();
  /** Name of the component: its accessible name, and the text of the toggle. Default: the config, ultimately `Filter`. */
  readonly label = input<string | undefined>();

  // ---------------------------------------------------------------- outputs

  /**
   * The user changed the choices: the complete new ones, as plain data. Values nobody touched
   * keep their order, and a new one comes last.
   */
  readonly selectionChange = output<MkiFacetFilterSelection>();
  /** The user opened or closed the panel. */
  readonly openChange = output<boolean>();

  // ---------------------------------------------------------------- injected

  readonly #config = inject(MKI_FACET_FILTER_CONFIG);
  readonly #element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  readonly #changeDetector = inject(ChangeDetectorRef);
  readonly #zone = inject(NgZone);
  readonly #isBrowser = inject(Platform).isBrowser;
  readonly #media = inject(MediaMatcher);
  readonly #order = orderBy(inject(LOCALE_ID));

  /** @internal */
  protected readonly uid = `mki-facet-filter-${nextFilterId++}`;
  /** @internal */
  protected readonly labels = this.#config.labels;

  /** @internal */
  protected readonly optionTemplate = contentChild(MkiFacetFilterOptionTemplate);

  /** @internal */
  private readonly toggle = viewChild<ElementRef<HTMLElement>>('toggle');
  /** @internal */
  private readonly panel = viewChild.required<ElementRef<HTMLElement>>('panel');
  /** @internal */
  private readonly list = viewChild.required<ElementRef<HTMLElement>>('list');

  // ---------------------------------------------------------------- items, choices and the result

  readonly #items = computed(() => readItems(this.items()), { equal: sameItems });
  readonly #facets = computed(() => readFacets(this.facets()), {
    equal: (a, b) => sameItems(a.facets, b.facets) && sameItems(a.duplicates, b.duplicates),
  });
  readonly #facetIds = computed<ReadonlySet<string>>(() => new Set(this.#facets().facets.map(({ id }) => id)));
  /** Everything that is read from the items. It does not depend on the choices. `null`: there are no items yet. */
  readonly #table = computed(() => {
    const items = this.#items();
    return items && readTable(items, this.#facets().facets, this.#order);
  });

  /** The choices of the application. `null`: the component keeps them itself. */
  readonly #given = computed(
    () => {
      const selection = this.selection();
      return selection === undefined ? null : readChoices(selection);
    },
    { equal: (a, b) => a === b || (!!a && !!b && identicalChoices(a, b)) },
  );
  /** The choices the component keeps itself. */
  readonly #own = signal(NO_CHOICES);
  /** The choices in effect, with the ones of facets the component does not have. */
  readonly #choices = computed(() => this.#given() ?? this.#own());
  readonly #active = computed(() => choicesOf(this.#choices(), this.#facetIds(), true));

  readonly #result = computed<FacetResult<T>>(() => {
    const table = this.#table();
    return table ? evaluate(table, this.#choices()) : NO_RESULT;
  });

  /** The items that match the choices: the same objects, in the order of the list. Without a choice every item matches. */
  readonly matches: Signal<readonly T[]> = computed(() => this.#result().matches, { equal: sameItems });
  /** How many options are chosen. */
  readonly choiceCount: Signal<number> = computed(() => countChoices(this.#active()));

  // ---------------------------------------------------------------- what is shown

  /** @internal */
  protected readonly isLoading = computed(() => this.#items() === null);
  /** @internal */
  protected readonly name = computed(() => this.label() ?? this.labels.filter);
  /** @internal */
  protected readonly countsShown = computed(() => this.counts() ?? this.#config.counts);
  /**
   * @internal
   * Without a choice the control cannot be seen or used, but it keeps its place. Otherwise the
   * first choice would move things: inside a limited height the control would push itself under
   * the pointer.
   */
  protected readonly clearShown = computed(() => this.clearControl() ?? this.#config.clearControl);

  /** Facets that show all of their options. */
  readonly #expanded = signal(NO_IDS);
  /** Options whose choice the user has just removed. */
  readonly #kept = signal(NO_CHOICES);
  readonly #views = computed<readonly FacetView[]>(() => {
    const result = this.#result();
    return this.#table()?.columns.map((column, index) => this.#view(column, result.counts[index], index)) ?? NO_VIEWS;
  });
  /** Facets that have nothing to show any more, and whose room has not closed yet. */
  readonly #emptied = signal(NO_IDS, { equal: sameIds });
  /** Facets that have something to show, and that wait for the pointer to make room for them. */
  readonly #waiting = signal(NO_IDS, { equal: sameIds });
  /** The facets and the rooms to render. */
  readonly #shown = computed(() => {
    const emptied = this.#emptied();
    const waiting = this.#waiting();
    return this.#views().filter(({ id, options }) => (options.length ? !waiting.has(id) : emptied.has(id)));
  });

  // ---------------------------------------------------------------- the panel

  readonly #collapsible = computed(() => {
    const collapsible = this.collapsible() ?? this.#config.collapsible;
    // As an attribute without a value, or with the word.
    return collapsible === '' || collapsible === 'true' || collapsible;
  });
  readonly #mediaMatches = signal(false);
  /** @internal */
  protected readonly isCollapsible = computed(() => {
    const collapsible = this.#collapsible();
    return typeof collapsible === 'string' ? this.#mediaMatches() : collapsible;
  });
  readonly #ownOpen = signal(false);
  /** @internal */
  protected readonly isOpen = computed(() => this.open() ?? this.#ownOpen());

  #mediaQuery: string | null = null;
  #mediaList: MediaQueryList | null = null;

  // ---------------------------------------------------------------- the document

  #rooms: FacetRooms | null = null;
  /** The facets and the rooms as they are in the document, in the same order. */
  #rendered = NO_VIEWS;
  /** The facets the rooms were last planned for. */
  #planned = NO_VIEWS;
  /** Set when the heights have to be worked out again although the facets are the same. */
  #layoutDue = false;
  #settleDue = false;
  /** Where the mouse was last, to tell a move of the user from one that a browser reports after a change of the layout. */
  #mouse: { readonly x: number; readonly y: number } | null = null;

  /** Checkboxes the user pressed since the last rendering. */
  readonly #pressed = new Map<HTMLInputElement, Spot>();
  /** The facet the user has just made longer, with the options it had before, or shorter (`null`). */
  #resized: { readonly id: string; readonly keys: ReadonlySet<string> | null } | null = null;
  #focusMark: FocusMark | null = null;

  /** @internal The latest announcement. Another `id` makes it a new element, which is announced even with the same text. */
  protected readonly messages = signal<readonly { readonly id: number; readonly text: string }[]>([]);
  /** The choices as they were after the last rendering. */
  #seen: Choices | null = null;
  #announceDue = false;
  #announceTimer: ReturnType<typeof setTimeout> | undefined;

  #syncedFacets: unknown;
  #destroyed = false;

  // ---------------------------------------------------------------- lifecycle

  ngAfterContentChecked(): void {
    // The one place where a change detection pass brings the state in line with the inputs. The
    // component itself is rendered only after this.
    this.#sync();
    this.#markFocus();
    this.#prepareRooms();
  }

  ngAfterViewInit(): void {
    if (!this.#isBrowser) {
      return;
    }
    const element = this.#element;
    this.#rooms = new FacetRooms(this.list().nativeElement, (id) => this.#removeRoom(id));
    // None of these may cause a change detection pass of the application by itself.
    this.#zone.runOutsideAngular(() => {
      element.addEventListener('pointermove', this.#onPointer, true);
      element.addEventListener('pointerdown', this.#onPointer, true);
      element.addEventListener('pointerleave', this.#onPointerLeave);
      element.addEventListener('keydown', this.#onKeydown, true);
      element.addEventListener('focusin', this.#onFocusIn);
      element.addEventListener('focusout', this.#onFocusOut);
      element.ownerDocument.addEventListener('scroll', this.#onScroll, { capture: true, passive: true });
    });
  }

  ngAfterViewChecked(): void {
    const rooms = this.#rooms;
    if (!rooms) {
      return;
    }
    this.#restoreCheckboxes();
    rooms.record(this.#rendered.map(({ id, options }) => ({ id, isRoom: !options.length })));
    if (this.#settleDue) {
      this.#settleDue = false;
      this.#zone.runOutsideAngular(() => rooms.settle(() => this.#revealButton()));
    }
    this.#placeFocus();
    this.#watchChoices();
  }

  ngOnDestroy(): void {
    this.#destroyed = true;
    clearTimeout(this.#announceTimer);
    this.#mediaList?.removeEventListener('change', this.#onMedia);
    this.#element.ownerDocument.removeEventListener('scroll', this.#onScroll, { capture: true });
  }

  // ---------------------------------------------------------------- used by the application

  /** Removes every choice of the facets, like the control of the component. It is reported as one change. */
  clear(): void {
    if (this.choiceCount()) {
      this.#change(choicesOf(this.#choices(), this.#facetIds(), false));
    }
  }

  // ---------------------------------------------------------------- used by the template

  /** @internal Remembers what is rendered, whatever made Angular do it: a signal the application reads in a facet, for example. */
  protected render(): readonly FacetView[] {
    return (this.#rendered = this.#shown());
  }

  /** @internal */
  protected onPress(facet: FacetView, option: ShownOption, event: Event): void {
    const isChosen = !!this.#choices().get(facet.id)?.has(option.key);
    this.#pressed.set(event.target as HTMLInputElement, { id: facet.id, key: option.key });
    this.#kept.update((kept) => withChoice(kept, facet.id, option, isChosen));
    this.#change(withChoice(this.#choices(), facet.id, option, !isChosen));
  }

  /** @internal */
  protected onMore(facet: FacetView): void {
    const { id, options, expanded: isExpanded } = facet;
    this.#resized = { id, keys: isExpanded ? null : new Set(options.map(({ key }) => key)) };
    this.#expanded.update((ids) => new Set(isExpanded ? [...ids].filter((one) => one !== id) : [...ids, id]));
  }

  /** @internal */
  protected onClear(): void {
    // Nothing is left to press here, so there is nothing to keep under the pointer.
    this.#point(null);
    this.clear();
  }

  /** @internal */
  protected onToggle(): void {
    const open = !this.isOpen();
    if (this.open() === undefined) {
      this.#ownOpen.set(open);
    }
    this.openChange.emit(open);
  }

  // ---------------------------------------------------------------- state

  #view(column: FacetColumn<T>, counts: readonly number[], index: number): FacetView {
    const { facet } = column;
    const { id } = facet;
    const isExpanded = this.#expanded().has(id);
    const { options, beyond } = viewOptions(column, counts, {
      chosen: this.#choices().get(id) ?? NO_VALUES,
      kept: this.#kept().get(id) ?? NO_VALUES,
      unavailable: facet.unavailable ?? this.unavailable() ?? this.#config.unavailable,
      limit: limitOf(facet.limit ?? this.limit() ?? this.#config.limit),
      expanded: isExpanded,
      order: this.#order,
    });
    const { labels } = this;
    return {
      id,
      uid: `${this.uid}-facet-${index}`,
      label: facet.label,
      options: options.map((option) => ({
        ...option,
        name: this.countsShown() ? labels.optionName(option.label, option.count) : option.label,
        context: {
          $implicit: option.value,
          label: option.label,
          count: option.count,
          chosen: option.chosen,
          available: option.available,
          facet,
        },
      })),
      active: this.#choices().has(id),
      expanded: isExpanded && beyond > 0,
      more: beyond ? (isExpanded ? labels.showFewer : labels.showAll(beyond)) : null,
    };
  }

  /** Brings the state in line with the inputs. */
  #sync(): void {
    const facets = this.#facets();
    if (isDevMode() && facets.duplicates.length && facets !== this.#syncedFacets) {
      console.warn(
        `mki-facet-filter: identifiers of facets must be unique. Ignored the repeated ones: ${facets.duplicates.join(', ')}`,
      );
    }
    this.#syncedFacets = facets;

    // Kept up to date, so that nothing changes when the application stops providing them.
    this.#own.set(this.#choices());
    this.#ownOpen.set(this.isOpen());

    this.#watchMedia();
    this.#releaseKept();
  }

  /** Makes a change of the user, or asks the application for it. */
  #change(choices: Choices): void {
    if (this.selection() === undefined) {
      this.#own.set(choices);
    }
    this.selectionChange.emit(writeChoices(choices));
  }

  /** Lets go of options that stay only because their choice was just removed, once nothing rests on them. */
  #releaseKept(): void {
    const kept = this.#kept();
    if (!kept.size || !this.#rooms || this.#rooms.pointer !== null) {
      return;
    }
    const { id, key } = this.#spotOf(this.#activeElement()) ?? NOWHERE;
    const focused = [...(kept.get(id!) ?? [])].filter(([one]) => one === key);
    if (focused.length !== countChoices(kept)) {
      this.#kept.set(focused.length ? new Map([[id!, new Map(focused)]]) : NO_CHOICES);
    }
  }

  // ---------------------------------------------------------------- the media query

  #watchMedia(): void {
    const collapsible = this.#collapsible();
    const query = this.#isBrowser && typeof collapsible === 'string' ? collapsible : null;
    if (query !== this.#mediaQuery) {
      this.#mediaQuery = query;
      this.#mediaList?.removeEventListener('change', this.#onMedia);
      this.#mediaList = query === null ? null : this.#media.matchMedia(query);
      this.#zone.runOutsideAngular(() => this.#mediaList?.addEventListener('change', this.#onMedia));
    }
    this.#mediaMatches.set(!!this.#mediaList?.matches);
  }

  readonly #onMedia = (): void => this.#refresh();

  // ---------------------------------------------------------------- the pointer and the heights

  readonly #onPointer = (event: PointerEvent): void => {
    const { clientX: x, clientY: y, type } = event;
    if (event.pointerType !== 'mouse') {
      if (type === 'pointerdown') {
        this.#mouse = null;
        this.#point(null);
      }
      return;
    }
    const hasMoved = !this.#mouse || x !== this.#mouse.x || y !== this.#mouse.y;
    this.#mouse = { x, y };
    if (hasMoved || type === 'pointerdown') {
      this.#point(y);
    }
  };

  readonly #onPointerLeave = (event: PointerEvent): void => {
    if (event.pointerType === 'mouse') {
      this.#mouse = null;
      this.#point(null);
    }
  };

  readonly #onKeydown = (): void => this.#point(null);

  readonly #onScroll = (): void => {
    if (this.#rooms!.isReleaseDue) {
      this.#layOutAgain();
    }
  };

  readonly #onFocusIn = (event: FocusEvent): void => {
    // Part of such a facet can be cut off. What has the focus has to be visible.
    if (this.#rooms!.holds(event.target as Element)) {
      this.#point(null);
    }
  };

  readonly #onFocusOut = (): void => {
    if (this.#kept().size && this.#rooms!.pointer === null) {
      this.#refresh();
    }
  };

  /** The mouse pointer rests somewhere else over the component, or it is not in use there any more (`null`). */
  #point(y: number | null): void {
    const rooms = this.#rooms!;
    const wasHolding = rooms.pointer !== null && (rooms.isHolding || this.#kept().size > 0);
    rooms.pointer = y;
    if (y === null ? wasHolding : rooms.isReleaseDue) {
      this.#layOutAgain();
    }
  }

  #layOutAgain(): void {
    this.#layoutDue = true;
    this.#refresh();
  }

  /** Asks for a change detection pass from outside of one. */
  #refresh(): void {
    if (!this.#destroyed) {
      this.#zone.run(() => this.#changeDetector.markForCheck());
    }
  }

  /** Before rendering: remembers the heights, and decides which room stays and which facet has to wait. */
  #prepareRooms(): void {
    const views = this.#views();
    const isSame = views === this.#planned && !this.#layoutDue;
    this.#planned = views;
    if (isSame || !this.#rooms) {
      return;
    }
    this.#layoutDue = false;
    this.#settleDue = true;
    this.#rooms.measure();
    const { emptied, waiting } = this.#rooms.plan(views.map(({ id, options }) => ({ id, isEmpty: !options.length })));
    this.#emptied.set(emptied);
    this.#waiting.set(waiting);
  }

  #removeRoom(id: string): void {
    this.#emptied.update((emptied) => new Set([...emptied].filter((one) => one !== id)));
    this.#refresh();
  }

  // ---------------------------------------------------------------- after rendering

  /** A checkbox changes on its own when it is pressed, also when the application refuses the change. */
  #restoreCheckboxes(): void {
    for (const [checkbox, { id, key }] of this.#pressed) {
      checkbox.checked = !!this.#choices().get(id!)?.has(key!);
    }
    this.#pressed.clear();
  }

  /** Once a facet shows fewer options, its button can be far away from where it was. */
  #revealButton(): void {
    const { id, keys } = this.#resized ?? {};
    const facet = keys === null ? this.#facetElement(id!) : null;
    // The whole facet if there is room for it, the button in any case.
    for (const element of [facet, facet && this.#moreButton(facet)]) {
      element?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    }
  }

  // ---------------------------------------------------------------- focus

  /** What has the focus. A shadow root only knows of the elements inside it; the document names the others. */
  #activeElement(): Element | null {
    const root = this.#element.getRootNode() as Document | ShadowRoot;
    return root.activeElement ?? this.#element.ownerDocument.activeElement;
  }

  /** Remembers what has the focus, in case it goes away with the next rendering. */
  #markFocus(): void {
    const element = this.#rooms ? (this.#activeElement() as HTMLElement | null) : null;
    const spot = this.#spotOf(element);
    const options = this.#rendered.find(({ id }) => id === spot?.id)?.options ?? [];
    this.#focusMark = spot && { ...spot, element: element!, keys: options.map(({ key }) => key) };
  }

  /** After rendering: moves the focus if the user asked for it, or if what had it went away. */
  #placeFocus(): void {
    const resized = this.#resized;
    const mark = this.#focusMark;
    this.#resized = null;
    this.#focusMark = null;
    const facet = resized && this.#facetElement(resized.id);
    if (facet) {
      if (resized.keys) {
        this.#checkboxes(resized.id)
          .find(({ checkbox, key }) => !resized.keys!.has(key) && !checkbox.disabled)
          ?.checkbox.focus();
      } else {
        this.#moreButton(facet)?.focus({ preventScroll: true });
      }
    } else if (mark) {
      this.#rescueFocus(mark);
    }
  }

  #rescueFocus(mark: FocusMark): void {
    const { element } = mark;
    const panel = this.panel().nativeElement;
    const isClosed = panel.hidden && panel.contains(element);
    // Browsers take the focus away from such an element too, but only a moment later.
    const isUseless = isClosed || element.matches(':disabled') || element.style.visibility === 'hidden';
    // Something else can have taken the focus in the meantime, for example a dialog.
    const focused = this.#activeElement();
    if (!focused || focused === element.ownerDocument.body || (focused === element && isUseless)) {
      const target = isClosed ? this.toggle()?.nativeElement : this.#closestCheckbox(mark);
      (target ?? this.#element).focus({ preventScroll: true });
    }
  }

  /** The option that is closest to where the focus was, in the same facet. */
  #closestCheckbox({ id, key, keys }: FocusMark): HTMLElement | null {
    const checkboxes = new Map(
      (id === null ? [] : this.#checkboxes(id))
        .filter(({ checkbox }) => !checkbox.disabled)
        .map((option) => [option.key, option.checkbox]),
    );
    // A button of the facet comes after its options.
    const from = key === null ? keys.length : keys.indexOf(key);
    for (let distance = 0; distance <= keys.length; distance++) {
      const found = checkboxes.get(keys[from + distance]) ?? checkboxes.get(keys[from - distance]);
      if (found) {
        return found;
      }
    }
    return [...checkboxes.values()].at(0) ?? null;
  }

  // ---------------------------------------------------------------- announcements

  /** After a change of the choices, and once they stay as they are for a moment, the result is announced. */
  #watchChoices(): void {
    const choices = this.#active();
    if (this.#seen && !sameChoices(choices, this.#seen)) {
      this.#announceDue = true;
      clearTimeout(this.#announceTimer);
      this.#announceTimer = undefined;
    }
    this.#seen = choices;
    if (this.#announceDue && this.#announceTimer === undefined) {
      this.#announceTimer = this.#zone.runOutsideAngular(() => setTimeout(() => this.#announce(), ANNOUNCE_DELAY_MS));
    }
  }

  #announce(): void {
    this.#announceTimer = undefined;
    // Without items there is no result yet. A pass that comes with them asks again.
    if (!this.isLoading()) {
      this.#announceDue = false;
      const text = this.labels.announceMatches(this.matches().length);
      this.messages.update(([last]) => [{ id: (last?.id ?? 0) + 1, text }]);
      this.#refresh();
    }
  }

  // ---------------------------------------------------------------- finding things in the document

  /** What an element inside the component belongs to. `null`: it is the component itself, or lies elsewhere. */
  #spotOf(element: Element | null): Spot | null {
    if (!element || element === this.#element || !this.#element.contains(element)) {
      return null;
    }
    const facet = this.#rendered.find(({ id }) => this.#facetElement(id)?.contains(element));
    const option = facet && this.#checkboxes(facet.id).find(({ checkbox }) => checkbox.parentElement!.contains(element));
    return { id: facet?.id ?? null, key: option?.key ?? null };
  }

  /** The element of a facet that is shown. */
  #facetElement(id: string): HTMLElement | null {
    const index = this.#rendered.findIndex((facet) => facet.id === id && facet.options.length > 0);
    return (this.list().nativeElement.children[index] as HTMLElement | undefined) ?? null;
  }

  /** The checkboxes of a facet, with the values they stand for. */
  #checkboxes(id: string): readonly { readonly key: string; readonly checkbox: HTMLInputElement }[] {
    // The options come after the heading, and the checkbox comes first in its option.
    const rows = this.#facetElement(id)?.children[1].children ?? [];
    const options = this.#rendered.find((facet) => facet.id === id)?.options ?? [];
    return Array.from(rows, (row, index) => ({
      key: options[index].key,
      checkbox: row.firstElementChild as HTMLInputElement,
    }));
  }

  #moreButton(facet: HTMLElement): HTMLElement | null {
    return (facet.children[2] as HTMLElement | undefined) ?? null;
  }
}
