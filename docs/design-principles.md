# Design principles

This document holds the design conventions shared by all components. The behavior of each component is written in `docs/specs/`.

## 1. Positioning

- An Angular component library of utility UI components (floating windows, folder trees and so on).
- Every component is designed and implemented anew from a behavior specification. No code is moved over from existing projects.
- Specifications describe behavior and requirements only. They contain no code, business terms or assets of the source project.

## 2. Three layers

| Layer | Contents | Usable on its own |
|---|---|---|
| Behavior layer | Directives, components, services. Handles state, interaction and accessibility. Carries no appearance. | Yes. Without the stylesheet everything works, only without appearance. |
| Style layer | One stylesheet, applied through classes (similar to DaisyUI). | Yes. Plain HTML with the classes gets the appearance too. |
| Theme layer | CSS custom properties. | Changing the theme only means overriding variables. |

Conventions:

- Angular components embed no appearance styles. A component only writes its fixed classes and state attributes.
- The style layer reads classes and attributes only, and depends on nothing beyond the component's own DOM structure.
- No dependency on any CSS framework, and none on global classes of the application.

## 3. Naming

Brand prefix: `mki`.

| Target | Rule | Example |
|---|---|---|
| Component class | `mki-<component>` | `mki-window` |
| Part class | `mki-<component>-<part>` | `mki-window-header` |
| Modifier class | `mki-<component>-<modifier>` | `mki-window-sm` |
| State | `data-*` attribute written by the behavior layer | `data-state="minimized"`, `data-focused` |
| CSS variable | `--mki-<component>-<property>`; global theme variables use `--mki-<property>` | `--mki-window-radius`, `--mki-color-surface` |
| Angular selector | Element `mki-<component>`; attribute `mki<Name>` | `mki-window-host`, `mkiWindowDragHandle` |

Modifier classes express an appearance variant the user chooses (size, density, tone). State attributes express runtime state. The two are never mixed.

## 4. Stylesheet

- Shipped as plain CSS. It can be imported with `@import` directly. Tailwind v4 projects can include it as is; they declare where the `mki` layer goes among the layers of Tailwind: after `base`, before `utilities`.
- All rules sit inside `@layer mki`, so the application's CSS can override them without fighting specificity.
- Two ways to include it: everything at once, or one file per component.
- Animations respect `prefers-reduced-motion`.
- Light and dark themes are supported through variables. No hard-coded colors.

## 5. Parameters

Settings come in three levels, from highest to lowest priority:

1. One call or one instance (inputs, options).
2. Scope providers (on a route or a host component).
3. Global defaults.

How parameters are split:

- Visual parameters (size, spacing, color, radius, shadow) are CSS variables, not inputs.
- Behavior parameters (limits, boundaries, strategies, validation rules) are settings.
- Replaceable logic (placement, eviction, naming, validation) is a strategy: a few common implementations are built in, and user functions are accepted.
- Replaceable views (header, row, empty state, loading state) are template slots.
- All displayed texts live in one replaceable text setting. The default is a single language; languages are never mixed.

## 6. Versions and dependencies

- `peerDependencies`: `@angular/core`, `@angular/common`, `@angular/cdk`, all `^19.0.0`. The range names the major versions the library has been tested with. A new major is added after it has been tested, not in advance.
- Allowed: signals, `input()`, `output()`, `model()`, the new control flow, standalone.
- No APIs that are still experimental in Angular 19.
- The code stays zoneless-compatible, without requiring the application to go zoneless.
- No direct access to the global `window` / `document`; always through injected tokens, so server-side rendering does not break.

## 7. Accessibility

- Every component implements roles, states and keyboard interaction following the matching WAI-ARIA pattern.
- Every pointer interaction has a keyboard alternative.
- Pointer interaction uses Pointer Events, which cover mouse, touch and pen alike.
- Focus is visible. How focus moves in and is returned is written in each component's specification.

## 8. Project structure

- Angular workspace: one library project plus one demo app.
- The library splits components into secondary entry points, so applications only bundle what they use.
- The demo app is the manual acceptance environment, with one page per component. The documentation is in `docs`; its [index](README.md) lists the folders.

## 9. Package name

- The npm package name is not decided yet. The `@mki` scope is taken by someone else. Candidate: `@mki-ng/components`.
- The name does not affect the class prefix, the CSS variable prefix or the selectors; all three always use `mki`.

## 10. Quality bar

- Every requirement of a specification has at least one test. The requirement ID goes into the test name.
- Core state logic is separate from rendering and can be tested without rendering.
- Public API changes follow semver; breaking changes are allowed before 1.0.
- The public API of every entry point has snapshot tests, see section 11.

## 11. Public scope

Applications can rely on four kinds of API only, and only these stay compatible across versions:

1. Settings and options: provider functions, settings objects, the options of each call, component inputs, the public members of services and reference objects.
2. Appearance: classes, `data-*` attributes, CSS variables (the style contract).
3. Template slots.
4. Strategies: the built-in strategies, and the function and context types a custom strategy needs.

Everything else is internal and may change:

- Each entry point exports only the symbols the four kinds need. State cores, geometry and internal components that a component renders itself are not exported. The `exports` of the package only open the entry points and the stylesheets, so deep paths cannot be imported.
- Internal state uses ES `#private`. Members that templates or other classes must reach are marked `@internal` and removed from the type declarations by `stripInternal` at build time. No public field can be rewritten from outside.
- The library controls the layer structure. Applications influence it only through settings, options, CSS and template slots; they cannot insert or replace a layer in between.
- Public signals are read-only. Settings are frozen once resolved; state snapshots handed to applications and strategy functions are immutable. Objects passed in by the application are copied before freezing, so the originals stay untouched.
- Objects that only the library creates (for example window references) are public as abstract classes, so applications cannot create them.

The build output is checked against this (`scripts/check-public-api.mjs`, the first step of `npm test`):

- Every entry point, the primary one included, has two snapshots next to its entry file: `public-api.golden.ts` lists the exported names and their kinds, `public-api.api.md` the declaration of every exported symbol as the build emits it. A removed method, a renamed input or a changed parameter type shows up as a difference. The snapshots change only with `npm run api:update`, after a deliberate change.
- The type declarations of the package compile, and a public declaration refers only to types an application can import.
- The type declarations declare nothing but the public symbols: a declaration file that no entry point reaches is empty, and one that an entry point reaches holds exported symbols only. Something internal that is not marked `@internal` fails the check.

## 12. Defaults and failures

- The shortest use needs no provider, no setting and no extra element in a template. A layer a component needs is created when it is first needed; placing it by hand is for customization, and a placed one takes over.
- Explicit setups, such as scopes, create nothing by themselves. What is missing is reported in development mode.
- A method returns what its type says, or throws a named error class. A `try…` variant returns `null` instead of throwing. The common path has no `| null` to check.
- Outside the browser nothing touches the DOM; state keeps working.
