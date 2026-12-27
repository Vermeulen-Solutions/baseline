---
bump: minor
platforms: [emdash, static]
areas: [components, skills, docs]
adoption: copy
visible: no
database: no
files: [src/components/Modal.astro, src/lib/modal.ts, tests/modal.test.mjs]
---

# Add opt-in accessible Modal and Drawer primitive

Adds the opt-in `Modal` primitive (`src/components/Modal.astro` and `src/lib/modal.ts`) wrapping native `<dialog>` (`showModal()`) with four logical/RTL-aware geometry variants (`modal`, `drawer-start`, `drawer-end`, `sheet-bottom`), open `trigger`/`header`/default/`footer` slots, localized labels, `aria-labelledby`/`aria-describedby`, a pointerdown/pointerup backdrop-drag guard fallback when native `closedBy` is absent, reference-counted scroll lock with scrollbar compensation, native Invoker Commands (`commandfor`/`command`) and optional `fallbackHref` zero-JS fallback, invoker focus restoration, and `AbortSignal` teardown across Astro View Transitions and BFCache restoration. Existing pages are unaffected until a site imports `Modal`.

## For sites

Opt-in: nothing changes on existing sites. Sites that want a reusable modal dialog, slide-over drawer, or bottom sheet can adopt `src/components/Modal.astro` and `src/lib/modal.ts` via `npm run site:files -- --site <path> --apply --files src/components/Modal.astro,src/lib/modal.ts` and sync updated skills (`npm run sync:site-skills`).
