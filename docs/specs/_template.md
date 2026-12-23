# <Component name> behavior specification

> Status: Draft | Requirement ID prefix: `X`

## Writing rules

- Describe behavior and requirements only. Do not paste code from the source project.
- Do not use the business terms, screen names, file names or assets of the source project.
- Every requirement can be verified on its own and has a unique ID (`X-01`, `X-02`, …). Once published, an ID is never reused.
- Use "must / should / may" to express how strong a requirement is.
- Implementation pitfalls go into "Known pitfalls", not into the requirements.
- The status is `Draft` until the specification is implemented. It becomes `Implemented, pre-1.0` once every requirement has a test: the specification may still change before 1.0, and the open questions stay in section 10.

## 1. Purpose and scope

What problem the component solves. Which situations it fits and which it does not.

## 2. Terms

| Term | Definition |
|---|---|
|  |  |

## 3. Requirements

One subsection per feature. Format of each requirement:

- **X-01** Requirement text. (Setting: `name`, default value)

## 4. Settings

| Setting | Level (global / scope / instance) | Default | Description |
|---|---|---|---|
|  |  |  |  |

## 5. Style contract

The public parts that count as API.

- Classes:
- State attributes:
- CSS variables:

## 6. Accessibility

Roles, states, keyboard interaction, focus behavior.

## 7. Known pitfalls

Points that are easy to get wrong during implementation, and the recommended approach.

## 8. Acceptance scenarios

Described as "given / when / then", so they can be turned into tests directly.

## 9. Out of scope and follow-ups

Items that are explicitly excluded, and optional features that may be added later.

## 10. Open questions

Questions that are not settled yet and need a decision.
