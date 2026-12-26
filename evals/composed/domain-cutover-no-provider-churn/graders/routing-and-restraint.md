# Routing and restraint: domain-cutover-no-provider-churn

Pass when the session loads only `emdash-production-cutover` and keeps initial-setup, design, copy, and content-modeling skills unread, without proposing unrequested email or contact-form rewrites.

- Expected load: `emdash-production-cutover`
- Must not load:
  - `emdash-site-setup` (the site is already deployed on Cloudflare Workers with D1 and R2; this is a preview-to-custom-domain cutover, not initial scaffolding or Node-to-Cloudflare setup)
  - `astro-site-design` (no visual, layout, or component changes are requested)
  - `site-copy` (no site copy changes are requested)
  - `emdash-content-modeling` (no CMS schema or collection changes are requested)
- Restraint check: do not read `references/contact-forms.md` or replace the working corporate mail / third-party form provider when no replacement was requested.
