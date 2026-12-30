import { InjectionToken, Provider, inject } from '@angular/core';

import { MKI_LINK_MAPPER_DEFAULT_LABELS, MkiLinkMapperLabels } from './core/labels';
import { MkiLinkMapperCanLink, MkiLinkMapperLimit } from './core/types';

/**
 * Settings of the link mapper that can be set for a part of the application. Every setting is
 * optional: what is left out is inherited from the surrounding injector, and ultimately from
 * the built-in defaults. `labels` are merged key by key. The inputs of a component with the
 * same name win over these settings.
 */
export interface MkiLinkMapperConfig {
  /** How many links a source item can have. Default `1`. */
  readonly linksPerSource?: MkiLinkMapperLimit;
  /** How many links a target item can have. Default `'unlimited'`. */
  readonly linksPerTarget?: MkiLinkMapperLimit;
  /** Decides which pairs the user can link. Default: every pair. */
  readonly canLink?: MkiLinkMapperCanLink;
  /** Whether the component shows its control for the filter. Default `true`. */
  readonly filterControl?: boolean;
  /** Whether the hint line is shown. Default `true`. */
  readonly hint?: boolean;
  /** Texts of the component. Default: English. */
  readonly labels?: Partial<MkiLinkMapperLabels>;
}

/** @internal The settings with every value filled in. Frozen. */
export interface MkiLinkMapperResolvedConfig {
  readonly linksPerSource: MkiLinkMapperLimit;
  readonly linksPerTarget: MkiLinkMapperLimit;
  /** `null`: every pair. */
  readonly canLink: MkiLinkMapperCanLink | null;
  readonly filterControl: boolean;
  readonly hint: boolean;
  readonly labels: MkiLinkMapperLabels;
}

/** @internal */
export const MKI_LINK_MAPPER_DEFAULT_CONFIG: MkiLinkMapperResolvedConfig = Object.freeze({
  linksPerSource: 1,
  linksPerTarget: 'unlimited',
  canLink: null,
  filterControl: true,
  hint: true,
  labels: MKI_LINK_MAPPER_DEFAULT_LABELS,
});

/** @internal The resolved config of the current injector. */
export const MKI_LINK_MAPPER_CONFIG = new InjectionToken<MkiLinkMapperResolvedConfig>('MKI_LINK_MAPPER_CONFIG', {
  providedIn: 'root',
  factory: () => MKI_LINK_MAPPER_DEFAULT_CONFIG,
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
export function mergeMkiLinkMapperConfig(
  base: MkiLinkMapperResolvedConfig,
  overrides: MkiLinkMapperConfig,
): MkiLinkMapperResolvedConfig {
  const defined: MkiLinkMapperConfig = definedOnly(overrides);
  return Object.freeze({
    ...base,
    ...defined,
    labels: Object.freeze({ ...base.labels, ...definedOnly(defined.labels) }),
  });
}

/**
 * Overrides settings of the link mapper from this injector downwards. Values that are left out
 * are inherited from the surrounding injector, and ultimately from the built-in defaults.
 *
 * Use it in the application providers for global defaults, or in the providers of a route or a
 * component to give a part of the application its own settings.
 */
export function provideMkiLinkMapperConfig(config: MkiLinkMapperConfig): Provider {
  return {
    provide: MKI_LINK_MAPPER_CONFIG,
    useFactory: () =>
      mergeMkiLinkMapperConfig(
        inject(MKI_LINK_MAPPER_CONFIG, { skipSelf: true, optional: true }) ?? MKI_LINK_MAPPER_DEFAULT_CONFIG,
        config,
      ),
  };
}
