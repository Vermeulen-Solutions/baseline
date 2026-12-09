---
bump: patch
platforms: [emdash]
areas: [tooling]
adoption: manual
visible: no
database: no
---

# On-page editor mounts again in astro dev on EmDash 1.7.1

On EmDash 1.7.1 the on-page rich-text editor failed to mount under `astro dev` ("Adding different instances of a keyed plugin (plugin$)"). Vite pre-bundles `@emdash-cms/admin` with its own copy of ProseMirror, while the editor's source loads ProseMirror from `node_modules`, so the page held two copies. `astro.config.mjs` now pre-bundles the `prosemirror-*` packages, which gives both one copy. Builds and deployed sites were never affected: a build bundles a single copy.

## For sites

Add the same `vite.optimizeDeps.include` list to the site's `astro.config.mjs`, next to any entries the site already pre-bundles, then delete `node_modules/.vite` and restart `astro dev`. On pnpm the `prosemirror-*` packages are not hoisted, so write each entry with its path, such as `"emdash > @tiptap/pm > prosemirror-model"`. Check: open a page with `?_edit=1`, turn on edit mode, and the rich-text field shows an editor without that error in the browser console. Nothing to deploy.
