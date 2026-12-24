import { Platform } from '@angular/cdk/platform';
import { DOCUMENT, NgTemplateOutlet } from '@angular/common';
import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  DoCheck,
  ElementRef,
  NgZone,
  OnDestroy,
  computed,
  contentChild,
  inject,
  input,
  signal,
} from '@angular/core';

import { MkiWindowBoundary, MkiWindowDockPosition, definedOnly } from './config';
import { MkiWindowInsets, MkiWindowRect } from './core/types';
import {
  MkiWindowDock,
  MkiWindowDockContext,
  MkiWindowDockItemTemplate,
  MkiWindowDockTemplate,
} from './window-dock';
import { MkiWindowFrame } from './window-frame';
import { MkiWindowManager } from './window-manager';
import { MKI_WINDOW_HOST_MANAGER, MkiWindowRef } from './window-ref';

interface Shortcut {
  readonly key: string;
  readonly ctrl: boolean;
  readonly alt: boolean;
  readonly meta: boolean;
}

function parseShortcut(text: string | null): Shortcut | null {
  if (!text) {
    return null;
  }
  const parts = text.split('+').map((part) => part.trim().toLowerCase());
  const key = parts.pop();
  return key
    ? {
        key,
        ctrl: parts.includes('ctrl') || parts.includes('control'),
        alt: parts.includes('alt'),
        meta: parts.includes('meta') || parts.includes('cmd'),
      }
    : null;
}

/**
 * The layer every window of one manager is drawn in.
 *
 * The global manager adds one over the viewport by itself when it opens a window and no host
 * layer is placed. Place one yourself to choose the boundary, the reserved insets or the dock
 * position; it then takes over from the automatic one. Every scope created with
 * `provideMkiWindowScope()` needs one placed inside it.
 *
 * The layer itself lets pointer events through, so whatever lies below stays usable.
 */
@Component({
  selector: 'mki-window-host',
  imports: [MkiWindowFrame, MkiWindowDock, NgTemplateOutlet],
  providers: [{ provide: MKI_WINDOW_HOST_MANAGER, useFactory: () => inject(MkiWindowManager) }],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (record of ordered(); track record.id) {
      <mki-window [windowId]="record.id" />
    }
    @if (minimized().length) {
      @if (dockTemplate(); as custom) {
        <!-- The layer lets the pointer through and children inherit that. This wrapper takes
             the pointer back for a custom dock. It has no box, so it covers nothing itself. -->
        <div style="display: contents; pointer-events: auto">
          <ng-container *ngTemplateOutlet="custom.template; context: dockContext()" />
        </div>
      } @else {
        <mki-window-dock
          [windows]="minimized()"
          [position]="resolvedDockPosition()"
          [itemTemplate]="dockItemTemplate()?.template"
        />
      }
    }
  `,
  host: {
    class: 'mki-window-host',
    '[attr.data-boundary]': 'mode()',
    '[style.position]': 'mode() === "parent" ? "absolute" : "fixed"',
    // Longhands only. Removing a longhand that a shorthand (`inset`) had set would clear that
    // side again, so every side is written on its own.
    '[style.left.px]': 'followedRect()?.x ?? 0',
    '[style.top.px]': 'followedRect()?.y ?? 0',
    '[style.right.px]': 'followedRect() ? null : 0',
    '[style.bottom.px]': 'followedRect() ? null : 0',
    '[style.width.px]': 'followedRect()?.width',
    '[style.height.px]': 'followedRect()?.height',
    // The layer never takes the pointer. Windows and the dock switch it back on.
    '[style.pointer-events]': '"none"',
    // One number for the whole layer. Windows are ordered inside it.
    '[style.z-index]': '"var(--mki-window-host-z, 1000)"',
    '[style.--mki-window-inset-top]': 'resolvedInsets().top + "px"',
    '[style.--mki-window-inset-right]': 'resolvedInsets().right + "px"',
    '[style.--mki-window-inset-bottom]': 'resolvedInsets().bottom + "px"',
    '[style.--mki-window-inset-left]': 'resolvedInsets().left + "px"',
  },
})
export class MkiWindowHost implements AfterViewInit, DoCheck, OnDestroy {
  /** Where windows may go. Default: the `boundary` of the window config. */
  readonly boundary = input<MkiWindowBoundary | undefined>();
  /** Reserved space inside the boundary. Default: the `insets` of the window config. */
  readonly insets = input<Partial<MkiWindowInsets> | undefined>();
  /** Corner of the dock. Default: the `dockPosition` of the window config. */
  readonly dockPosition = input<MkiWindowDockPosition | undefined>();

  readonly #manager = inject(MkiWindowManager);
  readonly #element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  readonly #document = inject(DOCUMENT);
  readonly #zone = inject(NgZone);
  readonly #isBrowser = inject(Platform).isBrowser;

  /** @internal */
  protected readonly dockTemplate = contentChild(MkiWindowDockTemplate);
  /** @internal */
  protected readonly dockItemTemplate = contentChild(MkiWindowDockItemTemplate);

  readonly #resolvedBoundary = computed(() => this.boundary() ?? this.#manager._config.boundary);
  /** @internal */
  protected readonly mode = computed<'viewport' | 'parent' | 'element'>(() => {
    const boundary = this.#resolvedBoundary();
    return boundary === 'viewport' || boundary === 'parent' ? boundary : 'element';
  });
  /** @internal */
  protected readonly resolvedInsets = computed<MkiWindowInsets>(() =>
    Object.freeze({ ...this.#manager._config.insets, ...definedOnly(this.insets()) }),
  );
  /** @internal */
  protected readonly resolvedDockPosition = computed(
    () => this.dockPosition() ?? this.#manager._config.dockPosition,
  );

  /** @internal Viewport rectangle of the boundary element the layer follows, in `element` mode. */
  protected readonly followedRect = signal<MkiWindowRect | null>(null);

  /**
   * Windows in the order they were opened. The DOM order never changes, so raising a window
   * does not move its element (which would reset scroll positions and reload iframes).
   * Stacking is expressed with `z-index` inside the layer instead.
   */
  /** @internal */
  protected readonly ordered = computed(() =>
    [...this.#manager.windows()].sort((a, b) => a.order - b.order),
  );
  /** @internal */
  protected readonly minimized = computed<readonly MkiWindowRef[]>(() =>
    Object.freeze(
      this.#manager
        .minimizedWindows()
        .map((record) => this.#manager.get(record.id))
        .filter((ref): ref is MkiWindowRef => !!ref),
    ),
  );
  /** @internal */
  protected readonly dockContext = computed<MkiWindowDockContext>(() =>
    Object.freeze({ $implicit: this.minimized(), position: this.resolvedDockPosition() }),
  );

  readonly #shortcut = parseShortcut(this.#manager._config.cycleShortcut);
  readonly #detachHost = this.#manager._attachHost();
  #resizeObserver: ResizeObserver | null = null;
  #observedElement: HTMLElement | null = null;
  #lastInsets: MkiWindowInsets | null = null;
  #viewReady = false;

  readonly #onKeydown = (event: KeyboardEvent): void => {
    const shortcut = this.#shortcut;
    if (
      !shortcut ||
      event.defaultPrevented ||
      event.key.toLowerCase() !== shortcut.key ||
      event.ctrlKey !== shortcut.ctrl ||
      event.altKey !== shortcut.alt ||
      event.metaKey !== shortcut.meta
    ) {
      return;
    }
    // Focus inside the window of another host layer: that layer handles the shortcut.
    const owner = this.#document.activeElement?.closest('.mki-window-host');
    if (owner && owner !== this.#element) {
      return;
    }
    this.#zone.run(() => {
      if (this.#manager.cycle(event.shiftKey ? -1 : 1)) {
        event.preventDefault();
      }
    });
  };

  readonly #onViewportChange = (): void => {
    if (this.#observedElement) {
      this.#syncFollowedRect();
    }
  };

  constructor() {
    if (this.#isBrowser) {
      // Listening outside the zone keeps unrelated key presses and scrolling from triggering
      // change detection. The handlers enter the zone again when they change something.
      this.#zone.runOutsideAngular(() => {
        const view = this.#document.defaultView;
        this.#document.addEventListener('keydown', this.#onKeydown);
        view?.addEventListener('resize', this.#onViewportChange);
        view?.addEventListener('scroll', this.#onViewportChange, { capture: true, passive: true });
      });
    }
  }

  ngAfterViewInit(): void {
    this.#viewReady = true;
    if (!this.#isBrowser) {
      return;
    }
    const ResizeObserverClass = this.#document.defaultView?.ResizeObserver;
    if (ResizeObserverClass) {
      this.#resizeObserver = new ResizeObserverClass(() =>
        this.#zone.run(() => {
          this.#syncFollowedRect();
          this.#measure();
        }),
      );
      this.#resizeObserver.observe(this.#element);
    }
    this.#syncBoundaryElement();
    this.#measure();
  }

  ngDoCheck(): void {
    if (!this.#viewReady || !this.#isBrowser) {
      return;
    }
    this.#syncBoundaryElement();
    if (this.#lastInsets !== this.resolvedInsets()) {
      this.#measure();
    }
  }

  ngOnDestroy(): void {
    this.#detachHost();
    this.#resizeObserver?.disconnect();
    if (this.#isBrowser) {
      const view = this.#document.defaultView;
      this.#document.removeEventListener('keydown', this.#onKeydown);
      view?.removeEventListener('resize', this.#onViewportChange);
      view?.removeEventListener('scroll', this.#onViewportChange, { capture: true });
    }
  }

  /** Reports the size of the layer, which is the boundary, to the manager. */
  #measure(): void {
    this.#lastInsets = this.resolvedInsets();
    // While following an element its size is known before the layer has been laid out again.
    const followed = this.followedRect();
    this.#manager._setBounds(
      followed
        ? { width: followed.width, height: followed.height }
        : { width: this.#element.clientWidth, height: this.#element.clientHeight },
      this.#lastInsets,
    );
  }

  #resolveBoundaryElement(): HTMLElement | null {
    let boundary = this.#resolvedBoundary();
    if (typeof boundary === 'function') {
      boundary = boundary() ?? 'viewport';
    }
    if (boundary === 'viewport' || boundary === 'parent') {
      return null;
    }
    return boundary instanceof ElementRef ? boundary.nativeElement : boundary;
  }

  /** Starts or stops following a boundary element when the setting changes. */
  #syncBoundaryElement(): void {
    const element = this.#resolveBoundaryElement();
    if (element === this.#observedElement) {
      return;
    }
    if (this.#observedElement) {
      this.#resizeObserver?.unobserve(this.#observedElement);
    }
    this.#observedElement = element;
    if (element) {
      this.#resizeObserver?.observe(element);
    }
    this.#syncFollowedRect();
  }

  #syncFollowedRect(): void {
    const element = this.#observedElement;
    const current = this.followedRect();
    if (!element) {
      if (current) {
        this.followedRect.set(null);
      }
      return;
    }
    const box = element.getBoundingClientRect();
    const next: MkiWindowRect = {
      x: box.left + element.clientLeft,
      y: box.top + element.clientTop,
      width: element.clientWidth,
      height: element.clientHeight,
    };
    if (
      !current ||
      current.x !== next.x ||
      current.y !== next.y ||
      current.width !== next.width ||
      current.height !== next.height
    ) {
      this.#zone.run(() => {
        this.followedRect.set(next);
        this.#measure();
      });
    }
  }
}
