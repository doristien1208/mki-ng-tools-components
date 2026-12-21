import {
  InputSignalWithTransform,
  Injector,
  OutputRef,
  Signal,
  TemplateRef,
  Type,
  computed,
  signal,
} from '@angular/core';

import {
  MkiWindowCloseGuard,
  MkiWindowPoint,
  MkiWindowRecord,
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

/** A window as the Angular layer stores it. */
export type MkiWindowEntry = MkiWindowRecord<
  Type<unknown>,
  Readonly<Record<string, unknown>> | undefined,
  MkiWindowIcon
>;

/**
 * Handle of one window. `open()` returns it, and the content component can inject it:
 *
 * ```ts
 * private readonly windowRef = inject<MkiWindowRef<MyContent, MyResult>>(MkiWindowRef);
 * ```
 *
 * `C` is the content component, `R` the type of the value passed to `close()`.
 */
export class MkiWindowRef<C = unknown, R = unknown> {
  readonly id: string;

  private readonly snapshot;
  private readonly closedState = signal(false);
  private resolveClosed!: (result: R | undefined) => void;

  /** The whole window record. After closing it keeps the last known value. */
  readonly record: Signal<MkiWindowEntry>;
  readonly title: Signal<string>;
  readonly state: Signal<MkiWindowState>;
  readonly pinned: Signal<boolean>;
  readonly position: Signal<MkiWindowPoint>;
  readonly size: Signal<MkiWindowSize>;
  /** The data currently handed to the content component. */
  readonly data: Signal<MkiWindowInputs<C> | undefined>;
  /** Whether this is the open window on top. */
  readonly focused: Signal<boolean>;
  readonly isClosed: Signal<boolean> = this.closedState.asReadonly();

  /** Resolves once the window is gone, with the value passed to `close()`, if any. */
  readonly closed: Promise<R | undefined> = new Promise((resolve) => (this.resolveClosed = resolve));

  /** @internal Created by the window manager. */
  constructor(
    private readonly manager: MkiWindowManager,
    record: MkiWindowEntry,
    /** @internal Parent injector of the content component, when `open()` received one. */
    readonly contentInjector: Injector | undefined,
  ) {
    this.id = record.id;
    this.snapshot = signal(record);
    this.record = this.snapshot.asReadonly();
    this.title = computed(() => this.snapshot().title);
    this.state = computed(() => this.snapshot().state);
    this.pinned = computed(() => this.snapshot().pinned);
    this.position = computed(() => this.snapshot().position);
    this.size = computed(() => this.snapshot().size);
    this.data = computed(() => this.snapshot().data as MkiWindowInputs<C> | undefined);
    this.focused = computed(
      () => !this.closedState() && this.manager.focusedWindow()?.id === this.id,
    );
  }

  /**
   * Asks the window to close. Resolves to `false` when it stays open: it is pinned, or a close
   * guard refused.
   */
  close(result?: R): Promise<boolean> {
    return this.manager.close(this.id, result);
  }

  minimize(): void {
    this.manager.minimize(this.id);
  }

  restore(): void {
    this.manager.restore(this.id);
  }

  /** Brings the window to the top (restoring it first when minimized) and moves focus into it. */
  focus(): void {
    this.manager.focus(this.id);
  }

  setPinned(pinned: boolean): void {
    this.manager.store.setPinned(this.id, pinned);
  }

  togglePin(): void {
    this.setPinned(!this.pinned());
  }

  setTitle(title: string): void {
    this.manager.store.setTitle(this.id, title);
  }

  /** Moves the window. The position is limited to the boundary. */
  setPosition(position: MkiWindowPoint): void {
    this.manager.store.setPosition(this.id, position);
  }

  /** Resizes the window. The size limits and the boundary apply. */
  setSize(size: MkiWindowSize): void {
    this.manager.store.setSize(this.id, size);
  }

  /** Replaces the data handed to the content component. */
  setData(data: MkiWindowInputs<C>): void {
    this.manager.setData(this.id, data as Readonly<Record<string, unknown>>);
  }

  /**
   * Registers a check that runs before the window closes. Returning `false` keeps it open.
   * Returns a function that removes the check again.
   */
  addCloseGuard(guard: MkiWindowCloseGuard): () => void {
    return this.manager.store.addCloseGuard(this.id, guard);
  }

  /** @internal */
  _update(record: MkiWindowEntry): void {
    this.snapshot.set(record);
  }

  /** @internal */
  _markClosed(result: unknown): void {
    this.closedState.set(true);
    this.resolveClosed(result as R | undefined);
  }
}
