import * as eviction from './core/eviction';
import { MkiWindowEvictionDecision } from './core/eviction';
import * as placement from './core/placement';
import { MkiCascadePlacementOptions, MkiEdgePlacementOptions } from './core/placement';
import { MkiWindowInsets, MkiWindowPoint, MkiWindowRect, MkiWindowSize } from './core/types';
import type { MkiWindowEntry } from './window-ref';

/*
 * The strategies as an application sees them: they work on the window snapshots the window
 * manager lists. The state core has the implementations, written for any snapshot type.
 */

// ---------------------------------------------------------------- placement

/** What a placement strategy gets to see. The context and everything in it is frozen. */
export interface MkiWindowPlacementContext {
  /** Size of the window being placed. */
  readonly size: MkiWindowSize;
  /** Size of the boundary. */
  readonly bounds: MkiWindowSize;
  readonly insets: MkiWindowInsets;
  /** The boundary minus the insets, in host coordinates. */
  readonly area: MkiWindowRect;
  /** Windows that already exist, minimized ones included. */
  readonly windows: readonly MkiWindowEntry[];
}

/**
 * Decides where a new window goes. The result is always passed through the boundary limits
 * afterwards, so a strategy does not have to clamp.
 */
export type MkiWindowPlacementStrategy = (context: MkiWindowPlacementContext) => MkiWindowPoint;

/**
 * Cascade: every slot is shifted right and down from the previous one. The first slot that no
 * existing window sits on is used, so closing a window frees its slot again.
 */
export function cascadePlacement(
  options: MkiCascadePlacementOptions = {},
): MkiWindowPlacementStrategy {
  return placement.cascadePlacement(options);
}

/** Places the window in the middle of the usable area. */
export function centerPlacement(): MkiWindowPlacementStrategy {
  return placement.centerPlacement();
}

/** Docks the window against one edge of the usable area, keeping a margin. */
export function edgePlacement(options: MkiEdgePlacementOptions): MkiWindowPlacementStrategy {
  return placement.edgePlacement(options);
}

// ---------------------------------------------------------------- eviction

/** What an eviction strategy gets to see. The context and everything in it is frozen. */
export interface MkiWindowEvictionContext {
  /** Existing windows, minimized ones included. */
  readonly windows: readonly MkiWindowEntry[];
  readonly maxWindows: number;
}

/** Decides what happens when a new window is requested while the limit is reached. */
export type MkiWindowEvictionStrategy = (
  context: MkiWindowEvictionContext,
) => MkiWindowEvictionDecision;

/**
 * Closes the oldest windows that are not pinned until the new window fits. When every window
 * is pinned nothing can be closed and the limit is exceeded.
 */
export function evictOldestUnpinned(): MkiWindowEvictionStrategy {
  return eviction.evictOldestUnpinned();
}

/** Refuses to open a new window while the limit is reached. */
export function rejectWhenFull(): MkiWindowEvictionStrategy {
  return eviction.rejectWhenFull();
}
