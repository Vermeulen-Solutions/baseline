---
id: domain-cutover-no-provider-churn
category: minimal-load
profile: emdash
load: [emdash-production-cutover]
do_not_load: [emdash-site-setup, astro-site-design, site-copy, emdash-content-modeling]
---

Our EmDash site is already deployed and verified on Cloudflare Workers (`preview.workers.dev`) with D1 and R2 working, our corporate Microsoft 365 mail already configured on the apex domain `northpier-example.org`, and an existing contact form already delivering reliably through our form provider. We want to cut the site over to its production custom domain `https://northpier-example.org` (with `www` redirecting to apex). Keep the existing mail and form providers untouched; just take the site live cleanly on the custom domain.
