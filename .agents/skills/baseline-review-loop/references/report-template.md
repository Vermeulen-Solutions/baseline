# Iteration report template

Produce one structured report at the end of every Phase A or Phase B iteration before opening the fix PR for owner review. Keep client names, private domains, and outside studio references out of public Baseline reports and commit diffs.

```markdown
# Baseline Review Loop — Iteration <N> (<Phase A | Phase B: Brief ID>)

- **Date / Baseline commit:** <YYYY-MM-DD> / `<sha>`
- **Models:** Orchestrator (`Gemini Neon 4 high`), Implementer (`Gemini Hydrogen 4 high`), Owner (`browser`)
- **Run directory & fixture:** `<path>` (disposable trial copy)
- **Outcome:** <Pass with findings | Needs fixes | Blocked>

## 1. Coverage ledger
- `Reviewed & measured`: <commands, routes, viewports, crop count>
- `Not checked & why`: <skipped checks with explicit reason>

## 2. Confirmed Baseline tooling & review-UI bugs
| ID | Component / Script | Observed symptom (before vs expected) | Proposed Baseline fix |
| --- | --- | --- | --- |
| `BRL-01` | ... | ... | ... |

## 3. Skill wording & trigger friction
- Exact skill/reference path + line or section where Implementer hesitated, misread a schema, or bypassed a check: ...

## 4. Component & section metrics (Phase B; summary in Phase A)
| Stage | `review:capture-sections` crops / flagged | `audit:ui` errors / notChecked | `audit:composition` floor | `check:quality` issues | Impeccable `critique` score & verdict |
| --- | --- | --- | --- | --- | --- |
| Before Owner review | ... | ... | ... | ... | ... |
| After Implementer fixes | ... | ... | ... | ... | ... |

Notable cropped defects inspected visually (`<crop.png>`): ...

## 5. Feedback fidelity (Phase B) / Protocol checklist (Phase A)
| Pin ID / Step | Summary | Outcome (`fixed-cleanly` / `partially-fixed` / `missed` / `regressed`) | Evidence (`crop` / metric) |
| --- | --- | --- | --- |
| `...` | ... | ... | ... |

## 6. Proposed PR fix plan (awaiting owner merge before Iteration <N+1>)
- Worktree branch: `fix/<slug>` (tests updated: ..., standards note: `standards/changes/<slug>.md`)
```
