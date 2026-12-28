---
bump: minor
platforms: [emdash, static]
areas: [tooling]
adoption: sync
visible: no
database: no
---

# Accelerate design:review live loop with listener heartbeats, fast-path apply helpers, and turnaround telemetry

Studio Shell (`npm run design:review`) and Baseline's review loop skills now surface live listener readiness, execute mechanical copy/focal/token pins deterministically in under a second, and record per-round turnaround timing:

1. **Live `Agent ready` vs `No agent waiting` listener heartbeat (`scripts/design-review.mjs`, `scripts/lib/review-store.mjs`, `scripts/lib/review-shell.*`):** `design:review -- wait` maintains a PID-verified `.review-wait.json` heartbeat beside the store (refreshed periodically, cleaned up on exit/signal, and gitignored under `audit/`). The review server watches and polls PID liveness to broadcast `agentListening: true | false` in `/__review/comments`, `/__review/status`, and live SSE `store` events. Studio Shell renders `#agent-listener` (`Agent ready` vs `No agent waiting`) in the Send card and shows an immediate hint in `#send-status-hint` when `Send` is clicked without an active listener instead of waiting 60 seconds.
2. **Deterministic fast-path CLI apply helpers (`scripts/design-review.mjs`, `scripts/lib/review-store.mjs`):** Added `apply-copy <id> [--write] [--resolve]` (exact `copyChanges` replacement confined inside the project root with line disambiguation and markup/JSX safety checks), `apply-focal <id> [--write] [--resolve]` (`focus` on `MediaStage` / `ResponsiveImage` and `imageFocus` on `Card` with dynamic-expression and out-of-root refusals), and multi-scope `apply-token --scope <theme|dark|light|root>` for tokens declared across `@theme`, `:root`, `[data-surface="dark"]`, and `[data-surface="light"]`. `design:review -- list` prints exact one-command `guide:` lines for eligible `copy`, `focal`, and `tune` notes.
3. **Turnaround telemetry and Fast Inner-Loop protocol (`docs/design-canvas.md`, `.agents/skills/site-art-direction/references/design-iteration.md`, `.agents/skills/baseline-review-loop/`):** The review store records `lastSendHadListener`, `lastAckAt`, `lastProgressAt`, `lastResolvedAt`, and computed `turnaround` durations (`sendToWakeMs`, `sendToAckMs`, `sendToProgressMs`, `sendToResolveMs`). Skill guidance adopts immediate `ack` + `progress "<step>"` on `wait` wakeup, fast-path CLI helpers for mechanical pins, fast `check:css` + `lint:templates` between HMR rounds, and an automated Agent Responsiveness & Turnaround Check in `baseline-review-loop`.

## For sites

Sync the updated `scripts/design-review.mjs`, `scripts/lib/review-store.mjs`, `scripts/lib/review-shell.mjs`, `scripts/lib/review-shell.css`, `scripts/lib/review-shell-client.js`, `.gitignore`, `docs/design-canvas.md`, and `.agents/skills/site-art-direction/references/design-iteration.md` files with `npm run sync:baseline` (or on the next standards update). No site routes, styles, or database schemas change.
