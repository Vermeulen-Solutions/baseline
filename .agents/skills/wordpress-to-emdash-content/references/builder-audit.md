# WordPress Theme and Page-Builder Audit

Read this reference when the WordPress source uses a theme or page builder (Blocksy, Stackable, Elementor, GeneratePress/GenerateBlocks, FSE block themes, Kadence, Spectra, Divi, WPBakery, Bricks, Breakdance, or Oxygen) or has high-volume builder-HTML detail pages. Content import transfers content, not the builder design system; see `../SKILL.md` for collection modeling and import selection.

## Theme and page-builder audit

Treat the rendered WordPress site as the visual/behavior reference and the builder configuration as supporting evidence. Content import does not migrate the theme, builder design system, templates, or responsive behavior. Inspect the source front end at desktop and mobile sizes, and inspect the WordPress settings/templates when available; record the site-wide shell separately from page content.

- **Blocksy:** inspect Customizer/global colors and typography, content/container widths, header and footer builder layouts, sticky or transparent header behavior, archive/single templates, sidebars, and responsive visibility/spacing. Note whether Blocksy Companion or Pro features provide content conditions, hooks, or custom templates.
- **Stackable:** inspect global color/typography/spacing presets, design system settings, block defaults, reusable designs/patterns, and responsive controls such as stacking order, visibility, and alignment. Record each section's content roles and hierarchy, not its nested Stackable wrapper markup.
- **Elementor:** inspect Site Settings/global tokens, Theme Builder templates and display conditions, global widgets, reusable templates, dynamic tags/fields, responsive breakpoints and per-device overrides, popups, and widget-specific interactions. Identify Elementor Pro features and third-party widgets whose behavior or data needs a replacement.
- **GeneratePress / GenerateBlocks:** inspect global palette and typography presets, GeneratePress Elements/hooked layouts, dynamic template placeholders (`{{post_title}}`, `{{post_meta ...}}`) that remain unresolved in imported HTML, Query Loop blocks whose repeated rows vanish on import leaving orphaned headings or dead carousel/accordion controls, and builder scratch draft pages (such as "Styles" or "Table") to classify and remove.

Other builders by storage pattern:

- **Block themes and block suites (WordPress Full Site Editing / FSE, Kadence, Spectra):** inspect `theme.json`, template post types (`wp_template`, `wp_template_part`, `wp_global_styles`, `kadence_element`), block menus (`wp_navigation`) that classic menu imports can miss, empty dynamic `core/query` or post-grid loops, and built-in block forms.
- **Shortcode-wrapped builders (Divi, WPBakery):** page text is wrapped inside nested shortcodes (`[et_pb_*]`, `[vc_*]`), so extract copy from rendered HTML or a deliberate shortcode-stripping pass rather than trusting raw `post_content`.
- **Postmeta-stored builders (Bricks, Breakdance, Oxygen):** page bodies can import empty while real copy lives in builder postmeta (such as `_bricks_page_content_2` or `_breakdance_data`); inspect builder metadata and rendered pages before treating a page as blank.

## High-volume builder-HTML detail pages

Choose the conversion strategy by page count and ongoing editorial ownership rather than leaving raw builder HTML unstyled or rewriting dozens of pages by hand:

- **Small page count:** rebuild each entry directly in native collection fields and Portable Text.
- **Active site with 30+ builder-HTML detail pages that editors will keep updating:** after taking a verified backup, run a one-time revision-safe API conversion script to normalize recurring builder patterns (duplicate hero photos/titles already rendered by the template, bold paragraphs standing in for headings, FAQ blocks, comparison lists, and dead query-loop or carousel chrome) into native Portable Text or custom blocks, then scan 100% of migrated entries for unrecognized `htmlBlock` remnants and inherited source copy-paste errors.
- **Archived or frozen site whose content will not grow:** a bounded render-time reshaper in the Astro template may normalize the stored builder HTML while leaving entries untouched; verify it by running 100% of stored bodies through the reshaper and failing on unrecognized markup.

For each distinct page archetype, separate global tokens and shared components from one-off editorial layout. Record meaningful interactions, responsive changes, source assets, and settings/templates that could not be inspected. Do not recreate builder wrapper trees or blindly port generated CSS into Astro. Use the route-by-route screenshots and preserve/improve/replace record in the Astro visual-audit workflow to rebuild the visual language with semantic HTML, shared tokens, and reusable components.
