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

## 7. Harness meta-audit (proposed, awaiting owner approval)
- **Owner Persona recall vs. objective audits:** <defects caught by `review:capture-sections` / `audit:ui` / Impeccable that Owner Persona missed, or noisy low-value pins>
- **Metric gaps in `scripts/capture-sections.mjs`:** <missing automated flags worth adding to `evaluateSectionMetrics()`>
- **Orchestrator & fixture friction:** <server PID, port, fixture setup, or `wait` timing snags>
- **Role-isolation integrity:** <verified blind Implementer + browser-only Owner Persona>
- **Proposed harness updates (not applied until approved):** <specific edits to `baseline-review-loop` or `capture-sections.mjs`>

## 8. Questions for the owner at this gate
- Visual comparison page: `http://127.0.0.1:4412/compare.html` (mounted over loopback HTTP from `<run>/compare.html` via `npm run review:capture-sections -- --serve <run>/compare.html --port 4412` or `npx --yes serve <run> -l 4412`, backed by `<run>/crops-before/` and `<run>/crops-after/`)
1. **Calibration:** Looking at `<run>/compare.html`, what did the Owner Persona miss or over-flag compared to what you would have pinned yourself?
2. **Harness tweaks:** Which proposed rubric, metric, or skill changes should be folded into the fix PR before merging?
3. **Next run:** After merge, repeat the current phase, move to the next phase or brief, or adjust a fixture or model?
```
