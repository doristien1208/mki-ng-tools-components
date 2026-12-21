import { DOCUMENT } from '@angular/common';
import {
  Injectable,
  Injector,
  OnDestroy,
  Signal,
  Type,
  computed,
  inject,
  isDevMode,
  reflectComponentType,
  signal,
} from '@angular/core';

import { MKI_WINDOW_CONFIG, MkiWindowConfig } from './config';
import { MkiWindowPlacementStrategy } from './core/placement';
import {
  MkiWindowClosedEvent,
  MkiWindowInsets,
  MkiWindowPoint,
  MkiWindowReopenBehavior,
  MkiWindowResizeEdge,
  MkiWindowSize,
} from './core/types';
import { MkiWindowStore } from './core/window-store';
import { MkiWindowEntry, MkiWindowIcon, MkiWindowInputs, MkiWindowRef } from './window-ref';

/** Options of one `open()` call. They win over the scope and the global config. */
export interface MkiWindowOpenOptions<C = unknown> {
  /**
   * Identifier of the window. Opening an identifier that already exists focuses that window
   * instead of creating a second one. Generated when left out.
   */
  readonly id?: string;
  readonly title?: string;
  /** Inputs of the content component. */
  readonly data?: MkiWindowInputs<C>;
  readonly icon?: MkiWindowIcon;
  /** Top-left corner inside the boundary. Left out: the placement strategy decides. */
  readonly position?: MkiWindowPoint;
  readonly size?: MkiWindowSize;
  readonly pinned?: boolean;
  readonly movable?: boolean;
  readonly resizable?: boolean;
  readonly resizeEdges?: readonly MkiWindowResizeEdge[];
  readonly minSize?: MkiWindowSize;
  /** `null`: as large as the boundary. */
  readonly maxSize?: MkiWindowSize | null;
  readonly placement?: MkiWindowPlacementStrategy;
  readonly reopenBehavior?: MkiWindowReopenBehavior;
  readonly closeOnEscape?: boolean;
  /** Parent injector of the content component. Default: the injector of the window frame. */
  readonly injector?: Injector;
}

type AnyRef = MkiWindowRef<any, any>;

/**
 * Single source of truth for a group of windows.
 *
 * The root instance serves the whole application. `provideMkiWindowScope()` creates a separate
 * instance for a route or a component; its windows disappear together with that scope.
 */
@Injectable({ providedIn: 'root' })
export class MkiWindowManager implements OnDestroy {
  /** The resolved settings of this manager. */
  readonly config: MkiWindowConfig = inject(MKI_WINDOW_CONFIG);
  private readonly document = inject(DOCUMENT);

  /** The framework-free state behind this manager. */
  readonly store = new MkiWindowStore<
    MkiWindowEntry['content'],
    MkiWindowEntry['data'],
    MkiWindowIcon
  >(this.config);

  private readonly state = signal<readonly MkiWindowEntry[]>([]);
  private readonly refs = new Map<string, AnyRef>();
  private readonly frames = new Map<string, HTMLElement>();
  private readonly returnFocus = new Map<string, Element | null>();
  private pendingFocus: string | null = null;
  private hostCount = 0;

  /** Every window in stacking order. The last one is on top. */
  readonly windows: Signal<readonly MkiWindowEntry[]> = this.state.asReadonly();
  readonly openWindows: Signal<readonly MkiWindowEntry[]> = computed(() =>
    this.state().filter((record) => record.state === 'open'),
  );
  readonly minimizedWindows: Signal<readonly MkiWindowEntry[]> = computed(() =>
    this.state().filter((record) => record.state === 'minimized'),
  );
  /** The open window on top, or `null`. */
  readonly focusedWindow: Signal<MkiWindowEntry | null> = computed(
    () => this.openWindows().at(-1) ?? null,
  );

  constructor() {
    this.store.subscribe((windows) => {
      this.state.set(windows);
      for (const record of windows) {
        this.refs.get(record.id)?._update(record);
      }
    });
    this.store.onClosed((event) => this.handleClosed(event));
  }

  ngOnDestroy(): void {
    this.store.destroy();
    this.frames.clear();
    this.returnFocus.clear();
  }

  // ---------------------------------------------------------------- opening

  /**
   * Opens a window that shows the given component.
   *
   * Returns the window reference, or `null` when the eviction strategy refused the window.
   * `R` is the type of the value the window is closed with.
   */
  open<C, R = unknown>(
    component: Type<C>,
    options: MkiWindowOpenOptions<C> = {},
  ): MkiWindowRef<C, R> | null {
    const data = options.data as Readonly<Record<string, unknown>> | undefined;
    assertContentInputs(component, data);

    const previouslyFocused = this.document.activeElement;
    const { injector, ...request } = options;
    const result = this.store.open({ ...request, data, content: component });
    if (result.status === 'rejected') {
      return null;
    }

    const { record } = result;
    if (result.status === 'created') {
      this.refs.set(record.id, new MkiWindowRef<C, R>(this, record, injector));
      this.returnFocus.set(record.id, previouslyFocused);
    }
    this.requestDomFocus(record.id);
    return this.refs.get(record.id) as MkiWindowRef<C, R>;
  }

  /** The reference of an existing window. */
  get<C = unknown, R = unknown>(id: string): MkiWindowRef<C, R> | undefined {
    return this.refs.get(id);
  }

  // ---------------------------------------------------------------- single window

  /**
   * Asks a window to close. Resolves to `false` when it stays open: it is pinned, a close
   * guard refused, or it does not exist.
   */
  close(id: string, result?: unknown): Promise<boolean> {
    return this.store.requestClose(id, result);
  }

  minimize(id: string): void {
    const frame = this.frames.get(id);
    const hadFocus = (!!frame && this.containsFocus(frame)) || this.pendingFocus === id;
    if (this.store.minimize(id) && hadFocus) {
      this.moveFocusAway(id);
    }
  }

  restore(id: string): void {
    this.store.restore(id);
    this.requestDomFocus(id);
  }

  /** Brings a window to the top (restoring it first when minimized) and moves focus into it. */
  focus(id: string): void {
    if (!this.store.restore(id)) {
      this.store.focus(id);
    }
    this.requestDomFocus(id);
  }

  /** Brings an open window to the top without touching the keyboard focus. */
  activate(id: string): void {
    this.store.focus(id);
  }

  setData(id: string, data: Readonly<Record<string, unknown>>): void {
    const record = this.store.get(id);
    if (record) {
      assertContentInputs(record.content, data);
      this.store.setData(id, data);
    }
  }

  // ---------------------------------------------------------------- all windows

  /** Asks every window that is not pinned to close. Close guards still apply. */
  async closeAll(): Promise<void> {
    await this.store.closeAll();
  }

  /** Closes every window, pinned and minimized ones included, without asking the close guards. */
  forceCloseAll(): void {
    this.store.forceCloseAll();
  }

  minimizeAll(): void {
    const focusedId =
      [...this.frames].find(([, frame]) => this.containsFocus(frame))?.[0] ?? this.pendingFocus;
    this.store.minimizeAll();
    this.pendingFocus = null;
    if (focusedId) {
      this.moveFocusAway(focusedId);
    }
  }

  /**
   * Moves focus to the next (`1`) or previous (`-1`) open window, in the order the windows
   * were opened. When focus is outside every window it enters the window on top.
   * Returns `false` when there is no open window.
   */
  cycle(direction: 1 | -1 = 1): boolean {
    const open = [...this.store.openWindows].sort((a, b) => a.order - b.order);
    const current = this.store.focused;
    if (!current) {
      return false;
    }
    const frame = this.frames.get(current.id);
    let target = current;
    if (frame && this.containsFocus(frame)) {
      const index = open.findIndex((record) => record.id === current.id);
      target = open[(index + direction + open.length) % open.length];
    }
    this.focus(target.id);
    return true;
  }

  // ---------------------------------------------------------------- used by the host layer

  /** @internal Reports the size of the boundary and the reserved insets. */
  _setBounds(bounds: MkiWindowSize | null, insets: MkiWindowInsets): void {
    this.store.setBounds(bounds, insets);
  }

  /** @internal */
  _attachHost(): () => void {
    if (++this.hostCount > 1 && isDevMode()) {
      console.warn(
        '[mki-window] More than one <mki-window-host> renders the same window manager. ' +
          'Use provideMkiWindowScope() to give each host its own windows.',
      );
    }
    return () => this.hostCount--;
  }

  /** @internal */
  _attachFrame(id: string, element: HTMLElement): void {
    this.frames.set(id, element);
  }

  /** @internal */
  _detachFrame(id: string, element: HTMLElement): void {
    if (this.frames.get(id) === element) {
      this.frames.delete(id);
    }
  }

  /** @internal Called by a frame once it is rendered, to pick up a focus request. */
  _flushDomFocus(id: string): void {
    if (this.pendingFocus !== id) {
      return;
    }
    const frame = this.frames.get(id);
    // The attribute tells what is on screen: a frame that is still hidden cannot take focus.
    if (!frame || frame.getAttribute('data-state') !== 'open') {
      return;
    }
    this.pendingFocus = null;
    if (!this.containsFocus(frame)) {
      frame.focus({ preventScroll: true });
    }
  }

  // ---------------------------------------------------------------- focus handling

  private requestDomFocus(id: string): void {
    this.pendingFocus = id;
    this._flushDomFocus(id);
  }

  private containsFocus(element: HTMLElement): boolean {
    const active = this.document.activeElement;
    return !!active && element.contains(active);
  }

  /**
   * Focus was inside a window that is going away. Hand it to the next focused window, or back
   * to the element that had focus before the window was opened.
   */
  private moveFocusAway(id: string, preferOpener = false): void {
    const opener = this.returnFocus.get(id) as HTMLElement | null | undefined;
    const openerUsable =
      !!opener &&
      typeof opener.focus === 'function' &&
      opener.isConnected &&
      opener !== this.document.body &&
      !opener.closest('[inert]');
    const next = this.store.focused;

    if (openerUsable && (preferOpener || !next)) {
      opener.focus();
    } else if (next) {
      this.requestDomFocus(next.id);
    } else {
      // Nowhere to go. Focus must still leave the window, which is about to be hidden.
      const active = this.document.activeElement as HTMLElement | null;
      if (active && this.frames.get(id)?.contains(active)) {
        active.blur();
      }
    }
  }

  private handleClosed(
    event: MkiWindowClosedEvent<Type<unknown>, MkiWindowEntry['data'], MkiWindowIcon>,
  ): void {
    const { id } = event.record;
    const frame = this.frames.get(id);
    const hadFocus = (!!frame && this.containsFocus(frame)) || this.pendingFocus === id;
    if (this.pendingFocus === id) {
      this.pendingFocus = null;
    }
    if (event.reason !== 'destroy' && hadFocus) {
      this.moveFocusAway(id, true);
    }
    this.returnFocus.delete(id);
    const ref = this.refs.get(id);
    this.refs.delete(id);
    ref?._markClosed(event.result);
  }
}

/** Refuses data keys that are not inputs of the content component. */
function assertContentInputs(
  component: Type<unknown>,
  data: Readonly<Record<string, unknown>> | undefined,
): void {
  const mirror = reflectComponentType(component);
  if (!mirror) {
    throw new Error(`[mki-window] ${component?.name ?? String(component)} is not a component.`);
  }
  if (!data) {
    return;
  }
  const inputs = new Set(mirror.inputs.map((input) => input.templateName));
  for (const key of Object.keys(data)) {
    if (!inputs.has(key)) {
      throw new Error(
        `[mki-window] "${key}" is not an input of ${component.name}. ` +
          `Known inputs: ${[...inputs].join(', ') || 'none'}.`,
      );
    }
  }
}
