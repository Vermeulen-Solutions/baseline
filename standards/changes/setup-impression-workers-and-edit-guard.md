---
bump: patch
platforms: [emdash, static]
areas: [tooling, skills]
adoption: sync
visible: no
database: no
---

# Patch setup:impression for Cloudflare Workers types and client-side edit-mode guards

Backports three issues found when running `setup:impression` on an EmDash Cloudflare Workers site: patches Interlude's `helpers.ts`, `old-page.ts`, and `media.ts` to avoid `@cloudflare/workers-types`'s `Element.append()` collision with DOM `ParentNode.append()`; adds client-side `_edit` and `#emdash-toolbar` guards to both `SmoothScroll.astro` and `Interlude.astro` so cached HTML returned on `/?_edit=1` never mounts smooth scroll or transitions over the editor; and documents placing `--interlude-color` inside the existing `:root` block so `design:tokens` does not report `Ambiguous token scope: root`.

## For sites

No migration or edits required for sites without `impression` motion. Sites using `setup:impression` on Cloudflare Workers automatically receive the type-safe Interlude patches and edit-mode guards on the next scaffold run.
