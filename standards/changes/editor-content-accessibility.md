---
bump: minor
platforms: [emdash, static]
areas: [tooling, components, docs]
adoption: copy
visible: yes
database: no
files: [scripts/check-quality.mjs, tests/check-quality.test.mjs, src/lib/emdash-headings.ts, src/components/PortableTextHeading.astro, tests/content-navigation.test.mjs]
---

# Editor content stays accessible after launch

Baseline's checks ran while a site was built, but editors add headings and images afterwards with nothing to warn them. An editor's Heading 1 in rich text now renders as `<h2>` (and sits at depth 2 in the table of contents), because every template already writes the page title as the one `<h1>`. `check:quality` reports two new kinds inside `[data-editorial-content]`, which axe passes: `content-heading-skip` (a heading more than one level below the one before it) and `content-image-no-alt` (a content image with empty alt text). The editor handoff guide adds a monthly live run of these checks and the editor guidance for headings and alt text.

## For sites

Copy the listed files. `PortableTextHeading.astro` and `emdash-headings.ts` apply to EmDash sites only. Visible: an existing entry whose editor chose Heading 1 now shows the `h2` style; search the content for `"style":"h1"` first and decide with the owner. Then run the content check against the live site, `npm run check:quality -- --base https://<site> --sitemap --only axe,multiple-h1,content-heading-skip,content-image-no-alt`, fix what it finds with the editor, and add the monthly run to the site's maintenance (`docs/editor-handoff.md`, "Keep editors' content accessible after launch").
