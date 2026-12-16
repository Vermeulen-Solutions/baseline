# Trust pages and measurement: privacy notice, accessibility statement, analytics, AI crawlers

Read this before launch, and whenever a client asks for analytics, session recordings, a cookie banner, an accessibility widget or an AI-crawler decision. It gives structures and the decisions to put to the owner. It is not legal advice: the client's own adviser decides what their notice must say, and Swiss, EU and other rules differ.

## Analytics: choose the tier, then build what it needs

Measurement is normal and clients need it. What changes between tools is whether the tool stores an identifier on the visitor's device or builds a profile of a person, because that decides whether the visitor must agree first and what the privacy notice says.

| Tier | Examples | What it records | What it needs |
| --- | --- | --- | --- |
| 1. Aggregate, cookie-free | Cloudflare Web Analytics, Plausible, Fathom | Page views, referrers, countries, Web Vitals; nothing stored on the device, no profile of a person | A line in the privacy notice. No banner. **The default.** |
| 2. Tag-based marketing analytics | Google Analytics 4, Google Ads conversions, Meta pixel | Cookies or device identifiers, often shared with the provider | For EU visitors, consent before the tag loads (a banner where refusing is as easy as accepting, Google Consent Mode set to denied by default). Switzerland's nFADP has no general opt-in rule for cookies but requires a clear notice and a way to object; the GDPR still applies when a Swiss site targets EU visitors. |
| 3. Session recordings and heatmaps | Microsoft Clarity, Hotjar | Mouse movement, clicks, scrolls and what the page showed, per visit | Consent as in tier 2, input masking switched on, recordings kept for a short, stated period, and the provider named in the notice. |
| 4. First-party visitor trails linked to leads | A first-party id that records which pages a person viewed and attaches them to their enquiry | A profile of an identifiable person | Consent (or a clear choice on the contact form: "Keep the pages I viewed with my message"), a retention period, and a way to answer access and deletion requests. Build it only when the owner will use it. |

Whatever the tier:

- **Load tags only on the production hostname**, never on previews, staging or in CI: test traffic pollutes the numbers and test builds should not call third parties. Read the measurement ids from build environment variables and render nothing when they are unset.
- **Load marketing tags after the page is idle** so they do not delay the first screen.
- **List their origins in the Content-Security-Policy** (`CSP_SOURCES`), for example `script-src https://static.cloudflareinsights.com; connect-src https://cloudflareinsights.com`.
- **Name every provider in the privacy notice**, with what it records and for how long.

**In Baseline:** `src/components/Analytics.astro` and `ConsentBanner.astro` are already in both Base layouts and render nothing until an id is set in the build environment: `PUBLIC_CF_BEACON_TOKEN` (tier 1), `PUBLIC_GA_ID` or `PUBLIC_GTM_ID` (tiers 2 and 3, under Google Consent Mode v2, denied by default; `PUBLIC_CONSENT_MODE=strict` loads nothing before consent), with `PUBLIC_ANALYTICS_HOSTS` listing the production hostnames. Give the banner the site's language through its props, add a `data-consent-open` "Cookie settings" link to the footer, bump `PUBLIC_CONSENT_VERSION` when the categories change, and add the origins to `CSP_SOURCES` (see `.env.example`). `data-track="event_name"` (plus `data-track-*` parameters) sends click events. For maps and videos use `MapEmbed.astro` and `VideoEmbed.astro`, which contact the provider only when the visitor clicks.

Recommend tier 1 by default. Add tier 2 or 3 when the owner has a concrete use (ad conversion tracking, a usability problem to watch) and accepts the banner that comes with it.

**Check what a visitor's browser does before they choose.** Before launch, and again after adding any tag, embed or font provider, run `npm run check:quality -- --only pre-consent` against the production build (or the deployed preview with the production hostname listed in `PUBLIC_ANALYTICS_HOSTS`). It opens each route in a fresh browser with no stored state and records what happens before any click: cookies set (`pre-consent-cookie`), requests to other origins (`pre-consent-third-party`), a consent banner without a refuse control as easy to reach as accept (`consent-no-refuse`), and a page with a form or analytics but no link to the privacy notice (`missing-privacy-link`). A tier 1 site passes with no cookies and its beacon origin named with `--allow-origin` (the allowed origins stay listed in the output); a tier 2 or 3 site in strict mode passes with neither. A finding is fixed in the site or recorded with the reason the owner accepted it, since the reading of the law belongs to the client's adviser.

## Privacy notice: structure

Organise it by what happens to data, in plain words, one section per flow. Swiss sites need one under the nFADP; EU visitors bring the GDPR.

1. **Who is responsible**: the business's name, address and a contact for privacy questions.
2. **Contact form**: the fields, where submissions are stored (provider and region), who receives them, how long they are kept (held spam included), and that nothing is sold.
3. **Analytics and recordings**: the tier and provider, what is recorded, whether anything is stored on the device, retention, and how to refuse or object.
4. **Embedded content**: maps, videos, booking widgets and fonts loaded from other services; prefer loading them on click.
5. **Server and security logs**: the host and CDN (for example Cloudflare) keep IP addresses and request details for security for a short period.
6. **Cookies and device storage**: a list of what is stored and why, including preferences kept only on the device (theme, dismissed notices).
7. **Transfers abroad**: providers outside Switzerland or the EU, and the framework that covers them.
8. **Your rights**: access, correction, deletion, objection, and how to ask.
9. **Changes**: the date of the current version.

## Accessibility statement: structure

1. **The standard**: WCAG 2.2 AA (say so plainly; AAA is not the target).
2. **In practice**: what the site does, in visitor terms (keyboard access, visible focus, text that enlarges, no motion that cannot be stopped, captions or transcripts).
3. **How it is checked**: automated checks on every route (`check:quality`, `audit:ui`), keyboard and screen-reader passes, and when the last review happened.
4. **Where it stops short**: known gaps, honestly, with what is planned and when.
5. **Report a problem**: an email or form, and how soon the owner replies.

State the conformance honestly. Write "partially conforms" with the known gaps in point 4 unless a full manual review (keyboard, screen reader, every page type, not automated checks alone) found no failures; only then write "fully conforms". Automated checks such as axe find part of the WCAG failures, so a clean run is not an audit. A statement that overclaims is worse than none: it tells a visitor who hits a barrier that the barrier does not exist.

The European Accessibility Act (in force since June 2025) covers some services sold to EU consumers, such as online shops and bookings; microenterprises providing services are exempt. Check whether a client falls under it. In practice its requirements are met through the harmonised standard EN 301 549, which builds on WCAG 2.1 AA; a site that meets WCAG 2.2 AA meets that part.

## Accessibility overlays: do not install one

An overlay is a widget or toolbar that a script adds to the page (text size, contrast, "accessibility profiles"), often sold as making a site compliant. Do not install one, from the Registry or a vendor snippet, and say why if the client asks:

- It does not change the page's own markup, so the site's headings, labels, contrast and keyboard access stay as they were. Fix those in the site.
- The claim does not hold: in April 2025 the US FTC finalised an order requiring accessiBe to pay $1 million for claiming its widget could make any website WCAG-compliant, and the European Disability Forum and the IAAP said in 2023 that overlays do not make a site compliant with European accessibility law.
- It adds a script, and often a third-party request, to every page. Visitors who need larger text or more contrast already set it in their browser or system, which the site honours.

Never let an overlay's statement generator write the accessibility statement.

## AI crawlers: a decision per client

Crawlers fall into two groups, and owners often want different answers for each:

- **Search and answer crawlers** fetch pages to cite them when someone asks a question: `OAI-SearchBot`, `ChatGPT-User`, `Claude-SearchBot`, `Claude-User`, `PerplexityBot`. Blocking them makes the business invisible in AI answers.
- **Training crawlers** collect text to train models: `GPTBot`, `ClaudeBot`, `Google-Extended`, `Applebot-Extended`, `CCBot`. Blocking them has no effect on search ranking.

Record the owner's choice in the site notes and express it in `robots.txt` with one group per crawler. Check Cloudflare's own AI bot settings (AI Crawl Control, managed `robots.txt`, "block AI bots"): they can block or rewrite at the edge whatever the site's file says, so the two must agree. `/llms.txt` gives answer engines a plain summary of the site whichever choice is made.
