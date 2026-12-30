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
  NgZone,
  OnDestroy,
  Signal,
  booleanAttribute,
  computed,
  contentChild,
  inject,
  input,
  isDevMode,
  output,
  signal,
  viewChild,
  viewChildren,
} from '@angular/core';

import { MKI_LINK_MAPPER_CONFIG } from './config';
import {
  LinkItemList,
  LinkPlan,
  LinkRules,
  LinkTable,
  SIDES,
  compareLinks,
  haveSameLabels,
  limitOf,
  otherSide,
  pairKey,
  pairsOf,
  readLinkItems,
  readLinks,
} from './core/links';
import {
  MkiLinkMapperCanLink,
  MkiLinkMapperDifference,
  MkiLinkMapperEdit,
  MkiLinkMapperFilter,
  MkiLinkMapperId,
  MkiLinkMapperItem,
  MkiLinkMapperItems,
  MkiLinkMapperLimit,
  MkiLinkMapperLink,
  MkiLinkMapperLinks,
  MkiLinkMapperSelection,
  MkiLinkMapperSide,
} from './core/types';
import { DragSession, trackDrag } from './drag';
import { Line, LinkDrawing } from './drawing';
import {
  MkiLinkMapperEmptyContext,
  MkiLinkMapperEmptyTemplate,
  MkiLinkMapperItemContext,
  MkiLinkMapperItemTemplate,
} from './templates';

/** How close to a line a press has to be. */
const LINE_REACH = 12;
/** How close to the top or the bottom of a list the pointer makes it scroll during a drag. */
const EDGE = 48;
/** How fast a list scrolls when the pointer is at its very edge, in pixels per second. */
const EDGE_SPEED = 900;
/** How long the characters typed one after the other count as one text. */
const TYPEAHEAD_MS = 700;

/** Elements that react to a press or to keys themselves. */
const CONTROL =
  'a[href], button, input, select, textarea, label, summary, audio[controls], video[controls], iframe, ' +
  '[contenteditable]:not([contenteditable="false"]), [tabindex]';
/** The ones that take text or a choice from the keyboard. */
const FIELD = 'input, select, textarea, [contenteditable]:not([contenteditable="false"])';

const FILTERS: readonly MkiLinkMapperFilter[] = Object.freeze(['all', 'unlinked']);

let nextMapperId = 0;

type IdSets = Readonly<Record<MkiLinkMapperSide, ReadonlySet<MkiLinkMapperId>>>;

interface ItemRef {
  readonly side: MkiLinkMapperSide;
  readonly id: MkiLinkMapperId;
}

/** What is selected, by identifier: the items and links behind it can be replaced any time. */
type Selected =
  | ({ readonly kind: 'item' } & ItemRef)
  | { readonly kind: 'link'; readonly source: MkiLinkMapperId; readonly target: MkiLinkMapperId };

/** An item as it is drawn. */
interface ItemView {
  readonly id: MkiLinkMapperId;
  readonly label: string;
  readonly detail: string | null;
  readonly disabled: boolean;
  /** How many links it has. */
  readonly links: number;
  /** How many of them the user can remove. */
  readonly removable: number;
  readonly changed: boolean;
  /** Says what the item is linked with and whether that is a change. */
  readonly state: string;
  readonly tooltip: string;
  readonly context: MkiLinkMapperItemContext;
}

/** A list as it is drawn. */
interface ListView {
  readonly side: MkiLinkMapperSide;
  /** The items shown. */
  readonly entries: readonly ItemView[];
  /** The place of every item shown. */
  readonly places: ReadonlyMap<MkiLinkMapperId, number>;
  readonly total: number;
  readonly unlinked: number;
  /** Set when no item is shown. */
  readonly empty: MkiLinkMapperEmptyContext | null;
}

/** An item in the document. */
interface Hit extends ItemRef {
  readonly index: number;
  readonly row: HTMLElement;
}

/** What has the focus, and the item it belongs to. */
interface FocusMark extends ItemRef {
  readonly element: HTMLElement;
}

const NO_LINKS: readonly MkiLinkMapperLink[] = Object.freeze([]);
const NO_DIFFERENCE: MkiLinkMapperDifference = Object.freeze({ added: NO_LINKS, removed: NO_LINKS });
const NO_IDS: ReadonlySet<MkiLinkMapperId> = new Set();
const NO_ID_SETS: IdSets = Object.freeze({ source: NO_IDS, target: NO_IDS });

const keyOf = (link: { readonly source: MkiLinkMapperId; readonly target: MkiLinkMapperId }): string =>
  pairKey(link.source, link.target);

/** The items at both ends of some links, added to those in `sets`. */
function withEnds(links: Iterable<MkiLinkMapperLink>, sets: IdSets = NO_ID_SETS): IdSets {
  const source = new Set(sets.source);
  const target = new Set(sets.target);
  for (const link of links) {
    source.add(link.source);
    target.add(link.target);
  }
  return { source, target };
}

/** Whether an event happened in an element that matches, somewhere below `boundary`. */
function cameFrom(event: Event, boundary: Element, selector: string): boolean {
  // The path also holds the elements a handler has taken out of the document since.
  for (const node of event.composedPath()) {
    if (node === boundary) {
      return false;
    }
    if ((node as Partial<Element>).matches?.(selector)) {
      return true;
    }
  }
  return false;
}

/**
 * Two lists side by side whose items the user links with lines.
 *
 * ```html
 * <mki-link-mapper [sources]="columns" [targets]="fields" [(links)]="links" />
 * ```
 *
 * The user presses an item of one list and then an item of the other, or drags a line from one
 * to the other. By default a source item has one link and a target item any number of them; set
 * `linksPerSource` and `linksPerTarget` for other rules.
 *
 * The component neither owns nor changes the data it is given: it reports every change, and the
 * application saves it.
 */
@Component({
  selector: 'mki-link-mapper',
  exportAs: 'mkiLinkMapper',
  imports: [NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (hintShown() || filterControlShown()) {
      <div class="mki-link-mapper-bar">
        @if (hintShown()) {
          <div class="mki-link-mapper-hint" [attr.title]="hintText()">{{ hintText() }}</div>
        }
        @if (filterControlShown()) {
          <div class="mki-link-mapper-filter" role="group" [attr.aria-label]="labels.filter">
            @for (option of filters; track option) {
              <button
                type="button"
                class="mki-link-mapper-filter-option"
                [attr.aria-pressed]="option === shownFilter()"
                (click)="onFilter(option)"
              >{{ option === 'all' ? labels.filterAll : labels.filterUnlinked }}</button>
            }
          </div>
        }
      </div>
    }
    <div
      #body
      class="mki-link-mapper-body"
      style="display: grid; grid-template-columns: minmax(0, 1fr) var(--mki-link-mapper-gutter, 6rem) minmax(0, 1fr); grid-template-rows: auto minmax(0, 1fr); flex: 1 1 auto; min-height: 0"
      (focusin)="onFocus($event)"
    >
      @for (view of lists(); track view.side) {
        <div
          class="mki-link-mapper-heading"
          [attr.data-side]="view.side"
          [style.grid-area]="view.side === 'source' ? '1 / 1' : '1 / 3'"
        >
          <span class="mki-link-mapper-title" [id]="uid + '-title-' + view.side">{{ titleOf(view.side) }}</span>
          <span class="mki-link-mapper-count" [id]="uid + '-count-' + view.side">{{
            labels.unlinkedCount(view.unlinked, view.total)
          }}</span>
        </div>
        <div
          #list
          class="mki-link-mapper-list"
          style="overflow-x: hidden; overflow-y: auto"
          [style.grid-area]="view.side === 'source' ? '2 / 1' : '2 / 3'"
          [attr.data-side]="view.side"
          [attr.role]="view.empty ? 'group' : 'grid'"
          [attr.aria-labelledby]="uid + '-title-' + view.side"
          [attr.aria-describedby]="uid + '-count-' + view.side"
          (click)="onListClick($event)"
        >
          @for (entry of view.entries; track entry.id; let index = $index) {
            <div
              class="mki-link-mapper-item"
              role="row"
              [style.touch-action]="entry.disabled || readonly() ? null : 'pan-y pinch-zoom'"
              [attr.data-side]="view.side"
              [attr.data-linked]="entry.links ? '' : null"
              [attr.data-changed]="entry.changed ? '' : null"
              [attr.data-selected]="isSelected(view.side, entry.id) ? '' : null"
              [attr.data-partner]="partners()[view.side].has(entry.id) ? '' : null"
              [attr.data-unavailable]="unavailable()[view.side].has(entry.id) ? '' : null"
              [attr.data-disabled]="entry.disabled ? '' : null"
            >
              <div
                class="mki-link-mapper-content"
                role="gridcell"
                [attr.tabindex]="stops()[view.side] === entry.id ? 0 : -1"
                [attr.aria-selected]="entry.disabled ? null : isSelected(view.side, entry.id)"
                [attr.aria-disabled]="entry.disabled ? true : null"
                [attr.aria-describedby]="uid + '-' + view.side + '-' + index"
                [attr.title]="entry.tooltip"
              >
                @if (itemTemplate(); as slot) {
                  <ng-container [ngTemplateOutlet]="slot.template" [ngTemplateOutletContext]="entry.context" />
                } @else {
                  <div class="mki-link-mapper-label">{{ entry.label }}</div>
                  @if (entry.detail) {
                    <div class="mki-link-mapper-detail">{{ entry.detail }}</div>
                  }
                }
              </div>
              @if (entry.links > 1) {
                <span class="mki-link-mapper-link-count" aria-hidden="true">{{ labels.linkCount(entry.links) }}</span>
              }
              @if (entry.removable && !readonly()) {
                <span role="gridcell">
                  <button
                    type="button"
                    class="mki-link-mapper-item-remove"
                    tabindex="-1"
                    [attr.aria-label]="labels.removeLinks(entry.label, entry.removable)"
                    [attr.title]="labels.removeLinks(entry.label, entry.removable)"
                    (click)="onRemoveLinksOf(view.side, entry.id)"
                  >
                    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">
                      <path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" />
                    </svg>
                  </button>
                </span>
              }
              <span hidden [id]="uid + '-' + view.side + '-' + index">{{ describe(view.side, entry) }}</span>
              <span class="mki-link-mapper-anchor" aria-hidden="true"></span>
            </div>
          }
          @if (view.empty; as empty) {
            <div class="mki-link-mapper-empty">
              @if (emptyTemplate(); as slot) {
                <ng-container [ngTemplateOutlet]="slot.template" [ngTemplateOutletContext]="empty" />
              } @else {
                {{ empty.reason === 'no-items' ? labels.noItems : labels.allLinked }}
              }
            </div>
          }
        </div>
      }
      <div
        #gutter
        class="mki-link-mapper-gutter"
        style="grid-area: 2 / 2; position: relative"
        (click)="onGutterClick($event)"
      >
        <svg
          #drawing
          class="mki-link-mapper-lines"
          style="position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; pointer-events: none"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          aria-hidden="true"
          focusable="false"
        ></svg>
        @if (removableLine(); as line) {
          <button
            #lineRemove
            type="button"
            class="mki-link-mapper-line-remove"
            style="position: absolute"
            [attr.aria-label]="line.label"
            [attr.title]="line.label"
            (click)="onRemoveLine()"
          >
            <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">
              <path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
            </svg>
          </button>
        }
      </div>
    </div>
    <div
      class="mki-link-mapper-live"
      aria-live="polite"
      style="position: absolute; width: 1px; height: 1px; margin: -1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap"
    >
      @for (message of messages(); track message.id) {
        <div>{{ message.text }}</div>
      }
    </div>
  `,
  host: {
    class: 'mki-link-mapper',
    role: 'group',
    // Takes the focus when nothing inside can keep it, and when a line is pressed.
    tabindex: '-1',
    '[attr.aria-label]': 'label() ?? null',
    '[attr.data-filter]': 'shownFilter()',
    '[attr.data-readonly]': 'readonly() ? "" : null',
    '[attr.data-linking]': 'origin() ? "" : null',
    '[attr.data-dragging]': 'dragged() ? "" : null',
    '(keydown)': 'onKeydown($event)',
  },
})
export class MkiLinkMapper<
  S extends MkiLinkMapperItem = MkiLinkMapperItem,
  T extends MkiLinkMapperItem = MkiLinkMapperItem,
> implements AfterContentChecked, AfterViewInit, AfterViewChecked, OnDestroy {
  // ---------------------------------------------------------------- inputs

  /** The items of the source list, in the order they are shown. */
  readonly sources = input<MkiLinkMapperItems<S> | null | undefined>();
  /** The items of the target list, in the order they are shown. */
  readonly targets = input<MkiLinkMapperItems<T> | null | undefined>();
  /**
   * The links, when the application controls them: the component then shows these links and
   * nothing else, and a change takes effect when the application passes it back. Leave it out
   * and the component manages the links itself, starting with the original ones.
   */
  readonly links = input<MkiLinkMapperLinks | null | undefined>();
  /**
   * The links to compare with, usually the ones that are saved. Lines and items that differ are
   * marked as changed.
   */
  readonly original = input<MkiLinkMapperLinks | null | undefined>();
  /** How many links a source item can have. Default: the config, ultimately `1`. */
  readonly linksPerSource = input<MkiLinkMapperLimit | undefined>();
  /** How many links a target item can have. Default: the config, ultimately `'unlimited'`. */
  readonly linksPerTarget = input<MkiLinkMapperLimit | undefined>();
  /**
   * Decides which pairs the user can link. Default: the config, ultimately every pair. Links
   * the application provides are shown whatever it says.
   */
  readonly canLink = input<MkiLinkMapperCanLink<S, T> | undefined>();
  /**
   * Which items the lists show, when the application controls it. Leave it out and the
   * component manages the filter itself, starting with every item.
   */
  readonly filter = input<MkiLinkMapperFilter | undefined>();
  /** Whether the component shows its control for the filter. Default: the config, ultimately `true`. */
  readonly filterControl = input<boolean | undefined>();
  /** Whether the hint line is shown. Default: the config, ultimately `true`. */
  readonly hint = input<boolean | undefined>();
  /** Turns off making and removing links. Selecting, the filter and scrolling keep working. */
  readonly readonly = input(false, { transform: booleanAttribute });
  /** Name of the source list. Default: the config, ultimately `Sources`. */
  readonly sourcesLabel = input<string | undefined>();
  /** Name of the target list. Default: the config, ultimately `Targets`. */
  readonly targetsLabel = input<string | undefined>();
  /** Accessible name of the component. */
  readonly label = input<string | undefined>();

  // ---------------------------------------------------------------- outputs

  /**
   * The user changed the links: the complete new list. The links the user did not touch are the
   * same objects as before, in the same order; a new link comes last.
   */
  readonly linksChange = output<readonly MkiLinkMapperLink[]>();
  /** The same change once more, with what it added and what it removed. Follows `linksChange`. */
  readonly edit = output<MkiLinkMapperEdit>();
  /** The user chose which items the lists show. */
  readonly filterChange = output<MkiLinkMapperFilter>();
  /** Something else is selected, or nothing any more (`null`). */
  readonly selectionChange = output<MkiLinkMapperSelection<S, T> | null>();

  // ---------------------------------------------------------------- injected

  readonly #config = inject(MKI_LINK_MAPPER_CONFIG);
  readonly #element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  readonly #changeDetector = inject(ChangeDetectorRef);
  readonly #zone = inject(NgZone);
  readonly #isBrowser = inject(Platform).isBrowser;
  readonly #media = inject(MediaMatcher);

  /** @internal */
  protected readonly uid = `mki-link-mapper-${nextMapperId++}`;
  /** @internal */
  protected readonly labels = this.#config.labels;
  /** @internal */
  protected readonly filters = FILTERS;

  /** @internal */
  protected readonly itemTemplate = contentChild(MkiLinkMapperItemTemplate);
  /** @internal */
  protected readonly emptyTemplate = contentChild(MkiLinkMapperEmptyTemplate);

  /** @internal */
  private readonly body = viewChild.required<ElementRef<HTMLElement>>('body');
  /** @internal */
  private readonly listElements = viewChildren<ElementRef<HTMLElement>>('list');
  /** @internal */
  private readonly gutter = viewChild.required<ElementRef<HTMLElement>>('gutter');
  /** @internal */
  private readonly drawing = viewChild.required<ElementRef<SVGSVGElement>>('drawing');
  /** @internal */
  private readonly lineRemove = viewChild<ElementRef<HTMLElement>>('lineRemove');

  // ---------------------------------------------------------------- the links

  readonly #sourceItems = computed(() => readLinkItems(this.sources()));
  readonly #targetItems = computed(() => readLinkItems(this.targets()));

  /** The links of the application. `null`: the component manages the links itself. */
  readonly #given = computed(() => {
    const links = this.links();
    return links === undefined ? null : readLinks(links);
  });
  readonly #originals = computed(() => {
    const original = this.original();
    if (original === null || original === undefined) {
      return null;
    }
    const links = readLinks(original);
    return { links, pairs: pairsOf(links) };
  });
  /** The links the component manages itself, and the pairs of the original links they started from. */
  readonly #own = signal<{ readonly links: readonly MkiLinkMapperLink[]; readonly pairs: string | null }>({
    links: NO_LINKS,
    pairs: null,
  });
  /** The links in use. Original links with other pairs make a component start again from them. */
  readonly #links = computed(() => {
    const originals = this.#originals();
    const own = this.#own();
    return this.#given() ?? (originals && originals.pairs !== own.pairs ? originals.links : own.links);
  });
  readonly #table = computed(() => new LinkTable(this.#sourceItems(), this.#targetItems(), this.#links()));

  readonly #rules = computed<LinkRules>(() => ({
    perSource: limitOf(this.linksPerSource() ?? this.#config.linksPerSource),
    perTarget: limitOf(this.linksPerTarget() ?? this.#config.linksPerTarget),
    canLink: this.canLink() ?? this.#config.canLink,
  }));

  /**
   * The links compared with the original ones: what was added and what was removed. Empty
   * without original links.
   */
  readonly difference: Signal<MkiLinkMapperDifference> = computed(() => {
    const originals = this.#originals();
    return originals ? compareLinks(originals.links, this.#links()) : NO_DIFFERENCE;
  });
  /** The items whose links differ from the original ones. */
  readonly #changed = computed<IdSets>(() => {
    const { added, removed } = this.difference();
    return added.length || removed.length ? withEnds([...added, ...removed]) : NO_ID_SETS;
  });

  // ---------------------------------------------------------------- what is shown

  readonly #ownFilter = signal<MkiLinkMapperFilter>('all');
  /** Items whose links the user changed since the filter was set. */
  readonly #kept = signal(NO_ID_SETS);
  /** @internal */
  protected readonly shownFilter = computed(() => this.filter() ?? this.#ownFilter());

  /** @internal */
  protected readonly lists = computed<readonly ListView[]>(() => SIDES.map((side) => this.#listView(side)));

  readonly #selection = signal<Selected | null>(null);
  /** What is selected, as long as it is shown. */
  readonly #selected = computed<Selected | null>(() => {
    const selection = this.#selection();
    if (selection?.kind === 'item') {
      return this.#canPick(selection) ? selection : null;
    }
    return selection && this.#isShown('source', selection.source) && this.#isShown('target', selection.target) &&
      this.#table().find(selection.source, selection.target)
      ? selection
      : null;
  });
  /** @internal The item a line is dragged from. */
  protected readonly dragged = signal<ItemRef | null>(null);
  /** @internal The item that waits for a partner. */
  protected readonly origin = computed<ItemRef | null>(() => {
    const selected = this.#selected();
    return this.readonly() ? null : (this.dragged() ?? (selected?.kind === 'item' ? selected : null));
  });

  /** @internal The partners of the selected item, or the two ends of the selected link. */
  protected readonly partners = computed<IdSets>(() => {
    const selected = this.#selected();
    if (!selected) {
      return NO_ID_SETS;
    }
    if (selected.kind === 'link') {
      return withEnds([selected]);
    }
    const ids = new Set(this.#table().partnersOf(selected.side, selected.id).map((item) => item.id));
    return { ...NO_ID_SETS, [otherSide(selected.side)]: ids };
  });
  /** @internal The items that cannot be linked with the one that waits for a partner. */
  protected readonly unavailable = computed<IdSets>(() => {
    const origin = this.origin();
    if (!origin) {
      return NO_ID_SETS;
    }
    const other = otherSide(origin.side);
    const refused = this.lists()
      .find((list) => list.side === other)!
      .entries.filter((entry) => this.#plan(origin, { side: other, id: entry.id }).kind === 'refused');
    return { ...NO_ID_SETS, [other]: new Set(refused.map((entry) => entry.id)) };
  });

  readonly #lines = computed<readonly Line[]>(() => {
    const [source, target] = this.lists().map((list) => list.places);
    const selected = this.#selected();
    const added = new Set(this.difference().added);
    return this.#links()
      .filter((link) => source.has(link.source) && target.has(link.target))
      .map((link) => ({
        key: keyOf(link),
        source: source.get(link.source)!,
        target: target.get(link.target)!,
        changed: added.has(link),
        selected: selected?.kind === 'link' && link.source === selected.source && link.target === selected.target,
        partner: selected?.kind === 'item' && link[selected.side] === selected.id,
      }));
  });
  /** @internal The selected link, when the user can remove it. */
  protected readonly removableLine = computed(() => {
    const link = this.#selectedLink();
    if (!link || this.readonly() || !this.#table().isRemovable(link)) {
      return null;
    }
    const names = this.#namesOf(link);
    return { link, label: this.labels.removeLink(names.source, names.target) };
  });

  /** The item of each list that had the focus last. */
  readonly #visited = signal<Readonly<Partial<Record<MkiLinkMapperSide, MkiLinkMapperId>>>>({});
  /** @internal The item of each list that the Tab key goes to. */
  protected readonly stops = computed<Readonly<Partial<Record<MkiLinkMapperSide, MkiLinkMapperId>>>>(() => {
    const visited = this.#visited();
    return Object.fromEntries(
      this.lists().map(({ side, entries, places }) => {
        const id = visited[side];
        return [side, id !== undefined && places.has(id) ? id : entries[0]?.id];
      }),
    );
  });

  // ---------------------------------------------------------------- texts

  /** @internal */
  protected readonly filterControlShown = computed(() => this.filterControl() ?? this.#config.filterControl);
  /** @internal */
  protected readonly hintShown = computed(() => this.hint() ?? this.#config.hint);
  /** @internal */
  protected readonly hintText = computed(() => {
    const origin = this.origin();
    if (this.readonly()) {
      return this.labels.hintReadonly;
    }
    if (origin) {
      return this.labels.hintItem(this.#labelOf(origin.side, origin.id));
    }
    return this.#selectedLink() ? this.labels.hintLink(!!this.removableLine()) : this.labels.hintIdle;
  });
  /** @internal The latest announcement. Another `id` makes it a new element, which is announced even with the same text. */
  protected readonly messages = signal<readonly { readonly id: number; readonly text: string }[]>([]);
  /**
   * The announcement of a change that is not shown yet. `asked` is what the change was asked for
   * with: the items and links the application had provided. `null`: nobody had to be asked.
   */
  #pending: { readonly edit: MkiLinkMapperEdit; readonly text: string; readonly asked: LinkTable | null } | null = null;

  // ---------------------------------------------------------------- the document

  readonly #motionQuery = this.#isBrowser ? this.#media.matchMedia('(prefers-reduced-motion: reduce)') : null;
  #canvas: LinkDrawing | null = null;
  #resizeObserver: ResizeObserver | null = null;
  readonly #observed = new Set<Element>();
  /** The lists, the lines and the link with a remove control as they are in the document. */
  #rendered: readonly ListView[] = [];
  #drawn: readonly Line[] = [];
  #removable: MkiLinkMapperLink | null = null;
  /** Set when an anchor may have moved within its list. */
  #measureDue = true;
  #directionHint: boolean | null = null;
  #directionHintKnown = true;

  #focusMark: FocusMark | null = null;
  /** Set while the focus moves without the user asking for it: the list stays where it is. */
  #keepScroll = false;
  #typed = '';
  #typedAt = 0;

  /** Where the pointer hovers over the gutter. */
  #hover: { readonly x: number; readonly y: number } | null = null;
  #session: DragSession | null = null;
  /** Where the pointer is during a drag. */
  #pointer = { x: 0, y: 0 };
  /** The item a release would link. */
  #drop: HTMLElement | null = null;
  /** Set from the start of a drag until the browser has sent the click that follows it. */
  #skipClick = false;
  #frame = 0;
  #frameTime = 0;
  /** The part of a pixel the last step of the scrolling could not move. */
  #rest = 0;

  #syncedItems: readonly LinkItemList[] = [];
  #syncedFilter: MkiLinkMapperFilter | undefined;
  #destroyed = false;

  // ---------------------------------------------------------------- lifecycle

  ngAfterContentChecked(): void {
    // The one place where a change detection pass brings the state in line with the inputs. The
    // component itself is rendered only after this.
    this.#sync();
    this.#markFocus();
  }

  ngAfterViewInit(): void {
    if (!this.#isBrowser) {
      return;
    }
    const [source, target] = SIDES.map((side) => this.#list(side));
    const gutter = this.gutter().nativeElement;
    const view = gutter.ownerDocument.defaultView;
    this.#canvas = new LinkDrawing(this.drawing().nativeElement, { source, target });
    // None of these may cause a change detection pass of the application by itself.
    this.#zone.runOutsideAngular(() => {
      this.#element.addEventListener('pointerdown', this.#onPointerDown);
      gutter.addEventListener('pointermove', this.#onHover);
      gutter.addEventListener('pointerleave', this.#onHoverEnd);
      for (const list of [source, target]) {
        list.addEventListener('scroll', this.#onScroll, { passive: true });
        // Added now and not when a drag starts: WebKit ignores one that is added during the gesture.
        list.addEventListener('touchmove', this.#onTouchMove, { passive: false });
      }
      if (view?.ResizeObserver) {
        this.#resizeObserver = new view.ResizeObserver(this.#onResize);
        this.#resizeObserver.observe(gutter);
        this.#resizeObserver.observe(source);
        this.#resizeObserver.observe(target);
      }
    });
  }

  ngAfterViewChecked(): void {
    const before = this.#rendered;
    const lists = this.lists();
    if (lists !== before) {
      this.#rendered = lists;
      this.#observeItems();
      this.#measureDue = true;
    }
    this.#removable = this.removableLine()?.link ?? null;
    if (!this.#canvas) {
      return;
    }
    this.#rescueFocus(before);
    if (this.#directionMoved()) {
      this.#measureDue = true;
    }
    const lines = this.#lines();
    if (this.#measureDue || lines !== this.#drawn || this.dragged()) {
      this.#drawn = lines;
      this.#draw();
    }
  }

  ngOnDestroy(): void {
    this.#destroyed = true;
    this.#session?.dispose();
    this.#resizeObserver?.disconnect();
    if (this.#frame) {
      this.#element.ownerDocument.defaultView?.cancelAnimationFrame(this.#frame);
    }
  }

  // ---------------------------------------------------------------- used by the template

  /** @internal */
  protected titleOf(side: MkiLinkMapperSide): string {
    return side === 'source' ? (this.sourcesLabel() ?? this.labels.sources) : (this.targetsLabel() ?? this.labels.targets);
  }

  /** @internal */
  protected isSelected(side: MkiLinkMapperSide, id: MkiLinkMapperId): boolean {
    const selected = this.#selected();
    return selected?.kind === 'item' && selected.side === side && selected.id === id;
  }

  /** @internal What assistive technologies say about an item, after its text. */
  protected describe(side: MkiLinkMapperSide, entry: ItemView): string {
    return this.unavailable()[side].has(entry.id) ? `${entry.state} ${this.labels.unavailable}` : entry.state;
  }

  /** @internal */
  protected onFilter(filter: MkiLinkMapperFilter): void {
    // Setting the filter again also lets go of the items that stayed only because of a change.
    this.#kept.set(NO_ID_SETS);
    if (filter === this.shownFilter()) {
      return;
    }
    if (this.filter() === undefined) {
      this.#ownFilter.set(filter);
    }
    this.filterChange.emit(filter);
  }

  /** @internal */
  protected onListClick(event: MouseEvent): void {
    const hit = this.#hitOf(event);
    if (hit && !this.#skipClick && !this.#fromControl(event, hit.row)) {
      this.#focusCell(hit.row);
      this.#press(hit);
    }
  }

  /** @internal */
  protected onGutterClick(event: MouseEvent): void {
    if (this.#skipClick || cameFrom(event, event.currentTarget as Element, CONTROL)) {
      return;
    }
    const key = this.#canvas?.closest(event.clientX, event.clientY, LINE_REACH);
    const link = this.#links().find((candidate) => keyOf(candidate) === key);
    this.#select(link && link !== this.#selectedLink() ? { kind: 'link', source: link.source, target: link.target } : null);
    if (!this.#element.contains(this.#activeElement())) {
      // The keys that remove a link and clear the selection work from here on.
      this.#element.focus({ preventScroll: true });
    }
  }

  /** @internal */
  protected onRemoveLinksOf(side: MkiLinkMapperSide, id: MkiLinkMapperId): void {
    this.#remove(this.#table().removableOf(side, id));
  }

  /** @internal */
  protected onRemoveLine(): void {
    const line = this.removableLine();
    this.#remove(line ? [line.link] : []);
  }

  /** @internal */
  protected onFocus(event: FocusEvent): void {
    const hit = this.#hitOf(event);
    if (!hit) {
      return;
    }
    this.#visited.update((visited) => ({ ...visited, [hit.side]: hit.id }));
    if (!this.#keepScroll && (event.target as Element).matches(':focus-visible')) {
      this.#scrollTo(hit, 'nearest');
    }
  }

  /** @internal */
  protected onKeydown(event: KeyboardEvent): void {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) {
      return;
    }
    if (!cameFrom(event, this.#element, FIELD) && this.#onKey(event)) {
      event.preventDefault();
      event.stopPropagation();
    }
  }

  // ---------------------------------------------------------------- state

  #listView(side: MkiLinkMapperSide): ListView {
    const table = this.#table();
    const { items } = table.itemsOf(side);
    const changed = this.#changed()[side];
    const stays = this.#originals() ? changed : this.#kept()[side];
    const isUnlinked = ({ id }: { readonly id: MkiLinkMapperId }): boolean => !table.linksOf(side, id).length;
    const shown = this.shownFilter() === 'all' ? items : items.filter((item) => isUnlinked(item) || stays.has(item.id));
    const entries = shown.map(({ id, item, label, detail, disabled }): ItemView => {
      const partners = table.partnersOf(side, id);
      const isChanged = changed.has(id);
      const linked = partners.length ? this.labels.linkedWith(partners.map((partner) => partner.label)) : '';
      return {
        id,
        label,
        detail,
        disabled,
        links: partners.length,
        removable: table.removableOf(side, id).length,
        changed: isChanged,
        state: [linked || this.labels.unlinked, isChanged ? this.labels.changed : ''].filter(Boolean).join(' '),
        tooltip: [label, detail, linked].filter(Boolean).join('\n'),
        context: Object.freeze({
          $implicit: item,
          side,
          partners: Object.freeze(partners.map((partner) => partner.item)),
          changed: isChanged,
        }),
      };
    });
    return {
      side,
      entries,
      places: new Map(entries.map((entry, index) => [entry.id, index])),
      total: items.length,
      unlinked: items.filter(isUnlinked).length,
      empty: entries.length ? null : Object.freeze({ $implicit: side, reason: items.length ? 'all-linked' : 'no-items' }),
    };
  }

  #isShown(side: MkiLinkMapperSide, id: MkiLinkMapperId): boolean {
    return this.lists()[SIDES.indexOf(side)].places.has(id);
  }

  /** Whether the user can select an item, or drag a line from it. */
  #canPick({ side, id }: ItemRef): boolean {
    return this.#isShown(side, id) && !this.#table().itemsOf(side).byId.get(id)!.disabled;
  }

  #labelOf(side: MkiLinkMapperSide, id: MkiLinkMapperId): string {
    return this.#table().itemsOf(side).byId.get(id)?.label ?? '';
  }

  #selectedLink(): MkiLinkMapperLink | undefined {
    const selected = this.#selected();
    return selected?.kind === 'link' ? this.#table().find(selected.source, selected.target) : undefined;
  }

  /** What linking two items of different lists comes to, whichever is given first. */
  #plan(one: ItemRef, other: ItemRef): LinkPlan {
    const [source, target] = one.side === 'source' ? [one, other] : [other, one];
    return this.#table().plan(source.id, target.id, this.#rules());
  }

  /** Brings the state in line with the inputs. */
  #sync(): void {
    const items = [this.#sourceItems(), this.#targetItems()];
    items.forEach(({ duplicates }, index) => {
      if (isDevMode() && duplicates.length && items[index] !== this.#syncedItems[index]) {
        console.warn(
          `mki-link-mapper: identifiers must be unique within a list. Ignored the repeated ${SIDES[index]} items: ${duplicates.join(', ')}`,
        );
      }
    });
    this.#syncedItems = items;

    // Kept up to date, so that nothing changes when the application stops providing the links
    // or the filter.
    const own = this.#own();
    const links = this.#links();
    const pairs = this.#originals()?.pairs ?? own.pairs;
    if (links !== own.links || pairs !== own.pairs) {
      this.#own.set({ links, pairs });
    }
    this.#ownFilter.set(this.shownFilter());
    if (this.filter() !== this.#syncedFilter) {
      this.#syncedFilter = this.filter();
      this.#kept.set(NO_ID_SETS);
    }

    if (this.#selection() && !this.#selected()) {
      this.#selection.set(null);
      // Change detection is running: the application hears about it right after, unless
      // something else is selected by then.
      void Promise.resolve().then(() => {
        if (!this.#destroyed && !this.#selection()) {
          this.selectionChange.emit(null);
        }
      });
    }
    const dragged = this.dragged();
    if (dragged && (this.readonly() || !this.#canPick(dragged))) {
      this.#session?.abandon();
      this.#endDrag();
    }
    this.#announcePending();
  }

  // ---------------------------------------------------------------- what the user does

  #press({ side, id }: ItemRef): void {
    const origin = this.origin();
    if (origin && origin.side !== side) {
      this.#connect(origin, { side, id }, true);
    } else if (this.isSelected(side, id)) {
      this.#select(null);
    } else if (this.#canPick({ side, id })) {
      this.#select({ kind: 'item', side, id });
      this.#revealPartner({ side, id });
    }
  }

  /** The user links two items of different lists, by pressing them or by dragging a line. */
  #connect(from: ItemRef, to: ItemRef, pressed: boolean): void {
    const [source, target] = from.side === 'source' ? [from.id, to.id] : [to.id, from.id];
    const plan = this.#plan(from, to);
    if (plan.kind === 'link') {
      const table = this.#table();
      const replaced = plan.removed.filter((link) => table.isWhole(link)).map((link) => this.#namesOf(link));
      const names = this.#namesOf({ source, target });
      this.#change(
        Object.freeze({ source, target }),
        plan.removed,
        this.labels.announceLinked(names.source, names.target, replaced),
      );
      this.#select(null);
    } else if (plan.kind === 'refused') {
      const names = this.#namesOf({ source, target });
      this.#announce(this.labels.announceRefused(names.source, names.target));
    } else if (pressed) {
      this.#select({ kind: 'link', source, target });
    }
  }

  #remove(links: readonly MkiLinkMapperLink[]): void {
    if (links.length && !this.readonly()) {
      this.#change(null, links, this.labels.announceRemoved(links.length));
    }
  }

  /** Makes a change of the user, or asks the application for it. */
  #change(added: MkiLinkMapperLink | null, removed: readonly MkiLinkMapperLink[], announcement: string): void {
    const table = this.#table();
    const links = table.change(added, removed);
    const edit: MkiLinkMapperEdit = Object.freeze({
      added: added ? Object.freeze([added]) : NO_LINKS,
      removed: Object.freeze([...removed]),
      links,
    });
    this.#kept.update((kept) => withEnds([...edit.added, ...edit.removed], kept));
    const isOwn = this.links() === undefined;
    this.#pending = { edit, text: announcement, asked: isOwn ? null : table };
    if (isOwn) {
      this.#own.update(({ pairs }) => ({ links, pairs: this.#originals()?.pairs ?? pairs }));
    }
    this.linksChange.emit(links);
    // The application can destroy the component as soon as it hears of a change, for example by
    // closing the dialog around it.
    if (!this.#destroyed) {
      this.edit.emit(edit);
    }
  }

  #select(next: Selected | null): void {
    const current = this.#selected();
    if (
      this.#destroyed ||
      current === next ||
      (current?.kind === 'item' && next?.kind === 'item' && current.side === next.side && current.id === next.id) ||
      (current?.kind === 'link' && next?.kind === 'link' && keyOf(current) === keyOf(next))
    ) {
      return;
    }
    this.#selection.set(next);
    if (!next) {
      this.selectionChange.emit(null);
      return;
    }
    // The hint line follows the selection, so it already says what to do next.
    const hint = this.readonly() ? '' : this.hintText();
    const { sources, targets } = this.#table();
    let text: string;
    let selection: unknown;
    if (next.kind === 'item') {
      text = this.labels.announceSelected(this.#labelOf(next.side, next.id));
      selection = { kind: next.side, item: this.#table().itemsOf(next.side).byId.get(next.id)!.item };
    } else {
      const names = this.#namesOf(next);
      text = this.labels.announceLinkSelected(names.source, names.target);
      selection = {
        kind: 'link',
        link: this.#selectedLink(),
        source: sources.byId.get(next.source)!.item,
        target: targets.byId.get(next.target)!.item,
      };
    }
    this.#announce([text, hint].filter(Boolean).join(' '));
    this.selectionChange.emit(Object.freeze(selection) as MkiLinkMapperSelection<S, T>);
  }

  #namesOf(link: { readonly source: MkiLinkMapperId; readonly target: MkiLinkMapperId }): {
    readonly source: string;
    readonly target: string;
  } {
    return { source: this.#labelOf('source', link.source), target: this.#labelOf('target', link.target) };
  }

  #announce(text: string): void {
    this.messages.update(([last]) => [{ id: (last?.id ?? 0) + 1, text }]);
  }

  /**
   * Announces a change once it is shown: with controlled links the application can refuse it. Other
   * items or links end the wait: a link the user wanted to remove can be missing in them anyway.
   */
  #announcePending(): void {
    if (!this.#pending) {
      return;
    }
    const { edit, text, asked } = this.#pending;
    const table = this.#table();
    const sameItems = !asked || SIDES.every((side) => haveSameLabels(table.itemsOf(side), asked.itemsOf(side)));
    const pairs = pairsOf(table.links);
    if (asked && sameItems && pairs === pairsOf(asked.links)) {
      // No answer yet. The arrays can be new ones with the same content.
      return;
    }
    this.#pending = null;
    if (sameItems && pairs === pairsOf(edit.links)) {
      this.#announce(text);
    }
  }

  // ---------------------------------------------------------------- keyboard

  /** Acts on a key. Returns whether it did. */
  #onKey(event: KeyboardEvent): boolean {
    const { key } = event;
    if (key === 'Escape') {
      const cleared = !!this.#selected();
      this.#select(null);
      return cleared;
    }
    const hit = this.#hitOf(event);
    const remove = hit && this.#removeControlOf(hit.row);
    const onRemove = !!remove && event.target === remove;
    // The other controls in an item have keys of their own.
    const onItem = !!hit && !this.#fromControl(event, hit.row);
    if (key === 'Delete' || key === 'Backspace') {
      const link = this.#selectedLink();
      const table = this.#table();
      const links = link
        ? [link].filter((one) => table.isRemovable(one))
        : hit && (onItem || onRemove)
          ? table.removableOf(hit.side, hit.id)
          : [];
      this.#remove(links);
      return links.length > 0 && !this.readonly();
    }
    if (!hit || (!onItem && !onRemove)) {
      return false;
    }
    const last = this.#view(hit.side).entries.length - 1;
    switch (key) {
      case 'ArrowDown':
        return this.#focusItem(hit.side, Math.min(hit.index + 1, last));
      case 'ArrowUp':
        return this.#focusItem(hit.side, Math.max(hit.index - 1, 0));
      case 'Home':
        return this.#focusItem(hit.side, 0);
      case 'End':
        return this.#focusItem(hit.side, last);
      case 'ArrowLeft':
      case 'ArrowRight': {
        const forward = (key === 'ArrowRight') !== this.#isRtl();
        if (forward ? !(onItem && remove) : !onRemove) {
          return false;
        }
        if (forward) {
          remove!.focus({ preventScroll: true });
        } else {
          this.#focusCell(hit.row);
        }
        return true;
      }
      case 'Enter':
      case ' ':
        // On the remove control the browser turns the key into a click.
        if (onItem && !event.repeat) {
          this.#press(hit);
        }
        return onItem;
      default:
        return onItem && key.length === 1 && this.#typeahead(hit, key);
    }
  }

  /** Typing characters goes to the next item whose label starts with them. */
  #typeahead({ side, index }: Hit, character: string): boolean {
    const now = Date.now();
    this.#typed = now - this.#typedAt > TYPEAHEAD_MS ? character : this.#typed + character;
    this.#typedAt = now;
    const typed = this.#typed.toLocaleLowerCase();
    // The same character again and again goes through the items that start with it.
    const text = [...typed].every((one) => one === typed[0]) ? typed[0] : typed;
    const { entries } = this.#view(side);
    // A longer text keeps the current item while it matches; a single character moves on.
    const start = text.length > 1 ? index : index + 1;
    const found = entries
      .map((_, offset) => (start + offset) % entries.length)
      .find((candidate) => entries[candidate].label.toLocaleLowerCase().startsWith(text));
    return found === undefined || this.#focusItem(side, found);
  }

  // ---------------------------------------------------------------- focus

  #focusItem(side: MkiLinkMapperSide, index: number): boolean {
    const row = this.#list(side).children[index];
    if (row) {
      this.#focusCell(row as HTMLElement);
    }
    return true;
  }

  #focusCell(row: HTMLElement): void {
    const cell = row.firstElementChild as HTMLElement;
    if (cell !== this.#activeElement()) {
      cell.focus({ preventScroll: true });
    }
  }

  /** What has the focus. A shadow root only knows of the elements inside it; the document names the others. */
  #activeElement(): Element | null {
    const root = this.#element.getRootNode() as Document | ShadowRoot;
    return root.activeElement ?? this.#element.ownerDocument.activeElement;
  }

  /** Remembers what has the focus, in case it goes away with the next rendering. */
  #markFocus(): void {
    this.#focusMark = null;
    const element = this.#canvas ? (this.#activeElement() as HTMLElement | null) : null;
    if (!element || !this.#element.contains(element)) {
      return;
    }
    if (this.#removable && element === this.lineRemove()?.nativeElement) {
      this.#focusMark = { element, side: 'source', id: this.#removable.source };
      return;
    }
    const hit = this.#hitAt(element);
    this.#focusMark = hit && { element, side: hit.side, id: hit.id };
  }

  /** Gives the focus a new place when what had it went away with the last rendering. */
  #rescueFocus(before: readonly ListView[]): void {
    const mark = this.#focusMark;
    this.#focusMark = null;
    const active = this.#activeElement();
    // Something else can have taken the focus in the meantime, for example a dialog.
    if (!mark || (active && active !== this.#element.ownerDocument.body)) {
      return;
    }
    if (mark.element.isConnected) {
      // Its item moved to another place in the list.
      mark.element.focus({ preventScroll: true });
      if (this.#activeElement() === mark.element) {
        return;
      }
    }
    const place = this.#closestPlace(mark, before[SIDES.indexOf(mark.side)]);
    if (place === null) {
      this.#element.focus({ preventScroll: true });
    } else {
      this.#focusItem(mark.side, place);
    }
  }

  /** The place of an item, or of the closest one to it that is still shown. */
  #closestPlace({ side, id }: ItemRef, before: ListView): number | null {
    const { entries, places } = this.#view(side);
    const from = before.places.get(id) ?? 0;
    for (let distance = 0; distance < before.entries.length; distance++) {
      for (const index of [from + distance, from - distance]) {
        const place = places.get(before.entries[index]?.id);
        if (place !== undefined) {
          return place;
        }
      }
    }
    return entries.length ? Math.min(from, entries.length - 1) : null;
  }

  // ---------------------------------------------------------------- finding things in the document

  #list(side: MkiLinkMapperSide): HTMLElement {
    return this.listElements()[SIDES.indexOf(side)].nativeElement;
  }

  /** A list as it is in the document. */
  #view(side: MkiLinkMapperSide): ListView {
    return this.#rendered[SIDES.indexOf(side)];
  }

  #removeControlOf(row: HTMLElement): HTMLElement | null {
    return row.querySelector<HTMLElement>(':scope > [role="gridcell"] > .mki-link-mapper-item-remove');
  }

  /** The item an element lies in. */
  #hitAt(element: Element | null): Hit | null {
    for (let row = element as HTMLElement | null; row && row !== this.#element; row = row.parentElement) {
      const side = SIDES.find((candidate) => this.#list(candidate) === row!.parentElement);
      if (side) {
        const index = Array.prototype.indexOf.call(this.#list(side).children, row);
        const entry = this.#view(side).entries[index];
        return entry ? { side, id: entry.id, index, row } : null;
      }
    }
    return null;
  }

  /** The item an event happened in. */
  #hitOf(event: Event): Hit | null {
    // A handler inside a template can have taken the target out of the document since.
    const inside = event.composedPath().find((node) => this.#element.contains(node as Node));
    return this.#hitAt((inside as Element | undefined) ?? null);
  }

  /** Whether an event belongs to a control inside an item rather than to the item. */
  #fromControl(event: Event, row: HTMLElement): boolean {
    // The content of the item can be focused, but it is the item.
    const cell = row.firstElementChild!;
    return cameFrom(event, event.composedPath().includes(cell) ? cell : row, CONTROL);
  }

  #isRtl(): boolean {
    return this.#element.ownerDocument.defaultView?.getComputedStyle(this.#element).direction === 'rtl';
  }

  /**
   * Whether the `dir` attributes around the component give it another direction than at the last
   * pass: the lists change places then, and none of them changes its size. The browser answers
   * this from the attributes alone, without working out styles.
   */
  #directionMoved(): boolean {
    if (!this.#directionHintKnown) {
      return false;
    }
    let hint: boolean;
    try {
      hint = this.#element.matches(':dir(rtl)');
    } catch {
      // A browser without :dir(). The anchors are still measured whenever something else changes.
      this.#directionHintKnown = false;
      return false;
    }
    const moved = this.#directionHint !== null && hint !== this.#directionHint;
    this.#directionHint = hint;
    return moved;
  }

  // ---------------------------------------------------------------- scrolling

  /** Where an item lies, counted from the top of the visible part of its list. */
  #extentOf({ side, row }: Hit): { readonly top: number; readonly bottom: number; readonly view: number } {
    const list = this.#list(side);
    const box = list.getBoundingClientRect();
    const item = row.getBoundingClientRect();
    const scale = box.height / list.offsetHeight || 1;
    const top = (item.top - box.top) / scale - list.clientTop;
    return { top, bottom: top + item.height / scale, view: list.clientHeight };
  }

  /** Brings an item into view by scrolling its list. Nothing else moves. */
  #scrollTo(hit: Hit, place: 'nearest' | 'center'): void {
    const { top, bottom, view } = this.#extentOf(hit);
    let distance = 0;
    if (place === 'center') {
      distance = (top + bottom - view) / 2;
    } else if (top < 0 || bottom - top > view) {
      distance = top;
    } else if (bottom > view) {
      distance = bottom - view;
    }
    if (distance) {
      const list = this.#list(hit.side);
      const animate = place === 'center' && !this.#motionQuery?.matches;
      list.scrollTo({ top: list.scrollTop + distance, behavior: animate ? 'smooth' : 'instant' });
    }
  }

  /** Scrolls the other list to the first partner of an item, unless one of them is in view. */
  #revealPartner({ side, id }: ItemRef): void {
    const other = otherSide(side);
    const rows = this.#list(other).children;
    const { places } = this.#view(other);
    const partners = this.#table()
      .partnersOf(side, id)
      .filter((partner) => places.has(partner.id))
      .map((partner): Hit => {
        const index = places.get(partner.id)!;
        return { side: other, id: partner.id, index, row: rows[index] as HTMLElement };
      });
    const isInView = (hit: Hit): boolean => {
      const { top, bottom, view } = this.#extentOf(hit);
      // The browser may lay out an item at a part of a pixel.
      return top > -1 && bottom < view + 1;
    };
    if (partners.length && !partners.some(isInView)) {
      this.#scrollTo(partners[0], 'center');
    }
  }

  // ---------------------------------------------------------------- the lines

  readonly #onScroll = (): void => {
    // The browser can still send the event of the last step after the component has gone.
    if (!this.#destroyed) {
      this.#draw();
    }
  };

  readonly #onResize = (): void => {
    this.#measureDue = true;
    this.#draw();
  };

  readonly #onHover = (event: PointerEvent): void => {
    // A finger does not hover, and on the remove control a press does not select a line.
    const hovers = event.pointerType !== 'touch' && !cameFrom(event, event.currentTarget as Element, CONTROL);
    this.#hover = hovers ? { x: event.clientX, y: event.clientY } : null;
    this.#markNear();
  };

  readonly #onHoverEnd = (): void => {
    this.#hover = null;
    this.#markNear();
  };

  #observeItems(): void {
    if (!this.#resizeObserver) {
      return;
    }
    const rows = new Set(SIDES.flatMap((side) => Array.from(this.#list(side).children)));
    for (const row of this.#observed) {
      if (!rows.has(row)) {
        this.#resizeObserver.unobserve(row);
        this.#observed.delete(row);
      }
    }
    for (const row of rows) {
      if (!this.#observed.has(row)) {
        this.#resizeObserver.observe(row);
        this.#observed.add(row);
      }
    }
  }

  /** Draws everything that lies over the gutter, for the lists as they are in the document. */
  #draw(): void {
    const canvas = this.#canvas!;
    const button = this.lineRemove()?.nativeElement;
    // Read before anything is written, so that the browser lays out the page once.
    const width = button?.offsetWidth ?? 0;
    const height = button?.offsetHeight ?? 0;
    if (this.#measureDue) {
      this.#measureDue = false;
      canvas.measure();
    }
    canvas.draw(this.#drawn);
    if (button && this.#removable) {
      const middle = canvas.middleOf(keyOf(this.#removable), height / 2);
      if (middle) {
        button.style.left = `${middle.x - width / 2}px`;
        button.style.top = `${middle.y - height / 2}px`;
      } else if (button === this.#activeElement()) {
        this.#leaveLine(this.#removable);
      }
      button.style.visibility = middle ? '' : 'hidden';
    }
    this.#markNear();
    this.#followPointer();
  }

  /** The line with the focused remove control was scrolled out of view: its source item takes the focus. */
  #leaveLine(link: MkiLinkMapperLink): void {
    this.#keepScroll = true;
    this.#focusItem('source', this.#view('source').places.get(link.source)!);
    this.#keepScroll = false;
  }

  #markNear(): void {
    const hover = this.dragged() ? null : this.#hover;
    this.#canvas!.markNear(hover && this.#canvas!.closest(hover.x, hover.y, LINE_REACH));
  }

  // ---------------------------------------------------------------- dragging

  readonly #onPointerDown = (event: PointerEvent): void => {
    this.#skipClick = false;
    if (event.button !== 0 || !event.isPrimary || this.readonly()) {
      return;
    }
    if (this.#session?.dragging && this.#session.pointerType !== event.pointerType) {
      // One line at a time.
      return;
    }
    const hit = this.#hitOf(event);
    if (!hit || !this.#canPick(hit) || this.#fromControl(event, hit.row)) {
      return;
    }
    this.#session?.dispose();
    const { side, id } = hit;
    this.#session = trackDrag(event, this.#list(side), this.body().nativeElement, this.#zone, {
      start: (x, y) => {
        if (this.readonly() || !this.#canPick({ side, id })) {
          return false;
        }
        this.#pointer = { x, y };
        this.#skipClick = true;
        this.dragged.set({ side, id });
        this.#select(null);
        this.#changeDetector.markForCheck();
        return true;
      },
      move: (x, y) => {
        this.#pointer = { x, y };
        this.#followPointer();
      },
      end: (commit) => {
        const partner = commit ? this.#partnerUnderPointer() : null;
        this.#endDrag();
        if (partner) {
          this.#connect({ side, id }, partner, false);
        }
      },
      released: () => {
        this.#session = null;
        // The browser sends the click right after the release.
        setTimeout(() => (this.#skipClick = false));
      },
    });
  };

  /**
   * Keeps the gesture while a finger draws a line. `touch-action` alone does not: iOS Safari starts
   * to scroll as soon as the finger has moved a little along the list, however far it has gone
   * across, and cancels the pointer. Two fingers still zoom the page.
   */
  readonly #onTouchMove = (event: TouchEvent): void => {
    if (this.#session?.dragging && event.touches.length === 1 && event.cancelable) {
      event.preventDefault();
    }
  };

  #endDrag(): void {
    this.dragged.set(null);
    this.#canvas!.clearLoose();
    this.#markDrop(null);
    if (this.#frame) {
      this.#element.ownerDocument.defaultView!.cancelAnimationFrame(this.#frame);
    }
    this.#frame = this.#frameTime = this.#rest = 0;
    this.#changeDetector.markForCheck();
  }

  /** The item of the other list under the pointer of a drag. */
  #partnerUnderPointer(): Hit | null {
    // Neither method exists when an ancestor was taken out of the document during the drag.
    const root = this.#element.getRootNode() as Partial<Document | ShadowRoot>;
    const hit = this.#hitAt(root.elementFromPoint?.(this.#pointer.x, this.#pointer.y) ?? null);
    return hit && hit.side !== this.dragged()?.side ? hit : null;
  }

  /** Shows where a drag has got to. */
  #followPointer(): void {
    const dragged = this.dragged();
    if (!dragged) {
      return;
    }
    const { x, y } = this.#pointer;
    const under = this.#partnerUnderPointer();
    const partner = under && this.#plan(dragged, under).kind === 'link' ? under : null;
    const place = this.#view(dragged.side).places.get(dragged.id) ?? -1;
    this.#canvas!.drawLoose(dragged.side, place, partner?.index ?? -1, x, y);
    this.#markDrop(partner?.row ?? null);
    if (!this.#frame) {
      if (this.#edgeSpeed(dragged)) {
        this.#zone.runOutsideAngular(() => {
          this.#frame = this.#element.ownerDocument.defaultView!.requestAnimationFrame(this.#onFrame);
        });
      } else {
        this.#frameTime = this.#rest = 0;
      }
    }
  }

  #markDrop(row: HTMLElement | null): void {
    if (row !== this.#drop) {
      this.#drop?.removeAttribute('data-drop');
      row?.setAttribute('data-drop', '');
      this.#drop = row;
    }
  }

  /**
   * How fast the other list has to scroll for the pointer to get further, in pixels per second.
   * Zero unless the pointer is over the list near an edge with something behind it.
   */
  #edgeSpeed(dragged: ItemRef): number {
    const list = this.#list(otherSide(dragged.side));
    const box = list.getBoundingClientRect();
    const { x, y } = this.#pointer;
    if (x < box.left || x > box.right || y < box.top || y > box.bottom) {
      return 0;
    }
    const reach = Math.min(EDGE, box.height / 4);
    const above = box.top + reach - y;
    const below = y - box.bottom + reach;
    if (above > 0 && list.scrollTop > 0) {
      return (-EDGE_SPEED * above) / reach;
    }
    return below > 0 && list.scrollTop + list.clientHeight < list.scrollHeight - 1 ? (EDGE_SPEED * below) / reach : 0;
  }

  readonly #onFrame = (time: number): void => {
    this.#frame = 0;
    const dragged = this.dragged();
    const speed = dragged && this.#edgeSpeed(dragged);
    if (speed) {
      const list = this.#list(otherSide(dragged.side));
      const elapsed = this.#frameTime ? Math.min(time - this.#frameTime, 100) : 16;
      const from = list.scrollTop;
      const distance = this.#rest + (speed * elapsed) / 1000;
      list.scrollTo({ top: from + distance, behavior: 'instant' });
      this.#rest = distance - (list.scrollTop - from);
      this.#frameTime = time;
      // The lines and the item under the resting pointer, and the next step.
      this.#draw();
    }
  };
}
