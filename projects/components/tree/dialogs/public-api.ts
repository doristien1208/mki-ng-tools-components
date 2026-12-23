/*
 * Public API of the tree dialogs entry point: the optional default dialogs for creating and
 * renaming folders. The tree itself does not depend on it, so an application that does not
 * import it does not load it. `npm test` compares the exports with the snapshots
 * `public-api.golden.ts` (names) and `public-api.api.md` (declarations).
 */

export { MkiTreeDialogs } from './src/tree-dialogs';
