import {
  InjectionToken,
  InputSignalWithTransform,
  Injector,
  OutputRef,
  Signal,
  TemplateRef,
  Type,
  WritableSignal,
  computed,
  signal,
} from '@angular/core';

import {
  MkiWindowCloseGuard,
  MkiWindowPoint,
  MkiWindowResizeEdge,
  MkiWindowSize,
  MkiWindowState,
} from './core/types';
import type { MkiWindowManager } from './window-manager';

/** Text (an emoji, an icon-font ligature) or a template that renders the icon. */
export type MkiWindowIcon = string | TemplateRef<unknown>;

/**
 * The inputs of a content component, as accepted by `open()`.
 *
 * Signal inputs (`input()`, `model()`) are matched exactly. Other public members that are
 * neither signals, outputs nor methods are accepted as well, which covers `@Input()` fields;
 * whether such a member really is an input is checked when the window is opened.
 */
export type MkiWindowInputs<C> = unknown extends C
  ? Readonly<Record<string, unknown>>
  : {
      readonly [K in keyof C as C[K] extends InputSignalWithTransform<any, any>
        ? K
        : C[K] extends Signal<unknown> | OutputRef<unknown> | ((...args: never[]) => unknown)
          ? never
          : K]?: C[K] extends InputSignalWithTransform<any, infer Write> ? Write : C[K];
    };

/**
 * Snapshot of one window, as the window manager lists it and as the strategies see it. Every
 * change produces a new snapshot; the old one stays as it was.
 *
 * Snapshots are frozen, their geometry included. `content`, `data` and `icon` are passed
 * through as given and are not frozen.
 */
export interface MkiWindowEntry {
  readonly id: string;
  readonly title: string;
  /** The content component. */
  readonly content: Type<unknown>;
  /** The inputs handed to the content component. */
  readonly data: Readonly<Record<string, unknown>> | undefined;
  readonly icon: MkiWindowIcon | undefined;
  readonly position: MkiWindowPoint;
  readonly size: MkiWindowSize;
  readonly state: MkiWindowState;
  readonly pinned: boolean;
  readonly movable: boolean;
  readonly resizable: boolean;
  readonly resizeEdges: readonly MkiWindowResizeEdge[];
  readonly minSize: MkiWindowSize;
  /** `null` means "as large as the boundary allows". */
  readonly maxSize: MkiWindowSize | null;
  readonly closeOnEscape: boolean;
  /** Creation sequence. Lower is older. Independent of the stacking order. */
  readonly order: number;
}

/**
 * Handle of one window. `open()` returns it, and the content component can inject it:
 *
 * ```ts
 * private readonly windowRef = inject<MkiWindowRef<MyContent, MyResult>>(MkiWindowRef);
 * ```
 *
 * `C` is the content component, `R` the type of the value passed to `close()`. Only the window
 * manager creates window references.
 */
export abstract class MkiWindowRef<C = unknown, R = unknown> {
  abstract readonly id: string;
  /** The whole window snapshot. After closing it keeps the last known value. */
  abstract readonly record: Signal<MkiWindowEntry>;
  abstract readonly title: Signal<string>;
  abstract readonly state: Signal<MkiWindowState>;
  abstract readonly pinned: Signal<boolean>;
  abstract readonly position: Signal<MkiWindowPoint>;
  abstract readonly size: Signal<MkiWindowSize>;
  /** The data currently handed to the content component. */
  abstract readonly data: Signal<MkiWindowInputs<C> | undefined>;
  /** Whether this is the open window on top. */
  abstract readonly focused: Signal<boolean>;
  abstract readonly isClosed: Signal<boolean>;
  /** Resolves once the window is gone, with the value passed to `close()`, if any. */
  abstract readonly closed: Promise<R | undefined>;

  /**
   * Asks the window to close. Resolves to `false` when it stays open: it is pinned, or a close
   * guard refused.
   */
  abstract close(result?: R): Promise<boolean>;
  abstract minimize(): void;
  abstract restore(): void;
  /** Brings the window to the top (restoring it first when minimized) and moves focus into it. */
  abstract focus(): void;
  abstract setPinned(pinned: boolean): void;
  abstract togglePin(): void;
  abstract setTitle(title: string): void;
  /** Moves the window. The position is limited to the boundary. */
  abstract setPosition(position: MkiWindowPoint): void;
  /** Resizes the window. The size limits and the boundary apply. */
  abstract setSize(size: MkiWindowSize): void;
  /** Replaces the data handed to the content component. */
  abstract setData(data: MkiWindowInputs<C>): void;
  /**
   * Registers a check that runs before the window closes. Returning `false` keeps it open.
   * Returns a function that removes the check again.
   */
  abstract addCloseGuard(guard: MkiWindowCloseGuard): () => void;
}

/**
 * @internal
 * Bridges `MkiWindowHost` and `MkiWindowFrame` without a circular module import between
 * `window-frame.ts` and `window-manager.ts`.
 */
export const MKI_WINDOW_HOST_MANAGER = new InjectionToken<MkiWindowManager>(
  'MKI_WINDOW_HOST_MANAGER',
);

/** @internal The window reference the manager creates. */
export class MkiWindowRefImpl<C = unknown, R = unknown> extends MkiWindowRef<C, R> {
  readonly id: string;
  readonly record: Signal<MkiWindowEntry>;
  readonly title: Signal<string>;
  readonly state: Signal<MkiWindowState>;
  readonly pinned: Signal<boolean>;
  readonly position: Signal<MkiWindowPoint>;
  readonly size: Signal<MkiWindowSize>;
  readonly data: Signal<MkiWindowInputs<C> | undefined>;
  readonly focused: Signal<boolean>;
  readonly isClosed: Signal<boolean>;
  readonly closed: Promise<R | undefined>;

  /** Parent injector of the content component, when `open()` received one. */
  readonly contentInjector: Injector | undefined;

  readonly #manager: MkiWindowManager;
  readonly #snapshot: WritableSignal<MkiWindowEntry>;
  readonly #closedState = signal(false);
  #resolveClosed!: (result: R | undefined) => void;

  constructor(manager: MkiWindowManager, record: MkiWindowEntry, contentInjector: Injector | undefined) {
    super();
    this.#manager = manager;
    this.contentInjector = contentInjector;
    this.id = record.id;
    this.#snapshot = signal(record);
    this.record = this.#snapshot.asReadonly();
    this.title = computed(() => this.#snapshot().title);
    this.state = computed(() => this.#snapshot().state);
    this.pinned = computed(() => this.#snapshot().pinned);
    this.position = computed(() => this.#snapshot().position);
    this.size = computed(() => this.#snapshot().size);
    this.data = computed(() => this.#snapshot().data as MkiWindowInputs<C> | undefined);
    this.focused = computed(
      () => !this.#closedState() && manager.focusedWindow()?.id === this.id,
    );
    this.isClosed = this.#closedState.asReadonly();
    this.closed = new Promise((resolve) => (this.#resolveClosed = resolve));
  }

  close(result?: R): Promise<boolean> {
    return this.#manager.close(this.id, result);
  }

  minimize(): void {
    this.#manager.minimize(this.id);
  }

  restore(): void {
    this.#manager.restore(this.id);
  }

  focus(): void {
    this.#manager.focus(this.id);
  }

  setPinned(pinned: boolean): void {
    this.#manager._setPinned(this.id, pinned);
  }

  togglePin(): void {
    this.setPinned(!this.pinned());
  }

  setTitle(title: string): void {
    this.#manager._setTitle(this.id, title);
  }

  setPosition(position: MkiWindowPoint): void {
    this.#manager._setPosition(this.id, position);
  }

  setSize(size: MkiWindowSize): void {
    this.#manager._setSize(this.id, size);
  }

  setData(data: MkiWindowInputs<C>): void {
    this.#manager.setData(this.id, data as Readonly<Record<string, unknown>>);
  }

  addCloseGuard(guard: MkiWindowCloseGuard): () => void {
    return this.#manager._addCloseGuard(this.id, guard);
  }

  /** Called by the manager after every change of the window. */
  _update(record: MkiWindowEntry): void {
    this.#snapshot.set(record);
  }

  /** Called by the manager once the window is gone. */
  _markClosed(result: unknown): void {
    this.#closedState.set(true);
    this.#resolveClosed(result as R | undefined);
  }
}
