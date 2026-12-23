import { InjectionToken, Provider, inject } from '@angular/core';

import { MKI_TREE_DEFAULT_LABELS, MkiTreeLabels } from './core/labels';
import {
  MkiTreeDuplicateSetting,
  MkiTreeDuplicateStrategy,
  MkiTreeNameComparison,
  MkiTreeNameValidator,
  appendSequence,
  nameForbiddenCharacters,
  nameMaxLength,
  nameRequired,
  rejectDuplicate,
} from './core/naming';
import { MkiTreeInitialExpansion } from './core/types';

/** Browser: whether the item area of a folder comes before or after its subfolders. */
export type MkiTreeItemsPlacement = 'first' | 'last';

/** Whether reaching the end of a paged list loads the next page, or a control does. */
export type MkiTreeLoadMoreMode = 'auto' | 'manual';

/**
 * Tree settings that can be set for a part of the application. Every setting is optional: what
 * is left out is inherited from the surrounding injector, and ultimately from the built-in
 * defaults. `labels` are merged key by key. The inputs of a tree with the same name win over
 * these settings.
 */
export interface MkiTreeConfig {
  /** Which folders start expanded. Default `'all'`. */
  readonly initialExpansion?: MkiTreeInitialExpansion;
  /** Browser: where the item area of a folder goes. Default `'first'`. */
  readonly itemsPlacement?: MkiTreeItemsPlacement;
  /** Browser: number of levels whose headers stay in view while scrolling. Default `0` (off). */
  readonly stickyDepth?: number;
  /** Distance in pixels before the end of a paged list at which the next page is requested. Default `200`. */
  readonly loadMoreMargin?: number;
  /** Default `'auto'`. */
  readonly loadMoreMode?: MkiTreeLoadMoreMode;
  /**
   * Checks a folder name passes, in order. Default: `nameRequired()`,
   * `nameForbiddenCharacters()`, `nameMaxLength()`.
   */
  readonly nameValidators?: readonly MkiTreeNameValidator[];
  /** How names are compared when looking for a duplicate among siblings. Default `'case-insensitive'`. */
  readonly nameComparison?: MkiTreeNameComparison;
  /**
   * What happens to a name a sibling has already. Default: creating adds a sequence number
   * (`appendSequence()`), renaming is refused (`rejectDuplicate()`).
   */
  readonly duplicateStrategy?: MkiTreeDuplicateSetting;
  /** Name of a new folder when none is entered. Default `'New folder'`. */
  readonly defaultFolderName?: string;
  /** Texts of the tree. Default: English. */
  readonly labels?: Partial<MkiTreeLabels>;
}

/** @internal The settings with every value filled in. Frozen. */
export interface MkiTreeResolvedConfig {
  readonly initialExpansion: MkiTreeInitialExpansion;
  readonly itemsPlacement: MkiTreeItemsPlacement;
  readonly stickyDepth: number;
  readonly loadMoreMargin: number;
  readonly loadMoreMode: MkiTreeLoadMoreMode;
  readonly nameValidators: readonly MkiTreeNameValidator[];
  readonly nameComparison: MkiTreeNameComparison;
  readonly duplicateStrategy: {
    readonly create: MkiTreeDuplicateStrategy;
    readonly rename: MkiTreeDuplicateStrategy;
  };
  readonly defaultFolderName: string;
  readonly labels: MkiTreeLabels;
}

/** @internal */
export const MKI_TREE_DEFAULT_CONFIG: MkiTreeResolvedConfig = Object.freeze({
  initialExpansion: 'all',
  itemsPlacement: 'first',
  stickyDepth: 0,
  loadMoreMargin: 200,
  loadMoreMode: 'auto',
  nameValidators: Object.freeze([nameRequired(), nameForbiddenCharacters(), nameMaxLength()]),
  nameComparison: 'case-insensitive',
  duplicateStrategy: Object.freeze({ create: appendSequence(), rename: rejectDuplicate() }),
  defaultFolderName: 'New folder',
  labels: MKI_TREE_DEFAULT_LABELS,
});

/** @internal The resolved tree config of the current injector. */
export const MKI_TREE_CONFIG = new InjectionToken<MkiTreeResolvedConfig>('MKI_TREE_CONFIG', {
  providedIn: 'root',
  factory: () => MKI_TREE_DEFAULT_CONFIG,
});

/** @internal Applies a duplicate setting on top of the strategies in force. */
export function mergeMkiTreeDuplicateStrategy(
  base: MkiTreeResolvedConfig['duplicateStrategy'],
  setting: MkiTreeDuplicateSetting | undefined,
): MkiTreeResolvedConfig['duplicateStrategy'] {
  if (!setting) {
    return base;
  }
  return Object.freeze(
    typeof setting === 'function'
      ? { create: setting, rename: setting }
      : { create: setting.create ?? base.create, rename: setting.rename ?? base.rename },
  );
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
 * Merges settings into a resolved config. The result is frozen. Lists that came from the
 * caller are copied first, so the caller's own objects stay writable. A setting that is
 * `undefined` counts as left out, also inside `labels`.
 */
export function mergeMkiTreeConfig(
  base: MkiTreeResolvedConfig,
  overrides: MkiTreeConfig,
): MkiTreeResolvedConfig {
  const defined: MkiTreeConfig = definedOnly(overrides);
  const expansion = defined.initialExpansion ?? base.initialExpansion;
  return Object.freeze({
    ...base,
    ...defined,
    initialExpansion:
      typeof expansion === 'object' && !Object.isFrozen(expansion)
        ? Object.freeze([...expansion])
        : expansion,
    nameValidators: defined.nameValidators
      ? Object.freeze([...defined.nameValidators])
      : base.nameValidators,
    duplicateStrategy: mergeMkiTreeDuplicateStrategy(base.duplicateStrategy, defined.duplicateStrategy),
    labels: Object.freeze({ ...base.labels, ...definedOnly(defined.labels) }),
  });
}

/**
 * Overrides tree settings from this injector downwards. Values that are left out are inherited
 * from the surrounding injector, and ultimately from the built-in defaults.
 *
 * Use it in the application providers for global defaults, or in the providers of a route or a
 * component to give a part of the application its own settings.
 */
export function provideMkiTreeConfig(config: MkiTreeConfig): Provider {
  return {
    provide: MKI_TREE_CONFIG,
    useFactory: () =>
      mergeMkiTreeConfig(
        inject(MKI_TREE_CONFIG, { skipSelf: true, optional: true }) ?? MKI_TREE_DEFAULT_CONFIG,
        config,
      ),
  };
}
