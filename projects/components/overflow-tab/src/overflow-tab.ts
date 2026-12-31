import { MediaMatcher } from '@angular/cdk/layout';
import { Overlay, OverlayRef } from '@angular/cdk/overlay';
import { Platform } from '@angular/cdk/platform';
import { TemplatePortal } from '@angular/cdk/portal';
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
  TemplateRef,
  ViewContainerRef,
  computed,
  contentChild,
  inject,
  input,
  isDevMode,
  output,
  signal,
  viewChild,
} from '@angular/core';

import { MKI_OVERFLOW_TAB_CONFIG } from './config';
import { MkiOverflowTabLabels } from './core/labels';
import {
  MkiOverflowTabForm,
  MkiOverflowTabLayoutContext,
  MkiOverflowTabStrategy,
  decideForms,
  plannedWidth,
} from './core/layout';
import { OverflowTab, firstSelectableTab, readOverflowTabs, selectableTab, takeOverTab } from './core/tabs';
import {
  MkiOverflowTabActivation,
  MkiOverflowTabEdgeButtons,
  MkiOverflowTabId,
  MkiOverflowTabItems,
} from './core/types';
import { MkiOverflowTabIconContext, MkiOverflowTabIconTemplate } from './templates';

/** @internal A tab as the template draws it. */
export interface OverflowTabView {
  readonly tab: OverflowTab;
  readonly form: MkiOverflowTabForm;
  readonly selected: boolean;
  /** The one tab of the strip that is in the Tab order. */
  readonly tabbable: boolean;
  readonly elementId: string;
  /** The accessible name, when it is more than the label. */
  readonly name: string | null;
  readonly iconText: string | null;
  readonly iconTemplate: TemplateRef<unknown> | null;
  readonly iconContext: MkiOverflowTabIconContext;
}

/** What was measured last. Widths are CSS pixels, fractions included. */
interface StripMeasure {
  readonly available: number;
  readonly gap: number;
  readonly more: number;
  /** For every tab: its width without the label part, and with the label part at its natural width. */
  readonly sizes: ReadonlyMap<MkiOverflowTabId, { readonly full: number; readonly compact: number }>;
}

type Forms = ReadonlyMap<MkiOverflowTabId, MkiOverflowTabForm>;

const NO_FORMS: Forms = new Map();

/** Sizes that differ by less than this are the same size: sub-pixel noise must not cause work. */
const SAME_SIZE = 0.25;

/** A scroll position this close to an end counts as that end. */
const AT_EDGE = 1;

const CHEVRON_LEFT = 'M10 3 5 8l5 5';
const CHEVRON_RIGHT = 'M6 3l5 5-5 5';

let nextStripId = 0;

const pixels = (value: string): number => parseFloat(value) || 0;

/** A transition of a color changes no size. */
const changesNoSize = (property: string | undefined): boolean => /color$/.test(property ?? '');

/**
 * Whether a transition that can change a size is running on the element or inside it: a tab
 * may then be on its way from one form to the other.
 */
function inTransition(element: Element): boolean {
  return !!element
    .getAnimations?.({ subtree: true })
    .some(
      (animation) =>
        animation.playState === 'running' &&
        'transitionProperty' in animation &&
        !changesNoSize((animation as CSSTransition).transitionProperty),
    );
}

function sameMeasure(a: StripMeasure, b: StripMeasure): boolean {
  if (
    Math.abs(a.available - b.available) > SAME_SIZE ||
    Math.abs(a.gap - b.gap) > SAME_SIZE ||
    Math.abs(a.more - b.more) > SAME_SIZE ||
    a.sizes.size !== b.sizes.size
  ) {
    return false;
  }
  for (const [id, size] of a.sizes) {
    const other = b.sizes.get(id);
    if (!other || Math.abs(size.full - other.full) > SAME_SIZE || Math.abs(size.compact - other.compact) > SAME_SIZE) {
      return false;
    }
  }
  return true;
}

/**
 * A strip of tabs that adapts to its width. Give it tabs and it shows them; everything else is
 * optional.
 *
 * ```html
 * <mki-overflow-tab [tabs]="tabs" [(selected)]="view" />
 * ```
 *
 * When the tabs do not fit, a strategy decides what happens: by default the tabs give up their
 * labels in steps and keep their icons (`compactOverflow()`); `slideOverflow()` keeps every
 * tab as it is and lets the strip slide; `menuOverflow()` moves the tabs that do not fit into
 * a menu. Whatever the strategy, a strip whose tabs still do not fit slides.
 *
 * The strip draws the tabs only. The application shows the view of the selected tab.
 */
@Component({
  selector: 'mki-overflow-tab',
  exportAs: 'mkiOverflowTab',
  imports: [NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (edgeButtonsShown()) {
      <button
        #edgeStart
        type="button"
        class="mki-overflow-tab-edge"
        data-edge="start"
        tabindex="-1"
        style="visibility: hidden"
        [attr.aria-label]="labels.edgeStart"
        (mousedown)="$event.preventDefault()"
        (click)="onEdge(-1)"
      >
        <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
          <path [attr.d]="chevron('start')" />
        </svg>
      </button>
    }
    <!-- The two inline styles are what sliding needs: one row that does not wrap, and scrolling along it. -->
    <div
      #list
      class="mki-overflow-tab-list"
      role="tablist"
      style="white-space: nowrap; overflow-x: auto"
      [attr.aria-label]="label() || null"
      (keydown)="onKeydown($event)"
      (focusin)="onFocusIn($event)"
    >
      @for (view of views(); track view.tab.id) {
        <!-- A tab that is in the menu stays here, out of sight and out of the layout, so its size can be measured. -->
        <button
          type="button"
          role="tab"
          class="mki-overflow-tab-item"
          [attr.id]="view.elementId"
          [attr.aria-selected]="view.selected"
          [attr.aria-disabled]="view.tab.disabled ? 'true' : null"
          [attr.aria-controls]="view.selected ? panelId() : null"
          [attr.aria-label]="view.name"
          [attr.aria-hidden]="view.form === 'menu' ? 'true' : null"
          [attr.tabindex]="view.tabbable ? 0 : -1"
          [attr.title]="view.form === 'compact' ? view.tab.label : null"
          [attr.data-selected]="view.selected ? '' : null"
          [attr.data-disabled]="view.tab.disabled ? '' : null"
          [attr.data-compact]="view.form === 'compact' ? '' : null"
          [style.position]="view.form === 'menu' ? 'fixed' : null"
          [style.visibility]="view.form === 'menu' ? 'hidden' : null"
          (click)="onTabClick(view)"
        >
          @if (view.iconTemplate; as template) {
            <span class="mki-overflow-tab-icon" aria-hidden="true"><ng-container *ngTemplateOutlet="template; context: view.iconContext" /></span>
          } @else if (view.iconText !== null) {
            <span class="mki-overflow-tab-icon" aria-hidden="true">{{ view.iconText }}</span>
          }
          <span class="mki-overflow-tab-label">{{ view.tab.label }}</span>
          @if (view.tab.badge !== null) {
            <!-- bdi: a text of digits and signs keeps its order in a right-to-left context ("99+" is not drawn as "+99"). -->
            <span class="mki-overflow-tab-badge"><bdi>{{ view.tab.badge }}</bdi></span>
          }
        </button>
      }
    </div>
    @if (edgeButtonsShown()) {
      <button
        #edgeEnd
        type="button"
        class="mki-overflow-tab-edge"
        data-edge="end"
        tabindex="-1"
        style="visibility: hidden"
        [attr.aria-label]="labels.edgeEnd"
        (mousedown)="$event.preventDefault()"
        (click)="onEdge(1)"
      >
        <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
          <path [attr.d]="chevron('end')" />
        </svg>
      </button>
    }
    <!-- While no tab is in the menu the more control is out of sight and out of the layout, and still measured. -->
    <button
      #more
      type="button"
      class="mki-overflow-tab-more"
      aria-haspopup="menu"
      [attr.aria-expanded]="menuOpen()"
      [attr.aria-label]="labels.more(menuCount())"
      [attr.aria-hidden]="menuCount() ? null : 'true'"
      [attr.tabindex]="menuCount() ? null : -1"
      [attr.data-open]="menuOpen() ? '' : null"
      [style.position]="menuCount() ? null : 'fixed'"
      [style.visibility]="menuCount() ? null : 'hidden'"
      (click)="toggleMenu()"
    >
      <span class="mki-overflow-tab-more-count" aria-hidden="true"><bdi>{{ labels.moreCount(menuCount()) }}</bdi></span>
    </button>
    <ng-template #menuTemplate>
      <div class="mki-overflow-tab-menu" role="menu" tabindex="-1" [attr.aria-label]="labels.menu" (keydown)="onMenuKeydown($event)">
        @for (view of menuViews(); track view.tab.id) {
          <button
            type="button"
            role="menuitem"
            class="mki-overflow-tab-menu-item"
            tabindex="-1"
            [attr.aria-disabled]="view.tab.disabled ? 'true' : null"
            [attr.aria-label]="view.name"
            (click)="onMenuChoose(view)"
          >
            @if (view.iconTemplate; as template) {
              <span class="mki-overflow-tab-icon" aria-hidden="true"><ng-container *ngTemplateOutlet="template; context: view.iconContext" /></span>
            } @else if (view.iconText !== null) {
              <span class="mki-overflow-tab-icon" aria-hidden="true">{{ view.iconText }}</span>
            }
            <span class="mki-overflow-tab-label">{{ view.tab.label }}</span>
            @if (view.tab.badge !== null) {
              <span class="mki-overflow-tab-badge"><bdi>{{ view.tab.badge }}</bdi></span>
            }
          </button>
        }
      </div>
    </ng-template>
  `,
  host: { class: 'mki-overflow-tab' },
})
export class MkiOverflowTab implements AfterContentChecked, AfterViewInit, AfterViewChecked, OnDestroy {
  // ---------------------------------------------------------------- inputs

  /** The tabs, in the order they are shown. */
  readonly tabs = input<MkiOverflowTabItems | null | undefined>();
  /**
   * The identifier of the selected tab, when the application controls the selection: the strip
   * then shows this tab as selected and nothing else, and `null` or an identifier that cannot be
   * selected shows none. Leave it out and the strip manages the selection itself.
   */
  readonly selected = input<MkiOverflowTabId | null | undefined>();
  /** The strategy that makes the layout plan. Default: the config, ultimately `compactOverflow()`. */
  readonly overflow = input<MkiOverflowTabStrategy | undefined>();
  /** When the edge buttons appear. Default: the config, ultimately `'auto'`. */
  readonly edgeButtons = input<MkiOverflowTabEdgeButtons | undefined>();
  /** What moving to a tab with the keyboard does. Default: the config, ultimately `'auto'`. */
  readonly activation = input<MkiOverflowTabActivation | undefined>();
  /** Accessible name of the strip. */
  readonly label = input<string | undefined>();

  // ---------------------------------------------------------------- outputs

  /**
   * The selection changed, or the user asked for a change while the application controls the
   * selection. Carries the identifier of the tab, or `null` when no tab is left to select.
   */
  readonly selectedChange = output<MkiOverflowTabId | null>();

  // ---------------------------------------------------------------- internals

  readonly #config = inject(MKI_OVERFLOW_TAB_CONFIG);
  readonly #zone = inject(NgZone);
  readonly #overlay = inject(Overlay);
  readonly #media = inject(MediaMatcher);
  readonly #viewContainer = inject(ViewContainerRef);
  readonly #changeDetector = inject(ChangeDetectorRef);
  readonly #element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  readonly #isBrowser = inject(Platform).isBrowser;
  readonly #uid = `mki-overflow-tab-${nextStripId++}`;

  readonly #hoverQuery = this.#isBrowser ? this.#media.matchMedia('(any-hover: hover)') : null;
  readonly #motionQuery = this.#isBrowser ? this.#media.matchMedia('(prefers-reduced-motion: reduce)') : null;

  readonly #list = computed(() => readOverflowTabs(this.tabs()));
  readonly #tabs = computed(() => this.#list().tabs);
  readonly #selectedId = signal<MkiOverflowTabId | null>(null);
  readonly #forms = signal<Forms>(NO_FORMS);
  readonly #panelId = signal<string | null>(null);
  readonly #hover = signal(this.#hoverQuery?.matches ?? false);
  readonly #rtl = signal(false);

  /** The element identifiers of the tabs. A tab keeps its identifier for as long as it exists. */
  readonly #elementIds = new Map<MkiOverflowTabId, string>();
  #nextElementId = 0;

  // What the last pass over the inputs saw.
  #synced = false;
  #syncedTabs: readonly OverflowTab[] | null = null;
  #syncedSelected: MkiOverflowTabId | null | undefined;
  #syncedStrategy: MkiOverflowTabStrategy | null = null;
  #syncedIcon: MkiOverflowTabIconTemplate | undefined;

  // What is drawn, and what still has to be done after drawing.
  #measure: StripMeasure | null = null;
  /** Whether the plan in use is known to fit: the strip then slides only for as long as an animation needs. */
  #fits = false;
  #measureDue = false;
  #edgesDue = false;
  #revealDue = false;
  #shownForms: Forms | null = null;
  #shownSelected: MkiOverflowTabId | null = null;
  #shownTabs: readonly OverflowTab[] | null = null;
  #shownEdgeButtons = false;
  #ready = false;
  #destroyed = false;
  #pendingFocus: MkiOverflowTabId | null = null;
  /** What the `dir` attributes around the strip said at the last pass, and whether the browser can be asked. */
  #directionHint: boolean | null = null;
  #directionHintKnown = true;

  #menuRef: OverlayRef | null = null;
  #resizeObserver: ResizeObserver | null = null;
  #listened: HTMLElement | null = null;
  #frame = 0;

  /** @internal The strip-wide icon template, when the application placed one inside the strip. */
  protected readonly iconTemplate = contentChild(MkiOverflowTabIconTemplate);

  /** @internal */
  protected readonly list = viewChild.required<ElementRef<HTMLElement>>('list');
  /** @internal */
  protected readonly more = viewChild.required<ElementRef<HTMLElement>>('more');
  /** @internal */
  protected readonly edgeStart = viewChild<ElementRef<HTMLElement>>('edgeStart');
  /** @internal */
  protected readonly edgeEnd = viewChild<ElementRef<HTMLElement>>('edgeEnd');
  /** @internal */
  protected readonly menuTemplate = viewChild.required<TemplateRef<unknown>>('menuTemplate');

  /** @internal The texts of this strip, as configured. Frozen. */
  protected readonly labels: MkiOverflowTabLabels = this.#config.labels;

  /** @internal */
  protected readonly menuOpen = signal(false);

  /** @internal */
  protected readonly panelId = this.#panelId.asReadonly();

  /** @internal Whether the edge buttons exist. Each one shows only while tabs lie beyond its edge. */
  protected readonly edgeButtonsShown = computed(() => {
    const setting = this.edgeButtons() ?? this.#config.edgeButtons;
    return setting === 'always' || (setting !== 'never' && this.#hover());
  });

  /** @internal Every tab, in the order of the list, with the form the plan gives it. */
  protected readonly views = computed<readonly OverflowTabView[]>(() => {
    const tabs = this.#tabs();
    const forms = this.#forms();
    const selected = this.#selectedId();
    const stripIcon = this.iconTemplate()?.template ?? null;
    const formOf = (tab: OverflowTab): MkiOverflowTabForm => forms.get(tab.id) ?? 'full';
    // In the Tab order: the selected tab, or the first tab that can be selected when none is.
    const tabbable = selectableTab(tabs, selected) ?? tabs.find((tab) => !tab.disabled && formOf(tab) !== 'menu');
    return tabs.map((tab): OverflowTabView => {
      const isSelected = tab.id === selected;
      const ownTemplate = tab.icon instanceof TemplateRef ? (tab.icon as TemplateRef<unknown>) : null;
      const iconTemplate = ownTemplate ?? stripIcon;
      return {
        tab,
        form: formOf(tab),
        selected: isSelected,
        tabbable: tab === tabbable,
        elementId: this.#elementId(tab.id),
        name: tab.ariaLabel ?? (tab.badge !== null ? `${tab.label} ${tab.badge}` : null),
        iconText: !iconTemplate && typeof tab.icon === 'string' && tab.icon !== '' ? tab.icon : null,
        iconTemplate,
        iconContext: Object.freeze({ $implicit: tab.item, selected: isSelected }),
      };
    });
  });

  /** @internal The tabs the plan puts in the menu. */
  protected readonly menuViews = computed(() => this.views().filter((view) => view.form === 'menu'));

  /** @internal */
  protected readonly menuCount = computed(() => this.menuViews().length);

  /** @internal The element identifier of the selected tab. Used by the panel directive. */
  readonly _selectedElementId = computed(() => {
    const selected = this.#selectedId();
    return selected === null ? null : this.#elementId(selected);
  });

  // ---------------------------------------------------------------- lifecycle

  ngAfterContentChecked(): void {
    // The one place where a change detection pass brings the state in line with the inputs:
    // the inputs are set, the icon template placed inside the strip is known, and the strip
    // itself is rendered only after this.
    this.#sync();
  }

  ngAfterViewInit(): void {
    if (!this.#isBrowser) {
      return;
    }
    const list = this.list().nativeElement;
    const view = list.ownerDocument.defaultView;
    this.#listened = list;
    // None of these may cause a change detection pass of the application by itself.
    this.#zone.runOutsideAngular(() => {
      list.addEventListener('scroll', this.#onScroll, { passive: true });
      list.addEventListener('wheel', this.#onWheel, { passive: false });
      list.addEventListener('transitionend', this.#onSettled);
      list.addEventListener('transitioncancel', this.#onSettled);
      this.#hoverQuery?.addEventListener?.('change', this.#onHover);
      list.ownerDocument.fonts?.addEventListener?.('loadingdone', this.#onFonts);
      if (view?.ResizeObserver) {
        this.#resizeObserver = new view.ResizeObserver(this.#onResize);
      }
    });
    this.#measureDue = true;
  }

  ngAfterViewChecked(): void {
    if (!this.#isBrowser || this.#destroyed) {
      return;
    }
    const rtl = this.#rtl();
    if (this.#directionMoved()) {
      // The tabs run the other way now: the edges and the place of the selected tab are new.
      this.#readDirection();
      this.#edgesDue = true;
      this.#revealDue = true;
    }
    let planChanged = false;
    if (this.#measureDue) {
      this.#measureDue = false;
      planChanged = this.#measureAndPlan();
    }
    if (planChanged || rtl !== this.#rtl()) {
      // Before the browser paints: a plan that does not fit is never shown.
      this.#changeDetector.detectChanges();
    }
    this.#afterRender();
  }

  ngOnDestroy(): void {
    this.#destroyed = true;
    this.#closeMenu(false);
    this.#resizeObserver?.disconnect();
    this.#hoverQuery?.removeEventListener?.('change', this.#onHover);
    const list = this.#listened;
    if (list) {
      list.removeEventListener('scroll', this.#onScroll);
      list.removeEventListener('wheel', this.#onWheel);
      list.removeEventListener('transitionend', this.#onSettled);
      list.removeEventListener('transitioncancel', this.#onSettled);
      list.ownerDocument.fonts?.removeEventListener?.('loadingdone', this.#onFonts);
      if (this.#frame) {
        list.ownerDocument.defaultView?.cancelAnimationFrame(this.#frame);
      }
    }
  }

  // ---------------------------------------------------------------- used by the panel directive

  /** @internal Ties an element that holds the view to this strip, or releases it. */
  _setPanel(id: string, tied: boolean): void {
    if (tied) {
      this.#panelId.set(id);
    } else if (this.#panelId() === id) {
      this.#panelId.set(null);
    }
  }

  // ---------------------------------------------------------------- used by the template

  /** @internal */
  protected chevron(edge: 'start' | 'end'): string {
    return (edge === 'start') !== this.#rtl() ? CHEVRON_LEFT : CHEVRON_RIGHT;
  }

  /** @internal */
  protected onTabClick(view: OverflowTabView): void {
    this.#pendingFocus = null;
    this.#request(view.tab);
  }

  /** @internal */
  protected onKeydown(event: KeyboardEvent): void {
    this.#pendingFocus = null;
    if (event.altKey || event.ctrlKey || event.metaKey) {
      return;
    }
    const views = this.views();
    const reachable = (view: OverflowTabView): boolean => !view.tab.disabled && view.form !== 'menu';
    if (!views.some(reachable)) {
      return;
    }
    const rtl = this.#readDirection();
    let from: number;
    let step: 1 | -1;
    switch (event.key) {
      case 'ArrowRight':
      case 'ArrowLeft': {
        const id = (event.target as HTMLElement).closest('[role="tab"]')?.id;
        step = (event.key === 'ArrowRight') !== rtl ? 1 : -1;
        from = views.findIndex((view) => view.elementId === id);
        if (from < 0) {
          from = step > 0 ? -1 : views.length;
        }
        break;
      }
      case 'Home':
        from = -1;
        step = 1;
        break;
      case 'End':
        from = views.length;
        step = -1;
        break;
      default:
        return;
    }
    event.preventDefault();
    // The arrow keys wrap around at the ends. Disabled tabs and tabs in the menu are skipped.
    let index = from;
    do {
      index = (index + step + views.length) % views.length;
    } while (!reachable(views[index]));
    const target = views[index];
    // Focusing would scroll the page to the tab. The strip brings the tab into view itself.
    this.#tabElement(target.tab.id)?.focus({ preventScroll: true });
    if ((this.activation() ?? this.#config.activation) === 'auto') {
      this.#request(target.tab);
    }
  }

  /** @internal */
  protected onFocusIn(event: FocusEvent): void {
    const list = this.list().nativeElement;
    const tab = (event.target as HTMLElement).closest<HTMLElement>('[role="tab"]');
    // Focus that a pointer press gives moves nothing: the tab must not slide away under the
    // pointer before the press ends. Selecting the tab brings it into view.
    if (tab && tab.parentElement === list && tab.matches(':focus-visible')) {
      this.#reveal(tab, true);
    }
  }

  /** @internal */
  protected onEdge(direction: 1 | -1): void {
    this.#pendingFocus = null;
    const list = this.list().nativeElement;
    const insets = this.#insets(list);
    // About one strip width, so the tab at the edge stays in view as a landmark.
    const distance = Math.max(40, (list.clientWidth - insets.start - insets.end) * 0.85);
    // Not `scrollBy`: Safari on iPadOS 26 goes twice as far when the movement is not animated.
    const left = list.scrollLeft + (this.#readDirection() ? -1 : 1) * direction * distance;
    list.scrollTo({ left, behavior: this.#behavior(true) });
  }

  /** @internal */
  protected toggleMenu(): void {
    this.#pendingFocus = null;
    if (this.#menuRef) {
      this.#closeMenu(true);
    } else {
      this.#openMenu();
    }
  }

  /** @internal */
  protected onMenuKeydown(event: KeyboardEvent): void {
    // The keys that move between the entries. Escape and Tab belong to the overlay: see #openMenu.
    const key = event.key;
    if (key !== 'ArrowDown' && key !== 'ArrowUp' && key !== 'Home' && key !== 'End') {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    const items = this.#menuItems();
    if (!items.length) {
      // No entry can be chosen, so there is nowhere to move to.
      return;
    }
    const last = items.length - 1;
    // -1 when the key comes from an entry that cannot be chosen, or from the menu itself.
    const current = items.indexOf(event.target as HTMLElement);
    let next: number;
    if (key === 'Home') {
      next = 0;
    } else if (key === 'End') {
      next = last;
    } else if (key === 'ArrowDown') {
      next = current < 0 || current === last ? 0 : current + 1;
    } else {
      next = current <= 0 ? last : current - 1;
    }
    items[next].focus();
  }

  /** @internal */
  protected onMenuChoose(view: OverflowTabView): void {
    if (view.tab.disabled) {
      return;
    }
    // Focus waits on the more control until the tab is drawn in the strip, then moves to it.
    this.#closeMenu(true);
    this.#pendingFocus = view.tab.id;
    this.#request(view.tab);
  }

  // ---------------------------------------------------------------- state

  #elementId(id: MkiOverflowTabId): string {
    let elementId = this.#elementIds.get(id);
    if (elementId === undefined) {
      elementId = `${this.#uid}-tab-${this.#nextElementId++}`;
      this.#elementIds.set(id, elementId);
    }
    return elementId;
  }

  /** Brings the state in line with the inputs. Cheap when nothing changed. */
  #sync(): void {
    const tabs = this.#tabs();
    const controlled = this.selected();
    const strategy = this.overflow() ?? this.#config.overflow;
    const icon = this.iconTemplate();
    const tabsChanged = tabs !== this.#syncedTabs;
    if (
      this.#synced &&
      !tabsChanged &&
      controlled === this.#syncedSelected &&
      strategy === this.#syncedStrategy &&
      icon === this.#syncedIcon
    ) {
      return;
    }
    const previous = this.#syncedTabs ?? [];
    this.#synced = true;
    this.#syncedTabs = tabs;
    this.#syncedSelected = controlled;
    this.#syncedStrategy = strategy;
    this.#syncedIcon = icon;

    if (tabsChanged) {
      for (const id of [...this.#elementIds.keys()]) {
        if (!tabs.some((tab) => tab.id === id)) {
          this.#elementIds.delete(id);
        }
      }
      const duplicates = this.#list().duplicates;
      if (isDevMode() && duplicates.length) {
        console.warn(
          `mki-overflow-tab: identifiers must be unique. Ignored the repeated tabs of: ${duplicates.join(', ')}`,
        );
      }
    }

    const shown = this.#selectedId();
    let next: MkiOverflowTabId | null;
    if (controlled !== undefined) {
      // Controlled: the strip shows what the application provides and nothing else.
      next = selectableTab(tabs, controlled)?.id ?? null;
    } else if (selectableTab(tabs, shown)) {
      next = shown;
    } else {
      next = shown === null ? firstSelectableTab(tabs) : takeOverTab(previous, tabs, shown);
      if (next !== shown) {
        // Change detection is running: the application hears about it right after, so it can
        // change its own state in the handler.
        const reported = next;
        void Promise.resolve().then(() => {
          // Out of date by then when the strip is gone, the application took the selection
          // over, or the selection moved on: a report of it would undo what happened since.
          if (!this.#destroyed && this.selected() === undefined && this.#selectedId() === reported) {
            this.selectedChange.emit(reported);
          }
        });
      }
    }
    this.#selectedId.set(next);
    // A label, an icon or a badge may have changed size.
    this.#measureDue = true;
    this.#replan();
  }

  /** The user asks for a tab. */
  #request(tab: OverflowTab): void {
    if (tab.disabled || tab.id === this.#selectedId()) {
      return;
    }
    if (this.selected() === undefined) {
      this.#selectedId.set(tab.id);
      this.#measureDue = true;
      this.#replan();
    }
    this.selectedChange.emit(tab.id);
  }

  #hasIcon(tab: OverflowTab): boolean {
    return !!this.iconTemplate() || tab.icon instanceof TemplateRef || (typeof tab.icon === 'string' && tab.icon !== '');
  }

  /** Works the layout plan out again from the sizes measured last. Returns whether it changed. */
  #replan(): boolean {
    const tabs = this.#tabs();
    const measure = this.#measure;
    const inUse = this.#forms();
    const selected = this.#selectedId();
    let forms: readonly MkiOverflowTabForm[];
    this.#fits = false;
    if (!measure) {
      // Nothing is measured yet, or ever outside a browser: every tab in its full form.
      forms = tabs.map(() => 'full');
    } else if (tabs.some((tab) => !measure.sizes.has(tab.id))) {
      // A tab that was not drawn yet has no size. It is drawn in its full form and measured
      // before the browser paints; until then the other tabs stay as they are.
      forms = tabs.map((tab) => {
        const form = inUse.get(tab.id) ?? 'full';
        return form === 'menu' && tab.id === selected ? 'full' : form;
      });
    } else {
      const context: MkiOverflowTabLayoutContext = Object.freeze({
        availableWidth: measure.available,
        gap: measure.gap,
        moreWidth: measure.more,
        tabs: Object.freeze(
          tabs.map((tab) => {
            const size = measure.sizes.get(tab.id)!;
            return Object.freeze({
              id: tab.id,
              selected: tab.id === selected,
              disabled: tab.disabled,
              fullWidth: size.full,
              compactWidth: this.#hasIcon(tab) ? size.compact : null,
            });
          }),
        ),
      });
      forms = decideForms(this.overflow() ?? this.#config.overflow, context, inUse.size ? inUse : null);
      this.#fits = plannedWidth(context, forms) <= context.availableWidth + SAME_SIZE;
    }
    if (forms.length === inUse.size && tabs.every((tab, index) => inUse.get(tab.id) === forms[index])) {
      return false;
    }
    this.#forms.set(new Map(tabs.map((tab, index) => [tab.id, forms[index]])));
    return true;
  }

  // ---------------------------------------------------------------- measuring

  /**
   * Whether the `dir` attributes around the strip give it another direction than at the last
   * pass. The browser answers this from the attributes alone, without working out styles, so
   * it can be asked on every pass. The direction itself is always the one the styles give.
   */
  #directionMoved(): boolean {
    if (!this.#directionHintKnown) {
      return false;
    }
    let hint: boolean;
    try {
      hint = this.#element.matches(':dir(rtl)');
    } catch {
      // A browser without :dir(). The direction is still read whenever the strip is measured.
      this.#directionHintKnown = false;
      return false;
    }
    const moved = this.#directionHint !== null && hint !== this.#directionHint;
    this.#directionHint = hint;
    return moved;
  }

  /** Whether the strip is in a right-to-left context, as the browser resolved it. */
  #readDirection(): boolean {
    const list = this.list().nativeElement;
    const rtl = list.ownerDocument.defaultView?.getComputedStyle(list).direction === 'rtl';
    if (rtl !== this.#rtl()) {
      this.#rtl.set(rtl);
    }
    return rtl;
  }

  /**
   * Measures the strip as it is drawn, without changing what is shown. Every number is taken
   * so that it does not depend on the progress of an animation: the width of a tab without its
   * label part, and the natural width of the label part.
   */
  #readMeasure(): StripMeasure | null {
    const list = this.list().nativeElement;
    const owner = list.ownerDocument;
    const view = owner.defaultView;
    if (!view || !list.getClientRects().length) {
      // Not rendered, for example inside a hidden ancestor: there is nothing to measure.
      return null;
    }
    const style = view.getComputedStyle(list);
    const rtl = this.#readDirection();
    const box = list.getBoundingClientRect();
    const inner =
      box.width -
      pixels(style.borderLeftWidth) -
      pixels(style.borderRightWidth) -
      pixels(style.paddingLeft) -
      pixels(style.paddingRight);

    const views = this.views();
    const elements = list.children;
    const sizes = new Map<MkiOverflowTabId, { full: number; compact: number }>();
    const range = owner.createRange();
    let gap: number | null = null;
    let neighbour: DOMRect | null = null;
    for (let index = 0; index < views.length; index++) {
      const item = views[index];
      const element = elements[index] as HTMLElement | undefined;
      if (!element || element.id !== item.elementId) {
        // The list changed and is not drawn yet. The next pass measures it.
        continue;
      }
      const tab = element.getBoundingClientRect();
      if (item.form !== 'menu') {
        if (neighbour && gap === null) {
          gap = Math.max(0, rtl ? neighbour.left - tab.right : tab.left - neighbour.right);
        }
        neighbour = tab;
      }
      let labelWidth = 0;
      let natural = 0;
      const label = Array.from(element.children).find((part) => part.classList.contains('mki-overflow-tab-label'));
      if (label) {
        const part = label.getBoundingClientRect();
        range.selectNodeContents(label);
        const content = range.getBoundingClientRect();
        labelWidth = part.width;
        // The label part clips its text. Its natural width runs from its start edge to the end of the text.
        natural = content.width > 0 ? Math.max(part.width, rtl ? part.right - content.left : content.right - part.left) : part.width;
      }
      const compact = tab.width - labelWidth;
      sizes.set(item.tab.id, { full: compact + natural, compact });
    }

    // The more control takes its room from the list only while it is shown beside it.
    const more = this.more().nativeElement;
    const moreBox = more.getBoundingClientRect();
    const moreStyle = view.getComputedStyle(more);
    let moreWidth = moreBox.width + pixels(moreStyle.marginLeft) + pixels(moreStyle.marginRight);
    let available = inner;
    if (this.menuCount() > 0 && moreBox.bottom > box.top && moreBox.top < box.bottom) {
      const taken = rtl ? box.left - moreBox.left : moreBox.right - box.right;
      if (taken > 0) {
        moreWidth = taken;
        available += taken;
      }
    }
    return {
      available: Math.max(0, available),
      gap: gap ?? (pixels(style.columnGap) || this.#measure?.gap || 0),
      more: moreWidth,
      sizes,
    };
  }

  /** Measures, and works the plan out again when a size changed. Returns whether the plan changed. */
  #measureAndPlan(): boolean {
    const measure = this.#readMeasure();
    if (!measure || (this.#measure && sameMeasure(this.#measure, measure))) {
      return false;
    }
    if (!this.#measure || Math.abs(this.#measure.available - measure.available) > SAME_SIZE) {
      this.#revealDue = true;
    }
    this.#measure = measure;
    return this.#replan();
  }

  /** A size changed outside a change detection pass. */
  #refresh(): void {
    if (this.#destroyed) {
      return;
    }
    this.#measureAndPlan();
    // Draws the plan before the browser paints, and whatever else is waiting to be drawn:
    // what follows needs the strip as its state describes it.
    this.#changeDetector.detectChanges();
    this.#edgesDue = true;
    this.#afterRender();
  }

  /** The same, before the next frame is drawn. Changing the layout inside the size observer would be reported as a loop. */
  #refreshLater(): void {
    const view = this.#element.ownerDocument.defaultView;
    if (this.#frame || !view) {
      return;
    }
    this.#frame = view.requestAnimationFrame(() => {
      this.#frame = 0;
      this.#refresh();
    });
  }

  readonly #onResize = (entries: readonly ResizeObserverEntry[]): void => {
    // A new width of the strip is answered within the same frame: everything that changes as a
    // result lies deeper in the document. A tab that changed size is answered one frame later,
    // because the answer can change the size of other tabs and of the list.
    if (entries.some((entry) => entry.target === this.#element)) {
      this.#refresh();
    } else {
      this.#refreshLater();
    }
  };

  readonly #onFonts = (): void => this.#refreshLater();

  readonly #onSettled = (event: Event): void => {
    // The tabs are at rest again: what the strip left alone while they moved is looked at now.
    if (!changesNoSize((event as TransitionEvent).propertyName)) {
      this.#refreshLater();
    }
  };

  readonly #onScroll = (): void => {
    if (!this.#destroyed) {
      this.#syncEdges();
    }
  };

  readonly #onHover = (event: MediaQueryListEvent): void => {
    if (this.#destroyed) {
      return;
    }
    this.#hover.set(event.matches);
    this.#changeDetector.detectChanges();
    this.#afterRender();
  };

  readonly #onWheel = (event: WheelEvent): void => {
    // A horizontal movement slides the strip by itself. A vertical one is turned sideways.
    if (event.ctrlKey || Math.abs(event.deltaY) <= Math.abs(event.deltaX)) {
      return;
    }
    const list = this.list().nativeElement;
    const range = this.#slideRange(list);
    if (range <= AT_EDGE) {
      return;
    }
    const position = Math.abs(list.scrollLeft);
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? list.clientWidth : 1;
    const delta = event.deltaY * unit;
    // A movement that cannot slide the strip any further belongs to the page.
    if (delta > 0 ? position >= range - AT_EDGE : position <= AT_EDGE) {
      return;
    }
    event.preventDefault();
    list.scrollLeft += (this.#readDirection() ? -1 : 1) * delta;
  };

  // ---------------------------------------------------------------- after drawing

  /** Everything that needs the drawn strip: observers, focus, sliding, the reports of the edges. */
  #afterRender(): void {
    const forms = this.#forms();
    const selected = this.#selectedId();
    const tabs = this.#tabs();
    const edgeButtons = this.edgeButtonsShown();
    const formsChanged = forms !== this.#shownForms;
    const selectedChanged = selected !== this.#shownSelected;
    const tabsChanged = tabs !== this.#shownTabs;
    if (
      !formsChanged &&
      !selectedChanged &&
      !tabsChanged &&
      edgeButtons === this.#shownEdgeButtons &&
      !this.#edgesDue &&
      !this.#revealDue &&
      this.#pendingFocus === null
    ) {
      return;
    }
    const first = this.#shownForms === null;
    this.#shownForms = forms;
    this.#shownSelected = selected;
    this.#shownTabs = tabs;
    this.#shownEdgeButtons = edgeButtons;
    if (tabsChanged) {
      this.#observe();
    }
    if (formsChanged && this.#menuRef) {
      this.#closeMenu(true);
    }
    if (formsChanged) {
      this.#rescueFocus();
    }
    this.#focusPending();
    if ((selectedChanged || formsChanged || this.#revealDue) && selected !== null) {
      const element = this.#tabElement(selected);
      if (element) {
        this.#reveal(element, selectedChanged && !first);
      }
    }
    this.#revealDue = false;
    this.#edgesDue = false;
    this.#syncEdges();
    if (!this.#ready && this.#measure) {
      // The first plan is drawn, and the look at the edges above has made the browser lay it
      // out. Animations are allowed from now on, and turning them on starts none.
      this.#ready = true;
      this.#element.setAttribute('data-ready', '');
    }
  }

  /** Watches the sizes the plan depends on. */
  #observe(): void {
    const observer = this.#resizeObserver;
    if (!observer) {
      return;
    }
    observer.disconnect();
    observer.observe(this.#element);
    observer.observe(this.list().nativeElement);
    observer.observe(this.more().nativeElement);
    for (const element of Array.from(this.list().nativeElement.children)) {
      observer.observe(element);
    }
  }

  /** The element of a tab, once it is drawn. */
  #tabElement(id: MkiOverflowTabId): HTMLElement | null {
    const index = this.views().findIndex((view) => view.tab.id === id);
    const element = this.list().nativeElement.children[index] as HTMLElement | undefined;
    return element && element.id === this.#elementIds.get(id) ? element : null;
  }

  /** A tab that has the focus and went to the menu would take the focus with it. */
  #rescueFocus(): void {
    const active = this.#element.ownerDocument.activeElement;
    if (!active || active.parentElement !== this.list().nativeElement || active.getAttribute('aria-hidden') !== 'true') {
      return;
    }
    const selected = this.#selectedId();
    const target = (selected === null ? null : this.#tabElement(selected)) ?? this.more().nativeElement;
    target.focus({ preventScroll: true });
  }

  /** Moves the focus to the tab that was chosen in the menu, once that tab is in the strip. */
  #focusPending(): void {
    const id = this.#pendingFocus;
    if (id === null) {
      return;
    }
    const view = this.views().find((candidate) => candidate.tab.id === id);
    if (!view || view.tab.disabled) {
      this.#pendingFocus = null;
      return;
    }
    if (view.form === 'menu') {
      // The application controls the selection and has not passed the request back yet.
      return;
    }
    this.#pendingFocus = null;
    const owner = this.#element.ownerDocument;
    const active = owner.activeElement;
    // The user may have moved on in the meantime.
    if (!active || active === owner.body || this.#element.contains(active)) {
      this.#tabElement(id)?.focus({ preventScroll: true });
    }
  }

  #behavior(animate: boolean): ScrollBehavior {
    return animate && this.#ready && !this.#motionQuery?.matches ? 'smooth' : 'instant';
  }

  /**
   * How far the list can slide. While the plan in use is known to fit, tabs that are still on
   * their way to their new form can be wider than the strip for the length of the animation:
   * that is not sliding, and neither the edges nor the position of the strip follow it.
   */
  #slideRange(list: HTMLElement): number {
    const range = list.scrollWidth - list.clientWidth;
    return range > AT_EDGE && this.#fits && inTransition(list) ? 0 : range;
  }

  /** How much of each end of the list an edge button covers. */
  #insets(list: HTMLElement): { readonly start: number; readonly end: number } {
    const box = list.getBoundingClientRect();
    const left = box.left + list.clientLeft;
    const right = left + list.clientWidth;
    const covered = (button: ElementRef<HTMLElement> | undefined): number => {
      if (!button) {
        return 0;
      }
      const edge = button.nativeElement.getBoundingClientRect();
      if (edge.bottom <= box.top || edge.top >= box.bottom || edge.right <= left || edge.left >= right) {
        // Beside the list, as without the stylesheet, not on it.
        return 0;
      }
      // How far the button reaches into the list from the end it sits at, its margin included.
      return Math.max(0, Math.min(edge.right - left, right - edge.left));
    };
    return { start: covered(this.edgeStart()), end: covered(this.edgeEnd()) };
  }

  /**
   * Brings a tab completely into view by sliding the strip, and nothing else: the page and
   * other scrolling ancestors stay where they are.
   */
  #reveal(element: HTMLElement, animate: boolean): void {
    const list = this.list().nativeElement;
    const range = this.#slideRange(list);
    if (range <= AT_EDGE) {
      return;
    }
    const rtl = this.#readDirection();
    const box = list.getBoundingClientRect();
    const width = list.clientWidth;
    const viewLeft = box.left + list.clientLeft;
    const tab = element.getBoundingClientRect();
    // Along the reading direction, from the start edge of the part of the list that is in view.
    const start = rtl ? viewLeft + width - tab.right : tab.left - viewLeft;
    const end = start + tab.width;
    // The position counts from the start edge. In a right-to-left context it is zero or negative.
    const position = Math.abs(list.scrollLeft);
    const insets = this.#insets(list);
    // An edge button covers its end of the list only while tabs lie beyond that edge.
    const before = position > AT_EDGE ? insets.start : 0;
    const after = position < range - AT_EDGE ? insets.end : 0;
    let next: number;
    if (start < before || (tab.width > width - insets.start - insets.end && end > width - after)) {
      // Also for a tab that is wider than the room: its start is what counts.
      next = position + start - insets.start;
    } else if (end > width - after) {
      // Rounded up: Safari drops the part after the decimal point, which would leave the end covered.
      next = Math.ceil(position + end - width + insets.end);
    } else {
      return;
    }
    next = Math.min(range, Math.max(0, next));
    if (Math.abs(next - position) < 0.5) {
      return;
    }
    list.scrollTo({ left: rtl ? -next : next, behavior: this.#behavior(animate) });
    this.#syncEdges();
  }

  /** Reports whether the strip slides and which edges have tabs beyond them. */
  #syncEdges(): void {
    const list = this.list().nativeElement;
    const range = this.#slideRange(list);
    const position = Math.abs(list.scrollLeft);
    const sliding = range > AT_EDGE;
    const start = sliding && position > AT_EDGE;
    const end = sliding && position < range - AT_EDGE;
    const host = this.#element;
    host.toggleAttribute('data-sliding', sliding);
    host.toggleAttribute('data-overflow-start', start);
    host.toggleAttribute('data-overflow-end', end);
    // An edge button stays in the document, so it can be measured, and shows only at an edge with tabs beyond it.
    const show = (button: ElementRef<HTMLElement> | undefined, shown: boolean): void => {
      if (button) {
        button.nativeElement.style.visibility = shown ? '' : 'hidden';
      }
    };
    show(this.edgeStart(), start);
    show(this.edgeEnd(), end);
  }

  // ---------------------------------------------------------------- menu

  #openMenu(): void {
    if (!this.#isBrowser || !this.menuCount()) {
      return;
    }
    const anchor = this.more().nativeElement;
    const positionStrategy = this.#overlay
      .position()
      .flexibleConnectedTo(anchor)
      .withPositions([
        { originX: 'end', originY: 'bottom', overlayX: 'end', overlayY: 'top' },
        { originX: 'end', originY: 'top', overlayX: 'end', overlayY: 'bottom' },
        { originX: 'start', originY: 'bottom', overlayX: 'start', overlayY: 'top' },
        { originX: 'start', originY: 'top', overlayX: 'start', overlayY: 'bottom' },
      ]);
    // The open state is explicit: the menu closes on a choice, Escape, Tab, a press outside or
    // a new layout plan, never as a side effect of losing focus.
    const ref = this.#overlay.create({
      positionStrategy,
      hasBackdrop: true,
      backdropClass: 'cdk-overlay-transparent-backdrop',
      panelClass: 'mki-overflow-tab-menu-pane',
      scrollStrategy: this.#overlay.scrollStrategies.reposition(),
      direction: this.#readDirection() ? 'rtl' : 'ltr',
    });
    this.#menuRef = ref;
    ref.backdropClick().subscribe(() => this.#closeMenu(true));
    // Escape and Tab are taken from the overlay, not from the menu element: they close the menu
    // also when the focus has left it.
    ref.keydownEvents().subscribe((event) => {
      if (event.key === 'Escape' || event.key === 'Tab') {
        event.preventDefault();
        // The key is used up: a handler of the application for the whole document does not act on it too.
        event.stopPropagation();
        this.#closeMenu(true);
      }
    });
    // The menu is drawn outside the strip, so it would miss a theme set on an ancestor of the
    // strip. An ancestor that holds the menu too (the root element, say) reaches it already.
    // Repeating its attribute on the menu would declare every theme variable again there, and
    // hide the values an application sets on that ancestor.
    const themeHost = this.#element.closest('[data-mki-theme]');
    const theme = themeHost?.getAttribute('data-mki-theme');
    if (themeHost && theme && !themeHost.contains(ref.overlayElement)) {
      ref.overlayElement.setAttribute('data-mki-theme', theme);
    }
    this.menuOpen.set(true);
    ref.attach(new TemplatePortal(this.menuTemplate(), this.#viewContainer));
    // Without an entry that can be chosen the menu itself takes the focus. Left on the more
    // control, the focus would send the keys to whatever holds the strip as well: a window that
    // closes on Escape would close together with the menu.
    (this.#menuItems()[0] ?? ref.overlayElement.querySelector<HTMLElement>('[role="menu"]'))?.focus();
  }

  #menuItems(): HTMLElement[] {
    const menu = this.#menuRef?.overlayElement;
    return menu
      ? Array.from(menu.querySelectorAll<HTMLElement>('[role="menuitem"]:not([aria-disabled="true"])'))
      : [];
  }

  /** Closes the menu. Without a choice the focus goes back to the more control. */
  #closeMenu(restoreFocus: boolean): void {
    const ref = this.#menuRef;
    if (!ref) {
      return;
    }
    this.#menuRef = null;
    ref.dispose();
    this.menuOpen.set(false);
    if (!restoreFocus || this.#destroyed) {
      return;
    }
    const selected = this.#selectedId();
    // The more control is gone once no tab is in the menu.
    const target = this.menuCount() > 0 ? this.more().nativeElement : selected === null ? null : this.#tabElement(selected);
    target?.focus({ preventScroll: true });
  }
}
