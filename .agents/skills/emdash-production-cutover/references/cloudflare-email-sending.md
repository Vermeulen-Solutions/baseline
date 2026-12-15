# Cloudflare Email Sending (Workers mail)

Read this reference when setting up Cloudflare Email Sending for EmDash transactional mail (sign-in links, invitations, recovery) on Workers. For anonymous frontend contact forms posting through `env.EMAIL.send()`, see [references/contact-forms.md](contact-forms.md); for cutover steps, see `../SKILL.md`.

Use a dedicated sender subdomain such as `cms-mail.example.com` when the apex domain already carries corporate mail. This separates application sender authentication from corporate mail; inspect proposed DNS changes rather than promising zero interference.

Email Sending and Email Routing are distinct. Sending creates bounce MX/SPF under `cf-bounce.<sender-domain>`, DKIM under its managed selector, and DMARC for the sender domain. Routing uses inbound MX on the routed domain. Do not enable apex Email Routing or replace corporate mail records merely to send application email.

Onboard the chosen sender through **Compute > Email Service > Email Sending**. Review and use its generated DNS records; never copy placeholder keys or overwrite an existing DMARC policy with canned `p=reject`. Confirm readiness and preserve a before/after DNS inventory.

Add a binding to the selected environment:

```jsonc
"send_email": [
  {
    "name": "EMAIL",
    "allowed_sender_addresses": ["no-reply@cms-mail.example.com"]
  }
]
```

Register the native provider inside the existing EmDash configuration:

```javascript
import { cloudflareEmail } from "@emdash-cms/cloudflare/plugins";

// Inside the existing emdash({ plugins: [...] }) configuration:
cloudflareEmail({
  from: { email: "no-reply@cms-mail.example.com", name: "Site Name" },
  replyTo: "support@example.com",
})
```

Use the accepted sender and actual site identity. The default binding is `EMAIL`; verify the plugin's `binding` option if another name is needed. Deploy, activate under Extensions, and select under Settings > Email if multiple providers are active. Confirm actual delivery before using it for recovery.

Workers Paid permits arbitrary recipients subject to quotas, suppression rules, service limits, and binding restrictions. Free supports verified destination addresses; sends to verified destinations are free on both plans. Verify current account eligibility and limits. A contact inbox can be a verified destination, while invitations/recovery for other users may require Paid. Do not restrict a shared CMS binding to the contact inbox; use separate bindings when the form needs a narrower destination allowlist.
