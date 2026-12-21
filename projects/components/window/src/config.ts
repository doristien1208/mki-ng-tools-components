import { ElementRef, InjectionToken, Provider, inject } from '@angular/core';

import { MkiWindowEvictionStrategy, evictOldestUnpinned } from './core/eviction';
import { MKI_WINDOW_NO_INSETS } from './core/geometry';
import { MkiWindowPlacementStrategy, cascadePlacement } from './core/placement';
import {
  MKI_WINDOW_RESIZE_EDGES,
  MkiWindowInsets,
  MkiWindowReopenBehavior,
  MkiWindowResizeEdge,
  MkiWindowSize,
} from './core/types';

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

/** Every text the window parts show or announce. One language, replaceable as a whole. */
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

export interface MkiWindowConfig {
  /** Maximum number of windows, minimized ones included. `null`: no limit. */
  readonly maxWindows: number | null;
  /** Decides what happens when the limit is reached. */
  readonly evictionStrategy: MkiWindowEvictionStrategy;
  /** Whether opening an existing identifier again replaces the data of that window. */
  readonly reopenBehavior: MkiWindowReopenBehavior;
  readonly defaultSize: MkiWindowSize;
  readonly minSize: MkiWindowSize;
  /** `null`: as large as the boundary. */
  readonly maxSize: MkiWindowSize | null;
  readonly placement: MkiWindowPlacementStrategy;
  readonly boundary: MkiWindowBoundary;
  readonly insets: MkiWindowInsets;
  readonly movable: boolean;
  readonly resizable: boolean;
  readonly resizeEdges: readonly MkiWindowResizeEdge[];
  /** Distance of one arrow key press, for moving and resizing. */
  readonly keyboardStep: number;
  /** Distance of one arrow key press while Shift is held. */
  readonly keyboardStepLarge: number;
  readonly closeOnEscape: boolean;
  /**
   * Shortcut that moves focus to the next window; adding Shift goes backwards.
   * Written as `F6`, `ctrl+F6`, `alt+w`. `null` turns the shortcut off.
   */
  readonly cycleShortcut: string | null;
  readonly dockPosition: MkiWindowDockPosition;
  readonly labels: MkiWindowLabels;
}

/** A partial config. Nested objects (`insets`, `labels`) are merged key by key. */
export type MkiWindowConfigInput = Partial<Omit<MkiWindowConfig, 'insets' | 'labels'>> & {
  readonly insets?: Partial<MkiWindowInsets>;
  readonly labels?: Partial<MkiWindowLabels>;
};

export const MKI_WINDOW_DEFAULT_LABELS: MkiWindowLabels = {
  close: 'Close',
  closeDisabled: 'Pinned windows cannot be closed. Unpin the window first.',
  minimize: 'Minimize',
  pin: 'Pin',
  unpin: 'Unpin',
  pinned: 'Pinned',
  moveHint:
    'Arrow keys move the window. Hold Shift for larger steps. Hold Alt to resize instead.',
  dock: 'Minimized windows',
  restore: (title) => `Restore ${title}`,
  closeWindow: (title) => `Close ${title}`,
};

export const MKI_WINDOW_DEFAULT_CONFIG: MkiWindowConfig = {
  maxWindows: null,
  evictionStrategy: evictOldestUnpinned(),
  reopenBehavior: 'focus',
  defaultSize: { width: 400, height: 300 },
  minSize: { width: 200, height: 150 },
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
};

/** The resolved window config of the current injector. */
export const MKI_WINDOW_CONFIG = new InjectionToken<MkiWindowConfig>('MKI_WINDOW_CONFIG', {
  providedIn: 'root',
  factory: () => MKI_WINDOW_DEFAULT_CONFIG,
});

export function mergeMkiWindowConfig(
  base: MkiWindowConfig,
  overrides: MkiWindowConfigInput,
): MkiWindowConfig {
  const defined = Object.fromEntries(
    Object.entries(overrides).filter(([, value]) => value !== undefined),
  ) as MkiWindowConfigInput;
  return {
    ...base,
    ...defined,
    insets: { ...base.insets, ...defined.insets },
    labels: { ...base.labels, ...defined.labels },
  };
}

/**
 * Overrides window settings from this injector downwards. Values that are left out are
 * inherited from the surrounding injector, and ultimately from the built-in defaults.
 *
 * Use it in the application providers for global defaults. To give a part of the application
 * its own windows, use {@link provideMkiWindowScope} instead.
 */
export function provideMkiWindowConfig(config: MkiWindowConfigInput): Provider {
  return {
    provide: MKI_WINDOW_CONFIG,
    useFactory: () =>
      mergeMkiWindowConfig(
        inject(MKI_WINDOW_CONFIG, { skipSelf: true, optional: true }) ?? MKI_WINDOW_DEFAULT_CONFIG,
        config,
      ),
  };
}
