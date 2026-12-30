import { InjectionToken, Provider, inject } from '@angular/core';

import { MKI_FACET_FILTER_DEFAULT_LABELS, MkiFacetFilterLabels } from './core/labels';
import { MkiFacetFilterLimit, MkiFacetFilterUnavailable } from './core/types';

/**
 * Settings of the facet filter that can be set for a part of the application. Every setting is
 * optional: what is left out is inherited from the surrounding injector, and ultimately from
 * the built-in defaults. `labels` are merged key by key. The inputs of a component with the
 * same name win over these settings, and the ones of a single facet win over both.
 */
export interface MkiFacetFilterConfig {
  /** What happens to options that lead to no item. Default `'hide'`. */
  readonly unavailable?: MkiFacetFilterUnavailable;
  /** How many options a facet shows at first. Default `8`. */
  readonly limit?: MkiFacetFilterLimit;
  /** Whether the options show how many items they lead to. Default `true`. */
  readonly counts?: boolean;
  /** Whether the component shows its control that removes every choice. Default `true`. */
  readonly clearControl?: boolean;
  /**
   * Whether the panel can be closed: always, never, or while a media query matches, for example
   * `'(max-width: 60rem)'`. Default `false`.
   */
  readonly collapsible?: boolean | string;
  /** Texts of the component. Default: English. */
  readonly labels?: Partial<MkiFacetFilterLabels>;
}

/** @internal The settings with every value filled in. Frozen. */
export interface MkiFacetFilterResolvedConfig extends Required<MkiFacetFilterConfig> {
  readonly labels: MkiFacetFilterLabels;
}

/** @internal */
export const MKI_FACET_FILTER_DEFAULT_CONFIG: MkiFacetFilterResolvedConfig = Object.freeze({
  unavailable: 'hide',
  limit: 8,
  counts: true,
  clearControl: true,
  collapsible: false,
  labels: MKI_FACET_FILTER_DEFAULT_LABELS,
});

/** @internal The resolved config of the current injector. */
export const MKI_FACET_FILTER_CONFIG = new InjectionToken<MkiFacetFilterResolvedConfig>('MKI_FACET_FILTER_CONFIG', {
  providedIn: 'root',
  factory: () => MKI_FACET_FILTER_DEFAULT_CONFIG,
});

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
export function mergeMkiFacetFilterConfig(
  base: MkiFacetFilterResolvedConfig,
  overrides: MkiFacetFilterConfig,
): MkiFacetFilterResolvedConfig {
  const defined: MkiFacetFilterConfig = definedOnly(overrides);
  return Object.freeze({
    ...base,
    ...defined,
    labels: Object.freeze({ ...base.labels, ...definedOnly(defined.labels) }),
  });
}

/**
 * Overrides settings of the facet filter from this injector downwards. Values that are left out
 * are inherited from the surrounding injector, and ultimately from the built-in defaults.
 *
 * Use it in the application providers for global defaults, or in the providers of a route or a
 * component to give a part of the application its own settings.
 */
export function provideMkiFacetFilterConfig(config: MkiFacetFilterConfig): Provider {
  return {
    provide: MKI_FACET_FILTER_CONFIG,
    useFactory: () =>
      mergeMkiFacetFilterConfig(
        inject(MKI_FACET_FILTER_CONFIG, { skipSelf: true, optional: true }) ?? MKI_FACET_FILTER_DEFAULT_CONFIG,
        config,
      ),
  };
}
