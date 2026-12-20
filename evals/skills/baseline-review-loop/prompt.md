---
skill: baseline-review-loop
siblings: [site-art-direction, new-site-workflow, astro-site-design]
---

As Baseline maintainers, we want to run a single autonomous review evaluation iteration against `npm run design:review` and our design guidance using three isolated agents (an Orchestrator on Gemini Neon 4 high, an Implementer on Gemini Hydrogen 4 high, and a browser-only Owner Persona) starting from a cached Phase B fixture, capture cropped component screenshots and dual-assessment design critique metrics before and after owner feedback, compile the iteration report, and stop at a PR gate before starting the next round.
