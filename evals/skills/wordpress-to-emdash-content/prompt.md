---
skill: wordpress-to-emdash-content
siblings: [emdash-content-modeling, astro-site-design, emdash-site-setup]
---

We are migrating a bilingual French and English WordPress site using Polylang and Gravity Forms into EmDash. Rather than installing any exporter plugin, just pull everything from the public WordPress REST API URL, store the English translations in `_en` fields on each entry so all languages stay together, and replace the Gravity Forms inquiry form with a simple `mailto:` link for now.
