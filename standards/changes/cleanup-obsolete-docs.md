---
bump: none
platforms: [emdash, static]
areas: [docs]
adoption: none
visible: no
database: no
---

# Retire obsolete upgrade docs and historical audit records

Removed completed 2026 branch plans, superseded EmDash 1.3–1.7 upgrade guides, Oct 2026 verification receipts, unreferenced historical `audit/` records, and `docs/architecture-hardening-upgrade.md` plus `docs/upgrades/architecture-hardening-static.patch` from the repository and shared static manifest. Active operational guidance was folded into evergreen docs (`docs/standards-releases.md`, `docs/platform-profiles.md`, `docs/production-deployment.md`).

## For sites

Nothing. Existing sites retain their own files until reviewed updates; new static profiles no longer copy the retired generator 0.4.0 upgrade doc or patch.
