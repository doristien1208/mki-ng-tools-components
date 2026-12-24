import { InjectionToken, Provider, inject } from '@angular/core';

import { MKI_OVERFLOW_TAB_DEFAULT_LABELS, MkiOverflowTabLabels } from './core/labels';
import { MkiOverflowTabStrategy, compactOverflow } from './core/layout';
import { MkiOverflowTabActivation, MkiOverflowTabEdgeButtons } from './core/types';

/**
 * Settings of the tab strip that can be set for a part of the application. Every setting is
 * optional: what is left out is inherited from the surrounding injector, and ultimately from
 * the built-in defaults. `labels` are merged key by key. The inputs of a strip with the same
 * name win over these settings.
 */
export interface MkiOverflowTabConfig {
  /** The strategy that makes the layout plan. Default: `compactOverflow()`. */
  readonly overflow?: MkiOverflowTabStrategy;
  /** When the edge buttons appear. Default `'auto'`: on devices with a pointer that can hover. */
  readonly edgeButtons?: MkiOverflowTabEdgeButtons;
  /** What moving to a tab with the keyboard does. Default `'auto'`: it selects the tab at once. */
  readonly activation?: MkiOverflowTabActivation;
  /** Texts of the strip. Default: English. */
  readonly labels?: Partial<MkiOverflowTabLabels>;
}

/** @internal The settings with every value filled in. Frozen. */
export interface MkiOverflowTabResolvedConfig {
  readonly overflow: MkiOverflowTabStrategy;
  readonly edgeButtons: MkiOverflowTabEdgeButtons;
  readonly activation: MkiOverflowTabActivation;
  readonly labels: MkiOverflowTabLabels;
}

/** @internal */
export const MKI_OVERFLOW_TAB_DEFAULT_CONFIG: MkiOverflowTabResolvedConfig = Object.freeze({
  overflow: compactOverflow(),
  edgeButtons: 'auto',
  activation: 'auto',
  labels: MKI_OVERFLOW_TAB_DEFAULT_LABELS,
});

/** @internal The resolved config of the current injector. */
export const MKI_OVERFLOW_TAB_CONFIG = new InjectionToken<MkiOverflowTabResolvedConfig>(
  'MKI_OVERFLOW_TAB_CONFIG',
  { providedIn: 'root', factory: () => MKI_OVERFLOW_TAB_DEFAULT_CONFIG },
);

/**
 * A copy without the keys whose value is `undefined`. A key that is present but not set must
 * not hide the value it would otherwise inherit.
 */
function definedOnly<T extends object>(value: T | undefined): Partial<T> {
  return value
    ? (Object.fromEntries(Object.entries(value).filter(([, entry]) => entry !== undefined)) as Partial<T>)
    : {};
}

/**
 * @internal
 * Merges settings into a resolved config. The result is frozen. A setting that is `undefined`
 * counts as left out, also inside `labels`.
 */
export function mergeMkiOverflowTabConfig(
  base: MkiOverflowTabResolvedConfig,
  overrides: MkiOverflowTabConfig,
): MkiOverflowTabResolvedConfig {
  const defined: MkiOverflowTabConfig = definedOnly(overrides);
  return Object.freeze({
    ...base,
    ...defined,
    labels: Object.freeze({ ...base.labels, ...definedOnly(defined.labels) }),
  });
}

/**
 * Overrides settings of the tab strip from this injector downwards. Values that are left out
 * are inherited from the surrounding injector, and ultimately from the built-in defaults.
 *
 * Use it in the application providers for global defaults, or in the providers of a route or a
 * component to give a part of the application its own settings.
 */
export function provideMkiOverflowTabConfig(config: MkiOverflowTabConfig): Provider {
  return {
    provide: MKI_OVERFLOW_TAB_CONFIG,
    useFactory: () =>
      mergeMkiOverflowTabConfig(
        inject(MKI_OVERFLOW_TAB_CONFIG, { skipSelf: true, optional: true }) ?? MKI_OVERFLOW_TAB_DEFAULT_CONFIG,
        config,
      ),
  };
}
