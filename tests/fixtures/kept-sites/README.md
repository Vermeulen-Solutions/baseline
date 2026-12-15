# Kept-Sites Backward-Compatibility Corpus

Frozen minimal site snapshots representing older generated Baseline sites kept intact across starter upgrades.

Each fixture directory includes a `manifest.sha256.json` listing the LF-normalized SHA-256 digest of every tracked file inside that fixture. Do not regenerate or alter fixture files during routine upgrades; tests verify manifest integrity first so regressions in site auditing, file planning, or update planning against older layouts are caught immediately.

- `standards-0.1-static`: Minimal static-profile site shaped after an early standards release, exercising `auditSite`, `site:files` planning, and `update:plan` read-only classification.
