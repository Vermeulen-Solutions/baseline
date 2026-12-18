---
bump: minor
platforms: [emdash, static]
areas: [tooling]
adoption: sync
visible: no
database: no
---

# Add route switcher, read-only guides, pin context metadata, and async Playwright crops to design:review

Extends `npm run design:review` with proxy route discovery (`GET /__review/pages` reading loopback sitemaps, navigation links, and `/_styleguide`), a searchable top-bar route switcher that navigates both panes in `Dual` mode, a read-only `Guides` overlay toggle marking section and container boundaries plus vertical gaps, and richer comment context (`pane`, `scrollY`, `sectionSelector`, `sectionLabel`, and optional non-blocking Playwright crop capture stored under `review-captures/` with a `snapshot` CLI helper).

## For sites

No migration required. Syncing updates `npm run design:review` and adds `audit/review-captures/` and `audit/review-variants/` to `.gitignore`.
