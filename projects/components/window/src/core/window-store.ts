import { MkiWindowEvictionStrategyOf } from './eviction';
import {
  MKI_WINDOW_NO_INSETS,
  constrainPosition,
  constrainSize,
  samePoint,
  sameSize,
  usableArea,
} from './geometry';
import { MkiWindowPlacementStrategyOf } from './placement';
import {
  MkiWindowCloseGuard,
  MkiWindowCloseReason,
  MkiWindowClosedEvent,
  MkiWindowInsets,
  MkiWindowPoint,
  MkiWindowRecord,
  MkiWindowRect,
  MkiWindowReopenBehavior,
  MkiWindowResizeEdge,
  MkiWindowSize,
} from './types';

/** @internal Settings the store needs. Every value has to be resolved by the caller. */
export interface MkiWindowStoreConfig<C = unknown, D = unknown, I = unknown> {
  readonly maxWindows: number | null;
  readonly evictionStrategy: MkiWindowEvictionStrategyOf<MkiWindowRecord<C, D, I>>;
  readonly reopenBehavior: MkiWindowReopenBehavior;
  readonly defaultSize: MkiWindowSize;
  readonly minSize: MkiWindowSize;
  readonly maxSize: MkiWindowSize | null;
  readonly placement: MkiWindowPlacementStrategyOf<MkiWindowRecord<C, D, I>>;
  readonly movable: boolean;
  readonly resizable: boolean;
  readonly resizeEdges: readonly MkiWindowResizeEdge[];
  readonly closeOnEscape: boolean;
}

/** @internal One request to open a window. Anything left out falls back to the store config. */
export interface MkiWindowOpenRequest<C = unknown, D = unknown, I = unknown> {
  readonly content: C;
  readonly title?: string;
  readonly data?: D;
  readonly icon?: I;
  readonly id?: string;
  readonly position?: MkiWindowPoint;
  readonly size?: MkiWindowSize;
  readonly pinned?: boolean;
  readonly movable?: boolean;
  readonly resizable?: boolean;
  readonly resizeEdges?: readonly MkiWindowResizeEdge[];
  readonly minSize?: MkiWindowSize;
  readonly maxSize?: MkiWindowSize | null;
  readonly placement?: MkiWindowPlacementStrategyOf<MkiWindowRecord<C, D, I>>;
  readonly reopenBehavior?: MkiWindowReopenBehavior;
  readonly closeOnEscape?: boolean;
}

/** @internal */
export type MkiWindowOpenResult<C = unknown, D = unknown, I = unknown> =
  | {
      readonly status: 'created';
      readonly record: MkiWindowRecord<C, D, I>;
      readonly evicted: readonly MkiWindowRecord<C, D, I>[];
    }
  | { readonly status: 'existing'; readonly record: MkiWindowRecord<C, D, I> }
  | { readonly status: 'rejected' };

/** Bounds used by placement strategies while the real boundary has not been measured yet. */
const FALLBACK_BOUNDS: MkiWindowSize = Object.freeze({ width: 1024, height: 768 });

/** A frozen copy of a plain value object, or the value itself when it is frozen already. */
function frozen<T extends object | null>(value: T): T {
  if (value === null || Object.isFrozen(value)) {
    return value;
  }
  return Object.freeze(Array.isArray(value) ? [...value] : { ...value }) as T;
}

/**
 * Freezes a record and its geometry. Values that came from the caller are copied first, so the
 * caller's own objects are never frozen. `content`, `data` and `icon` are left alone.
 */
function freezeRecord<C, D, I>(record: MkiWindowRecord<C, D, I>): MkiWindowRecord<C, D, I> {
  if (Object.isFrozen(record)) {
    return record;
  }
  const writable = record as { -readonly [K in keyof MkiWindowRecord]: MkiWindowRecord[K] };
  writable.position = frozen(record.position);
  writable.size = frozen(record.size);
  writable.minSize = frozen(record.minSize);
  writable.maxSize = frozen(record.maxSize);
  writable.resizeEdges = frozen(record.resizeEdges);
  return Object.freeze(record);
}

/**
 * @internal
 * Framework-free state of a group of windows.
 *
 * The list order is the stacking order: the last entry is on top. Every change produces a new
 * list, and listeners are only told about real changes. Lists and records are frozen, and so is
 * everything handed to the placement and eviction strategies.
 */
export class MkiWindowStore<C = unknown, D = unknown, I = unknown> {
  #list: readonly MkiWindowRecord<C, D, I>[] = Object.freeze([]);
  readonly #listeners = new Set<(windows: readonly MkiWindowRecord<C, D, I>[]) => void>();
  readonly #closedListeners = new Set<(event: MkiWindowClosedEvent<C, D, I>) => void>();
  readonly #guards = new Map<string, Set<MkiWindowCloseGuard>>();
  readonly #config: MkiWindowStoreConfig<C, D, I>;
  #bounds: MkiWindowSize | null = null;
  #insets: MkiWindowInsets = MKI_WINDOW_NO_INSETS;
  #sequence = 0;

  constructor(config: MkiWindowStoreConfig<C, D, I>) {
    this.#config = config;
  }

  // ---------------------------------------------------------------- reading

  /** Every window in stacking order. The last one is on top. */
  get windows(): readonly MkiWindowRecord<C, D, I>[] {
    return this.#list;
  }

  get openWindows(): readonly MkiWindowRecord<C, D, I>[] {
    return Object.freeze(this.#list.filter((record) => record.state === 'open'));
  }

  get minimizedWindows(): readonly MkiWindowRecord<C, D, I>[] {
    return Object.freeze(this.#list.filter((record) => record.state === 'minimized'));
  }

  /** The open window that is on top, or `null`. */
  get focused(): MkiWindowRecord<C, D, I> | null {
    for (let index = this.#list.length - 1; index >= 0; index--) {
      if (this.#list[index].state === 'open') {
        return this.#list[index];
      }
    }
    return null;
  }

  /** The part of the boundary windows may occupy, or `null` while the boundary is unknown. */
  get area(): MkiWindowRect | null {
    return this.#bounds ? Object.freeze(usableArea(this.#bounds, this.#insets)) : null;
  }

  get(id: string): MkiWindowRecord<C, D, I> | undefined {
    return this.#list.find((record) => record.id === id);
  }

  /** Calls the listener after every change of the window list. Returns the unsubscribe function. */
  subscribe(listener: (windows: readonly MkiWindowRecord<C, D, I>[]) => void): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  /** Calls the listener for every window that leaves the store. */
  onClosed(listener: (event: MkiWindowClosedEvent<C, D, I>) => void): () => void {
    this.#closedListeners.add(listener);
    return () => this.#closedListeners.delete(listener);
  }

  // ---------------------------------------------------------------- opening

  open(request: MkiWindowOpenRequest<C, D, I>): MkiWindowOpenResult<C, D, I> {
    const existing = request.id === undefined ? undefined : this.get(request.id);
    if (existing) {
      return { status: 'existing', record: this.#reopen(existing, request) };
    }

    const { maxWindows } = this.#config;
    const evicted: MkiWindowRecord<C, D, I>[] = [];
    if (maxWindows !== null && this.#list.length >= maxWindows) {
      const decision = this.#config.evictionStrategy(
        Object.freeze({ windows: this.#list, maxWindows }),
      );
      if (decision.action === 'reject') {
        return { status: 'rejected' };
      }
      if (decision.action === 'evict') {
        for (const id of decision.ids) {
          const record = this.get(id);
          if (record) {
            evicted.push(record);
          }
        }
      }
    }

    const area = this.area;
    const minSize = frozen(request.minSize ?? this.#config.minSize);
    const maxSize = frozen(request.maxSize === undefined ? this.#config.maxSize : request.maxSize);
    const size = frozen(
      constrainSize(request.size ?? this.#config.defaultSize, minSize, maxSize, area),
    );
    const remaining = Object.freeze(this.#list.filter((record) => !evicted.includes(record)));
    const bounds = this.#bounds ?? FALLBACK_BOUNDS;
    const placement = request.placement ?? this.#config.placement;
    const wanted =
      request.position ??
      placement(
        Object.freeze({
          size,
          bounds,
          insets: this.#insets,
          area: Object.freeze(usableArea(bounds, this.#insets)),
          windows: remaining,
        }),
      );

    const record: MkiWindowRecord<C, D, I> = {
      id: request.id ?? this.#nextId(),
      title: request.title ?? '',
      content: request.content,
      data: request.data as D,
      icon: request.icon,
      // Whole pixels keep text sharp, whatever the strategy computed.
      position: constrainPosition(
        { x: Math.round(wanted.x), y: Math.round(wanted.y) },
        size,
        area,
      ),
      size,
      state: 'open',
      pinned: request.pinned ?? false,
      movable: request.movable ?? this.#config.movable,
      resizable: request.resizable ?? this.#config.resizable,
      resizeEdges: request.resizeEdges ?? this.#config.resizeEdges,
      minSize,
      maxSize,
      closeOnEscape: request.closeOnEscape ?? this.#config.closeOnEscape,
      order: ++this.#sequence,
    };

    this.#commit([...remaining, record]);
    for (const gone of evicted) {
      this.#emitClosed(gone, undefined, 'evict');
    }
    return { status: 'created', record, evicted: Object.freeze(evicted) };
  }

  #reopen(
    existing: MkiWindowRecord<C, D, I>,
    request: MkiWindowOpenRequest<C, D, I>,
  ): MkiWindowRecord<C, D, I> {
    const behavior = request.reopenBehavior ?? this.#config.reopenBehavior;
    let next = existing;
    if (existing.state === 'minimized') {
      next = { ...next, state: 'open' };
    }
    if (behavior === 'update' && request.data !== undefined && request.data !== existing.data) {
      next = { ...next, data: request.data };
    }
    const onTop = this.focused === existing;
    if (next === existing && onTop) {
      return existing;
    }
    this.#commit([...this.#list.filter((record) => record !== existing), next]);
    return next;
  }

  #nextId(): string {
    let id: string;
    let counter = this.#sequence;
    do {
      id = `mki-window-${++counter}`;
    } while (this.get(id));
    return id;
  }

  // ---------------------------------------------------------------- focus and state

  /**
   * Moves an open window to the top. Returns whether anything changed: focusing the window
   * that is already on top is a no-op.
   */
  focus(id: string): boolean {
    const record = this.get(id);
    if (!record || record.state !== 'open' || this.focused === record) {
      return false;
    }
    this.#commit([...this.#list.filter((other) => other !== record), record]);
    return true;
  }

  minimize(id: string): boolean {
    const record = this.get(id);
    if (!record || record.state === 'minimized') {
      return false;
    }
    this.#replace(record, { ...record, state: 'minimized' });
    return true;
  }

  /** Brings a minimized window back, on top, with its position and size untouched. */
  restore(id: string): boolean {
    const record = this.get(id);
    if (!record || record.state === 'open') {
      return false;
    }
    this.#commit([
      ...this.#list.filter((other) => other !== record),
      { ...record, state: 'open' },
    ]);
    return true;
  }

  minimizeAll(): void {
    if (this.#list.some((record) => record.state === 'open')) {
      this.#commit(
        this.#list.map((record) =>
          record.state === 'open' ? { ...record, state: 'minimized' as const } : record,
        ),
      );
    }
  }

  setPinned(id: string, pinned: boolean): boolean {
    return this.#patch(id, (record) => (record.pinned === pinned ? record : { ...record, pinned }));
  }

  setTitle(id: string, title: string): boolean {
    return this.#patch(id, (record) => (record.title === title ? record : { ...record, title }));
  }

  setData(id: string, data: D): boolean {
    return this.#patch(id, (record) => (record.data === data ? record : { ...record, data }));
  }

  /** Moves a window. The position is limited to the boundary. */
  setPosition(id: string, position: MkiWindowPoint): boolean {
    return this.#patch(id, (record) => {
      const next = constrainPosition(position, record.size, this.area);
      return samePoint(next, record.position) ? record : { ...record, position: next };
    });
  }

  /** Resizes a window from its top-left corner. Size limits and the boundary apply. */
  setSize(id: string, size: MkiWindowSize): boolean {
    return this.#patch(id, (record) => this.#withRect(record, { ...record.position, ...size }));
  }

  /** Sets position and size in one step. Size limits and the boundary apply. */
  setRect(id: string, rect: MkiWindowRect): boolean {
    return this.#patch(id, (record) => this.#withRect(record, rect));
  }

  #withRect(record: MkiWindowRecord<C, D, I>, rect: MkiWindowRect): MkiWindowRecord<C, D, I> {
    const area = this.area;
    const size = constrainSize(
      { width: rect.width, height: rect.height },
      record.minSize,
      record.maxSize,
      area,
    );
    const position = constrainPosition({ x: rect.x, y: rect.y }, size, area);
    return samePoint(position, record.position) && sameSize(size, record.size)
      ? record
      : { ...record, position, size };
  }

  // ---------------------------------------------------------------- boundary

  /**
   * Tells the store how large the boundary is. Every window is limited to the new boundary
   * again, so none is left out of reach after the boundary shrinks.
   */
  setBounds(bounds: MkiWindowSize | null, insets: MkiWindowInsets = this.#insets): void {
    this.#bounds = frozen(bounds);
    this.#insets = frozen(insets);
    const area = this.area;
    if (!area) {
      return;
    }
    let changed = false;
    const next = this.#list.map((record) => {
      const position = constrainPosition(record.position, record.size, area);
      if (position === record.position) {
        return record;
      }
      changed = true;
      return { ...record, position };
    });
    if (changed) {
      this.#commit(next);
    }
  }

  // ---------------------------------------------------------------- closing

  /** Registers a check that runs before a window is closed. Returns the unregister function. */
  addCloseGuard(id: string, guard: MkiWindowCloseGuard): () => void {
    let set = this.#guards.get(id);
    if (!set) {
      set = new Set();
      this.#guards.set(id, set);
    }
    set.add(guard);
    return () => set.delete(guard);
  }

  /**
   * Asks a window to close: a pinned window stays, and every close guard has to agree.
   * Resolves to whether the window was closed.
   */
  async requestClose(id: string, result?: unknown): Promise<boolean> {
    const record = this.get(id);
    if (!record || record.pinned) {
      return false;
    }
    for (const guard of [...(this.#guards.get(id) ?? [])]) {
      let allowed: boolean;
      try {
        allowed = await guard();
      } catch {
        allowed = false;
      }
      if (!allowed) {
        return false;
      }
    }
    // A guard may have taken a while: the window can be gone or pinned by now.
    const current = this.get(id);
    if (!current || current.pinned) {
      return false;
    }
    return this.#remove(current, result, 'close');
  }

  /** Closes right away without asking the guards. A pinned window stays unless `force` is set. */
  close(id: string, result?: unknown, options: { force?: boolean } = {}): boolean {
    const record = this.get(id);
    if (!record || (record.pinned && !options.force)) {
      return false;
    }
    return this.#remove(record, result, options.force ? 'force' : 'close');
  }

  /** Asks every window that is not pinned to close. Resolves to the number of closed windows. */
  async closeAll(): Promise<number> {
    let closed = 0;
    for (const record of [...this.#list]) {
      if (!record.pinned && (await this.requestClose(record.id))) {
        closed++;
      }
    }
    return closed;
  }

  /** Closes every window, pinned and minimized ones included, without asking the guards. */
  forceCloseAll(reason: MkiWindowCloseReason = 'force'): void {
    const gone = this.#list;
    if (!gone.length) {
      return;
    }
    this.#guards.clear();
    this.#commit([]);
    for (const record of gone) {
      this.#emitClosed(record, undefined, reason);
    }
  }

  /** Closes everything and drops every listener. The store must not be used afterwards. */
  destroy(): void {
    this.forceCloseAll('destroy');
    this.#listeners.clear();
    this.#closedListeners.clear();
  }

  // ---------------------------------------------------------------- internals

  #remove(
    record: MkiWindowRecord<C, D, I>,
    result: unknown,
    reason: MkiWindowCloseReason,
  ): boolean {
    this.#commit(this.#list.filter((other) => other !== record));
    this.#emitClosed(record, result, reason);
    return true;
  }

  #emitClosed(
    record: MkiWindowRecord<C, D, I>,
    result: unknown,
    reason: MkiWindowCloseReason,
  ): void {
    this.#guards.delete(record.id);
    for (const listener of [...this.#closedListeners]) {
      listener(Object.freeze({ record, result, reason }));
    }
  }

  #patch(
    id: string,
    change: (record: MkiWindowRecord<C, D, I>) => MkiWindowRecord<C, D, I>,
  ): boolean {
    const record = this.get(id);
    if (!record) {
      return false;
    }
    const next = change(record);
    if (next === record) {
      return false;
    }
    this.#replace(record, next);
    return true;
  }

  #replace(record: MkiWindowRecord<C, D, I>, next: MkiWindowRecord<C, D, I>): void {
    this.#commit(this.#list.map((other) => (other === record ? next : other)));
  }

  #commit(next: readonly MkiWindowRecord<C, D, I>[]): void {
    const list = Object.freeze(next.map(freezeRecord));
    this.#list = list;
    for (const listener of [...this.#listeners]) {
      listener(list);
    }
  }
}
