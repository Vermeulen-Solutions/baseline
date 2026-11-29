---
bump: minor
platforms: [emdash, static]
areas: [skills, tooling, docs]
adoption: sync
visible: no
database: no
---

# Guidance and checks stop steering every site to the same look

Six places in Baseline's own guidance and tools pushed every site the same way. This note covers the guidance, record and audit parts; the CSS is in "Styles for grounds, rhythm and the world's motion".

- **Page assembly routing:** `design:tokens` told every site to read the software landing-page recipe, whose closing dark band `audit:composition` reports as `closing-band`. It now sends organisations, places and makers to `distinctive-direction.md` (pacing by weight), and the recipe ends on a specific next step instead of a band.
- **Arrows:** the utilities and recipes paired every button with a trailing arrow. One arrow is now kept for the page's single next step (and `↗` for links that leave the site). `audit:composition` reports `arrow-links` (advisory) at four or more arrowed actions.
- **Header:** the record gains a **Header** line: `capsule`, `hairline`, `bar`, or `world` with the thing from the inventory the header is built like. `check:art-direction -- --require-references` requires it for a new direction and checks it when present. Each lane names its default; the three organisation lanes default to `world`.
- **Rhythm:** `audit:composition` reports `even-rhythm` (advisory) when five or more sections are all evenly spaced; pacing guidance names `data-pause` and `data-join="tight"`.
- **Type ratio:** each `design:tokens` lane preset writes its own type ratio (minor third to perfect fifth) unless `--type-scale` names another, and the organisation lanes name theirs.
- **Grounds and motion:** world-building builds surfaces as named grounds and sets the world's entrance (`--reveal-name`) and easing (`--ease-world`).

## For sites

The skill sync brings the guidance. The script changes (`check-art-direction.mjs`, `audit-composition.mjs`, `design-system.mjs`, `css-contracts.mjs`) come with the next reviewed update. Records without a Header line stay valid; a new direction adds it. `design:tokens --lane <lane> --write` now also rewrites the type scale for the four software lanes: pass `--type-scale <ratio>` to keep another, and rerun `design:tokens` to check the result.
