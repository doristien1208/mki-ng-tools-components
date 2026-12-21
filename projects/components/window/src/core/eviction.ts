import { MkiWindowRecord } from './types';

/** What an eviction strategy gets to see. The context and everything in it is frozen. */
export interface MkiWindowEvictionContext {
  /** Existing windows, minimized ones included. */
  readonly windows: readonly MkiWindowRecord[];
  readonly maxWindows: number;
}

export type MkiWindowEvictionDecision =
  /** Close these windows, then open the new one. */
  | { readonly action: 'evict'; readonly ids: readonly string[] }
  /** Do not open the new window. */
  | { readonly action: 'reject' }
  /** Open the new window even though the limit is exceeded. */
  | { readonly action: 'allow' };

/** Decides what happens when a new window is requested while the limit is reached. */
export type MkiWindowEvictionStrategy = (
  context: MkiWindowEvictionContext,
) => MkiWindowEvictionDecision;

/**
 * Closes the oldest windows that are not pinned until the new window fits. When every window
 * is pinned nothing can be closed and the limit is exceeded.
 */
export function evictOldestUnpinned(): MkiWindowEvictionStrategy {
  return ({ windows, maxWindows }) => {
    const needed = windows.length - maxWindows + 1;
    const ids = windows
      .filter((record) => !record.pinned)
      .sort((a, b) => a.order - b.order)
      .slice(0, Math.max(0, needed))
      .map((record) => record.id);
    return ids.length ? { action: 'evict', ids } : { action: 'allow' };
  };
}

/** Refuses to open a new window while the limit is reached. */
export function rejectWhenFull(): MkiWindowEvictionStrategy {
  return () => ({ action: 'reject' });
}
