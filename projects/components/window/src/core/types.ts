/** A point in the coordinate space of the host layer (origin: top-left of the boundary). */
export interface MkiWindowPoint {
  readonly x: number;
  readonly y: number;
}

export interface MkiWindowSize {
  readonly width: number;
  readonly height: number;
}

export interface MkiWindowRect extends MkiWindowPoint, MkiWindowSize {}

/** Reserved space inside the boundary that windows must not enter. */
export interface MkiWindowInsets {
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly left: number;
}

/** A window is either open or minimized. Closing removes it; there is no "closed" state. */
export type MkiWindowState = 'open' | 'minimized';

export type MkiWindowResizeEdge = 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'nw';

/** @internal Every resize edge, clockwise from the top. */
export const MKI_WINDOW_RESIZE_EDGES: readonly MkiWindowResizeEdge[] = Object.freeze([
  'n',
  'ne',
  'e',
  'se',
  's',
  'sw',
  'w',
  'nw',
] as const);

/** What happens when `open()` is called with an identifier that already exists. */
export type MkiWindowReopenBehavior = 'focus' | 'update';

/**
 * @internal
 * Snapshot of one window. Every change produces a new snapshot; the old one stays as it was.
 *
 * Snapshots handed out by the library are frozen, their geometry included. `content`, `data`
 * and `icon` are passed through as given and are not frozen.
 *
 * `C` is the content (the Angular layer stores a component class here), `D` the data handed to
 * the content and `I` the icon. The core never looks inside any of the three.
 *
 * The public snapshot type is `MkiWindowEntry`, an interface of its own with the same members.
 */
export interface MkiWindowRecord<C = unknown, D = unknown, I = unknown> {
  readonly id: string;
  readonly title: string;
  readonly content: C;
  readonly data: D;
  readonly icon: I | undefined;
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

/** @internal Why a window left the store. */
export type MkiWindowCloseReason = 'close' | 'evict' | 'force' | 'destroy';

/** @internal */
export interface MkiWindowClosedEvent<C = unknown, D = unknown, I = unknown> {
  readonly record: MkiWindowRecord<C, D, I>;
  readonly result: unknown;
  readonly reason: MkiWindowCloseReason;
}

/** Return `false` (or a promise of `false`) to keep the window open. */
export type MkiWindowCloseGuard = () => boolean | Promise<boolean>;
