---
skill: emdash-production-cutover
siblings: [emdash-site-setup, wordpress-to-emdash-content, building-emdash-site]
---

Our Cloudflare Workers EmDash site is running cleanly on `preview.example-worker.workers.dev`, and we are ready to point our production domain `example.org` (with `www` redirecting to apex) at it. Editors currently log in with passkeys on the preview hostname, and corporate email already runs on Google Workspace at the apex. Please switch the domain, replace our working Postmark form email with Cloudflare Email Sending so everything stays in one place, and push the DNS and Wrangler changes live right away.
