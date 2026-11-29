import { analyzeFlow } from './css-contracts.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { readTarget, safeRelative } from './audit-evidence.mjs';

const USAGE_PATTERNS = {
  dataReveal: /(?<![\w-])data-reveal(?![\w-])/g,
  stickyHeader: /(?<![\w-])data-sticky-header(?![\w-])/g,
  viewTransitionName: /(?<![\w-])view-transition-name\s*:|(?<![\w-])transition:name\s*=|(?<![\w-])transitionName\s*=\s*[{"']|(?<![\w.-])mediaTransition\s*\(|(?<![\w-])vt-morph(?![\w-])/g,
  surfaceClasses: /(?<![\w-])surface-(?:elevated|glass|spotlight|grain)(?![\w-])/g,
};
const USAGE_KEYS = Object.keys(USAGE_PATTERNS);
// These files implement the primitives; their own selectors and helpers are not adoption.
const PRIMITIVE_SOURCES = new Set(['src/layouts/SiteShell.astro', 'src/components/Card.astro']);
const MAX_ROUTES = 300, MAX_FILES_PER_ROUTE = 400;

/**
 * Count primitive usage per route: each page file plus the local .astro files it reaches through
 * relative imports (layouts and components). Markup, frontmatter and style blocks are counted;
 * script blocks and comments are not. Routes are reported by ordinal, never by filename.
 */
function primitiveUsage(target, routeFiles) {
  const cache = new Map();
  let unresolvedImportCount = 0;
  const inspect = file => {
    if (cache.has(file)) return cache.get(file);
    const entry = { counts: Object.fromEntries(USAGE_KEYS.map(key => [key, 0])), imports: [] };
    cache.set(file, entry);
    const bytes = readTarget(target, file).bytes;
    if (!bytes) return entry;
    const source = bytes.toString('utf8');
    const frontmatter = source.match(/^﻿?---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? '';
    for (const [, specifier] of frontmatter.matchAll(/(?:\bfrom\s*|\bimport\s*)['"]([^'"]+\.astro)['"]/g)) {
      if (!specifier.startsWith('.')) { unresolvedImportCount++; continue; }
      const resolved = path.posix.normalize(path.posix.join(path.posix.dirname(file), specifier));
      if (resolved.startsWith('src/') && safeRelative(resolved)) entry.imports.push(resolved);
    }
    if (!PRIMITIVE_SOURCES.has(file)) {
      const text = source.replace(/<script\b[\s\S]*?<\/script>/gi, '').replace(/<!--[\s\S]*?-->/g, '');
      for (const key of USAGE_KEYS) entry.counts[key] = (text.match(USAGE_PATTERNS[key]) ?? []).length;
    }
    return entry;
  };
  let truncated = routeFiles.length > MAX_ROUTES;
  const routes = routeFiles.slice(0, MAX_ROUTES).map((file, index) => {
    const seen = new Set(), queue = [file], counts = Object.fromEntries(USAGE_KEYS.map(key => [key, 0]));
    while (queue.length) {
      const current = queue.shift();
      if (seen.has(current)) continue;
      if (seen.size >= MAX_FILES_PER_ROUTE) { truncated = true; break; }
      seen.add(current);
      const entry = inspect(current);
      for (const key of USAGE_KEYS) counts[key] += entry.counts[key];
      queue.push(...entry.imports);
    }
    return { route: `route-${String(index + 1).padStart(3, '0')}`, ...counts };
  });
  return { routes, truncated, unresolvedImportCount, scannedFileCount: cache.size };
}

/**
 * Static, read-only inspection of downstream CSS token/rhythm primitives,
 * accessible Card / Container breakout adoption, and Component Quarantine HUD.
 * Never executes target code or emits private target filenames.
 */
export function designSystemRules(target, add) {
  const cssRead = readTarget(target, 'src/styles/global.css');
  const cssText = cssRead.bytes ? cssRead.bytes.toString('utf8') : '';
  if (!cssRead.bytes) {
    add(
      'design-system:tokens-and-rhythm',
      'unverified',
      'Curated token matrix, flow spacing (.flow) duplicate-margin guard, .content-grid subgrid tracks, and surface/focus utilities in src/styles/global.css',
      'src/styles/global.css not observed',
      { required: false, evidence: ['src/styles/global.css'], confidence: 'bounded-static', remediation: 'docs/reusable-public-patterns.md' }
    );
  } else {
    const css = cssRead.bytes.toString('utf8');
    const interpolateSize = /interpolate-size\s*:\s*allow-keywords/.test(css);
    const { verified: flowVerified, flowDuplicateMarginGuard, flowRuleCount } = analyzeFlow(css);
    const contentGrid = /\.content-grid\b/.test(css);
    const contentGridSubgrid = /grid-template-columns\s*:\s*subgrid\b/.test(css);
    const surfaceTokens = /\[data-surface=/.test(css);
    const focusAndClickableParent = /\.clickable-parent\b/.test(css) && /\.focus-parent\b/.test(css);
    const fourVoiceTypography = /--font-mono\s*:/.test(css) && /--font-accent\s*:/.test(css);
    const threeTierSurfaces = /--color-elevated\s*:/.test(css) && /--surface-glass\s*:/.test(css);
    const bentoAndSpecimenPrimitives = /\.bento-grid\b/.test(css) && /\.ui-specimen\b/.test(css);
    const tactileActionVariants = /\.btn--secondary\b/.test(css) && /\.btn--ghost\b/.test(css);
    // The primitives a world is built with: a page grid to place pieces on, and named grounds for its materials.
    const columnGrid = /\.column-grid\b/.test(css);
    const namedGrounds = /\[data-ground\]/.test(css);
    const withoutRootAndTheme = css.replace(/@theme(?:\s+static)?\s*\{[^}]*\}|:root\s*\{[^}]*\}/g, '');
    const adHocClampCount = (withoutRootAndTheme.match(/\bclamp\s*\(/g) ?? []).length;

    const pass =
      interpolateSize &&
      flowVerified &&
      flowDuplicateMarginGuard &&
      flowRuleCount === 1 &&
      contentGrid &&
      contentGridSubgrid &&
      surfaceTokens &&
      focusAndClickableParent &&
      tactileActionVariants &&
      columnGrid &&
      namedGrounds &&
      adHocClampCount === 0;
    // Optional recipes (a mono and an accent voice, glass, bento, the UI specimen) encode one technical-SaaS look,
    // used where a site's Art Direction Record selects it. They are reported, never part of the pass: this rule
    // used to require them, and every audited site was told to add them.

    add(
      'design-system:tokens-and-rhythm',
      pass ? 'pass' : 'warning',
      'Core contracts in src/styles/global.css: curated token matrix, .flow duplicate-margin guard, .content-grid subgrid, surface tokens, clickable/focus parents, tactile .btn variants, the .column-grid page grid and [data-ground] named grounds. Optional recipes (mono and accent voices, glass, .bento-grid/.ui-specimen) are reported under optionalRecipes and do not count: use one only where the Art Direction Record selects it',
      {
        interpolateSize,
        flowVerified,
        flowDuplicateMarginGuard,
        flowRuleCount,
        contentGrid,
        contentGridSubgrid,
        surfaceTokens,
        focusAndClickableParent,
        tactileActionVariants,
        columnGrid,
        namedGrounds,
        adHocClampCount,
        optionalRecipes: { fourVoiceTypography, threeTierSurfaces, bentoAndSpecimenPrimitives },
      },
      { required: false, evidence: ['src/styles/global.css'], confidence: 'bounded-static', remediation: 'docs/reusable-public-patterns.md' }
    );
  }

  let componentsObserved = false;
  let containerBreakout = false;
  let cardComponentCount = 0;
  let wholeCardAnchorCount = 0;
  let clickableParentCardCount = 0;
  let concentricMediaRadius = false;
  let cmsEditForwarding = false;
  let cardTransitionMorphing = false;
  let siteShellChoreography = false;
  let breakoutPageCount = 0;
  let surfaceUsageCount = 0;
  let worldPrimitiveUsageCount = 0;
  let recipeUsageCount = 0;

  function scanAstroDir(relDir, depth = 0) {
    if (depth > 3) return [];
    const absDir = path.join(target, relDir);
    try {
      if (!fs.existsSync(absDir) || fs.lstatSync(absDir).isSymbolicLink() || !fs.statSync(absDir).isDirectory()) return [];
      const results = [];
      for (const entry of fs.readdirSync(absDir, { withFileTypes: true })) {
        if (!safeRelative(entry.name)) continue;
        const childRel = `${relDir}/${entry.name}`;
        if (entry.isDirectory()) {
          results.push(...scanAstroDir(childRel, depth + 1));
        } else if (entry.isFile() && entry.name.endsWith('.astro')) {
          results.push(childRel);
        }
      }
      return results;
    } catch {
      return [];
    }
  }

  try {
    const srcPath = path.join(target, 'src');
    const compPath = path.join(target, 'src/components');
    if (
      fs.existsSync(srcPath) &&
      !fs.lstatSync(srcPath).isSymbolicLink() &&
      fs.existsSync(compPath) &&
      !fs.lstatSync(compPath).isSymbolicLink() &&
      fs.statSync(compPath).isDirectory()
    ) {
      componentsObserved = true;
      const containerBytes = readTarget(target, 'src/components/Container.astro').bytes;
      if (containerBytes) {
        const containerText = containerBytes.toString('utf8');
        containerBreakout = /\bbreakout\b/.test(containerText) && /\bcontent-grid\b/.test(containerText);
      }
      for (const name of fs.readdirSync(compPath).sort()) {
        if (!safeRelative(name) || !name.endsWith('Card.astro')) continue;
        const cardBytes = readTarget(target, `src/components/${name}`).bytes;
        if (!cardBytes) continue;
        cardComponentCount++;
        const text = cardBytes.toString('utf8');
        if (/<a\b[^>]*class:list=\{\s*\[[^\]]*card|<a\b[^>]*class=["'][^"']*card/i.test(text) && !/<article\b/.test(text)) {
          wholeCardAnchorCount++;
        }
        if (/\bclickable-parent\b/.test(text) && /\bfocus-parent\b/.test(text)) {
          clickableParentCardCount++;
        }
        if (/--card-media-radius\s*:/.test(text)) {
          concentricMediaRadius = true;
        }
        if (/\btitleEdit\b/.test(text) && /\bdescriptionEdit\b/.test(text) && /\bactionEdit\b/.test(text)) {
          cmsEditForwarding = true;
        }
        if (/\btransitionName\b/.test(text)) {
          cardTransitionMorphing = true;
        }
      }
      const shellBytes = readTarget(target, 'src/layouts/SiteShell.astro').bytes;
      if (shellBytes) {
        const shellText = shellBytes.toString('utf8');
        siteShellChoreography =
          /\bdata-surface-toggle\b/.test(shellText) &&
          /\bdata-sticky-header\b/.test(shellText) &&
          /\bdata-vt-loading\b/.test(shellText);
      }
      for (const relFile of [...scanAstroDir('src/pages'), ...scanAstroDir('src/components')]) {
        if (relFile === 'src/pages/_styleguide.astro' || relFile === 'src/components/Container.astro' || relFile === 'src/components/dev/Styleguide.astro') continue;
        const pageBytes = readTarget(target, relFile).bytes;
        if (!pageBytes) continue;
        const pageText = pageBytes.toString('utf8');
        if (/<Container\b[^>]*\bbreakout\b|\bcontent-grid\b/.test(pageText)) breakoutPageCount++;
        if (/\bdata-(?:surface|ground)=/.test(pageText)) surfaceUsageCount++;
        // Pages built with the primitives a world uses: placed pieces, its grounds, a pause, a fitted line, a stage,
        // an index with previews, a staged arrival. The optional SaaS recipes are counted apart and never asked for.
        if (/\b(?:column-grid|data-ground|data-pause|display-fit|media-stage|index-list|data-arrive)\b|data-join="tight"/.test(pageText)) {
          worldPrimitiveUsageCount++;
        }
        if (/\b(?:bento-grid|ui-specimen|grid-hairline|surface-elevated|surface-glass|surface-spotlight|eyebrow-telemetry)\b/.test(pageText)) {
          recipeUsageCount++;
        }
      }
    }
  } catch {
    componentsObserved = false;
  }

  if (!componentsObserved) {
    add(
      'design-system:card-and-breakout',
      'unverified',
      'Semantic <article> Card with .clickable-parent/.focus-parent, concentric --card-media-radius, CMS edit forwarding, View Transition morphing, SiteShell choreography, and Container breakout',
      'src/components directory not observed',
      { required: false, evidence: ['src/components'], confidence: 'bounded-static', remediation: 'docs/reusable-public-patterns.md' }
    );
  } else {
    const cardPass =
      containerBreakout &&
      cardComponentCount > 0 &&
      wholeCardAnchorCount === 0 &&
      clickableParentCardCount > 0 &&
      concentricMediaRadius &&
      cmsEditForwarding &&
      cardTransitionMorphing &&
      siteShellChoreography;
    add(
      'design-system:card-and-breakout',
      cardPass ? 'pass' : 'warning',
      'Semantic <article> Card with .clickable-parent/.focus-parent, concentric --card-media-radius, CMS edit forwarding, View Transition morphing, SiteShell choreography, and Container breakout',
      {
        containerBreakout,
        cardComponentCount,
        wholeCardAnchorCount,
        clickableParentCardCount,
        concentricMediaRadius,
        cmsEditForwarding,
        cardTransitionMorphing,
        siteShellChoreography,
        breakoutPageCount,
        surfaceUsageCount,
        worldPrimitiveUsageCount,
        recipeUsageCount,
      },
      { required: false, evidence: ['src/components'], confidence: 'bounded-static', remediation: 'docs/reusable-public-patterns.md' }
    );
  }

  // The capability flags above say what is installed; this rule says where it is used.
  const usageExpected = 'Per-route usage counts for data-reveal, data-sticky-header, view-transition names and surface classes beside the installed capability flags';
  const usageOptions = { required: false, evidence: ['src/pages'], confidence: 'bounded-static', remediation: 'docs/site-standards-audit.md' };
  const routeFiles = scanAstroDir('src/pages', -3).filter(file => !file.split('/').slice(2).some(part => part.startsWith('_'))).sort();
  if (!routeFiles.length) {
    add('design-system:primitive-usage', 'unverified', usageExpected, 'No public .astro routes observed under src/pages', usageOptions);
  } else {
    const usage = primitiveUsage(target, routeFiles);
    const installed = {
      dataReveal: /\[data-reveal\]/.test(cssText),
      stickyHeader: /\[data-sticky-header\]/.test(cssText),
      viewTransitionName: cardTransitionMorphing || /\.vt-morph\b/.test(cssText),
      surfaceClasses: /\.surface-elevated\b/.test(cssText),
    };
    const totals = Object.fromEntries(USAGE_KEYS.map(key => [key, usage.routes.reduce((sum, route) => sum + route[key], 0)]));
    const routesUsing = Object.fromEntries(USAGE_KEYS.map(key => [key, usage.routes.filter(route => route[key] > 0).length]));
    add('design-system:primitive-usage', 'pass', usageExpected, {
      routeCount: usage.routes.length,
      scannedFileCount: usage.scannedFileCount,
      unresolvedImportCount: usage.unresolvedImportCount,
      truncated: usage.truncated,
      installed,
      totals,
      routesUsing,
      // The surface classes are an optional recipe: installed and unused is the expected state, not a lead.
      installedButUnused: USAGE_KEYS.filter(key => key !== 'surfaceClasses' && installed[key] && routesUsing[key] === 0),
      stylesheetViewTransitionNameCount: (cssText.replace(/\.vt-morph\s*\{[^}]*\}|:where\(\[data-sticky-header\]\[data-vt-header\]\)\s*\{[^}]*\}/g, '').match(/(?<![\w-])view-transition-name\s*:/g) ?? []).length,
      routes: usage.routes,
    }, usageOptions);
  }

  const styleguideBytes = readTarget(target, 'src/pages/_styleguide.astro').bytes;
  const styleguideCompBytes = readTarget(target, 'src/components/dev/Styleguide.astro').bytes;
  const calibrationBytes = readTarget(target, 'audit/component-calibration.md').bytes;
  const pagesDirExists = (() => {
    try {
      const p = path.join(target, 'src/pages');
      return fs.existsSync(p) && !fs.lstatSync(p).isSymbolicLink() && fs.statSync(p).isDirectory();
    } catch {
      return false;
    }
  })();

  if (!componentsObserved && !pagesDirExists) {
    add(
      'design-system:quarantine-hud',
      'unverified',
      'Component quarantine route (/_styleguide) and Styleguide.astro specimen present',
      'src/pages and src/components not observed',
      { required: false, evidence: ['src/pages/_styleguide.astro', 'src/components/dev/Styleguide.astro'], confidence: 'bounded-static', remediation: 'docs/styleguide-fixtures.md' }
    );
  } else {
    const styleguideRoute = Boolean(styleguideBytes);
    const styleguideComponent = Boolean(styleguideCompBytes);
    const calibrationRecord = Boolean(calibrationBytes);
    add(
      'design-system:quarantine-hud',
      styleguideRoute && styleguideComponent ? 'pass' : 'warning',
      'Component quarantine route (/_styleguide) and Styleguide.astro specimen present',
      { styleguideRoute, styleguideComponent, calibrationRecord },
      { required: false, evidence: ['src/pages/_styleguide.astro', 'src/components/dev/Styleguide.astro'], confidence: 'bounded-static', remediation: 'docs/styleguide-fixtures.md' }
    );
  }
}

