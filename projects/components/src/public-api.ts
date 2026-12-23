/*
 * Primary entry point.
 *
 * Components live in secondary entry points (for example `<package>/window`),
 * so an application only bundles what it imports. This entry point only holds
 * what every component shares. `npm test` compares its exports with the snapshots
 * `public-api.golden.ts` and `public-api.api.md`.
 */

/** Brand prefix of every class, CSS custom property and selector in this library. */
export const MKI_PREFIX = 'mki';
