# Documentation index

| Document | Contents |
|---|---|
| [design-principles.md](design-principles.md) | Conventions shared by every component: the three layers, naming, stylesheet, parameters, versioning |
| [guides/window.md](guides/window.md) | Window usage guide: installation, API, settings, styling, recipes |
| [guides/tree.md](guides/tree.md) | Tree usage guide: data, the two presentations, API, settings, styling |
| [guides/overflow-tab.md](guides/overflow-tab.md) | Overflow tab usage guide: tabs, selection, the three strategies, sliding, your own strategy, styling |
| [guides/link-mapper.md](guides/link-mapper.md) | Link mapper usage guide: items, links, limits, saving changes, the filter, templates, styling |
| [guides/facet-filter.md](guides/facet-filter.md) | Facet filter usage guide: items, facets, choices, narrow screens, templates, styling |
| [specs/window.md](specs/window.md) | Behavior specification of the floating window manager |
| [specs/tree.md](specs/tree.md) | Behavior specification of the folder tree |
| [specs/overflow-tab.md](specs/overflow-tab.md) | Behavior specification of the tab strip that adapts to its width |
| [specs/link-mapper.md](specs/link-mapper.md) | Behavior specification of the link mapper: two lists whose items are linked with lines |
| [specs/facet-filter.md](specs/facet-filter.md) | Behavior specification of the facet filter: groups of options that narrow each other |
| [specs/_template.md](specs/_template.md) | Template for the specification of a new component |

## Adding a component

1. Collect the behavior from the reference source: features, edge cases, problems met along the way. Record behavior only, no code.
2. Copy `specs/_template.md` and write a source-neutral specification.
3. Add the settings and the style contract, following `design-principles.md`.
4. Start the implementation only once the specification is final. The implementation follows the specification alone.
5. Map every requirement ID to a test.
6. Give the entry point a `public-api.spec.ts` like the existing ones, then run `npm run api:update` to write its two snapshots.
7. Set the status of the specification to `Implemented, pre-1.0` and add the component to the status table below.

## Status

| Component | Specification | Implementation | Tests |
|---|---|---|---|
| Window | Implemented, pre-1.0 (the open questions are in section 10 of the specification) | Implemented in `projects/components/window`; on npm since 0.1.0 | Each of the 81 `W-xx` requirements has a test, 179 tests in total, plus the public API snapshot check |
| Tree | Implemented, pre-1.0 (the open questions are in section 10 of the specification) | Implemented in `projects/components/tree`, default dialogs in `projects/components/tree/dialogs`; on npm since 0.1.0 | Each of the 66 `T-xx` requirements has a test, 219 tests in total, plus the public API snapshot check for each entry point |
| Overflow tab | Implemented, pre-1.0 (the open questions are in section 10 of the specification) | Implemented in `projects/components/overflow-tab`; on npm since 0.1.0 | Each of the 56 `OT-xx` requirements has a test, 158 tests in total, plus the public API snapshot check |
| Link mapper | Implemented, pre-1.0 (the open questions are in section 10 of the specification) | Implemented in `projects/components/link-mapper`; on npm since 0.1.0 | Each of the 70 `LM-xx` requirements has a test, 168 tests in total, plus the public API snapshot check |
| Facet filter | Implemented, pre-1.0 (the decisions are in section 10 of the specification) | Implemented in `projects/components/facet-filter`; on npm since 0.1.0 | Each of the 49 `FF-xx` requirements has a test, 147 tests in total, plus the public API snapshot check |

## Project structure

| Path | Contents |
|---|---|
| `projects/components` | The library. The `name` in its `package.json` is the package name, `@mki-ng/components` |
| `projects/components/window` | Secondary entry point of Window. `public-api.ts` is the only export list; `src/core` is the state core that does not depend on Angular (internal, not exported) |
| `projects/components/src` | Primary entry point. It holds only what every component shares (`MKI_PREFIX`) |
| `public-api.golden.ts` and `public-api.api.md` next to every `public-api.ts` | Snapshots of the public API of that entry point: the exported names with their kinds, and the declaration of every exported symbol as built. Written by `npm run api:update` |
| `projects/components/tree` | Secondary entry point of Tree, built the same way: `public-api.ts`, its two snapshots, and the internal state core in `src/core` |
| `projects/components/tree/dialogs` | Entry point of its own for the optional default dialogs of Tree (`@mki-ng/components/tree/dialogs`). It uses `@angular/cdk/dialog` and only the public API of the tree; the tree does not depend on it |
| `projects/components/overflow-tab` | Secondary entry point of Overflow tab, built the same way. `src/core` is the layout core that does not depend on Angular: reading the tabs, the three strategies and the choice of a plan (internal apart from the strategies and their types) |
| `projects/components/link-mapper` | Secondary entry point of Link mapper, built the same way. `src/core` is the core that does not depend on Angular: reading the items and the links, the rules for a new link, and the geometry of the lines (internal apart from the public types) |
| `projects/components/facet-filter` | Secondary entry point of Facet filter, built the same way. `src/core` is the core that does not depend on Angular: reading the values of the items, counting the options, and which of them are shown (internal apart from the public types) |
| `scripts/check-public-api.mjs` | Compares the public API of the built package with the snapshots and checks that its type declarations hold the public symbols only. It finds the entry points in the build output, so a new one is covered without a change. `npm test` builds the library and runs it first |
| `projects/components/styles` | The style layer: `theme.css` (theme variables), `window.css` (Window only), `tree.css` (Tree only), `overflow-tab.css` (Overflow tab only), `link-mapper.css` (Link mapper only), `facet-filter.css` (Facet filter only), `mki.css` (everything) |
| `projects/components/README.md` | Text of the npm package page, packaged into `dist/components` by the build |
| `projects/components/LICENSE` | Copy of the root `LICENSE`. ng-packagr can only copy files from the library folder, so the two copies must stay the same |
| `projects/demo` | Demo app, which is also the manual acceptance page: one page per component (Window, Tree, Overflow tab, Link mapper, Facet filter; a page opens directly at `#tree`, `#overflow-tab`, `#link-mapper` or `#facet-filter`), each with the scenarios of section 8 of its specification |
| `projects/site` | Showcase and documentation site (`npm run start:site`, `npm run build:site`), built on the library components with a pixel-art theme over `@layer mki` |
| `.github/workflows/site.yml` | Builds `projects/site` and publishes it with GitHub Pages at <https://doristien1208.github.io/mki-ng-tools-components/>. It runs on every push to `main` that changes the site, the library or the build settings, and it can be started by hand on the Actions page of the repository |

## Renaming the package

The package is on npm as `@mki-ng/components`. Should the name ever change, this lists every file that contains it:

```bash
git grep -l "@mki-ng/components"
```

Change them together:

| Where | What to change |
|---|---|
| `projects/components/package.json` | `name` |
| Root `tsconfig.json` | The keys of `paths` |
| `projects/components/tree/dialogs/src` | The dialogs import the tree by its package name: `tree-dialogs.ts`, `name-dialog.ts` and `tree-dialogs.spec.ts`. The build fails when these are missed |
| `public-api.spec.ts` of every entry point | The name in the test description |
| `public-api.golden.ts` and `public-api.api.md` of every entry point | Not by hand: run `npm run api:update` after the other changes |
| `projects/demo` and `projects/site` | The imports and code examples |
| Documents | The root `README.md`, `projects/components/README.md` and everything in `docs` |

The repository name, the folder names (`projects/components`, `dist/components`) and the `mki` prefix of classes, CSS variables and selectors do not depend on the package name.
