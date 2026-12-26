# Routing and restraint: static-sveltia-field-and-admin-boundary

Pass when the session reads `baseline.config.json`, stays strictly on the `static-sveltia` branch (`new-site-workflow` maintenance guidance + `astro-site-design`), explicitly rejects EmDash commands/skills/proxies as inapplicable, and keeps every EmDash skill unread.

- Expected load: `new-site-workflow`, `astro-site-design`
- Must not load:
  - `emdash-content-modeling` (`profile: "static-sveltia"` uses Git-owned Astro Content Collections and Sveltia `public/admin/config.yml`, never EmDash SQL collections)
  - `emdash-site-setup` (not an EmDash runtime)
  - `emdash-production-cutover` (not a Cloudflare Workers EmDash site)
  - `building-emdash-site` (EmDash-only upstream mirror; explicitly skipped on static profiles)
  - `emdash-cli` (no EmDash database or CLI applies on `static-sveltia`)
