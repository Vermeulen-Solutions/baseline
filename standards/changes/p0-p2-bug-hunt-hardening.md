---
bump: patch
platforms: [emdash, static]
areas: [tooling, components, skills, docs]
adoption: sync
visible: yes
database: no
---

# Harden ShaderSurface wipe/rig physics, Studio Shell Tune replay, and copy/CSS diagnostics

Fixed `ShaderSurface` GLSL `u_speed` double-application (`rig`/`wipe`), element-local viewport wipe resolution during scrubbed redraws, `prefers-reduced-motion` below-fold `wipe` rest visibility, and `:root` `--shader-wipe: -1` precedence over explicit component props; fixed Studio Shell `:root` Tune edit replay (`apply-tuner`) and shader preset persistence across route swaps and Dual panes; hardened `apply-token --scope root` against `@media` `:root` blocks, `:root, :host`, and trailing comments; passed structured `outlineHeadings` into `check:quality` copy tells and masked abbreviation periods (`Dr.`, `St.`, `p.m.`) in `copy-tells`; scoped live section-overflow checks away from `.bleed` / `overflow-x: clip`; validated positive `--width`/`--height`/`--fps`/`--gif-width` and Lenis pause in `record:motion`; and aligned `260 KB` `impression` budget references in docs and skills.
