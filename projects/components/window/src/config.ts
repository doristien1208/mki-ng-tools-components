import { ElementRef, InjectionToken, Provider, inject } from '@angular/core';

import { MKI_WINDOW_NO_INSETS } from './core/geometry';
import {
  MKI_WINDOW_RESIZE_EDGES,
  MkiWindowInsets,
  MkiWindowReopenBehavior,
  MkiWindowResizeEdge,
  MkiWindowSize,
} from './core/types';
import {
  MkiWindowEvictionStrategy,
  MkiWindowPlacementStrategy,
  cascadePlacement,
  evictOldestUnpinned,
} from './strategies';

/**
 * Where windows may go.
 *
 * - `viewport`: the host layer covers the viewport.
 * - `parent`: the host layer fills its nearest positioned ancestor.
 * - an element (or a function returning one): the host layer follows that element.
 */
export type MkiWindowBoundary =
  | 'viewport'
  | 'parent'
  | HTMLElement
  | ElementRef<HTMLElement>
  | (() => HTMLElement | ElementRef<HTMLElement> | null | undefined);

export type MkiWindowDockPosition = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';

/** Every text the window parts show or announce. Replace them to localize the windows. */
export interface MkiWindowLabels {
  /** Name of the close control. */
  readonly close: string;
  /** Explanation shown on a close control that is disabled because the window is pinned. */
  readonly closeDisabled: string;
  readonly minimize: string;
  readonly pin: string;
  readonly unpin: string;
  /** Text alternative of the pinned marker. */
  readonly pinned: string;
  /** Keyboard instructions announced for the drag handle. */
  readonly moveHint: string;
  /** Name and visible title of the dock. */
  readonly dock: string;
  /** Name of the control that restores a minimized window. */
  readonly restore: (title: string) => string;
  /** Name of the control that closes a minimized window from the dock. */
  readonly closeWindow: (title: string) => string;
}

/**
 * Window settings. Every setting is optional: what is left out is inherited from the
 * surrounding injector, and ultimately from the built-in defaults. `insets` and `labels` are
 * merged key by key.
 */
export interface MkiWindowConfig {
  /** Maximum number of windows, minimized ones included. `null`: no limit. Default `null`. */
  readonly maxWindows?: number | null;
  /** Decides what happens when the limit is reached. Default `evictOldestUnpinned()`. */
  readonly evictionStrategy?: MkiWindowEvictionStrategy;
  /** Whether opening an existing identifier again replaces its data. Default `'focus'`. */
  readonly reopenBehavior?: MkiWindowReopenBehavior;
  /** Size of a new window. Default 400 × 300. */
  readonly defaultSize?: MkiWindowSize;
  /** Default 200 × 150. */
  readonly minSize?: MkiWindowSize;
  /** `null`: as large as the boundary. Default `null`. */
  readonly maxSize?: MkiWindowSize | null;
  /** Decides where a new window goes. Default `cascadePlacement()`. */
  readonly placement?: MkiWindowPlacementStrategy;
  /** Where windows may go. Default `'viewport'`. */
  readonly boundary?: MkiWindowBoundary;
  /** Reserved space inside the boundary that windows stay out of. Default 0 on every side. */
  readonly insets?: Partial<MkiWindowInsets>;
  /** Default `true`. */
  readonly movable?: boolean;
  /** Default `true`. */
  readonly resizable?: boolean;
  /** Edges that resize the window. Default: all eight. */
  readonly resizeEdges?: readonly MkiWindowResizeEdge[];
  /** Distance of one arrow key press, for moving and resizing. Default `10`. */
  readonly keyboardStep?: number;
  /** Distance of one arrow key press while Shift is held. Default `50`. */
  readonly keyboardStepLarge?: number;
  /** Whether Esc closes the window that has focus. Default `false`. */
  readonly closeOnEscape?: boolean;
  /**
   * Shortcut that moves focus to the next window; adding Shift goes backwards.
   * Written as `F6`, `ctrl+F6`, `alt+w`. `null` turns the shortcut off. Default `'F6'`.
   */
  readonly cycleShortcut?: string | null;
  /** Corner of the dock. Default `'bottom-right'`. */
  readonly dockPosition?: MkiWindowDockPosition;
  /** Texts of the window parts. Default: English. */
  readonly labels?: Partial<MkiWindowLabels>;
}

/** @internal The settings with every value filled in. Frozen. */
export type MkiWindowResolvedConfig = {
  readonly [K in Exclude<keyof MkiWindowConfig, 'insets' | 'labels'>]-?: Exclude<
    MkiWindowConfig[K],
    undefined
  >;
} & {
  readonly insets: MkiWindowInsets;
  readonly labels: MkiWindowLabels;
};

/** @internal */
export const MKI_WINDOW_DEFAULT_LABELS: MkiWindowLabels = Object.freeze({
  close: 'Close',
  closeDisabled: 'Pinned windows cannot be closed. Unpin the window first.',
  minimize: 'Minimize',
  pin: 'Pin',
  unpin: 'Unpin',
  pinned: 'Pinned',
  moveHint:
    'Arrow keys move the window. Hold Shift for larger steps. Hold Alt to resize instead.',
  dock: 'Minimized windows',
  restore: (title: string) => `Restore ${title}`,
  closeWindow: (title: string) => `Close ${title}`,
});

/** @internal */
export const MKI_WINDOW_DEFAULT_CONFIG: MkiWindowResolvedConfig = Object.freeze({
  maxWindows: null,
  evictionStrategy: evictOldestUnpinned(),
  reopenBehavior: 'focus',
  defaultSize: Object.freeze({ width: 400, height: 300 }),
  minSize: Object.freeze({ width: 200, height: 150 }),
  maxSize: null,
  placement: cascadePlacement(),
  boundary: 'viewport',
  insets: MKI_WINDOW_NO_INSETS,
  movable: true,
  resizable: true,
  resizeEdges: MKI_WINDOW_RESIZE_EDGES,
  keyboardStep: 10,
  keyboardStepLarge: 50,
  closeOnEscape: false,
  cycleShortcut: 'F6',
  dockPosition: 'bottom-right',
  labels: MKI_WINDOW_DEFAULT_LABELS,
});

/** @internal The resolved window config of the current injector. */
export const MKI_WINDOW_CONFIG = new InjectionToken<MkiWindowResolvedConfig>('MKI_WINDOW_CONFIG', {
  providedIn: 'root',
  factory: () => MKI_WINDOW_DEFAULT_CONFIG,
});

/**
 * @internal
 * Marks the injector of a window scope. A scoped manager never creates a host layer by itself.
 */
export const MKI_WINDOW_SCOPE = new InjectionToken<boolean>('MKI_WINDOW_SCOPE');

/** A frozen copy of a plain value object, or the value itself when it is frozen already. */
function frozen<T extends object | null | undefined>(value: T): T {
  if (!value || Object.isFrozen(value)) {
    return value;
  }
  return Object.freeze(Array.isArray(value) ? [...value] : { ...value }) as T;
}

/**
 * @internal
 * A copy without the keys whose value is `undefined`. A key that is present but not set must
 * not hide the value it would otherwise inherit.
 */
export function definedOnly<T extends object>(value: T | undefined): Partial<T> {
  return value
    ? (Object.fromEntries(
        Object.entries(value).filter(([, entry]) => entry !== undefined),
      ) as Partial<T>)
    : {};
}

/**
 * @internal
 * Merges settings into a resolved config. The result is frozen. Objects that came from the
 * caller are copied first, so the caller's own objects stay writable. A setting that is
 * `undefined` counts as left out, also inside `insets` and `labels`.
 */
export function mergeMkiWindowConfig(
  base: MkiWindowResolvedConfig,
  overrides: MkiWindowConfig,
): MkiWindowResolvedConfig {
  const defined: MkiWindowConfig = definedOnly(overrides);
  return Object.freeze({
    ...base,
    ...defined,
    defaultSize: frozen(defined.defaultSize ?? base.defaultSize),
    minSize: frozen(defined.minSize ?? base.minSize),
    maxSize: frozen(defined.maxSize === undefined ? base.maxSize : defined.maxSize),
    resizeEdges: frozen(defined.resizeEdges ?? base.resizeEdges),
    insets: Object.freeze({ ...base.insets, ...definedOnly(defined.insets) }),
    labels: Object.freeze({ ...base.labels, ...definedOnly(defined.labels) }),
  });
}

/**
 * Overrides window settings from this injector downwards. Values that are left out are
 * inherited from the surrounding injector, and ultimately from the built-in defaults.
 *
 * Use it in the application providers for global defaults. To give a part of the application
 * its own windows, use {@link provideMkiWindowScope} instead.
 */
export function provideMkiWindowConfig(config: MkiWindowConfig): Provider {
  return {
    provide: MKI_WINDOW_CONFIG,
    useFactory: () =>
      mergeMkiWindowConfig(
        inject(MKI_WINDOW_CONFIG, { skipSelf: true, optional: true }) ?? MKI_WINDOW_DEFAULT_CONFIG,
        config,
      ),
  };
}
