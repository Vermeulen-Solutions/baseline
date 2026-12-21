---
bump: minor
platforms: [emdash, static]
areas: [tooling]
adoption: sync
visible: no
database: no
---

# Upgrade aperture cutouts and add declarative isometric SVG generator

`scripts/lib/craft/aperture-mask.mjs` adds pure-pixel cutout refinement helpers on top of the existing browser `aperture()` entry point (zero new dependencies, using `sharp` in `scripts/design-craft.mjs` for PNG encoding):

- Rim color unmixing (`unmixRim`) projects edge pixels onto the background-to-interior RGB vector to remove bright studio fringes on dark grounds.
- Ring-contrast hole detection (`detectRingHoles`) opens genuine enclosed background holes surrounded by contrasting foreground pixels 3 px out while keeping low-contrast glossy highlights filled.
- Optional contact-shadow alpha conversion (`--contact-shadow`, `--shadow-spill`, `detectContactShade`) turns smooth neutral grounding shadows into translucent black alpha.
- Optical-size normalization (`--optical-size`, `--pad`, `opticalFit`) balances visual weight on a square canvas with premultiplied Lanczos-3 resampling.
- `haloScore` and `haloBefore` are computed and reported in `aperture.json` and CLI JSON output, and a near-black/mid-grey/white `cutout.check.png` QA strip is emitted alongside `cutout.png`.

`scripts/lib/craft/iso-shapes.mjs` and `scripts/lib/craft/iso-render.mjs` add the pure-Node `design:craft -- iso` subcommand for declarative 2:1 dimetric isometric SVG spot illustrations:

- Supports boxes, cylinders, rounded prisms, ellipses, polylines/connectors with arrowheads, arcs, marks, raw paths, and dot-matrix readouts.
- Splits curved Bézier segments with de Casteljau at screen-x silhouette turns for clean extruded side walls and emits back-to-front luminance occlusion masks.
- Uses deterministic SHA-256 element IDs so multiple inline SVGs never collide on one page, wraps optional plotting animations inside `@media (prefers-reduced-motion: no-preference)`, supports `--static` for CSP-strict or image embeds, renders light/dark review sheets (`--sheet`), and uses `pathToFileURL(resolve(process.argv[1])).href` for Windows CLI execution.

## For sites

No migration required. Existing `design:craft -- aperture` invocations remain backward compatible (`photo.webp` and reveal files are unchanged); pass `--no-defringe`, `--no-hole-check`, or `--no-check-strip` to disable the new defaults, or run `npm run design:craft -- iso <spec.json>` for opt-in isometric technical spot illustrations.
