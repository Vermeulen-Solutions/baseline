---
bump: patch
platforms: [emdash, static]
areas: [skills, docs]
adoption: sync
visible: no
database: no
---

# Page builders, accessibility overlays and plugin maintainers

Baseline no longer suggests the EmVB page builder for editor-built landing pages: a builder styles its blocks outside `global.css`, where the token checks cannot see them, and stores pages in its own format. Editors assemble landing pages from a `blocks` field of predefined sections instead (design framework section 7, `emdash-content-modeling`). Plugin selection adds checks on who maintains a plugin (security contact, fixes published where the site installs from, maintainers, tested EmDash version, release notes, exit), and lists accessibility overlays as not recommended. The accessibility statement guidance says when a site may claim "fully conforms", names EN 301 549 for the European Accessibility Act, and explains why not to install an overlay.

## For sites

Nothing for the skill text; it arrives with the site's skill sync. A site that already runs a page builder or an overlay keeps it until the owner decides: record the reason in the site's decisions, run the plugin checks in `docs/plugin-selection.md`, and check the accessibility statement's conformance wording.
