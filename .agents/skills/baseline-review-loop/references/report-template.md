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
| Stage | `review:capture-sections` crops / flagged | `audit:ui` errors / notChecked | `audit:composition` floor | `check:quality` issues | Design critique score & verdict |
| --- | --- | --- | --- | --- | --- |
| Before Owner review | ... | ... | ... | ... | ... |
| After Implementer fixes | ... | ... | ... | ... | ... |

Notable cropped defects inspected visually (`<crop.png>`): ...

## 5. Feedback fidelity (Phase B) / Protocol checklist (Phase A)
| Pin ID / Step | Summary | Outcome (`fixed-cleanly` / `partially-fixed` / `missed` / `regressed`) | Evidence (`crop` / metric) |
| --- | --- | --- | --- |
| `...` | ... | ... | ... |

## 5.5 Phase A Studio UX & Ergonomics, Cross-Feature Journey, Shell Chrome, Handoff, and Footprint Telemetry
- **Studio UX & Ergonomics Rubric (1–5):** Canvas craft & chrome `<n>/5` · Live activity & wait clarity `<n>/5` · Cross-feature isolation `<n>/5` · Spatial fit (`1440`/`1024`) `<n>/5` · Direct manipulation `<n>/5`
- **Silent Defect Recall Check (`#diag-pop` vs. `review:capture-sections` / `audit:ui`):** `clipped-text` `<detected/clean>`, `stuck-invisible` `<detected/clean>`, `squeezed-column` `<detected/clean>`, `upscaled-image` / `unready-canvas` `<detected/clean>`, `#diag-pop` `Jump`/`Pin` `<pass/findings>`, false positives on clean controls (`ellipsis`/`.sr-only`/closed `<details>`/off-screen slides) `<0/findings>`, cross-check parity with `capture-sections` & `audit:ui` `<match/gaps>`
- **Cross-Feature Journey (`#1`, `#2`, `#3`, `#4`, `#5`, `#7`):**
  - `#1` Taste Compass: `<pass/findings>`
  - `#2` Settle & Carry DNA: `<pass/findings>`
  - `#3` Round Time Machine: `<pass/findings>`
  - `#4` Motion Scrubber: `<pass/findings>`
  - `#5` Blind Multi-Grammar 3-up Remix: `<pass/findings>`
  - `#7` Focal Point & Real-Pixel Contrast: `<pass/findings>`
- **Shell Chrome Screenshots (`<run>/shell-chrome/`):** `dual-default.png`, `compass-4up.png`, `round-curtain.png`, `remix-3up.png`, `motion-scrubber-1024.png`, `focal-inspector.png` — `<visual defects observed or clean>`
- **Agent Responsiveness & Turnaround Check:** `Agent ready` / `No agent waiting` live heartbeat `<pass/findings>`, immediate no-listener `Send` hint `<pass/findings>`, deterministic fast-path CLI (`apply-copy` / `apply-focal` / `apply-token --scope`) `<pass/findings>`, timings: `Send -> wake` `<ms>`, `Send -> ack` `<ms>`, `Send -> first progress` `<ms>`, `Send -> resolve` `<ms>`
- **Client Review Mode & Security Boundary Check (`?mode=client` & `--client-share`):** stripped EN/FR UI & zero hidden chrome/shortcuts `<pass/findings>`, client Comment/Copy/Approve persistence (`author: "client"`, `authorName`, disk `.astro` `source`) `<pass/findings>`, `--client-share` token-to-HttpOnly-cookie `302` + `401` missing/bad token `<pass/findings>`, forced client mode & `403` internal endpoint/kind allowlist `<pass/findings>`, redacted client API/SSE payloads + `Host`/`Origin` check + `429` rate limiting `<pass/findings>`
- **Agent Handoff Clarity Audit (`design:review -- list` / `wait` / CLI):** `<clarity findings across fast-path copy/focal/tune guides, compass, carry source-capture, focal props, motion tier, progress, apply-token --scope, variant-publish UTF-8>`
- **Footprint Telemetry:** iframes after exiting Compass `<n>`, after exiting 3-up Remix `<n>`, `pageerror` `<n>`, `ResizeObserver loop` console errors `<n>`, HTTP `>= 400` `<n>`, store size `<bytes>`

## 6. Proposed PR fix plan (awaiting owner merge before Iteration <N+1>)
- Worktree branch: `fix/<slug>` (tests updated: ..., standards note: `standards/changes/<slug>.md`)

## 7. Harness meta-audit (proposed, awaiting owner approval)
- **Owner Persona & live `Checks` recall vs. objective audits:** <defects caught by `review:capture-sections` (`clipped-text`, `squeezed-column`, `stuck-invisible`) / `audit:ui` / design critique that live `Checks` or Owner Persona missed, or noisy low-value pins>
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
