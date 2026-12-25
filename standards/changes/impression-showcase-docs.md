---
bump: patch
platforms: [emdash, static]
areas: [docs]
adoption: sync
visible: no
database: no
files: [docs/design-framework.md, docs/native-composition.md]
---

# Align README, command reference, design guides, and prompt library with `Motion Tier: impression` showcase architecture

Updates `README.md`, `docs/README.md`, `docs/commands.md`, `docs/design-framework.md`, `docs/native-composition.md`, `docs/reusable-public-patterns.md`, `docs/art-direction-workflow.md`, `docs/design-canvas.md`, `docs/site-delivery-workflow.md`, `docs/site-working-rules.md`, and `docs/prompt-library.md` to match the `Motion Tier: impression` showcase runtime, primitives, and verification tools: default ticker-coupled `Lenis` (`--no-lenis` opt-out), `240 KB` / `300 KB` (`--webgl`) decoded script budgets, `2200ms` morph-aware `MotionHead`, `--transitions` zero-clone `PageCurtain.astro`, `AmbientVideo`, photo- and token-coupled `ShaderSurface`, `IndexList` floating cursor previews and View Transition morphs, spatial section-continuity primitives, `--text-display*` `cqi` / ratio rules, `design:craft -- aperture --mode room` ONNX and Gemini matting backends, the 17-check `audit:motion` suite, `record:motion` `--wheel` filmstrips, and Stage 4.5 Kinetic Sandbox live-variant and Stage 5 showcase critique prompts.

## For sites

Existing sites do not change runtime or visual behavior; generated static profiles receive the updated shared guides (`docs/design-framework.md`, `docs/native-composition.md`) through `sync:baseline`.
