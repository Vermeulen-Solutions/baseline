# Per-change design plan template

Use this template when handing a single design or UI fix to another session, a delegated builder, or a separate execution turn. It complements `audit/blueprint.md` (whole-site build-out, [start-and-build-out.md](start-and-build-out.md)) and phased plans (`audit/plans/<slug>.md`, [decisions-and-release.md](decisions-and-release.md#phased-multi-session-plans)).

Before writing a new plan, check existing plans under `audit/plans/` and `audit/blueprint.md` against current source and accepted decisions so you update or supersede a matching plan instead of duplicating it.

Every section below gives the executor one unambiguous contract so it can execute without re-running discovery or inventing primitives. Remove placeholder brackets before handing off.

## Template

```markdown
# Plan: <short imperative title>

Written against: <commit SHA>

## Evidence chain

- Surface: <route(s), viewport(s), and state(s)>
- Problem: <single observable mismatch or defect>
- Design evidence: <binding Art Direction Record line, owner mark, token rule, or cited runtime capture>
- Owner: <canonical file, component, or stylesheet rule that controls the value>
- Scope and affected surfaces: <every route or primitive reached through the same runtime path>
- Uncertainty: <none, or the exact unverified fact and how validation settles it>

## Design decision

<One sentence stating the exact change chosen and why alternatives are excluded.>

## Reuse

- Exemplar: <existing repo path and selector/component to match>
- New primitive: <none, or the exact reason no existing primitive fits>

## Changes

| File | Change | Preserve | Verify |
| --- | --- | --- | --- |
| `<path>` | <smallest edit needed> | <behavior, tokens, edit proxies, or layout contract that stays unchanged> | <exact check or visual condition> |

## Scope

- Inherit: <existing tokens, spacing policies, layers, and components reused as-is>
- Verify: <adjacent states, viewports, or locales checked without editing them>
- Exclude: <out-of-scope files, unrelated refactors, or deferred follow-ups>

## Validation

- Product: <visitor or editor outcome confirmed on the real route>
- Interface: <390px, 768px, and 1440px reflow, focus, hover, reduced-motion, and contrast checks>
- System: <tokens, cascade layers, single-variable `/_styleguide` check when a shared primitive changes>
- Repository: `<command>` -> `<expected result>`

## Stop conditions

- Stop and report if the current `HEAD` diverges from `Written against` in a file listed under `Changes`.
- Stop after 2 failed attempts on the same edit or verification check and report the exact failure output.
- Stop before changing any file listed under `Exclude`, modifying shared tokens not named under `Changes`, or creating a new primitive when `Reuse` says `none`.
- Stop before irreversible external actions (deployment, production data writes, DNS, or release publishing) unless explicit authorization covers them.

## Design documentation

<Single-home record to update after acceptance (for example `AGENTS.md` Settled Treatments or `audit/component-calibration.md`), or `none`.>
```

## Notes for writers

- Pin `Written against: <commit SHA>` so the builder detects drift before editing.
- Name one `Exemplar` path so the builder copies an existing working pattern instead of inventing a parallel style.
- Fill `Preserve` on every row of `Changes` so edit proxies, zero-JS behavior, and accessibility attributes survive focused edits.
- Keep `Validation` commands runnable as written and pair each command with its expected output so the builder knows when it is done.
