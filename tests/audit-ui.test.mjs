import test from 'node:test';
import assert from 'node:assert/strict';
import { parseArgs, parseSitemap, sampleRoutes, aggregate, formatReport, coversActionControl, hasWrappedNumberRects, hasMidWordBreakRects, cropJumpDistance, tableProbeIssues } from '../scripts/audit-ui.mjs';

// Portable: argument, sitemap, sampling and reporting logic only; no browser is launched.
test('audit:ui arguments need an origin and a route source, and reject Git Bash path conversion', () => {
  assert.throws(() => parseArgs(['--routes', '/']), /--base/);
  assert.throws(() => parseArgs(['--base', 'http://127.0.0.1:4321']), /--routes, --routes-file or --sitemap/);
  assert.deepEqual(parseArgs(['--base', 'http://127.0.0.1:4321', '--routes', 'C:/Program Files/Git/']).routes, ['/'], 'Git Bash rewrites are undone');
  assert.throws(() => parseArgs(['--base', 'http://127.0.0.1:4321', '--routes', 'D:/sites/page']), /MSYS_NO_PATHCONV=1/);
  assert.throws(() => parseArgs(['--base', 'http://127.0.0.1:4321', '--sitemap', '--widths', '100']), /--widths/);
  const options = parseArgs(['--base', 'http://127.0.0.1:4321', '--sitemap', '--sample', '^/news/.+=2', '--hide', '#dev-panel']);
  assert.deepEqual(options.widths, [390, 768, 1440]);
  assert.equal(options.samples[0].keep, 2);
  assert.ok(options.samples[0].pattern.test('/news/a'));
  assert.deepEqual(options.hide, ['#dev-panel']);
});

test('sitemaps and sitemap indexes become paths on the audited origin', () => {
  const index = parseSitemap('<sitemapindex><sitemap><loc>https://example.org/sitemap-pages.xml</loc></sitemap></sitemapindex>');
  assert.equal(index.isIndex, true);
  assert.deepEqual(index.locs, ['/sitemap-pages.xml']);
  const pages = parseSitemap('<urlset><url><loc>https://example.org/</loc></url><url><loc> https://example.org/about/ </loc></url></urlset>');
  assert.deepEqual(pages.locs, ['/', '/about/']);
});

test('sampling keeps every unmatched route and a few of each template', () => {
  const routes = ['/', '/about/', '/news/a', '/news/b', '/news/c', '/news/a', '/en/news/x', '/en/news/y'];
  const kept = sampleRoutes(routes, [{ pattern: /^\/news\/.+/, keep: 2 }, { pattern: /^\/en\/news\/.+/, keep: 1 }]);
  assert.deepEqual(kept, ['/', '/about/', '/news/a', '/news/b', '/en/news/x']);
});

test('issues aggregate per problem with every place they occur', () => {
  const entries = aggregate([
    { kind: 'edge-on-hover', sig: 'article.card', route: '/', width: 1440, gap: 0, left: 0, right: 40, top: 12, text: 'Story' },
    { kind: 'edge-on-hover', sig: 'article.card', route: '/news/', width: 1440, gap: 0, left: 0, right: 40, top: 12, text: 'Story' },
    { kind: 'http', sig: '404', route: '/old', width: 390 },
  ]);
  assert.equal(entries.length, 2);
  assert.deepEqual(entries[0].where, ['1440 /', '1440 /news/']);
  const report = formatReport(entries, 9);
  assert.match(report, /9 route\/width combinations, 2 distinct issue/);
  assert.match(report, /== edge-on-hover: 1/);
});

test('enlarged-text cases default on, can be narrowed or switched off, and reject nonsense', async () => {
  const { parseTextScale, DEFAULT_TEXT_SCALE } = await import('../scripts/audit-ui.mjs');
  const base = ['--base', 'http://127.0.0.1:4321', '--sitemap'];
  assert.deepEqual(parseArgs(base).textScale, parseTextScale(DEFAULT_TEXT_SCALE));
  assert.deepEqual(parseArgs(base).textScale.map(s => `${s.kind}:${s.factor}`), ['root:1.6', 'root:2', 'text:1.5', 'text:2']);
  assert.deepEqual(parseArgs([...base, '--text-scale', 'off']).textScale, []);
  assert.deepEqual(parseArgs([...base, '--text-scale', 'text:2']).textScale, [{ kind: 'text', factor: 2 }]);
  assert.throws(() => parseArgs([...base, '--text-scale', 'zoom:2']), /--text-scale/);
  assert.throws(() => parseArgs([...base, '--text-scale', 'root:1']), /--text-scale/);
  assert.equal(parseArgs(base).contrast, false);
  assert.equal(parseArgs([...base, '--contrast']).contrast, true);
});

test('measurements are reported without splitting one problem into many entries', () => {
  // The pixel note varies per route and width; it must not be part of the aggregation key.
  const entries = aggregate([
    { kind: 'large-text-offscreen', sig: 'h1', detail: 'at text ×2', note: 'spans 34..511 of 390px', route: '/', width: 390 },
    { kind: 'large-text-offscreen', sig: 'h1', detail: 'at text ×2', note: 'spans 32..453 of 320px', route: '/', width: 320 },
  ]);
  assert.equal(entries.length, 1);
  assert.match(formatReport(entries, 2), /h1 at text ×2 \[spans 34\.\.511 of 390px\] — 2×/);
});

test('hover targets survive commas inside :is() and incomplete prefixes', async () => {
  const { splitSelectors, hoverBases } = await import('../scripts/audit-ui.mjs');
  assert.deepEqual(splitSelectors('.a:hover, main :is(.link, p a):hover, [data-x="a,b"] b:hover'), ['.a:hover', 'main :is(.link, p a):hover', '[data-x="a,b"] b:hover']);
  // The part before :hover when it is a whole selector; otherwise the selector without :hover.
  assert.deepEqual(hoverBases(['.card:hover .title', 'main :is(.link, p a):hover', ':is(.a:hover, .b) span', '.x > a:hover']), ['.card', 'main :is(.link, p a)', ':is(.a, .b) span', '.x > a']);
  // A selector that only negates hover has nothing to hover; plain rules are ignored.
  assert.deepEqual(hoverBases(['.menu:not(:hover) a', '.plain']), []);
  assert.deepEqual(hoverBases([':not(:hover)']), []);
});

test('progress lines name the step, width, route and finding count', async () => {
  const { progressLine } = await import('../scripts/audit-ui.mjs');
  assert.equal(progressLine(3, 42, 390, '/contact/', 1), '[3/42] 390 /contact/: 1 finding');
  assert.equal(progressLine(42, 42, 1440, '/', 0), '[42/42] 1440 /: 0 findings');
});

test('hover contrast and clipped images report with their measurements', () => {
  const entries = aggregate([
    { kind: 'hover-low-contrast', sig: 'a.text-link', text: 'All dates', detail: 'needs 4.5:1', note: '1.30:1', route: '/', width: 1440 },
    { kind: 'image-clipped', sig: 'img in div.portrait', text: 'Coach', note: 'image 104x160 in a 104x104 frame', route: '/team/', width: 390 },
    { kind: 'image-clipped', sig: 'img in div.portrait', text: 'Coach', note: 'image 104x160 in a 104x104 frame', route: '/team/', width: 1440 },
  ]);
  assert.equal(entries.length, 2);
  const report = formatReport(entries, 3);
  assert.match(report, /== hover-low-contrast: 1\n {2}a\.text-link "All dates" needs 4\.5:1 \[1\.30:1\]/);
  assert.match(report, /img in div\.portrait "Coach" \[image 104x160 in a 104x104 frame\] — 2×/);
});

test('header controls count as one row until a control starts below the others', async () => {
  const { countRows } = await import('../scripts/audit-ui.mjs');
  // A tall brand link, a button and a language switch, vertically centred on one line.
  assert.equal(countRows([{ top: 10, bottom: 70 }, { top: 18, bottom: 62 }, { top: 18, bottom: 62 }]), 1);
  // The language switch has wrapped under the brand.
  assert.equal(countRows([{ top: 18, bottom: 62 }, { top: 10, bottom: 70 }, { top: 78, bottom: 122 }]), 2);
  assert.equal(countRows([]), 0);
  const entries = aggregate([{ kind: 'large-text-header-wrapped', sig: 'header.site-header', detail: 'at text ×1.5', note: 'controls on 2 rows, 1 at the normal size', route: '/', width: 360 }]);
  assert.match(formatReport(entries, 1), /header\.site-header at text ×1\.5 \[controls on 2 rows, 1 at the normal size\]/);
});

test('--widths auto keeps the given or default widths as the base, and --crop/--band are validated', () => {
  const base = ['--base', 'http://127.0.0.1:4321', '--sitemap'];
  assert.equal(parseArgs(base).autoWidths, false);
  assert.deepEqual(parseArgs([...base, '--widths', 'auto']), { ...parseArgs(base), autoWidths: true });
  const mixed = parseArgs([...base, '--widths', 'auto,320,1440']);
  assert.equal(mixed.autoWidths, true);
  assert.deepEqual(mixed.widths, [320, 1440]);
  assert.throws(() => parseArgs([...base, '--widths', 'auto,100']), /--widths/);
  assert.deepEqual([parseArgs(base).crop, parseArgs(base).band], [15, null]);
  assert.equal(parseArgs([...base, '--band', '200']).band, 200);
  assert.throws(() => parseArgs([...base, '--crop', '0']), /--crop/);
  assert.throws(() => parseArgs([...base, '--band', '-1']), /--band/);
});

test('tableProbeIssues flags sticky collapse/transparency, grid without keyboard, unaligned numerics and hover-only actions', () => {
  const issues = tableProbeIssues([
    {
      sig: 'table.prices',
      role: 'table',
      borderCollapse: 'collapse',
      stickyParts: [{ sig: 'thead', tag: 'thead', bgAlpha: 0, zIndex: 'auto' }],
      grid: null,
      numericCols: [
        { colIndex: 1, header: 'Price', count: 3, alignedCount: 1, tabularCount: 0 },
        { colIndex: 2, header: 'Qty', count: 3, alignedCount: 3, tabularCount: 3 },
      ],
      hiddenActions: [{ sig: 'button.row-edit', hasFocusWithinRule: false, visibleOnCoarse: false }],
    },
    {
      sig: 'div.grid',
      role: 'grid',
      borderCollapse: 'separate',
      stickyParts: [],
      grid: { hasTabindex: false, hasActiveDescendant: false, hasRovingCell: false },
      numericCols: [],
      hiddenActions: [],
    },
    {
      sig: 'table.clean',
      role: 'table',
      borderCollapse: 'separate',
      stickyParts: [{ sig: 'thead', tag: 'thead', bgAlpha: 1, zIndex: '10' }],
      grid: null,
      numericCols: [{ colIndex: 1, header: 'Amount', count: 4, alignedCount: 4, tabularCount: 4 }],
      hiddenActions: [{ sig: 'button.edit', hasFocusWithinRule: true, visibleOnCoarse: true }],
    },
  ]);
  assert.deepEqual(issues.map(i => i.kind), [
    'table-sticky-collapse',
    'table-sticky-transparent',
    'table-numeric-unaligned',
    'table-hover-only-action',
    'table-grid-no-keyboard',
  ]);
  assert.match(issues[1].detail, /background alpha 0\.00/);
  assert.match(issues[1].detail, /z-index: auto/);
  assert.match(issues[2].sig, /col 2 "Price"/);
});

test('breakpoints are read from min/max and range media queries as the first width of the wider layout', async () => {
  const { parseBreakpoints } = await import('../scripts/audit-ui.mjs');
  assert.deepEqual(parseBreakpoints([
    '(min-width: 768px)', '(max-width: 767px)', 'screen and (max-width: 767.98px)',
    '(width >= 48rem)', '(600px <= width < 990px)', '(width > 1200px)', '(width <= 30em)',
    'print and (max-width: 500px)', '(min-height: 700px)', '(min-device-width: 900px)', '(prefers-color-scheme: dark)',
  ]), [{ edge: 481, count: 1 }, { edge: 600, count: 1 }, { edge: 768, count: 4 }, { edge: 990, count: 1 }, { edge: 1201, count: 1 }]);
  // A media query list counts each query.
  assert.deepEqual(parseBreakpoints(['(max-width: 599px), (min-width: 1000px) and (max-width: 1099px)']).map(b => b.edge), [600, 1000, 1100]);
});

test('auto widths add one width on each side of the most used breakpoints, merged and capped', async () => {
  const { autoWidths } = await import('../scripts/audit-ui.mjs');
  const edges = [{ edge: 600, count: 2 }, { edge: 610, count: 1 }, { edge: 768, count: 9 }, { edge: 990, count: 3 }, { edge: 1201, count: 1 }];
  assert.deepEqual(autoWidths([390, 768, 1440], edges), { widths: [390, 599, 600, 767, 768, 989, 990, 1200, 1201, 1440], edges: [600, 768, 990, 1201] });
  assert.deepEqual(autoWidths([390], edges, { max: 2 }), { widths: [390, 767, 768, 989, 990], edges: [768, 990] });
  assert.deepEqual(autoWidths([390, 1440], []), { widths: [390, 1440], edges: [] });
});

test('object-position resolves keywords, percentages, lengths and edge offsets', async () => {
  const { objectPosition } = await import('../scripts/audit-ui.mjs');
  assert.deepEqual(objectPosition('50% 50%', -100, -40), [-50, -20]);
  assert.deepEqual(objectPosition('0% 0%', -100, -40), [0, 0]);
  assert.deepEqual(objectPosition('top', -100, -40), [-50, 0]);
  assert.deepEqual(objectPosition('bottom left', -100, -40), [0, -40]);
  assert.deepEqual(objectPosition('10px 25%', -100, -40), [10, -10]);
  assert.deepEqual(objectPosition('right 10px bottom 20%', -100, -40), [-110, -32]);
  assert.deepEqual(objectPosition('calc(50% + 4px) 50%', -100, -40), [-50, -20]);
});

test('cover cropping is measured per side from the natural size, the frame and object-position', async () => {
  const { coverCrop } = await import('../scripts/audit-ui.mjs');
  const round = shares => Object.fromEntries(Object.entries(shares).map(([k, v]) => [k, Math.round(v * 100)]));
  // A 3:2 group photo in a 1000x400 band: the image is 1000x667, 267px of its height hidden.
  assert.deepEqual(round(coverCrop({ naturalWidth: 1500, naturalHeight: 1000, width: 1000, height: 400 })), { top: 20, right: 0, bottom: 20, left: 0 });
  assert.deepEqual(round(coverCrop({ naturalWidth: 1500, naturalHeight: 1000, width: 1000, height: 400, position: '50% 0%' })), { top: 0, right: 0, bottom: 40, left: 0 });
  // A frame with the photo's own shape hides nothing.
  assert.deepEqual(round(coverCrop({ naturalWidth: 1500, naturalHeight: 1000, width: 600, height: 400 })), { top: 0, right: 0, bottom: 0, left: 0 });
  assert.deepEqual(round(coverCrop({ naturalWidth: 1000, naturalHeight: 1000, width: 300, height: 150, position: 'left' })), { top: 25, right: 0, bottom: 25, left: 0 });
});

test('decorations report the content outside their host they touch, not the content inside a drawn ring', async () => {
  const { decorationHits } = await import('../scripts/audit-ui.mjs');
  const host = { left: 100, right: 500, top: 200, bottom: 500 };
  const ring = { rect: { left: 70, right: 530, top: 170, bottom: 530 }, inner: { left: 72, right: 528, top: 172, bottom: 528 }, host };
  const button = { sig: 'a.button', text: 'Contact', rect: { left: 120, right: 220, top: 130, bottom: 168 } };
  const far = { sig: 'p', text: 'Far', rect: { left: 120, right: 400, top: 40, bottom: 60 } };
  const caption = { sig: 'p.caption', text: 'Inside', rect: { left: 120, right: 400, top: 505, bottom: 520 } };
  assert.deepEqual(decorationHits(ring, [button, far, caption]), { outside: 30, hits: [button] });
  // A text glyph has no inner area: anything it touches counts.
  assert.deepEqual(decorationHits({ ...ring, inner: null }, [caption]).hits, [caption]);
  // Within 2px of the host is not "outside".
  assert.deepEqual(decorationHits({ rect: { left: 98, right: 502, top: 198, bottom: 502 }, inner: null, host }, [button]), { outside: 2, hits: [] });
});

test('a decoration clipped by its host or an ancestor only touches what can be drawn', async () => {
  const { decorationHits } = await import('../scripts/audit-ui.mjs');
  // A footer with overflow: clip and a ring reaching 150px above it: the page text above is never painted over.
  const host = { left: 0, right: 800, top: 1000, bottom: 1400 };
  const ring = { rect: { left: 500, right: 900, top: 850, bottom: 1250 }, inner: null, host };
  const above = { sig: 'p', text: 'Last line of the page', rect: { left: 520, right: 780, top: 900, bottom: 920 } };
  const inside = { sig: 'a.button', text: 'Get in touch', rect: { left: 560, right: 700, top: 1040, bottom: 1080 } };
  assert.deepEqual(decorationHits(ring, [above]).hits, [above], 'unclipped, the overlap is reported as before');
  assert.deepEqual(decorationHits({ ...ring, clip: { left: 0, right: 800, top: 1000, bottom: 1400 } }, [above, inside]), { outside: 0, hits: [] });
  // Clipping only one axis still reports what the other axis lets through.
  const sideways = { rect: { left: 700, right: 900, top: 1100, bottom: 1200 }, inner: null, host };
  const right = { sig: 'aside', text: 'Beside', rect: { left: 810, right: 880, top: 1120, bottom: 1140 } };
  assert.deepEqual(decorationHits({ ...sideways, clip: { left: -Infinity, right: Infinity, top: 1000, bottom: 1400 } }, [right]).hits, [right]);
  assert.deepEqual(decorationHits({ ...sideways, clip: { left: 0, right: 800, top: -Infinity, bottom: Infinity } }, [right]).hits, []);
});

test('empty bands are gaps between content on one ground with no rule, measured across empty blocks', async () => {
  const { emptyBands } = await import('../scripts/audit-ui.mjs');
  const block = (sig, top, bottom, extra = {}) => ({ sig, top, bottom, ground: 'white', edgeTop: false, edgeBottom: false, ignored: false, ...extra });
  assert.deepEqual(emptyBands([block('header.page', 0, 300), block('section.groups', 490, 900), block('section.cta', 1000, 1200)], 160), [{ sig: 'header.page → section.groups', gap: 190 }]);
  // A background change or a rule separates the blocks.
  assert.deepEqual(emptyBands([block('a', 0, 300), block('b', 490, 900, { ground: 'beige' })], 160), []);
  assert.deepEqual(emptyBands([block('a', 0, 300, { edgeBottom: true }), block('b', 490, 900)], 160), []);
  // An empty block on the same ground does not hide the gap; one on another ground ends it.
  assert.deepEqual(emptyBands([block('a', 0, 300), block('spacer', null, null), block('b', 500, 900)], 160), [{ sig: 'a → b', gap: 200 }]);
  assert.deepEqual(emptyBands([block('a', 0, 300), block('band', null, null, { ground: 'navy' }), block('b', 500, 900)], 160), []);
  assert.deepEqual(emptyBands([block('a', 0, 300), block('b', 500, 900, { ignored: true }), block('c', 1100, 1200)], 160), []);
});

test('the empty-band limit follows the page section step unless --band fixes it', async () => {
  const { bandThreshold, emptyBands } = await import('../scripts/audit-ui.mjs');
  // A 144px step (9rem at 1440px): a same-ground join of one step passes, two stacked steps do not.
  assert.deepEqual(bandThreshold({ sectionStep: 144 }), { limit: 216, basis: 'section-step', step: 144 });
  const block = (sig, top, bottom) => ({ sig, top, bottom, ground: 'white', edgeTop: false, edgeBottom: false, ignored: false });
  const limit = bandThreshold({ sectionStep: 144 }).limit;
  assert.deepEqual(emptyBands([block('a', 0, 300), block('b', 300 + 144 + 20, 900)], limit), []);
  assert.deepEqual(emptyBands([block('a', 0, 300), block('b', 300 + 288 + 20, 900)], limit), [{ sig: 'a → b', gap: 308 }]);
  // An intentional same-ground [data-pause] join (1.75 steps = 252px + leading) passes up to 1.5x threshold (324px), while a runaway 380px void still fails.
  assert.deepEqual(emptyBands([block('a', 0, 300), { ...block('b', 300 + 252 + 12, 900), pause: true }], limit), []);
  assert.deepEqual(emptyBands([block('a', 0, 300), { ...block('b', 300 + 380, 900), pause: true }], limit), [{ sig: 'a → b', gap: 380 }]);
  // --band is an explicit override; a page without the token keeps the earlier 160px limit.
  assert.deepEqual(bandThreshold({ band: 400, sectionStep: 144 }), { limit: 400, basis: 'fixed' });
  assert.deepEqual(bandThreshold({ band: null, sectionStep: 0 }), { limit: 160, basis: 'fallback' });
});

test('sticky bar control occlusion detects tall bars covering an interactive center point', () => {
  const tallBar = { left: 0, right: 320, top: 380, bottom: 640, viewportWidth: 320, viewportHeight: 640 };
  const covered = { left: 24, right: 200, top: 440, bottom: 488 };
  const clear = { left: 24, right: 200, top: 100, bottom: 148 };
  const thinBar = { left: 0, right: 320, top: 580, bottom: 640, viewportWidth: 320, viewportHeight: 640 };
  assert.equal(coversActionControl(tallBar, covered), true);
  assert.equal(coversActionControl(tallBar, clear), false);
  assert.equal(coversActionControl(thinBar, covered), false);
});

test('reflow rect helpers detect wrapped numbers, mid-word heading breaks, and cover crop jumps', () => {
  assert.equal(hasWrappedNumberRects([{ width: 20, height: 18, top: 10 }, { width: 14, height: 18, top: 30 }]), true);
  assert.equal(hasWrappedNumberRects([{ width: 20, height: 18, top: 10 }, { width: 14, height: 18, top: 11 }]), false);
  assert.equal(hasMidWordBreakRects([{ width: 40, height: 24, top: 10 }, { width: 32, height: 24, top: 38 }]), true);
  assert.equal(hasMidWordBreakRects([{ width: 40, height: 24, top: 10 }, { width: 32, height: 24, top: 10 }]), false);
  assert.equal(cropJumpDistance({ w: 300, h: 200, x: -20, y: 0 }, { w: 300, h: 200, x: -35, y: 0 }), 15);
  assert.equal(cropJumpDistance({ w: 300, h: 200, x: -20, y: 0 }, { w: 300, h: 200, x: -22, y: 0 }), 0);
  assert.equal(cropJumpDistance({ w: 300, h: 200, x: -20, y: 0 }, { w: 280, h: 200, x: -60, y: 0 }), 0);
});

// Opt-in browser run against a fixture page with one example of each defect class found by eye
// on a real site. Run locally with BASELINE_UI_BROWSER_TESTS=1 (needs npx playwright install chromium).
if (process.env.BASELINE_UI_BROWSER_TESTS === '1') {
  test('a real browser run finds breakpoint-only decorations, cover crops and stacked bands', { timeout: 300000 }, async () => {
    const { createServer } = await import('node:http');
    const { audit } = await import('../scripts/audit-ui.mjs');
    const photo = '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200"><rect width="300" height="200" fill="#888"/></svg>';
    const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Fixture</title><style>
      body { margin: 0; font: 16px/1.5 sans-serif; background: #fff; color: #111 }
      section { padding: 100px 24px }
      .actions a { display: inline-block; padding: 8px 16px; background: #eee; color: #111 }
      figure { position: relative; margin: 0 }
      .photo, .texture { display: block; width: 100%; height: 150px; object-fit: cover }
      .portrait { display: block; width: 150px; height: 100px; object-fit: cover }
      .calm { position: relative; margin-top: 200px }
      .calm::after { content: ""; position: absolute; inset: -6px; border: 1px solid #c00 }
      @media (min-width: 700px) and (max-width: 989px) {
        figure { margin-top: 8px }
        figure::before { content: ""; position: absolute; inset: -30px; border: 2px dashed #333 }
      }
    </style></head><body><main>
      <section class="intro"><h1>Fixture</h1><div class="actions"><a href="/contact">Contact</a></div>
        <figure><img class="photo" src="/photo.svg" alt="Group photo"></figure></section>
      <section class="next"><h2>Next</h2><img class="texture" data-audit-crop-ok src="/photo.svg" alt="">
        <img class="portrait" src="/photo.svg" alt="Fitting photo"><p class="calm">A framed note with room around it.</p>
        <p class="nowrap" style="white-space: nowrap">A line that never wraps and runs past a phone screen edge</p></section>
    </main></body></html>`;
    const server = createServer((req, res) => {
      if (req.url === '/photo.svg') { res.writeHead(200, { 'content-type': 'image/svg+xml' }); res.end(photo); return; }
      res.writeHead(req.url === '/' ? 200 : 404, { 'content-type': 'text/html' }); res.end(html);
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    try {
      const base = `http://127.0.0.1:${server.address().port}`;
      const options = parseArgs(['--base', base, '--routes', '/', '--widths', 'auto', '--text-scale', 'off', '--tabs', '0', '--max-hover', '0']);
      const { widths, breakpoints, entries } = await audit(options);
      assert.deepEqual(breakpoints, [700, 990]);
      assert.deepEqual(widths, [390, 699, 700, 768, 989, 990, 1440]);
      const of = kind => entries.filter(e => e.kind === kind);
      const [crop, ...otherCrops] = of('image-cover-cropped');
      assert.equal(crop.sig, 'img in figure');
      assert.equal(crop.detail, 'top+bottom');
      assert.equal(crop.where.length, widths.length);
      assert.deepEqual(otherCrops, [], 'the texture is opted out and the portrait has the shape of the photo');
      const overlaps = of('decoration-overlap');
      assert.deepEqual(overlaps.map(e => [e.sig, e.detail]), [['figure::before', 'touches a']]);
      assert.deepEqual(overlaps[0].where.sort(), ['700 /', '768 /', '989 /']);
      // Text that overflows its own box (the box stays on screen) is measured by its text.
      assert.deepEqual(of('text-offscreen').map(e => [e.sig, e.where]), [['p.nowrap', ['390 /']]]);
      const bands = of('empty-band');
      assert.deepEqual(bands.map(e => [e.sig, e.where]), [['section.intro "Fixture" → section.next "Next"', ['1440 /']]]);
    } finally { server.close(); }
  });
}

test('--open-details is opt-in and opens folds outside the header and navigation', async () => {
  assert.equal(parseArgs(['--base', 'http://127.0.0.1:4321', '--routes', '/']).openDetails, undefined);
  assert.equal(parseArgs(['--base', 'http://127.0.0.1:4321', '--routes', '/', '--open-details']).openDetails, true);
  const { openFolds } = await import('../scripts/audit-ui.mjs');
  const make = (inside) => ({ open: false, closest: selector => (inside && selector.includes(inside) ? {} : null) });
  const folds = [make(null), make('header'), make('nav'), make(null)];
  const previous = globalThis.document;
  globalThis.document = { querySelectorAll: () => folds };
  try { assert.equal(openFolds(), 2); } finally { globalThis.document = previous; }
  assert.deepEqual(folds.map(f => f.open), [true, false, false, true]);
});

test('dead arbitrary classes, nav weight mismatches, control alignment and collapsed focus leaks are detected cleanly', async () => {
  const {
    findDeadArbitraryClasses, escapeCssIdent,
    navWeightMismatch, controlMisalignment, collapsedFocusLeaks,
  } = await import('../scripts/audit-ui.mjs');

  // 1. Dead arbitrary class detector
  assert.deepEqual(
    findDeadArbitraryClasses(
      [
        { sig: 'div.box', classes: ['bg-[#123456]', 'w-[calc(100%-2rem)]', 'p-[13px]'] },
        { sig: 'span.dup', classes: ['p-[13px]', 'unbalanced-[foo'] },
      ],
      [`.${escapeCssIdent('bg-[#123456]')}`, `.${escapeCssIdent('w-[calc(100%-2rem)]')}`],
    ),
    [{ sig: 'div.box', detail: 'p-[13px]', note: 'class uses arbitrary [...] syntax with no matching compiled CSS rule' }],
  );
  // Empty selectors list (e.g., cross-origin stylesheets) never produces false positives.
  assert.deepEqual(findDeadArbitraryClasses([{ sig: 'div', classes: ['p-[13px]'] }], []), []);

  // 2. Nav weight mismatch detector
  assert.deepEqual(
    navWeightMismatch([
      {
        sig: 'ul.nav-list',
        links: [
          { text: 'Home', weight: '600', top: 10, bottom: 30, isButton: false },
          { text: 'About', weight: '400', top: 10, bottom: 30, isButton: false },
          { text: 'Join', weight: '700', top: 8, bottom: 34, isButton: true },
        ],
      },
      {
        sig: 'ul.uniform',
        links: [
          { text: 'Site Brand', weight: '700', top: 10, bottom: 30, isButton: false, isBrand: true },
          { text: 'Work', weight: 'normal', top: 10, bottom: 30, isButton: false },
          { text: 'Notes', weight: '400', top: 10, bottom: 30, isButton: false },
          { text: 'CTA', weight: 'bold', top: 8, bottom: 34, isButton: true },
        ],
      },
    ]),
    [{ sig: 'ul.nav-list', detail: '400 vs 600', note: 'mixed font-weight across sibling header nav links causes horizontal layout shift on active state' }],
  );

  // 3. Single-line control vertical misalignment detector
  assert.deepEqual(
    controlMisalignment([
      {
        sig: 'div.switch-row',
        role: 'switch',
        text: 'Dark mode',
        children: [
          { left: 10, right: 30, top: 10, bottom: 30 }, // cy = 20
          { left: 40, right: 110, top: 15, bottom: 35 }, // cy = 25 (spread 5px > 2.2px)
        ],
      },
      {
        sig: 'div.aligned',
        role: 'status',
        text: 'Saved',
        children: [
          { left: 10, right: 26, top: 12, bottom: 28 }, // cy = 20
          { left: 32, right: 90, top: 11, bottom: 30 }, // cy = 20.5 (spread 0.5px)
        ],
      },
      {
        sig: 'div.stacked-alert',
        role: 'alert',
        text: 'Line 1 Line 2',
        children: [
          { left: 10, right: 120, top: 10, bottom: 28 },
          { left: 10, right: 120, top: 32, bottom: 50 },
        ],
      },
    ]),
    [{ sig: 'div.switch-row', text: 'Dark mode', detail: 'switch', note: 'vertical center spread 5.0px (limit 2.2px)' }],
  );

  // 4. Collapsed panel focus leak detector
  assert.deepEqual(
    collapsedFocusLeaks([
      { sig: 'div.drawer', reason: 'data-open="false"', leaked: [{ sig: 'a.link', text: 'Menu' }] },
      { sig: 'div.inert-panel', reason: 'aria-hidden="true"', leaked: [] },
    ]),
    [{ sig: 'div.drawer', detail: 'data-open="false"', note: '1 tabbable descendant(s) reachable while collapsed (a.link)' }],
  );
});

if (process.env.BASELINE_UI_BROWSER_TESTS === '1') {
  test('a real browser run catches dead arbitrary classes, nav weight mismatch, control misalignment and collapsed focus leaks', { timeout: 120000 }, async () => {
    const { createServer } = await import('node:http');
    const { audit } = await import('../scripts/audit-ui.mjs');
    const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Physical checks</title><style>
      body { margin: 0; font: 16px/1.5 sans-serif; background: #fff; color: #111; }
      header nav ul { display: flex; gap: 16px; list-style: none; margin: 0; padding: 12px; }
      header nav a { font-weight: 400; text-decoration: none; }
      header nav a[aria-current="page"] { font-weight: 700; }
      header nav a.btn { font-weight: 600; background: #111; color: #fff; padding: 8px 16px; }
      .p-\\[8px\\] { padding: 8px; }
      [role="switch"] { display: inline-flex; align-items: flex-start; gap: 8px; padding: 8px; }
      .knob { width: 16px; height: 16px; margin-top: 8px; background: #333; }
      .lbl { line-height: 16px; }
    </style></head><body>
      <header>
        <nav>
          <ul class="nav-links">
            <li><a href="/" aria-current="page">Home</a></li>
            <li><a href="/about">About</a></li>
            <li><a href="/join" class="btn">Join</a></li>
          </ul>
        </nav>
      </header>
      <main>
        <div class="p-[8px] bg-[#123456]">Arbitrary classes</div>
        <div class="toggle" role="switch" aria-checked="false"><span class="knob"></span><span class="lbl">Toggle</span></div>
        <div class="drawer" data-open="false"><a href="/hidden">Still tabbable</a></div>
        <div class="inert-drawer" aria-hidden="true" inert><a href="/safe">Not tabbable</a></div>
      </main>
    </body></html>`;
    const server = createServer((_req, res) => { res.writeHead(200, { 'content-type': 'text/html' }); res.end(html); });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    try {
      const base = `http://127.0.0.1:${server.address().port}`;
      const options = parseArgs(['--base', base, '--routes', '/', '--widths', '1440', '--text-scale', 'off', '--tabs', '0', '--max-hover', '0']);
      const { entries } = await audit(options);
      const of = kind => entries.filter(e => e.kind === kind);
      assert.deepEqual(of('load-failed'), []);
      assert.deepEqual(of('dead-arbitrary-class').map(e => e.detail), ['bg-[#123456]']);
      assert.deepEqual(of('nav-weight-mismatch').map(e => e.detail), ['400 vs 700']);
      assert.equal(of('control-misaligned').length, 1);
      assert.deepEqual(of('collapsed-focus-leak').map(e => e.sig), ['div.drawer']);
    } finally { server.close(); }
  });

  test('contrast skips over gradient, background-image and video are reported in notChecked', async () => {
    const { createServer } = await import('node:http');
    const { audit } = await import('../scripts/audit-ui.mjs');
    const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>NotChecked</title><style>
      body { margin: 0; font: 16px/1.5 sans-serif; background: #fff; color: #111; }
      .grad { background: linear-gradient(#111, #333); color: #fff; padding: 16px; }
      .bgimg { background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg'/%3E"); color: #fff; padding: 16px; }
      .vid-wrap { position: relative; width: 320px; height: 120px; }
      .vid-wrap video { width: 320px; height: 120px; display: block; }
      .vid-wrap .vid-text { position: absolute; inset: 12px; color: #fff; }
      .plain { background: #fff; color: #ddd; padding: 16px; }
    </style></head><body><main>
      <div class="grad"><p class="over-grad">On gradient</p></div>
      <div class="bgimg"><p class="over-img">On background image</p></div>
      <div class="vid-wrap"><video></video><p class="vid-text">On video</p></div>
      <p class="plain">Low solid contrast</p>
      <details><summary>Fold</summary><p>Hidden</p></details>
    </main></body></html>`;
    const server = createServer((_req, res) => { res.writeHead(200, { 'content-type': 'text/html' }); res.end(html); });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    try {
      const base = `http://127.0.0.1:${server.address().port}`;
      const options = parseArgs(['--base', base, '--routes', '/', '--widths', '1440', '--text-scale', 'off', '--tabs', '0', '--max-hover', '0', '--contrast']);
      const { entries, notChecked } = await audit(options);
      assert.deepEqual(entries.filter(e => e.kind === 'low-contrast').map(e => e.sig), ['p.plain']);
      assert.ok(notChecked.some(n => n.check === 'low-contrast' && n.reason === 'text sits over a gradient' && n.count >= 1 && n.selectors.includes('p.over-grad')));
      assert.ok(notChecked.some(n => n.check === 'low-contrast' && n.reason === 'text sits over a background image' && n.count >= 1 && n.selectors.includes('p.over-img')));
      assert.ok(notChecked.some(n => n.check === 'low-contrast' && n.reason === 'text sits over a video' && n.count >= 1 && n.selectors.includes('p.vid-text')));
      assert.ok(notChecked.some(n => n.check === 'closed-details' && n.count === 1));
    } finally { server.close(); }
  });

  test('blank-screen detection flags opaque blank viewports in Chromium unless --no-blank-check is set', { timeout: 60000 }, async () => {
    const { createServer } = await import('node:http');
    const { audit } = await import('../scripts/audit-ui.mjs');
    const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Blank</title><style>
      body { margin: 0; background: #faf8f5; }
      main { opacity: 0; }
    </style></head><body><main><h1>Unrevealed hero</h1></main></body></html>`;
    const server = createServer((_req, res) => { res.writeHead(200, { 'content-type': 'text/html' }); res.end(html); });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    try {
      const base = `http://127.0.0.1:${server.address().port}`;
      const flagged = await audit(parseArgs(['--base', base, '--routes', '/', '--widths', '1440', '--text-scale', 'off', '--tabs', '0', '--max-hover', '0']));
      assert.ok(flagged.entries.some(e => e.kind === 'blank-screen' && e.where.includes('1440 /')));

      const skipped = await audit(parseArgs(['--base', base, '--routes', '/', '--widths', '1440', '--text-scale', 'off', '--tabs', '0', '--max-hover', '0', '--no-blank-check']));
      assert.equal(skipped.entries.some(e => e.kind === 'blank-screen'), false);
      assert.ok(skipped.notChecked.some(n => n.check === 'blank-screen' && n.reason === '--no-blank-check'));
    } finally { server.close(); }
  });
}

test('notChecked summarizes skipped contrast, widths, routes, hover and folds in JSON and console report', async () => {
  const { buildNotChecked } = await import('../scripts/audit-ui.mjs');

  // Negative case: complete run with no skips produces an empty list and no Not checked section.
  assert.deepEqual(buildNotChecked({
    contrast: true, maxHover: 80, tabs: 45, openDetails: true, textScaleCount: 4,
    widest: 1440, hasLargeWidth: true, hasPhoneWidth: true, nonWidestWidths: [],
  }), []);
  assert.doesNotMatch(formatReport([], 3, []), /Not checked/);

  // Positive cases: skipped contrast grounds, disabled options, widths, and sampled routes.
  const skipped = buildNotChecked({
    contrast: true, maxHover: 20, tabs: 0, openDetails: false, textScaleCount: 0,
    widest: 1440, hasLargeWidth: false, hasPhoneWidth: false, nonWidestWidths: [768],
    sampledOutRoutes: ['/news/3', '/news/4'],
    failedLoads: ['768 /broken'],
    redirectedDupes: ['1440 /old -> /new'],
    contrastSkipped: {
      gradient: { count: 2, selectors: ['div.hero', 'h1.title'] },
      backgroundImage: { count: 1, selectors: ['section.banner'] },
      video: { count: 1, selectors: ['p.caption'] },
    },
    hoverContrastSkipped: { gradient: { count: 1, selectors: ['a.cta'] } },
    hoverTruncated: 5,
    closedDetails: { count: 3, selectors: ['details.faq'] },
  });
  assert.ok(skipped.some(item => item.check === 'routes-sampled-out' && item.count === 2));
  assert.ok(skipped.some(item => item.check === 'empty-band' && /1024px/.test(item.reason)));
  assert.ok(skipped.some(item => item.check === 'large-text' && item.reason === '--text-scale off'));
  assert.ok(skipped.some(item => item.check === 'hover-focus-contrast-widths' && item.count === 1));
  assert.ok(skipped.some(item => item.check === 'low-contrast' && item.reason === 'text sits over a gradient' && item.count === 2 && item.selectors.includes('h1.title')));
  assert.ok(skipped.some(item => item.check === 'low-contrast' && item.reason === 'text sits over a background image' && item.count === 1));
  assert.ok(skipped.some(item => item.check === 'low-contrast' && item.reason === 'text sits over a video' && item.count === 1));
  assert.ok(skipped.some(item => item.check === 'hover-low-contrast' && item.reason === 'hovered text sits over a gradient'));
  assert.ok(skipped.some(item => item.check === 'edge-on-hover' && item.count === 5));
  assert.ok(skipped.some(item => item.check === 'focus-invisible' && item.reason === '--tabs 0'));
  assert.ok(skipped.some(item => item.check === 'closed-details' && item.count === 3));

  const disabledContrast = buildNotChecked({ contrast: false, maxHover: 0, tabs: 45, openDetails: true, textScaleCount: 4, widest: 1440, hasLargeWidth: true, hasPhoneWidth: true });
  assert.deepEqual(disabledContrast.map(i => [i.check, i.reason]), [
    ['low-contrast', '--contrast not enabled'],
    ['hover-low-contrast', '--contrast not enabled'],
    ['edge-on-hover', '--max-hover 0'],
  ]);

  const text = formatReport([], 2, skipped);
  assert.match(text, /== Not checked: \d+/);
  assert.match(text, /low-contrast: text sits over a gradient \(2\) \[div\.hero, h1\.title\]/);
  assert.match(text, /low-contrast: text sits over a video \(1\) \[p\.caption\]/);
});

test('edgeCheck and decorationObstacles skip visually clipped .sr-only text inside boxed elements', async () => {
  const { readFileSync } = await import('node:fs');
  const source = readFileSync(new URL('../scripts/audit-ui.mjs', import.meta.url), 'utf8');
  assert.match(source, /const srClipped = node => \{[\s\S]*?\.sr-only[\s\S]*?clipPath === 'inset\(50%\)'[\s\S]*?overflow === 'hidden'/);
  assert.match(source, /if \(srClipped\(n\)\) continue;/);
  assert.match(source, /\[data-audit-ignore\], \[aria-hidden="true"\], \.sr-only/);
});

test('parseSweep validates min-max:step bounds and parseArgs handles --sweep, --reduced-motion and --noscript', async () => {
  const { parseSweep, DEFAULT_SWEEP } = await import('../scripts/audit-ui.mjs');
  assert.equal(DEFAULT_SWEEP, '320-1440:16');
  assert.deepEqual(parseSweep('320-1440:16'), { min: 320, max: 1440, step: 16 });
  assert.deepEqual(parseSweep('280-3840:4'), { min: 280, max: 3840, step: 4 });
  assert.deepEqual(parseSweep(' 360-900:200 '), { min: 360, max: 900, step: 200 });

  for (const bad of ['279-1440:16', '500-500:16', '900-500:16', '320-3841:16', '320-1440:3', '320-1440:201', '320-1440', '320-1440:16.5', 'nope', '']) {
    assert.throws(() => parseSweep(bad), /--sweep/, `expected error for "${bad}"`);
  }

  const base = ['--base', 'http://127.0.0.1:4321', '--routes', '/'];
  const defaults = parseArgs(base);
  assert.equal(defaults.sweep, null);
  assert.equal(defaults.reducedMotion, false);
  assert.equal(defaults.noscript, false);

  assert.deepEqual(parseArgs([...base, '--sweep']).sweep, { min: 320, max: 1440, step: 16 });
  const bareBeforeFlag = parseArgs([...base, '--sweep', '--contrast']);
  assert.deepEqual(bareBeforeFlag.sweep, { min: 320, max: 1440, step: 16 });
  assert.equal(bareBeforeFlag.contrast, true);

  const explicit = parseArgs([...base, '--sweep', '360-900:60', '--reduced-motion', '--noscript']);
  assert.deepEqual(explicit.sweep, { min: 360, max: 900, step: 60 });
  assert.equal(explicit.reducedMotion, true);
  assert.equal(explicit.noscript, true);

  assert.throws(() => parseArgs([...base, '--sweep', 'bad']), /--sweep/);
});

test('mergeWidthRanges collapses contiguous step multiples into compact range labels', async () => {
  const { mergeWidthRanges } = await import('../scripts/audit-ui.mjs');
  assert.deepEqual(mergeWidthRanges([], 16), []);
  assert.deepEqual(mergeWidthRanges([912], 16), ['912px']);
  assert.deepEqual(mergeWidthRanges([624, 640, 656, 912], 16), ['624-656px', '912px']);
  assert.deepEqual(mergeWidthRanges([320, 336, 512, 528, 544, 912], 16), ['320-336px', '512-544px', '912px']);
  assert.deepEqual(mergeWidthRanges([656, 624, 640, 640], 16), ['624-656px']);
});

test('findRunningReducedMotion keeps only running animations that are infinite or exceed 100ms', async () => {
  const { findRunningReducedMotion, shouldFlushBeforeReducedMotion } = await import('../scripts/audit-ui.mjs');
  assert.equal(shouldFlushBeforeReducedMotion(Infinity), false);
  assert.equal(shouldFlushBeforeReducedMotion('Infinity'), false);
  assert.equal(shouldFlushBeforeReducedMotion(1), true);
  assert.equal(shouldFlushBeforeReducedMotion(undefined), true);
  const anims = [
    { name: 'spin', playState: 'running', iterations: Infinity, duration: 1000 },
    { name: 'pulse', playState: 'running', iterations: 'Infinity', duration: 0 },
    { name: 'slide-in', playState: 'running', iterations: 1, duration: 250 },
    { name: 'micro-fade', playState: 'running', iterations: 1, duration: 100 },
    { name: 'paused-spin', playState: 'paused', iterations: Infinity, duration: 1000 },
    { name: 'done-slide', playState: 'finished', iterations: 1, duration: 400 },
  ];
  assert.deepEqual(
    findRunningReducedMotion(anims).map(a => a.name),
    ['spin', 'pulse', 'slide-in'],
  );
  assert.deepEqual(findRunningReducedMotion(null), []);
});

test('isClippedByScrollAncestor ignores children inside intentional horizontal scroll or clip wrappers', async () => {
  const { isClippedByScrollAncestor } = await import('../scripts/audit-ui.mjs');
  assert.equal(isClippedByScrollAncestor([{ overflowX: 'auto', scrollWidth: 800, clientWidth: 360 }]), true);
  assert.equal(isClippedByScrollAncestor([{ overflowX: 'scroll', scrollWidth: 800, clientWidth: 360 }]), true);
  assert.equal(isClippedByScrollAncestor([{ overflowX: 'clip', scrollWidth: 360, clientWidth: 360 }]), true);
  assert.equal(isClippedByScrollAncestor([{ overflowX: 'hidden', scrollWidth: 360, clientWidth: 360 }]), true);
  assert.equal(isClippedByScrollAncestor([{ overflowX: 'auto', scrollWidth: 360, clientWidth: 360 }]), false);
  assert.equal(isClippedByScrollAncestor([{ overflowX: 'visible', scrollWidth: 800, clientWidth: 360 }]), false);
  assert.equal(isClippedByScrollAncestor([{ overflowX: 'hidden', scrollWidth: 800, clientWidth: 360, isRoot: true }]), false);
  assert.equal(isClippedByScrollAncestor([
    { overflowX: 'visible', scrollWidth: 800, clientWidth: 360 },
    { overflowX: 'auto', scrollWidth: 800, clientWidth: 360 },
  ]), true);
});

test('buildNotChecked and formatReport include sweep, reduced-motion and noscript entries cleanly', async () => {
  const { buildNotChecked } = await import('../scripts/audit-ui.mjs');
  const flagsOff = buildNotChecked({
    contrast: true, maxHover: 80, tabs: 45, openDetails: true, textScaleCount: 4,
    widest: 1440, hasLargeWidth: true, hasPhoneWidth: true, nonWidestWidths: [],
    sweep: false, reducedMotion: false, noscript: false,
  });
  assert.deepEqual(flagsOff.map(i => i.check), ['sweep-overflow', 'reduced-motion-running', 'noscript']);

  const entries = aggregate([
    { kind: 'sweep-overflow', sig: 'div.wide-band', detail: '540-600px', note: '2 width(s) overflowed in 360-900:60px sweep', route: '/broken', width: '540-600px' },
    { kind: 'reduced-motion-running', sig: 'div.spinner', detail: 'spin', note: 'still running under prefers-reduced-motion: reduce (infinite)', route: '/broken', width: 1440 },
    { kind: 'noscript-blank', sig: 'main', detail: 'opacity: 0', note: 'main at opacity: 0 with JavaScript disabled', route: '/broken', width: 1440 },
  ]);
  const text = formatReport(entries, 1);
  assert.match(text, /== sweep-overflow: 1/);
  assert.match(text, /== reduced-motion-running: 1/);
  assert.match(text, /== noscript-blank: 1/);
});

test('headerNavGroups ignores site-brand and rel="home" anchors when collecting nav links for weight comparison', async () => {
  const { headerNavGroups, navWeightMismatch } = await import('../scripts/audit-ui.mjs');
  const prevDoc = globalThis.document;
  const prevStyle = globalThis.getComputedStyle;
  const mkLink = (text, classes, attrs, weight) => ({
    tagName: 'A',
    textContent: text,
    classList: { contains: c => classes.includes(c), [Symbol.iterator]: () => classes.values() },
    getAttribute: k => attrs[k] ?? null,
    closest: sel => (sel === 'ul, ol, nav' ? nav : null),
    getBoundingClientRect: () => ({ width: 80, height: 24, top: 10, bottom: 34 }),
    __weight: weight,
  });
  const links = [
    mkLink('Atelier', ['site-brand'], {}, '700'),
    mkLink('HomeIcon', ['brand'], {}, '700'),
    mkLink('Wordmark', [], { rel: 'home' }, '700'),
    mkLink('Schedule', [], {}, '400'),
    mkLink('Workshops', [], {}, '400'),
  ];
  const nav = {
    tagName: 'NAV',
    classList: { contains: () => false, [Symbol.iterator]: () => ['site-nav'].values() },
    closest: sel => (sel === 'header, [role="banner"]' ? header : null),
    querySelectorAll: () => links,
  };
  const header = { __bg: 'rgb(255, 255, 255)' };
  globalThis.document = { querySelectorAll: () => [nav] };
  globalThis.getComputedStyle = el => (el === header
    ? { backgroundColor: header.__bg }
    : { display: 'inline-block', visibility: 'visible', backgroundColor: 'rgba(0, 0, 0, 0)', paddingInlineStart: '0px', fontWeight: el.__weight });
  try {
    const groups = headerNavGroups();
    assert.equal(groups.length, 1);
    assert.deepEqual(groups[0].links.map(l => l.text), ['Schedule', 'Workshops']);
    assert.deepEqual(navWeightMismatch(groups), []);
  } finally {
    globalThis.document = prevDoc;
    globalThis.getComputedStyle = prevStyle;
  }
});

test('isHorizontalStripBox skips overflow-clipped horizontal scrub tracks (>1.5x width) while catching ordinary narrow clips', async () => {
  const { isHorizontalStripBox } = await import('../scripts/audit-ui.mjs');
  assert.equal(isHorizontalStripBox({ overflowX: 'auto', scrollWidth: 800, clientWidth: 800 }), true);
  assert.equal(isHorizontalStripBox({ overflowX: 'scroll', scrollWidth: 800, clientWidth: 800 }), true);
  // Intentional multi-panel horizontal scrub stage (overflow: clip, track 3.2x viewport width).
  assert.equal(isHorizontalStripBox({ overflowX: 'clip', scrollWidth: 3840, clientWidth: 1200 }), true);
  assert.equal(isHorizontalStripBox({ overflowX: 'hidden', scrollWidth: 2600, clientWidth: 1200 }), true);
  // Accidental 5-20% overflow inside an overflow: clip hero/column is NOT a horizontal strip and still gets audited.
  assert.equal(isHorizontalStripBox({ overflowX: 'clip', scrollWidth: 440, clientWidth: 380 }), false);
  assert.equal(isHorizontalStripBox({ overflowX: 'visible', scrollWidth: 3840, clientWidth: 1200 }), false);
});

test('isContainerFittedDisplay exempts >= 48px container-fitted display wordmarks from text:1.5/text:2 inline pixel scaling', async () => {
  const { isContainerFittedDisplay } = await import('../scripts/audit-ui.mjs');
  const { readFileSync } = await import('node:fs');
  // >= 48px inside .display-fit or container-type: inline-size is exempted.
  assert.equal(isContainerFittedDisplay({ fontSizePx: 72, inDisplayFit: true, inInlineSizeContainer: false }), true);
  assert.equal(isContainerFittedDisplay({ fontSizePx: 48, inDisplayFit: false, inInlineSizeContainer: true }), true);
  // Small body/caption text inside a container-query card (< 48px) is NOT exempted.
  assert.equal(isContainerFittedDisplay({ fontSizePx: 20, inDisplayFit: true, inInlineSizeContainer: true }), false);
  assert.equal(isContainerFittedDisplay({ fontSizePx: 47.5, inDisplayFit: true, inInlineSizeContainer: false }), false);
  // >= 48px heading outside any container-fitted box still scales under text-only zoom.
  assert.equal(isContainerFittedDisplay({ fontSizePx: 64, inDisplayFit: false, inInlineSizeContainer: false }), false);

  const source = readFileSync(new URL('../scripts/audit-ui.mjs', import.meta.url), 'utf8');
  assert.match(source, /size >= 48 && \(Boolean\(el\.closest\('\.display-fit, \[data-display-fit\]'\)\) \|\| hasInlineContainer\(el\)\)/);
});

test('--no-blank-check defaults on and blank-screen findings aggregate cleanly per viewport and route', () => {
  const base = ['--base', 'http://127.0.0.1:4321', '--routes', '/'];
  assert.equal(parseArgs(base).blankCheck, true);
  assert.equal(parseArgs([...base, '--no-blank-check']).blankCheck, false);

  const entries = aggregate([
    { kind: 'blank-screen', sig: 'viewport', detail: '1440px', note: 'channel max stdev 0.00 (< 1.5) · mean luma 255.0', route: '/', width: 1440 },
    { kind: 'blank-screen', sig: 'viewport', detail: '1440px', note: 'channel max stdev 0.00 (< 1.5) · mean luma 255.0', route: '/about', width: 1440 },
  ]);
  assert.equal(entries.length, 1);
  assert.deepEqual(entries[0].where, ['1440 /', '1440 /about']);
  const report = formatReport(entries, 2);
  assert.match(report, /== blank-screen: 1/);
  assert.match(report, /viewport 1440px \[channel max stdev 0\.00/);
});

test('buildNotChecked reports canvas/media underlay skips separately from video and gradients', async () => {
  const { buildNotChecked } = await import('../scripts/audit-ui.mjs');
  const list = buildNotChecked({
    contrast: true,
    maxHover: 40,
    tabs: 20,
    openDetails: true,
    textScaleCount: 4,
    widest: 1440,
    hasLargeWidth: true,
    hasPhoneWidth: true,
    nonWidestWidths: [],
    sweep: true,
    reducedMotion: true,
    noscript: true,
    contrastSkipped: { media: { count: 2, selectors: ['h2.stage-title'] } },
    hoverContrastSkipped: { media: { count: 1, selectors: ['a.stage-cta'] } },
  });
  assert.ok(list.some((i) => i.check === 'low-contrast' && i.reason === 'text sits over a canvas or media underlay' && i.count === 2));
  assert.ok(list.some((i) => i.check === 'hover-low-contrast' && i.reason === 'hovered text sits over a canvas or media underlay' && i.count === 1));
});

if (process.env.BASELINE_UI_BROWSER_TESTS === '1') {
  test('browser: audit catches self-clipped non-ellipsis buttons and opacity:0 focus leaks while skipping un-scrimmed canvas text underlays', { timeout: 60000 }, async () => {
    const { createServer } = await import('node:http');
    const { audit, parseArgs } = await import('../scripts/audit-ui.mjs');
    const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Audit UI Recall Fixture</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; font-family: system-ui, sans-serif; background: #f7f4ec; color: #18181b; overflow-x: clip; }
    main { padding: 32px; display: grid; gap: 24px; }
    .clipped-btn { display: inline-block; max-width: 110px; white-space: nowrap; overflow-x: clip; padding: 10px 14px; border: 1px solid #3f3f46; background: #fff; color: #18181b; }
    .ellipsis-btn { display: inline-block; max-width: 140px; white-space: nowrap; overflow-x: clip; text-overflow: ellipsis; padding: 10px 14px; border: 1px solid #3f3f46; background: #fff; color: #18181b; }
    .stack { display: grid; }
    .stack > [role="tabpanel"] { grid-area: 1 / 1; padding: 16px; }
    .leaked-panel { opacity: 0; pointer-events: none; }
    .safe-panel { opacity: 0; pointer-events: none; visibility: hidden; }
    .canvas-stage { position: relative; min-height: 180px; padding: 24px; display: grid; align-items: end; }
    .canvas-stage canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; background: #090d16; }
    .direct-overlay { position: relative; z-index: 1; color: #f8fafc; }
    .bad-scrim { position: relative; z-index: 1; background: #f8fafc; color: #cbd5e1; padding: 12px; }
    .sticky-track { position: relative; min-height: 180vh; background: #f7f4ec; }
    .sticky-stage { position: sticky; top: 0; min-height: 90vh; display: grid; align-items: end; padding: 32px; }
    .after-sticky { padding: 32px; background: #f7f4ec; }
  </style>
</head>
<body>
  <main>
    <div>
      <button type="button" class="clipped-btn">Download Full Interferometric Calibration Certificate PDF</button>
      <button type="button" class="ellipsis-btn">Intentional Ellipsis Truncation Button Label</button>
    </div>
    <div class="stack">
      <div role="tabpanel"><p>Active tab panel</p></div>
      <div role="tabpanel" class="leaked-panel"><button type="button" class="leaked-btn">Hidden tabbable</button></div>
      <div role="tabpanel" class="safe-panel"><button type="button">Properly hidden</button></div>
    </div>
    <div class="canvas-stage">
      <canvas width="600" height="180"></canvas>
      <h2 class="direct-overlay">Direct luminous heading over dark WebGL canvas</h2>
    </div>
    <div class="canvas-stage">
      <canvas width="600" height="180"></canvas>
      <p class="bad-scrim">Low-contrast text on an opaque light scrim over canvas</p>
    </div>
    <section class="sticky-track">
      <div class="sticky-stage"><h2>Sticky scroll-runway stage</h2></div>
    </section>
    <section class="after-sticky">
      <h2>Same-ground section after sticky runway</h2>
      <p>Should not trigger empty-band across the sticky stage scroll runway.</p>
    </section>
  </main>
</body>
</html>`;

    const server = createServer((_req, res) => {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end(html);
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    try {
      const base = `http://127.0.0.1:${server.address().port}`;
      const res = await audit(parseArgs(['--base', base, '--routes', '/', '--widths', '1440,390', '--contrast', '--text-scale', 'off', '--tabs', '0', '--max-hover', '0']));
      const clippedHits = res.entries.filter((i) => i.kind === 'text-offscreen');
      assert.ok(clippedHits.some((i) => i.sig.includes('button.clipped-btn')), `Expected text-offscreen on .clipped-btn, got ${JSON.stringify(clippedHits)}`);
      assert.equal(clippedHits.some((i) => i.sig.includes('ellipsis-btn')), false, 'Intentional ellipsis button must not flag text-offscreen');

      const focusLeaks = res.entries.filter((i) => i.kind === 'collapsed-focus-leak');
      assert.ok(focusLeaks.some((i) => i.sig.includes('div.leaked-panel') && i.detail === 'opacity: 0; pointer-events: none'), `Expected collapsed-focus-leak on .leaked-panel, got ${JSON.stringify(focusLeaks)}`);
      assert.equal(focusLeaks.some((i) => i.sig.includes('safe-panel')), false, 'visibility: hidden panel must not flag collapsed-focus-leak');

      const contrastHits = res.entries.filter((i) => i.kind === 'low-contrast');
      assert.equal(contrastHits.some((i) => i.sig.includes('direct-overlay')), false, 'Un-scrimmed text over <canvas> must be skipped as media underlay, not mis-scored against body');
      assert.ok(contrastHits.some((i) => i.sig.includes('p.bad-scrim')), 'Opaque scrim over <canvas> must still be contrast-checked');
      assert.ok(res.notChecked.some((n) => n.check === 'low-contrast' && n.reason === 'text sits over a canvas or media underlay'));
      const emptyBandHits = res.entries.filter((i) => i.kind === 'empty-band');
      assert.equal(emptyBandHits.some((i) => i.sig.includes('sticky-track')), false, 'Sticky scroll-runway stage must not false-positive as empty-band on same-ground handoff');
    } finally {
      server.closeAllConnections?.();
      server.close();
    }
  });
}

test('evaluateCanvasPatchContrast scores rendered canvas patches, partial wipe bands, and semi-transparent scrims accurately', async () => {
  const { evaluateCanvasPatchContrast } = await import('../scripts/audit-ui.mjs');
  assert.equal(typeof evaluateCanvasPatchContrast, 'function');

  // 1. Opaque dark WebGL canvas patches ([18, 22, 30, 1]) ignore unknown underGround (null, e.g. ShaderSurface fallback radial-gradient or poster img).
  const darkPatches = Array.from({ length: 24 }, () => [18, 22, 30, 1]);
  const goodLight = evaluateCanvasPatchContrast({ patches: darkPatches, ink: [248, 250, 252, 1], underGround: null });
  assert.equal(goodLight.skipped, false);
  assert.ok(goodLight.ratio > 15, `expected high contrast over dark shader, got ${goodLight.ratio}`);

  const badDark = evaluateCanvasPatchContrast({ patches: darkPatches, ink: [36, 40, 52, 1], underGround: null });
  assert.equal(badDark.skipped, false);
  assert.ok(badDark.ratio < 1.5, `expected low contrast for dark text over dark shader, got ${badDark.ratio}`);

  // 2. Partial bright wipe band crossing >= 12.5% of text (6 of 24 patches bright cream) fails white text,
  // while a single noisy specular corner patch (1 of 24 patches) does not false-positive.
  const partialWipe = Array.from({ length: 24 }, (_, i) => (i < 6 ? [242, 238, 228, 1] : [18, 22, 30, 1]));
  const partialRes = evaluateCanvasPatchContrast({ patches: partialWipe, ink: [255, 255, 255, 1], underGround: null });
  assert.equal(partialRes.skipped, false);
  assert.ok(partialRes.ratio < 1.3, `expected partial bright wipe band to fail white text, got ${partialRes.ratio}`);

  const singleCornerGlint = Array.from({ length: 24 }, (_, i) => (i === 0 ? [210, 210, 210, 1] : [18, 22, 30, 1]));
  const glintRes = evaluateCanvasPatchContrast({ patches: singleCornerGlint, ink: [255, 255, 255, 1], underGround: null });
  assert.equal(glintRes.skipped, false);
  assert.ok(glintRes.ratio > 14, `expected isolated 1/24 corner glint not to false-positive, got ${glintRes.ratio}`);

  // 3. Semi-transparent CSS scrim (rgba(10, 12, 18, 0.78)) over bright shader patches passes >= 4.5:1; weak scrim (0.15) fails.
  const brightPatches = Array.from({ length: 24 }, () => [244, 241, 234, 1]);
  const strongScrim = evaluateCanvasPatchContrast({
    patches: brightPatches,
    ink: [255, 255, 255, 1],
    fgLayers: [[10, 12, 18, 0.78]],
    underGround: null,
  });
  assert.equal(strongScrim.skipped, false);
  assert.ok(strongScrim.ratio >= 5.5, `expected strong scrim to pass contrast, got ${strongScrim.ratio}`);

  const weakScrim = evaluateCanvasPatchContrast({
    patches: brightPatches,
    ink: [255, 255, 255, 1],
    fgLayers: [[10, 12, 18, 0.15]],
    underGround: null,
  });
  assert.equal(weakScrim.skipped, false);
  assert.ok(weakScrim.ratio < 2.0, `expected weak scrim to fail contrast, got ${weakScrim.ratio}`);

  // 4. Transparent canvas patches (alpha < 1 or canvasOpacity < 1) composite over canvasCssBg / underGround, or skip if underGround is unknown.
  const translucentPatches = Array.from({ length: 12 }, () => [255, 255, 255, 0.25]);
  const skipUnknownUnder = evaluateCanvasPatchContrast({
    patches: translucentPatches,
    ink: [255, 255, 255, 1],
    underGround: null,
  });
  assert.equal(skipUnknownUnder.skipped, true);

  const overDarkUnder = evaluateCanvasPatchContrast({
    patches: translucentPatches,
    ink: [255, 255, 255, 1],
    underGround: [12, 14, 20, 1],
  });
  assert.equal(overDarkUnder.skipped, false);
  assert.ok(overDarkUnder.ratio >= 8.0, `expected 25% white canvas over dark ground to remain readable for white text, got ${overDarkUnder.ratio}`);
});

if (process.env.BASELINE_UI_BROWSER_TESTS === '1') {
  test('browser: audit:ui --contrast samples rendered WebGL ShaderSurface and 2D canvas pixels (slotted, sibling, optical photo, scrim, and hover)', { timeout: 90000 }, async () => {
    const { createServer } = await import('node:http');
    const { readFileSync } = await import('node:fs');
    const ts = (await import('typescript')).default;
    const { audit, parseArgs } = await import('../scripts/audit-ui.mjs');

    const shaderAstro = readFileSync(new URL('../src/components/ShaderSurface.astro', import.meta.url), 'utf8');
    const shaderCss = /<style is:global>([\s\S]*?)<\/style>/.exec(shaderAstro)?.[1] ?? '';
    const transpile = (rel) => ts
      .transpileModule(readFileSync(new URL(rel, import.meta.url), 'utf8'), {
        compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
      })
      .outputText.replace(/export\s*\{[^}]*\};?/g, '').replace(/export\s+/g, '');
    const behavioursJs = transpile('../src/lib/behaviours.ts');
    const shaderJs = transpile('../src/lib/shader-surface.ts');
    const brightPhotoSvg = '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="80"><rect width="120" height="80" fill="#f5f1e8"/></svg>';

    const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>ShaderSurface Canvas Contrast Audit</title>
  <style>
    * { box-sizing: border-box; }
    :root {
      --color-page: oklch(15% 0.02 255);
      --color-surface: oklch(20% 0.03 255);
      --color-action: oklch(30% 0.06 255);
      --z-raised: 1;
      --duration-slower: 400ms;
      --ease-smooth: ease;
    }
    body { margin: 0; font: 16px/1.5 system-ui, sans-serif; background: #faf8f5; color: #18181b; }
    main { display: grid; gap: 24px; padding: 24px; }
    ${shaderCss}
    .stage-pad { padding: 28px; }
    .hero-sibling { position: relative; min-height: 220px; display: grid; align-items: end; }
    .hero-sibling__copy { position: relative; z-index: 2; padding: 28px; }
    .scrim-good { background: rgba(10, 12, 18, 0.78); padding: 16px; border-radius: 8px; }
    a.hover-slip { color: #f8fafc; text-decoration: underline; padding: 8px 12px; display: inline-block; }
    @media (hover: hover) {
      a.hover-slip:hover { color: #1b202c; }
    }
  </style>
</head>
<body>
  <main>
    <!-- 1. Slotted inside <ShaderSurface>: dark atmospheric caustics (with .shader-surface radial-gradient CSS fallback underneath) -->
    <div class="shader-surface" data-shader-surface data-shader-preset="caustics" style="min-height: 220px;">
      <canvas class="shader-surface__canvas" aria-hidden="true"></canvas>
      <div class="shader-surface__content stage-pad">
        <h1 class="good-slotted" style="color: #f8fafc; margin: 0 0 8px;">Legible light heading on dark WebGL shader</h1>
        <p class="bad-slotted-dark" style="color: #202534; margin: 0 0 8px;">Illegible dark text directly on dark WebGL shader</p>
        <a class="hover-slip" href="#work">Readable at rest, dark on hover</a>
      </div>
    </div>

    <!-- 2. Slotted optical <ShaderSurface image=...> with poster <img> + bright photo texture -->
    <div class="shader-surface" data-shader-surface data-shader-preset="refract" data-shader-has-image="true" style="min-height: 220px;">
      <div class="shader-surface__poster"><img src="/bright-photo.svg" alt="" width="120" height="80" data-audit-crop-ok></div>
      <canvas class="shader-surface__canvas" aria-hidden="true"></canvas>
      <div class="shader-surface__content stage-pad">
        <p class="bad-optical-light" style="color: #ffffff; margin: 0 0 12px;">Un-scrimmed white prose over bright refracted photo</p>
        <div class="scrim-good">
          <p class="good-optical-scrimmed" style="color: #ffffff; margin: 0;">Scrimmed white prose over bright refracted photo</p>
        </div>
      </div>
    </div>

    <!-- 3. Sibling overlay layout (<ShaderSurface fill /> + sibling copy container) with wipe preset -->
    <section class="hero-sibling">
      <div class="shader-surface" data-shader-surface data-shader-preset="wipe" data-shader-wipe="0.5"
           data-shader-color-a="#10131c" data-shader-color-b="#f4f1ea" data-shader-color-accent="#e8e4dc" data-fill="">
        <canvas class="shader-surface__canvas" aria-hidden="true"></canvas>
      </div>
      <div class="hero-sibling__copy">
        <p class="bad-sibling-wipe" style="color: #ffffff; margin: 0;">Un-scrimmed white text crossing bright wipe band</p>
      </div>
    </section>

    <!-- 4. Custom third-party WebGL canvas (requested without preserveDrawingBuffer) + 2D canvas -->
    <section class="hero-sibling">
      <canvas id="custom-gl" style="position:absolute;inset:0;width:100%;height:100%;display:block;"></canvas>
      <div class="hero-sibling__copy">
        <p class="bad-custom-gl" style="color: #f8fafc; margin: 0;">White text over bright custom WebGL canvas</p>
      </div>
    </section>
  </main>
  <script type="module">
    ${behavioursJs}
    ${shaderJs}
    registerBehaviours([
      ['[data-shader-surface]', (host, { signal }) => mountShaderSurface(host, {
        preset: host.dataset.shaderPreset || 'caustics',
        colorA: host.dataset.shaderColorA || '--color-page',
        colorB: host.dataset.shaderColorB || '--color-surface',
        colorAccent: host.dataset.shaderColorAccent || '--color-action',
        wipeProgress: host.dataset.shaderWipe !== undefined ? Number(host.dataset.shaderWipe) : undefined,
        hasImage: host.dataset.shaderHasImage === 'true',
        signal,
      })],
    ]);
    const cgl = document.getElementById('custom-gl');
    cgl.width = 640; cgl.height = 220;
    const gl = cgl.getContext('webgl2', { alpha: false, preserveDrawingBuffer: false }) || cgl.getContext('webgl', { alpha: false, preserveDrawingBuffer: false });
    if (gl) {
      gl.clearColor(0.95, 0.94, 0.91, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
  </script>
</body>
</html>`;

    const server = createServer((req, res) => {
      if (req.url === '/bright-photo.svg') {
        res.writeHead(200, { 'content-type': 'image/svg+xml' });
        res.end(brightPhotoSvg);
        return;
      }
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end(html);
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    try {
      const base = `http://127.0.0.1:${server.address().port}`;
      const res = await audit(parseArgs(['--base', base, '--routes', '/', '--widths', '1440', '--contrast', '--text-scale', 'off', '--tabs', '0']));
      const lowSigs = res.entries.filter((i) => i.kind === 'low-contrast').map((i) => i.sig);
      const hoverSigs = res.entries.filter((i) => i.kind === 'hover-low-contrast').map((i) => i.sig);

      assert.ok(lowSigs.includes('p.bad-slotted-dark'), `Expected low-contrast on p.bad-slotted-dark, got ${JSON.stringify(lowSigs)}`);
      assert.ok(lowSigs.includes('p.bad-optical-light'), `Expected low-contrast on p.bad-optical-light, got ${JSON.stringify(lowSigs)}`);
      assert.ok(lowSigs.includes('p.bad-sibling-wipe'), `Expected low-contrast on p.bad-sibling-wipe, got ${JSON.stringify(lowSigs)}`);
      assert.ok(lowSigs.includes('p.bad-custom-gl'), `Expected low-contrast on p.bad-custom-gl, got ${JSON.stringify(lowSigs)}`);

      assert.equal(lowSigs.includes('h1.good-slotted'), false, 'Legible light heading over dark ShaderSurface must pass');
      assert.equal(lowSigs.includes('p.good-optical-scrimmed'), false, 'Scrimmed white prose over bright optical ShaderSurface must pass');
      assert.ok(hoverSigs.includes('a.hover-slip'), `Expected hover-low-contrast on a.hover-slip over ShaderSurface, got ${JSON.stringify(hoverSigs)}`);

      // None of the rendered WebGL ShaderSurface or custom-gl elements should be deferred into notChecked!
      const mediaSkip = res.notChecked.find((n) => n.check === 'low-contrast' && n.reason === 'text sits over a canvas or media underlay');
      assert.equal(mediaSkip, undefined, `Rendered WebGL canvases must be sampled rather than deferred to notChecked.media, got ${JSON.stringify(res.notChecked)}`);
      const gradSkip = res.notChecked.find((n) => n.check === 'low-contrast' && n.reason === 'text sits over a gradient');
      assert.equal(gradSkip, undefined, `Opaque ShaderSurface canvas must occlude fallback radial-gradient, got ${JSON.stringify(res.notChecked)}`);
    } finally {
      server.closeAllConnections?.();
      server.close();
    }
  });

  test('browser: audit:ui --contrast catches multi-phase shader flashes, isolates tainted canvases, handles stacking/filter/blend/scrim/hover, and skips descendant pin-spacer empty-band', { timeout: 90000 }, async () => {
    const { createServer } = await import('node:http');
    const { readFileSync } = await import('node:fs');
    const ts = (await import('typescript')).default;
    const { audit, parseArgs, evaluateCanvasPhaseContrast } = await import('../scripts/audit-ui.mjs');

    // Unit verify evaluateCanvasPhaseContrast
    const phaseRes = evaluateCanvasPhaseContrast({
      patchSets: [
        Array.from({ length: 12 }, () => [16, 20, 28, 1]),
        Array.from({ length: 12 }, () => [244, 240, 234, 1]),
      ],
      ink: [255, 255, 255, 1],
      underGround: null,
    });
    assert.equal(phaseRes.skipped, false);
    assert.equal(phaseRes.worstPhase, 1);
    assert.ok(phaseRes.ratio < 1.2, `expected worst phase ratio < 1.2, got ${phaseRes.ratio}`);

    const shaderAstro = readFileSync(new URL('../src/components/ShaderSurface.astro', import.meta.url), 'utf8');
    const shaderCss = /<style is:global>([\s\S]*?)<\/style>/.exec(shaderAstro)?.[1] ?? '';
    const transpile = (rel) => ts
      .transpileModule(readFileSync(new URL(rel, import.meta.url), 'utf8'), {
        compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
      })
      .outputText.replace(/export\s*\{[^}]*\};?/g, '').replace(/export\s+/g, '');
    const behavioursJs = transpile('../src/lib/behaviours.ts');
    const shaderJs = transpile('../src/lib/shader-surface.ts');
    const crossSvg = '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><rect width="80" height="80" fill="#182030"/></svg>';

    // Second local origin without CORS headers to genuinely taint a 2D canvas.
    const crossServer = createServer((req, res) => {
      res.writeHead(200, { 'content-type': 'image/svg+xml' });
      res.end(crossSvg);
    });
    await new Promise((resolve) => crossServer.listen(0, '127.0.0.1', resolve));
    const crossBase = `http://127.0.0.1:${crossServer.address().port}`;

    const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Adversarial Canvas Contrast Audit</title>
  <style>
    * { box-sizing: border-box; }
    :root { --color-page: #10141e; --color-surface: #181e2c; --color-action: #2b3a55; --spacing-section: 64px; --z-raised: 1; --duration-slower: 400ms; --ease-smooth: ease; }
    body { margin: 0; font: 16px/1.5 system-ui, sans-serif; background: #10141e; color: #f8fafc; }
    main { display: grid; gap: 24px; padding: 24px; }
    ${shaderCss}
    .box { position: relative; min-height: 180px; padding: 24px; }
    .layer-canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
    .fg-copy { position: relative; z-index: 2; }
    .sibling-scrim { position: absolute; inset: 0; z-index: 1; background: rgba(8, 10, 16, 0.85); }
    .weak-opacity-scrim { position: relative; z-index: 2; background: #000000; opacity: 0.12; padding: 12px; }
    .filter-bright { position: absolute; inset: 0; filter: brightness(6); }
    .blend-wrap { position: absolute; inset: 0; mix-blend-mode: screen; }
    .hover-card { position: relative; min-height: 140px; padding: 20px; }
    .hover-card:hover .hover-label { color: #f8fafc; }
    .pin-host { background: #10141e; }
    .pin-spacer { min-height: 1100px; }
    .pin-stage { height: 220px; padding: 24px; background: #10141e; }
    .after-pin { padding: 32px; background: #10141e; }
  </style>
</head>
<body>
  <main>
    <!-- 1. Cross-origin tainted 2D canvas FIRST: must skip cleanly WITHOUT poisoning sampleCanvas for sections below -->
    <section class="box">
      <canvas id="tainted-2d" class="layer-canvas" width="320" height="180"></canvas>
      <div class="fg-copy"><p class="tainted-label" style="color: #f8fafc;">Text over tainted cross-origin canvas</p></div>
    </section>

    <!-- 2. Clean ShaderSurface AFTER tainted canvas + time-varying flash (dark at t=0, bright white at t=1.5) -->
    <section class="box">
      <div class="shader-surface" id="flash-shader" data-shader-surface data-shader-preset="caustics" data-fill="" style="position: absolute; inset: 0;">
        <canvas class="shader-surface__canvas" aria-hidden="true"></canvas>
      </div>
      <div class="fg-copy">
        <p class="bad-phase-flash" style="color: #ffffff; margin: 0;">White text over shader that flashes bright at t=1.5</p>
      </div>
    </section>

    <!-- 3. Ancestor CSS filter: brightness(6) turning a dark 2D canvas bright behind white text -->
    <section class="box">
      <div class="filter-bright"><canvas id="dark-filtered" class="layer-canvas" width="320" height="180"></canvas></div>
      <div class="fg-copy"><p class="bad-filtered" style="color: #ffffff; margin: 0;">White text over brightness-filtered canvas</p></div>
    </section>

    <!-- 4. mix-blend-mode: screen on canvas ancestor: must skip safely into notChecked.media, never crash or false-pass -->
    <section class="box">
      <div class="blend-wrap"><canvas id="blend-canvas" class="layer-canvas" width="320" height="180"></canvas></div>
      <div class="fg-copy"><p class="blend-label" style="color: #ffffff; margin: 0;">Text over mix-blend-mode canvas</p></div>
    </section>

    <!-- 5. Sibling scrim (<canvas /><div class="sibling-scrim" /><p />) over bright canvas -> passes contrast -->
    <section class="box">
      <canvas id="bright-sibling" class="layer-canvas" width="320" height="180"></canvas>
      <div class="sibling-scrim" aria-hidden="true"></div>
      <div class="fg-copy"><p class="good-sibling-scrim" style="color: #ffffff; margin: 0;">White text protected by sibling scrim</p></div>
    </section>

    <!-- 6. Foreground scrim with opaque #000 backgroundColor but opacity: 0.12 -> must NOT be treated as solid black -->
    <section class="box">
      <canvas id="bright-op-scrim" class="layer-canvas" width="320" height="180"></canvas>
      <div class="weak-opacity-scrim"><p class="bad-opacity-scrim" style="color: #ffffff; margin: 0;">White text inside opacity 0.12 black scrim</p></div>
    </section>

    <!-- 7. Hover-time live canvas brightening: dark at rest, bright white when hovered -->
    <section class="hover-card" id="hover-canvas-card">
      <canvas id="hover-canvas" class="layer-canvas" width="320" height="140"></canvas>
      <div class="fg-copy"><a class="hover-label" href="#hover-demo" style="color: #ffffff;">Readable at rest, canvas brightens on hover</a></div>
    </section>

    <!-- 8. Descendant .pin-spacer inside <section> on same ground -> must not false-positive as empty-band -->
    <section class="pin-host">
      <div class="pin-spacer"><div class="pin-stage"><p style="color: #f8fafc;">Pinned scene content</p></div></div>
    </section>
    <section class="after-pin"><p style="color: #f8fafc;">Next section on same ground</p></section>
  </main>
  <script type="module">
    ${behavioursJs}
    ${shaderJs}

    // 1. Draw cross-origin image to taint #tainted-2d
    const tainted = document.getElementById('tainted-2d');
    const tctx = tainted.getContext('2d');
    const ximg = new Image();
    await new Promise((resolve) => {
      ximg.onload = () => { tctx.drawImage(ximg, 0, 0, 320, 180); resolve(); };
      ximg.onerror = resolve;
      ximg.src = ${JSON.stringify(crossBase + '/cross.svg')};
    });

    // 2. Time-varying ShaderSurface: dark (#10141e) at t=0, bright white (#f7f6f2) around t=1.5
    const flashFrag = \`#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;
uniform float u_time;
void main() {
  float flash = smoothstep(0.6, 1.3, u_time);
  vec3 dark = vec3(0.06, 0.08, 0.12);
  vec3 bright = vec3(0.97, 0.96, 0.94);
  outColor = vec4(mix(dark, bright, flash), 1.0);
}\`;
    mountShaderSurface(document.getElementById('flash-shader'), {
      preset: 'caustics',
      fragment: flashFrag,
      reducedMotion: true,
    });

    // 3..6 solid 2D canvases
    const fillSolid = (id, color) => {
      const c = document.getElementById(id);
      const cx = c.getContext('2d');
      cx.fillStyle = color;
      cx.fillRect(0, 0, c.width, c.height);
      return { c, cx };
    };
    fillSolid('dark-filtered', '#323640');
    fillSolid('blend-canvas', '#141820');
    fillSolid('bright-sibling', '#f5f2eb');
    fillSolid('bright-op-scrim', '#f5f2eb');

    // 7. Hover-reactive 2D canvas
    const hoverCanvas = fillSolid('hover-canvas', '#10141e');
    const hoverCard = document.getElementById('hover-canvas-card');
    hoverCard.addEventListener('pointerenter', () => {
      hoverCanvas.cx.fillStyle = '#f8f7f2';
      hoverCanvas.cx.fillRect(0, 0, hoverCanvas.c.width, hoverCanvas.c.height);
    });
    hoverCard.addEventListener('pointerleave', () => {
      hoverCanvas.cx.fillStyle = '#10141e';
      hoverCanvas.cx.fillRect(0, 0, hoverCanvas.c.width, hoverCanvas.c.height);
    });
  </script>
</body>
</html>`;

    const server = createServer((req, res) => {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end(html);
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    try {
      const base = `http://127.0.0.1:${server.address().port}`;
      const res = await audit(parseArgs(['--base', base, '--routes', '/', '--widths', '1440', '--contrast', '--text-scale', 'off', '--tabs', '0']));
      const lowSigs = res.entries.filter((i) => i.kind === 'low-contrast').map((i) => i.sig);
      const hoverSigs = res.entries.filter((i) => i.kind === 'hover-low-contrast').map((i) => i.sig);
      const emptySigs = res.entries.filter((i) => i.kind === 'empty-band').map((i) => i.sig);

      assert.ok(lowSigs.includes('p.bad-phase-flash'), `Expected multi-phase flash to fail contrast even after tainted canvas, got ${JSON.stringify(lowSigs)}`);
      assert.ok(lowSigs.includes('p.bad-filtered'), `Expected brightness-filtered dark canvas to fail white text contrast, got ${JSON.stringify(lowSigs)}`);
      assert.ok(lowSigs.includes('p.bad-opacity-scrim'), `Expected opacity:0.12 black scrim to fail contrast over bright canvas, got ${JSON.stringify(lowSigs)}`);
      assert.equal(lowSigs.includes('p.good-sibling-scrim'), false, 'Sibling scrim over bright canvas must pass contrast');
      assert.ok(hoverSigs.includes('a.hover-label'), `Expected live hover canvas brightening to trigger hover-low-contrast, got ${JSON.stringify(hoverSigs)}`);
      assert.equal(emptySigs.some((s) => s.includes('pin-host')), false, `Descendant .pin-spacer must not false-positive as empty-band, got ${JSON.stringify(emptySigs)}`);

      const mediaSkip = res.notChecked.find((n) => n.check === 'low-contrast' && n.reason === 'text sits over a canvas or media underlay');
      assert.ok(mediaSkip && mediaSkip.count >= 2, `Expected tainted and mix-blend-mode canvases in notChecked.media, got ${JSON.stringify(res.notChecked)}`);
    } finally {
      server.closeAllConnections?.();
      server.close();
      crossServer.closeAllConnections?.();
      crossServer.close();
    }
  });

  test('audit:ui --contrast preserves ShaderSurface contrast snapshots across >8 recycled LRU shader bands', { timeout: 60000 }, async () => {
    const { readFileSync } = await import('node:fs');
    const { createServer } = await import('node:http');
    const { audit } = await import('../scripts/audit-ui.mjs');
    const ts = await import('typescript');
    const shaderJs = ts.default
      .transpileModule(readFileSync(new URL('../src/lib/shader-surface.ts', import.meta.url), 'utf8'), {
        compilerOptions: { module: ts.default.ModuleKind.ESNext, target: ts.default.ScriptTarget.ES2022 },
      })
      .outputText.replace(/export\s*\{[^}]*\};?/g, '').replace(/export\s+/g, '');

    // 10 ShaderSurface bands (> 8 LRU pool): Band 1 & Band 10 use a very bright light ground with white text (must BOTH fail contrast even after Band 1's canvas is recycled into Band 9/10!).
    const bands = Array.from({ length: 10 }, (_, idx) => {
      const bright = idx === 0 || idx === 9;
      return `
        <section id="band-${idx + 1}" class="band" style="position:relative;height:460px;margin:20px 0;${bright ? '--color-page:#fafafa;--color-surface:#f5f5f5;--color-action:#ffffff;' : '--color-page:#0b0d14;--color-surface:#111520;--color-action:#1b2234;'}">
          <div class="shader-surface" data-shader-surface data-shader-preset="wash" data-shader-intensity="0.1" style="position:absolute;inset:0;">
            <canvas class="shader-surface__canvas" style="width:100%;height:100%;display:block;" aria-hidden="true"></canvas>
          </div>
          <p class="band-copy-${idx + 1}" style="position:relative;z-index:2;margin:0;padding:40px;font-size:18px;color:#ffffff;">Band ${idx + 1} readable check</p>
        </section>`;
    }).join('\n');

    const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Recycled Shader Contrast</title>
      <style>body{margin:0;background:#111;font-family:system-ui,sans-serif}</style></head>
      <body><main>${bands}</main>
      <script type="module">
        ${shaderJs}
        for (const host of document.querySelectorAll('[data-shader-surface]')) {
          mountShaderSurface(host, { preset: 'wash', intensity: 0.1 });
        }
      </script></body></html>`;

    const server = createServer((_req, res) => {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end(html);
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const base = `http://127.0.0.1:${server.address().port}`;
    try {
      const res = await audit(parseArgs(['--base', base, '--routes', '/', '--widths', '1440', '--contrast', '--text-scale', 'off', '--tabs', '0']));
      const lowSigs = res.entries.filter((i) => i.kind === 'low-contrast').map((i) => i.sig);
      assert.ok(lowSigs.includes('p.band-copy-1'), `Band 1 (hibernated/recycled after >8 bands) must still fail contrast: ${JSON.stringify(lowSigs)}`);
      assert.ok(lowSigs.includes('p.band-copy-10'), `Band 10 (last band after jump(0)) must still fail contrast: ${JSON.stringify(lowSigs)}`);
      assert.equal(lowSigs.includes('p.band-copy-5'), false, `Dark band 5 with white text must pass contrast: ${JSON.stringify(lowSigs)}`);
      const mediaSkip = res.notChecked.find((n) => n.check === 'low-contrast' && n.reason === 'text sits over a canvas or media underlay');
      assert.equal(mediaSkip, undefined, `No shader band should be skipped after recycling: ${JSON.stringify(res.notChecked)}`);
    } finally {
      server.closeAllConnections?.();
      server.close();
    }
  });
}

test('audit-ui gates shaderHost snapshot lookup on isShaderCanvasEl so nested non-shader canvases read their own pixels', async () => {
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../scripts/audit-ui.mjs', import.meta.url), 'utf8');
  assert.match(src, /const shaderHost = isShaderCanvasEl\(c\.el\) \? c\.el\.closest\?\.\('\[data-shader-surface\]'\) : null;/);
});
