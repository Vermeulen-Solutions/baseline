# Native forms adoption

Current target: **@emdash-cms/plugin-forms 0.2.17 with EmDash 1.8.0**. Keep it opt-in; install the exact version, register `import { formsPlugin } from '@emdash-cms/plugin-forms'` in `plugins: [formsPlugin()]` inside `astro.config.mjs`, and render standalone public forms with `<Form>` from `@emdash-cms/plugin-forms/ui` (keep `FormError` and the starter's bounded form-recovery utilities unless you replace them with verified coverage).

## Local verification and integration scope

Configure the actual canonical public origin through `SITE_URL`, passed to both Astro and the EmDash integration. The browser rehearsal uses native `Origin` handling, without custom request headers or interception. API-only probes with `X-EmDash-Request` do not certify a visitor submission.

The local rehearsal uses native npm registration on core 1.8.0 and plugin 0.2.17 in a disposable Node/SQLite app. It installs a separate dependency tree, seeds only synthetic data, then builds the actual SSR/public client/admin. Root package/configuration and working content remain unchanged by the test. Run locally with `node tests/forms.integration.mjs`; private receipts and failures remain under `.emdash/checks/forms-*`.

## Capabilities and known limits

- **Editor visibility:** Editors can read every form and submission, including submitted email/name fields; only IP/user-agent/referer metadata and configured webhook credentials are hidden. Form/submission mutations, deletion and exports remain Admin-only. Verify this boundary against a site's privacy expectations before giving Editors access.
- **Notifications and Reply-To:** Instant notification `Reply-To` uses a plain valid visitor email when present. Inspect the actual delivery provider; no real notification, webhook or Turnstile provider is certified by the local rehearsal.
- **Recovery:** The plugin's client saves every string `FormData` value to `sessionStorage` and restores without enforcing a `savedAt` expiry. Review sensitive fields and keep the starter's bounded allowlist/TTL/consumed-once recovery helper where needed.
- **Retention:** New forms default `retentionDays` to `0`, which scheduled cleanup skips. Choose a deliberate retention period and verify scheduled cleanup before collecting real submissions.
- **Turnstile and Workers:** Local tests exercise missing-token and unconfigured-service rejections only. Valid external Turnstile verification, real provider delivery and Cloudflare Workers/D1 runtime behavior must be verified on the target site.
- **Field patterns and file uploads:** Keep any custom validation regular expression linear-time (RE2-safe, at most 500 characters, no lookarounds, backreferences or nested quantifiers) so crafted input cannot stall validation, and never accept base64-encoded files inside JSON payloads (use multipart uploads with bounded streaming).

## Submission limits and custom workflows

For a site needing a retained inbox or a per-form submission cap, evaluate the first-party plugin before selecting a custom Astro Action and submissions collection. Native submission caps remain uncertified in the installed package; before relying on a cap, verify concurrent final-place submissions, stale-page rejection, full-state rendering and accessible errors, failed validation/upload/save without leaked places, interruption recovery, deletion/retention/archiving, and limit changes on the target database adapter (Node/SQLite is not Workers/D1 evidence).

Use the plugin's supported route, native Astro components and inbox when it satisfies the workflow; avoid a parallel Action, submissions collection or capacity counter. Otherwise retain the existing workflow or select the custom recipe in the [form migration reference](../.agents/skills/wordpress-to-emdash-content/references/forms.md#tier-2-choose-native-plugin-or-custom-workflow), noting the stop condition on draft-slot uniqueness: verify contention and uniqueness on the exact target path rather than assuming draft uniqueness reserves capacity.

## Consent and event security

Follow [Scanner-safe confirmation and isolated webhooks](newsletter-architecture.md): GET/HEAD never confirm or consume tokens; an explicit POST performs one atomic confirmation. Verify provider signatures before exact configured sending-domain/form/list filtering, and update known subscribers only. Native Forms outgoing webhooks may be unsigned and at-most-once: use submission-ID deduplication plus stored-submission reconciliation, not assumed retries. Test missing/cross-origin CSRF tokens for session-mutating forms and scanner/replay/concurrent confirmation behavior against the actual integration. No newsletter backend or provider is enabled by this starter.
