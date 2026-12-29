# Client and Editor Handoff Guide

This guide defines the editorial workflow, permissions model, and operational ownership when handing off a newly migrated EmDash site to non-technical editors and clients.

## Start with the owner's real tasks

Before broad route rollout, rehearse a few representative tasks established by the brief, such as changing a displayed price, adding a collection record or replacing an image and its alternative text. Record task → actual entry/field and editing location → expected public result → save/reload/publish/readback evidence in existing acceptance notes. Confirm whether a person used the interface or only an agent/API performed the write; these are different observations. The [delivery evidence reference](../.agents/skills/new-site-workflow/references/delivery-evidence.md) connects this map to loop/component verification and the final handoff. When collecting final copy and visual approval from the client before CMS handoff, you can share a stripped, localized (`EN | FR`) desktop and mobile preview with `npm run design:review -- serve --proxy <origin> --client-share` ([Client Review Mode](design-canvas.md#client-review-mode-modeclient-and---client-share)) so client pins and copy suggestions land directly in `review-comments.json` without exposing designer tools or `/_emdash/admin`.

The examples below describe the CMS foundation. Static projects use their file-owned edit/build workflow; Git-backed browser editing requires real login/upload/save/rebuild/logout acceptance. Do not add CMS dependencies or unsupported editing controls to satisfy an irrelevant task. Replace example integration dispositions and roles with the site's actual supported configuration and observed access; the table itself is not proof that a feature exists.

---

## Make the admin fit the editor

Before handoff, remove what the editor would need to ask about: display-order numbers, select values in another language, a crowded sidebar, lists that do not say what an entry is for. [Editor experience](editor-experience.md) has the steps, templates (including `SectionMapPanel` in `src/plugins/editor-ui/` for `blocks`-composed pages and `src/plugins/handover-policy/` for field, block, revision-restore, and delete locks, role-gated lock widgets, live draft revert, and AI/MCP/actor draft-only enforcement), and a reviewed metadata script. For editor-assembled landing pages built from predefined token-bound sections, see [Bounded Site Section Kit](site-section-kit.md).

---

## 1. Roles and Permissions Model

EmDash defines five built-in roles (**Administrator**, **Editor**, **Author**, **Contributor**, and **Subscriber**) to protect schema integrity and critical configuration while empowering content creators. Most client handoffs center on Administrator and Editor; **Author** (publishes own entries), **Contributor** (creates and edits drafts without publishing), and **Subscriber** (read-only access) cover narrower contributor workflows:

| Role | Permitted Actions | Restricted Actions |
|---|---|---|
| **Administrator** | Manage users, configure system settings, modify content models/schemas, manage redirects, install/configure plugins, view audit logs. | None |
| **Editor** | Create, edit, schedule, and publish Pages and Posts; upload and organize media assets; view and export form submissions. | Cannot modify collections, schema settings, system environment, or administrative credentials (or fields and sections locked to Administrator via `handover-policy`). |
| **Contributor** | Create and edit draft entries and upload media for human review; primary defense-in-depth role for draft-only AI, CLI, and REST automation tokens. | Cannot publish, schedule, or overwrite entries owned by other authors. |

> [!TIP]
> Always grant client content managers the **Editor** role for daily work, and reserve **Administrator** for technical site owners or developers. Issue **Contributor** accounts for draft-only automation tokens where possible; when an automation account needs **Editor** access to stage drafts on existing entries created by others, list its user ID or email in `POLICY.publish.draftOnlyActors` alongside `POLICY.publish.draftOnlySources: ['mcp']` in `src/plugins/handover-policy/`, and assign `site-handover-policy:locked-text`, `locked-choice`, or `read-only` widgets to locked fields so non-admin editors get read-only controls and one-click draft revert ([editor experience](editor-experience.md#9-lock-layout-structure-and-keep-aimcp-edits-in-draft)).

---

## 2. Daily Editorial Workflows

### Accessing the CMS Admin
Editors log in at: `https://yourdomain.com/_emdash/admin`

### Working with Portable Text
EmDash uses **Portable Text** instead of messy visual page builders (like Elementor or Divi):
- **Headings & Hierarchy:** Use the block selector to choose Heading 2 and Heading 3, in order: a Heading 3 sits under a Heading 2, never straight after the title. Heading 1 is reserved for the document title; the site renders a Heading 1 chosen in the editor as a Heading 2. Screen-reader users move through a page by its headings, so a skipped level reads as missing content.
- **Lists and Links:** Standard bullet and numbered lists are supported. When adding external links, the system automatically handles safe attributes.
- **Images:** For agent-assisted additions, follow [media preparation](media-preparation.md): prepare stored copies first, inspect them and upload those copies with accurate alt/caption information. EmDash generates responsive delivery sizes from the stored image. Direct browser uploads do not invoke the local preparation command; provide appropriately prepared files when uploading manually. Give every image alt text that says what it shows for someone who cannot see it; an image left without alt text is skipped by screen readers.
- **Clean Content:** Copying and pasting from Google Docs or Word automatically strips unwanted inline styles and classes, ensuring brand design fidelity.

### Publishing & Scheduling
- **Save Draft:** Saves ongoing work without updating the public website.
- **Publish Now:** Updates the live website immediately.
- **Schedule:** Set a future date/time. The post remains queued until the scheduled time.
- **Revisions & Restore:** Restoring an older version loads it as a draft first. If `handover-policy` locks fields or layout sections that an Administrator updated since that version, non-admin **Publish** and **Schedule** will be refused until an Administrator reviews it or only the unlocked copy is pasted into the current entry.

### Reviewing Form Submissions
If using the native form workflow or a forms plugin:
- Navigate to the **Forms** or **Submissions** section in the admin sidebar.
- Submissions display submission timestamp, form identifier, and field responses.
- Export submissions to CSV (when using a forms integration that supports export) or review directly in the dashboard.

---

## 3. Peripheral Integrations Inventory Checklist

WordPress bundled many features via monolithic plugins (search, forms, SEO, analytics). In EmDash + Astro, these capabilities are explicitly dispositioned to maintain high performance, security, and accessibility.

Every site migration must complete this checklist with explicit dispositions:

| Feature Area | Legacy WordPress Plugin / Core | EmDash / Baseline Implementation | Status Disposition | Site-Specific Notes & Rationale |
|---|---|---|---|---|
| **Forms & Lead Gen** | Contact Form 7 / Gravity Forms | Native Form Plugin / Astro API Route | **Replaced** | Stateful submissions stored in DB with honeypot spam protection. |
| **Site Search** | WP Core Search / SearchWP | EmDash `LiveSearch` or opt-in Pagefind `SearchDialog` (`docs/search.md`) | **Preserved** | Instant search over collections without heavy SQL LIKE queries or build-time static index dialog. |
| **RSS Feeds** | `/feed/` (WordPress Core) | `src/lib/publication-feed.ts` zero-dependency XML feed | **Preserved** | Valid RSS 2.0 XML feed generated without external RSS dependencies. |
| **Comments** | WordPress Native Comments | Deliberately Excluded / Giscus | **Deliberately Excluded** | Replaced with modern discussion embed or removed to eliminate spam. |
| **Newsletter Signup** | Mailchimp for WP / MailPoet | Client Embed / Direct API Webhook | **Replaced** | Connected directly to client's newsletter provider API. |
| **Analytics** | MonsterInsights / Site Kit | Privacy-friendly script (Plausible / GA4) | **Replaced** | Minimal `<script>` placed in `src/layouts/Base.astro`. |
| **Cookie Consent** | Complianz / Cookiebot | Compliant Consent Banner | **Replaced** | Cookie banner blocking tracking scripts until consent is granted. |
| **E-Commerce** | WooCommerce | External Shopify Buy Button / Snipcart | **Deliberately Excluded** | Documented in brief if transactional commerce is required. |
| **Membership / Auth**| MemberPress / Ultimate Member | Managed Auth Provider (Clerk / Auth0) | **Deliberately Excluded** | Out of scope for standard CMS marketing sites. |

> [!IMPORTANT]
> A feature cannot be left in an "assumed" state. Every row must be marked as **Preserved**, **Replaced**, or **Deliberately Excluded** with a concrete reason recorded in the client project notes. Programmatic validation helper: `validateIntegrations()` in `scripts/migration-cutover.mjs`.

---

## 4. Operational Ownership & Governance

Clear ownership prevents post-launch finger-pointing. Agree on these responsibilities before handoff:

| Operational Responsibility | Assigned Owner | Contact / Procedure |
|---|---|---|
| **Domain Registration & DNS Renewal** | Client IT / Stakeholder | Annual registrar renewal; DNS managed in Cloudflare. |
| **Server Hosting & OS Maintenance** | Agency / Developer | Managed Node runner or Cloudflare Workers platform. |
| **Database & Media Backups** | Agency / Developer | Daily automated snapshots per [Node Backup & Recovery](node-backup-restore.md) or [Cloudflare Backup & Restore](cloudflare-backup-restore.md). |
| **Daily Content Publishing** | Client Content Team | Self-managed via EmDash Editor login. |
| **Form Inbox Monitoring** | Client Sales / Support Team | Daily review of form submissions / notification emails. |
| **Security & Dependency Updates** | Agency / Developer | Quarterly review via Baseline dependency workflow. |
| **Content Accessibility Check** | Agency / Developer | Monthly, and after a large content change: the live check below. |
| **Technical Support Escalation** | Agency Support Desk | Escalation SLA defined in client service agreement. |

### Keep editors' content accessible after launch

Baseline's checks run while the site is built. After handoff, editors add pages, headings and images that no check has seen, and the admin does not warn them about a skipped heading level or a missing alt text. Run the content checks against the live site monthly and after a large content change:

```sh
npm run check:quality -- --base https://<site> --sitemap --only axe,multiple-h1,content-heading-skip,content-image-no-alt
```

It is read-only. `content-heading-skip` names a heading more than one level below the one before it, `content-image-no-alt` an image in the content without alt text, and `axe` the serious and critical WCAG findings. Fix them in the admin with the editor, or tell the editor which entries to change. Do not answer findings with an accessibility overlay widget: see [trust pages](../.agents/skills/new-site-workflow/references/trust-and-measurement.md#accessibility-overlays-do-not-install-one).
