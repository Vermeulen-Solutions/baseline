import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { inspectAuthorCSS, inspectSourceTree, inspectShellSlots, astroStyleInputs, analyzeFlow } from '../scripts/css-contracts.mjs';

test('a sticky header nested in an element slot wrapper is reported; direct and Fragment slots are not', () => {
  const wrapped = '---\nimport SiteShell from "./SiteShell.astro";\n---\n<SiteShell>\n  <div slot="header">\n    <p class="notice">Notice</p>\n    <div class="inner"><header class="site-header" data-sticky-header>Site</header></div>\n  </div>\n  <slot />\n</SiteShell>\n';
  const issues = inspectShellSlots(wrapped, 'src/layouts/Base.astro');
  assert.equal(issues.length, 1);
  assert.equal(issues[0].line, 5);
  assert.equal(issues[0].file, 'src/layouts/Base.astro');
  assert.match(issues[0].message, /<div slot="header"> cannot stick.*<Fragment slot="header">/);
  assert.equal(inspectShellSlots("<section class='bar' slot='header'><div><header data-sticky-header /></div></section>").length, 1);
  for (const source of [
    '<SiteShell><header slot="header" class="site-header" data-sticky-header>Site</header></SiteShell>',
    '<SiteShell><Fragment slot="header"><p>Notice</p><header data-sticky-header>Site</header></Fragment></SiteShell>',
    '<SiteShell><div slot="header"><header class="site-header">Static header</header></div><div data-sticky-header-note></div></SiteShell>',
    '<SiteShell><div slot="header"><p>Notice</p></div><header data-sticky-header>Outside the wrapper</header></SiteShell>',
    '<SiteShell><div slot="header"><div>Nested</div></div><div><header data-sticky-header>Later sibling tree</header></div></SiteShell>',
    '<SiteShell><div slot="footer"><header data-sticky-header>Other slot</header></div></SiteShell>',
    '<!-- <div slot="header"><header data-sticky-header></header></div> -->',
  ]) assert.deepEqual(inspectShellSlots(source), [], source);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'shell-slots-'));
  try {
    fs.mkdirSync(path.join(dir, 'src/layouts'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'src/layouts/Base.astro'), wrapped);
    const report = inspectSourceTree(dir, ['src']);
    assert.deepEqual(report.issues.map(issue => [issue.file, issue.line]), [['src/layouts/Base.astro', 5]]);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('M01-M03/M05 CSS parsing handles strings, comments, at-rules and anonymous/wrong layers',()=>{
  assert.equal(inspectAuthorCSS('@layer components { .x::after { content:"}"; } } .outside {color:red}').length,1);
  for(const css of ['@layer { .x {color:red} }','@layer utilities {.x{color:red}}','@layer vendor {.x{color:red}}','.x{color:red'])assert.ok(inspectAuthorCSS(css).length,css);
  for(const css of ['/* .fake{} */ @layer components { @media(width>1px) {.x {content:"{"}} }','@keyframes a {to{opacity:0}} @font-face{font-family:x;src:url(x)} @property --x{syntax:"*";inherits:false} @layer base{p{margin:0}}'])assert.deepEqual(inspectAuthorCSS(css),[]);
  assert.ok(inspectAuthorCSS('@layer components { .x {').length);
});

test('Astro parsing ignores style-looking script strings and comments and preserves source locations',()=>{
  const source='---\nconst fake="<style>.bad{}</style>";\n---\n<!-- <style>.fake{}</style> -->\n<script>const fake="<style>.script{}</style>";</script>\n<style>\n.outside { color:red }\n</style>';
  const inputs=astroStyleInputs(source,'test.astro');assert.equal(inputs.length,1);
  assert.equal(inspectAuthorCSS(inputs[0].css,inputs[0])[0].line,7);
});

test('M04/M06 standalone imports, new CSS files and static overlays are included without inspecting package CSS',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'spacing-css-'));
  try {
    fs.mkdirSync(path.join(dir,'src'),{recursive:true});fs.mkdirSync(path.join(dir,'profiles/static/project/src'),{recursive:true});
    fs.writeFileSync(path.join(dir,'src/main.css'),'@import "../outside.css"; @import "vendor/style.css" layer(vendor);');
    fs.writeFileSync(path.join(dir,'outside.css'),'.outside{color:red}');
    fs.writeFileSync(path.join(dir,'profiles/static/project/src/overlay.astro'),'<style>.overlay{color:red}</style>');
    let r=inspectSourceTree(dir);assert.equal(r.issues.length,2);assert.equal(r.files,3);
    fs.writeFileSync(path.join(dir,'src/new.css'),'.new{color:red}');r=inspectSourceTree(dir);assert.equal(r.issues.length,3);
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});

test('M07-M10 flow audit recognizes real selectors and both guarded and one-sided strategies',()=>{
  const base=':where(.flow,[data-flow]) > :where(* + *) {margin-block-start:var(--spacing-content)}';
  const media=':where(.flow,[data-flow]) :where(figure) {margin-block:2rem}';
  const fake='.flow-legacy > :where(img) + * {margin-block-start:0}';
  assert.equal(analyzeFlow(base+media+fake).flowDuplicateMarginGuard,false);
  assert.equal(analyzeFlow(base).flowDuplicateMarginGuard,true);
  assert.equal(analyzeFlow(base+media+':where(.flow) > :where(figure) + * {margin-block-start:0}').flowDuplicateMarginGuard,true);
  assert.equal(analyzeFlow(base+base).flowRuleCount,2);
  const physical=analyzeFlow('.flow > * + * {margin-top:1rem}');
  assert.equal(physical.flowRuleCount,1);assert.equal(physical.verified,false);assert.equal(physical.flowDuplicateMarginGuard,false);
  assert.equal(analyzeFlow('@layer base{'+base+'}@layer components{'+base+'}').flowRuleCount,2);
  assert.equal(analyzeFlow(base+media+':not(.flow) > img + * {margin-block-start:0}').flowDuplicateMarginGuard,false);
  assert.equal(analyzeFlow(base+media+'.flow-legacy > img + *, .flow {margin-block-start:0}').flowDuplicateMarginGuard,false);
  assert.equal(analyzeFlow(base+media+'.flow > figure + .partial {margin-block-start:0}').flowDuplicateMarginGuard,false);
  assert.equal(analyzeFlow(base+'.flow > * {margin-block:2rem}').verified,false);
  assert.equal(analyzeFlow('.other:has(.flow) > * + * {margin-block-start:2rem}').verified,false);
  assert.equal(analyzeFlow('/* .flow > * + * {margin-block-start:2rem} */').verified,false);
  assert.equal(analyzeFlow('/* '+base+' */').flowRuleCount,0);
  assert.equal(analyzeFlow('@layer components {').verified,false);
});

test('data-scrolled stays paint-only: size changes keyed to the single scroll threshold are rejected', () => {
  const messages = css => inspectAuthorCSS(`@layer components { ${css} }`).map(issue => issue.message);
  for (const css of [
    '[data-sticky-header][data-scrolled] { padding-block: 0.5rem }',
    ':where([data-sticky-header][data-scrolled]) .site-nav { min-block-size: 3rem }',
    '.site-header[data-scrolled] .site-logo { height: 2rem }',
    '[data-scrolled] { font-size: 0.9rem; border-block-end-width: 0 }',
  ]) assert.ok(messages(css).some(message => message.includes('[data-scrolled] is paint-only')), css);
  assert.equal(messages('[data-scrolled] { font-size: 0.9rem; border-block-end-width: 0 }').length, 2);
  for (const css of [
    '[data-sticky-header][data-scrolled] { background: red; border-block-end-color: blue; box-shadow: none; padding-inline: 1rem }',
    '[data-sticky-header][data-compact] { padding-block: 0.5rem }',
    '[data-sticky-header][data-compact] .site-nav { min-block-size: 3rem }',
    '[data-scrolled-marker] { padding-block: 0 }',
  ]) assert.deepEqual(messages(css), [], css);
});

test('token guardrails report default Tailwind vocabulary, arbitrary values and raw values as advisories', async () => {
  const { inspectMarkupGuardrails, inspectCssGuardrails, classTokens } = await import('../scripts/css-contracts.mjs');
  assert.deepEqual(classTokens('md:hover:bg-indigo-500 !p-4 -mt-2'), ['bg-indigo-500', 'p-4', 'mt-2']);
  const markup = [
    '<div class="bg-indigo-500 text-4xl rounded-xl shadow-xl p-7 gap-6 p-[37px] bg-background">',
    '<div class="bg-surface text-step-1 rounded-card shadow-md p-s gap-content p-0 rounded-full">',
    '<div class:list={["text-sm", cond && "border-zinc-200"]}>',
    '<!-- token-exempt: matches the partner brand sheet -->',
    '<div class="bg-white">',
    '<Grid gap="37px"><Grid gap="m"><Section gap="var(--spacing-content)">',
  ].join('\n');
  const findings = inspectMarkupGuardrails(markup, 'src/pages/x.astro');
  assert.deepEqual(findings.map(item => [item.line, item.rule]), [
    [1, 'default-palette'], [1, 'default-text-size'], [1, 'default-radius'], [1, 'default-shadow'],
    [1, 'numeric-spacing'], [1, 'numeric-spacing'], [1, 'arbitrary-value'], [1, 'registry-alias'],
    [3, 'default-text-size'], [3, 'default-palette'],
    [6, 'raw-gap'],
  ]);
  const css = [
    '@theme { --color-x: #123456; }',
    '.a { color: #fff; padding: 2rem; margin: 0.5rem; z-index: 40; gap: var(--spacing-m, 24px); }',
    '.b { --local: 24px; background: color-mix(in oklch, var(--color-text) 10%, transparent); mask-image: linear-gradient(#000, transparent); }',
    '.c { /* token-exempt: fixed backplate for logo art */ background: #171717; z-index: var(--z-raised); }',
    '.d { background: oklch(from var(--color-text) l c h / 0.5); box-shadow: 0 0 0 1px rgb(0 0 0 / 0.1); }',
  ].join('\n');
  assert.deepEqual(inspectCssGuardrails(css).map(item => [item.line, item.rule]), [[2, 'raw-color'], [2, 'raw-spacing'], [2, 'raw-z-index'], [5, 'raw-color']]);
});

test('guardrails report transition all, a fixed line-height or tracking, and balance on a paragraph', async () => {
  const { inspectCssGuardrails } = await import('../scripts/css-contracts.mjs');
  const rules = css => inspectCssGuardrails(css).map(item => [item.line, item.rule]);
  assert.deepEqual(rules([
    '.a { transition: all 200ms var(--ease-smooth); }',
    '.b { transition: opacity 200ms, all 1s; }',
    '.c { transition-property: all; }',
    '.d { transition: opacity var(--duration-fast), translate var(--duration-fast); transition-property: opacity, scale; }',
    '.e { transition: var(--transition-all, opacity 1s); transition: none; }',
    '.f { /* token-exempt: third-party widget animates its own properties */ transition: all 1s; }',
  ].join('\n')), [[1, 'transition-all'], [2, 'transition-all'], [3, 'transition-all']]);
  assert.deepEqual(rules([
    '.a { line-height: 24px; letter-spacing: 1px; }',
    '.b { line-height: 1.5rem; letter-spacing: -0.5px; }',
    '.c { line-height: 1.5; letter-spacing: -0.02em; }',
    '.d { line-height: calc(1em + 0.5rem); letter-spacing: 0; line-height: var(--leading-body); }',
    '.e { line-height: 0; letter-spacing: 0px; line-height: normal; }',
  ].join('\n')), [[1, 'fixed-text-metric'], [1, 'fixed-text-metric'], [2, 'fixed-text-metric'], [2, 'fixed-text-metric']]);
  assert.match(inspectCssGuardrails('.a { line-height: 24px; }')[0].message, /use a unitless value/);
  assert.match(inspectCssGuardrails('.a { letter-spacing: 1px; }')[0].message, /use em/);
  assert.deepEqual(rules([
    'p { text-wrap: balance; }',
    '.prose p:first-child, .lead { text-wrap-style: balance; }',
    'article > p { text-wrap: pretty; }',
    'h2, .card__title { text-wrap: balance; }',
    '.p-card, #p, .stamp { text-wrap: balance; }',
  ].join('\n')), [[1, 'balance-on-paragraph'], [2, 'balance-on-paragraph']]);
});

test('an animation shorthand beside animation-timeline in one rule fails: the minifier folds it into a value browsers reject', () => {
  const broken = inspectAuthorCSS('@layer components { .plate { animation: plate-hangs linear both; animation-timeline: view(); animation-range: entry 0% entry 45%; } }');
  assert.equal(broken.length, 1);
  assert.match(broken[0].message, /folded by the minifier/);
  assert.deepEqual(inspectAuthorCSS('@layer components { .plate { animation-name: plate-hangs; animation-timing-function: linear; animation-fill-mode: both; animation-timeline: view(); } }'), []);
  // A shorthand alone, or a timeline set in another rule, is not folded.
  assert.deepEqual(inspectAuthorCSS('@layer components { .stamp { animation: stamp-lands 240ms ease-out both; } .plate { animation-timeline: view(); } }'), []);
});

test('a component class named like a Tailwind display or position utility fails', () => {
  const issues = inspectAuthorCSS('@layer components { .contents { display: grid; } .almanac-contents { display: grid; } .grid { gap: 1rem; } }');
  assert.equal(issues.length, 1);
  assert.match(issues[0].message, /\.contents is also a Tailwind utility .*display: contents/);
});

test('built CSS custom property check flags fallback-free undefined vars while respecting runtime and fallback hooks', async () => {
  const { inspectBuiltCssCustomProperties, definedCustomProperties } = await import('../scripts/css-contracts.mjs');
  const css = [
    ':root { --spacing-s: 1rem; }',
    '.a { padding: var(--spacing-s); gap: var(--spacing-typo); color: var(--color-optional, currentColor); border-radius: var(--tw-radius); box-shadow: var(--card-shadow); }',
  ].join('\n');
  const definedExternal = definedCustomProperties(['<div style="--card-shadow: 0 1px 2px black"></div>']);
  const findings = inspectBuiltCssCustomProperties([{ file: 'assets/app.css', css }], { definedExternal });
  assert.deepEqual(findings.map(f => [f.file, f.rule]), [['assets/app.css', 'undefined-css-var']]);
  assert.match(findings[0].message, /--spacing-typo/);
});

test('advisory guardrails report double-dimming, unguarded outline-none, polarity-mismatch and nested-card-border', async () => {
  const { inspectMarkupGuardrails, inspectCssGuardrails } = await import('../scripts/css-contracts.mjs');
  const markup = [
    '<p class="text-muted opacity-60">Dimmed twice</p>',
    '<p class="text-muted/70">Alpha muted</p>',
    '<p class="text-muted opacity-100 hover:opacity-50">Explicit reset or hover-only</p>',
    '<button class="outline-none">No focus</button>',
    '<button class="outline-none focus-visible:ring-2">Recovered ring</button>',
    '<a class="bg-action text-text">Wrong ink on action</a>',
    '<a class="bg-action text-on-action">Proper ink</a>',
    '<Card><Card /><div class="box"><Card>Nested</Card></div></Card>',
    '<Card><div class="card">Nested css card</div></Card>',
    '<div class="card">Sibling</div><div class="card">Ok</div>',
    '<!-- token-exempt: intentional nested sample -->',
    '<Card><Card>Exempted</Card></Card>',
  ].join('\n');
  const markupRules = inspectMarkupGuardrails(markup, 'src/pages/sample.astro').map(item => [item.line, item.rule]);
  assert.deepEqual(markupRules, [
    [1, 'double-dimming'],
    [2, 'double-dimming'],
    [4, 'unguarded-outline-none'],
    [6, 'polarity-mismatch'],
    [8, 'nested-card-border'],
    [8, 'nested-card-border'],
    [9, 'nested-card-border'],
  ]);

  const css = [
    '.dimmed { color: var(--color-muted); opacity: 0.65; }',
    '.disabled-ok:disabled { color: var(--color-muted); opacity: 0.5; }',
    '.bad-focus { outline: none; }',
    '.good-focus { outline: none; } .good-focus:focus-visible { outline: 2px solid var(--color-focus); }',
    '.focus-parent:focus-within:has(:focus-visible) { box-shadow: 0 0 0 2px var(--color-focus); }',
    '.focus-parent:focus-within:has(:focus-visible) :focus-visible { outline: none; }',
    '.inverted { background-color: var(--color-action); color: var(--color-text); }',
    '.exempt { /* token-exempt: third-party reset */ outline: 0; }',
  ].join('\n');
  const cssRules = inspectCssGuardrails(css).map(item => [item.line, item.rule]);
  assert.deepEqual(cssRules, [
    [1, 'double-dimming'],
    [3, 'unguarded-outline-none'],
    [7, 'polarity-mismatch'],
  ]);
});

test('global.css degrades translucent glass surfaces under reduced-transparency, prefers-contrast and forced-colors', () => {
  const globalCss = fs.readFileSync(new URL('../src/styles/global.css', import.meta.url), 'utf8').replace(/\s+/g, ' ');
  assert.match(globalCss, /@media \(prefers-reduced-transparency: reduce\), \(prefers-contrast: more\) \{[^}]*\.surface-glass,\s*:where\(\[data-sticky-header\]\[data-scrolled\]\)[^}]*backdrop-filter:\s*none/);
  assert.match(globalCss, /@media \(forced-colors: active\) \{[\s\S]*?\.surface-glass,\s*:where\(\[data-sticky-header\]\[data-scrolled\]\)[^}]*background:\s*Canvas !important/);
});

test('advisory CSS AST guardrails report scale(0), starting-style without allow-discrete, missing transform-origin, height transitions, cursors and backdrop-filter hazards', async () => {
  const { inspectCssGuardrails } = await import('../scripts/css-contracts.mjs');
  const rulesOf = css => inspectCssGuardrails(css).map(item => [item.line, item.rule]);

  assert.deepEqual(rulesOf([
    '@keyframes pop-in { from { transform: scale(0); opacity: 0; } to { transform: scale(1); opacity: 1; } }',
    '@keyframes bar-grow { from { transform: scaleX(0); } to { transform: scaleX(1); } }',
    '@keyframes modal-close { from { transform: scale(1); } to { transform: scale(0); } }',
    '[popover] { @starting-style { scale: 0; } }',
  ].join('\n')), [
    [1, 'scale-zero-entrance'],
    [4, 'scale-zero-entrance'],
  ]);

  assert.deepEqual(rulesOf([
    'dialog { transition: opacity var(--duration-base), display var(--duration-base); @starting-style { opacity: 0; } }',
    'dialog.ok[open] { transition: opacity var(--duration-base), display var(--duration-base) allow-discrete; @starting-style { opacity: 0; } }',
    '.panel { transition: opacity var(--duration-base); @starting-style { opacity: 0; } }',
  ].join('\n')), [
    [1, 'starting-style-discrete'],
  ]);

  assert.deepEqual(rulesOf([
    '.dropdown { transform: scale(0.96); }',
    '.tooltip { transform-origin: bottom center; transform: scale(0.96); }',
    '.card { transform: scale(0.98); }',
    '.popover { /* token-exempt: centered modal */ scale: 0.95; }',
  ].join('\n')), [
    [1, 'missing-transform-origin'],
  ]);

  assert.deepEqual(rulesOf([
    '.accordion { transition: max-height var(--duration-base); }',
    '.drawer { transition: height var(--duration-base); }',
    '.text-row { transition: line-height var(--duration-fast); }',
    '.grid-fold { transition: grid-template-rows var(--duration-base); }',
  ].join('\n')), [
    [1, 'height-transition'],
    [2, 'height-transition'],
  ]);

  assert.deepEqual(rulesOf([
    ':root { interpolate-size: allow-keywords; }',
    '.drawer { transition: height var(--duration-base); }',
    '.accordion { transition: max-height var(--duration-base); }',
  ].join('\n')), [
    [3, 'height-transition'],
  ]);

  assert.deepEqual(rulesOf([
    '.canvas { cursor: none; }',
    '@media (hover: hover) and (pointer: fine) { .custom { cursor: none; } }',
    '.bad-url { cursor: url("/pointer.png"); }',
    '.good-url { cursor: url("/pointer.png") 4 4, pointer; }',
    '.handle { cursor: grab; }',
  ].join('\n')), [
    [1, 'cursor-none-ungated'],
    [3, 'cursor-url-no-fallback'],
    [5, 'cursor-grab-no-grabbing'],
  ]);

  assert.deepEqual(rulesOf([
    '.handle { cursor: grab; }',
    '.handle:active { cursor: grabbing; }',
  ].join('\n')), []);

  assert.deepEqual(rulesOf([
    '.glass { backdrop-filter: blur(8px); }',
    '.glass .chip { backdrop-filter: blur(4px); }',
    '.panel { transition: backdrop-filter var(--duration-fast); }',
    '@keyframes shimmer { from { backdrop-filter: blur(0px); } to { backdrop-filter: blur(8px); } }',
  ].join('\n')), [
    [4, 'animated-backdrop-filter'],
    [4, 'animated-backdrop-filter'],
    [2, 'glass-on-glass'],
    [3, 'animated-backdrop-filter'],
  ]);

  assert.deepEqual(rulesOf([
    '.nav-link:hover { font-weight: 700; }',
    '.tabs__tab[aria-selected="true"] { font-weight: 600; }',
    '.filter-btn[aria-pressed="true"] { font-weight: 700; }',
    '.nav-link[aria-current="page"] { font-weight: 600; }',
    '.nav-link[aria-current="false"] { font-weight: 400; }',
    '.tabs__tab::after { content: attr(data-label); font-weight: 700; }',
    '.nav-link { font-weight: 500; }',
    '.nav-link:hover { /* token-exempt: fixed-width column */ font-weight: 700; }',
  ].join('\n')), [
    [1, 'font-weight-state-shift'],
    [2, 'font-weight-state-shift'],
    [3, 'font-weight-state-shift'],
    [4, 'font-weight-state-shift'],
  ]);
});

test('.text-subtle is never flagged as double-dimming and --z-layer-* tokens pass z-index guardrails', async () => {
  const { inspectMarkupGuardrails, inspectCssGuardrails, inspectTokenReferences, definedCustomProperties } = await import('../scripts/css-contracts.mjs');
  const globalCss = fs.readFileSync(new URL('../src/styles/global.css', import.meta.url), 'utf8');

  assert.deepEqual(
    inspectMarkupGuardrails('<span class="text-subtle">01 / 12</span>', 'src/pages/sample.astro'),
    [],
  );
  const subtleCss = '@layer components { .index-tick { color: var(--color-subtle); } }';
  assert.deepEqual(inspectCssGuardrails(subtleCss), []);

  const layeredCss = [
    '@layer components {',
    '  .plane-a { z-index: var(--z-layer-1); }',
    '  .plane-b { z-index: var(--z-layer-2); }',
    '  .plane-c { z-index: var(--z-layer-3); }',
    '  .plane-top { z-index: var(--z-layer-10); }',
    '}',
  ].join('\n');
  assert.deepEqual(inspectCssGuardrails(layeredCss), []);
  const defined = definedCustomProperties([globalCss]);
  assert.deepEqual(inspectTokenReferences(layeredCss, defined), []);
});

test('global.css gates smooth scroll off for Lenis/GSAP and excludes pinned/sticky stages from data-pause top padding', () => {
  const globalCss = fs.readFileSync(new URL('../src/styles/global.css', import.meta.url), 'utf8').replace(/\s+/g, ' ');
  assert.match(
    globalCss,
    /@media \(prefers-reduced-motion: no-preference\) \{ html:not\(\.lenis\):not\(\[data-motion-ready="true"\]\) \{ scroll-behavior: smooth; \} \}/,
  );
  assert.doesNotMatch(globalCss, /html \{ scroll-behavior: smooth;/);
  assert.match(
    globalCss,
    /:where\(main > section, \.section\):where\(\[data-pause\]:not\(\[data-pinned\]\):not\(:has\(\[data-sticky-stage\]\)\)\) \{ padding-block-start: calc\(var\(--section-padding, var\(--spacing-section\)\) \* 1\.25\); \}/,
  );
  assert.match(globalCss, /\.text-subtle \{ color: var\(--color-subtle\); \}/);
});
