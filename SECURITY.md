# Security policy

Baseline is an open-source starter maintained by one person in their own time. There is no company or support contract behind it. This page says how to report a security problem and what you can expect.

## Report a problem privately

Please do not open a public issue for a security problem. Use either:

- **GitHub:** the **Report a vulnerability** button on the repository's [Security tab](https://github.com/Vermeulen-Solutions/baseline/security), which opens a private advisory.
- **Email:** jaap@vermeulen.solutions, with "Baseline security" in the subject.

Include what is affected (a script, component, generator, skill or document), the Baseline commit or standards release, how to reproduce it, and what an attacker could do with it.

## What to expect

- **Acknowledgement:** I aim to reply within 14 days. This is a goal, not a guarantee: if you have heard nothing after 14 days, please send a reminder.
- **Fix:** a confirmed problem is fixed on `main` and shipped in the next [standards release](docs/standards-releases.md), whose notes name the affected releases and what a site must do. Sites take updates from those releases, so that is where the fix is published.
- **Disclosure:** please keep the problem private until the fix is released. I will credit you in the release notes unless you prefer not to be named. There is no bug bounty.

## Supported versions

The latest standards release and `main`. Older releases are not patched; update to the latest release (see [Baseline updates](docs/baseline-updates.md)).

## Scope

In scope: code and instructions in this repository, including scripts, components, middleware and security headers, the profile generator, update and sync tools, and skills or documentation that would lead someone, or an agent, to set up a site insecurely.

Out of scope, please report these elsewhere:

- **EmDash, Astro or another dependency:** report to that project. If Baseline's pinned version or configuration makes it worse, tell me as well.
- **A website built with Baseline:** contact that site's owner, through its `/.well-known/security.txt` where it has one. I do not run or have access to those sites.
