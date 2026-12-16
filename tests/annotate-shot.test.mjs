import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { annotateShot, badgePlacement, badgeText, boxesFromJson, buildOverlaySvg, clampBox, escapeXml, normalizeBox, parseArgs, parseBoxArgument } from '../scripts/annotate-shot.mjs';

test('boxes come from corners, bounding rectangles or the CLI form, and inverted or empty boxes are refused', () => {
  assert.deepEqual(normalizeBox({ x1: 10, y1: 20, x2: 110, y2: 60, label: ' Hero ' }), { x1: 10, y1: 20, x2: 110, y2: 60, label: 'Hero' });
  assert.deepEqual(normalizeBox({ x: 10, y: 20, width: 100, height: 40 }), { x1: 10, y1: 20, x2: 110, y2: 60, label: '' });
  assert.deepEqual(parseBoxArgument('1,2,30,40,Price, per month'), { x1: 1, y1: 2, x2: 30, y2: 40, label: 'Price, per month' });
  assert.throws(() => normalizeBox({ x1: 50, y1: 0, x2: 50, y2: 10 }, 3), /Box 3 is inverted or empty/);
  assert.throws(() => normalizeBox({ x1: 0, y1: 40, x2: 10, y2: 20 }), /inverted or empty/);
  assert.throws(() => normalizeBox({ x: 0, y: 0, width: 0, height: 10 }), /inverted or empty/);
  assert.throws(() => normalizeBox({ x1: 'a', y1: 0, x2: 10, y2: 10 }), /x1 must be a number/);
  assert.throws(() => normalizeBox({ left: 0 }), /expected x1,y1,x2,y2 or x,y,width,height/);
  assert.throws(() => parseBoxArgument('1,2,3'), /x1,y1,x2,y2\[,label\]/);
  assert.deepEqual(boxesFromJson({ boxes: [{ x: 0, y: 0, width: 5, height: 5, label: 'a' }] }), [{ x1: 0, y1: 0, x2: 5, y2: 5, label: 'a' }]);
});

test('boxes are clamped to the image, and a box wholly outside it is refused', () => {
  assert.deepEqual(clampBox({ x1: -12.4, y1: -3, x2: 900, y2: 50.6, label: '' }, 800, 600), { x1: 0, y1: 0, x2: 800, y2: 51, label: '' });
  assert.throws(() => clampBox({ x1: 850, y1: 10, x2: 900, y2: 40, label: '' }, 800, 600, 2), /Box 2 .* lies outside the 800x600 image/);
});

test('badges sit above a box, inside its top edge at the image top, and within the right edge', () => {
  const size = { width: 400, badgeWidth: 60, badgeHeight: 20 };
  assert.deepEqual(badgePlacement({ x1: 100, y1: 80, x2: 200, y2: 120 }, size), { x: 100, y: 60, inside: false });
  assert.deepEqual(badgePlacement({ x1: 100, y1: 0, x2: 200, y2: 40 }, size), { x: 100, y: 0, inside: true });
  assert.deepEqual(badgePlacement({ x1: 100, y1: 12, x2: 200, y2: 40 }, size), { x: 100, y: 12, inside: true }, 'less room above than a badge height counts as the top edge');
  assert.deepEqual(badgePlacement({ x1: 370, y1: 80, x2: 400, y2: 120 }, size), { x: 340, y: 60, inside: false });
  assert.equal(badgePlacement({ x1: 10, y1: 80, x2: 30, y2: 90 }, { width: 40, badgeWidth: 90, badgeHeight: 20 }).x, 0, 'a badge wider than the image starts at 0');
});

test('labels are escaped for SVG and numbered in order', () => {
  assert.equal(escapeXml(`<b> & "quotes" 'x'\u0001`), '&lt;b&gt; &amp; &quot;quotes&quot; &apos;x&apos;');
  assert.equal(badgeText(2, '  Too   tight '), '2 Too tight');
  assert.equal(badgeText(1), '1');
  const svg = buildOverlaySvg([{ x1: 0, y1: 0, x2: 50, y2: 30, label: '<script>alert(1)</script>' }, { x1: 60, y1: 40, x2: 90, y2: 70, label: '' }], 100, 80);
  assert.ok(!svg.includes('<script>'));
  assert.match(svg, />1 &lt;script&gt;alert\(1\)&lt;\/script&gt;</);
  assert.match(svg, />2</);
  assert.match(svg, /^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" width="100" height="80"/);
  assert.throws(() => buildOverlaySvg([], 10, 10, { color: 'red" onload="x' }), /hex colour/);
});

test('the CLI needs an input, a distinct output and at least one box', () => {
  assert.throws(() => parseArgs(['in.png', '--box', '0,0,10,10']), /--out/);
  assert.throws(() => parseArgs(['in.png', '--out', 'in.png', '--box', '0,0,10,10']), /must differ/);
  assert.throws(() => parseArgs(['in.png', '--out', 'out.png']), /at least one --box/);
  assert.throws(() => parseArgs(['in.png', '--out', 'out.png', '--box', '10,0,5,10']), /inverted/);
  const options = parseArgs(['in.png', '--out', 'out.png', '--box', '0,0,10,10,Nav', '--boxes', 'b.json']);
  assert.deepEqual([options.input, options.out, options.boxes.length, options.boxesFile], ['in.png', 'out.png', 1, 'b.json']);
});

test('a real screenshot keeps its dimensions and gains the marks', async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'annotate-shot-'));
  try {
    const input = path.join(dir, 'in.png'), output = path.join(dir, 'out.png');
    await sharp({ create: { width: 120, height: 80, channels: 3, background: '#ffffff' } }).png().toFile(input);
    const result = await annotateShot({ input, output, boxes: [{ x: 0, y: 0, width: 200, height: 30, label: 'Top & edge' }, { x1: 40, y1: 50, x2: 90, y2: 75 }] });
    assert.deepEqual(result.boxes.map(box => [box.x1, box.y1, box.x2, box.y2]), [[0, 0, 120, 30], [40, 50, 90, 75]]);
    const meta = await sharp(output).metadata();
    assert.deepEqual([meta.width, meta.height, meta.format], [120, 80, 'png']);
    const { data, info } = await sharp(output).raw().toBuffer({ resolveWithObject: true });
    const pixel = (x, y) => [...data.subarray((y * info.width + x) * info.channels, (y * info.width + x) * info.channels + 3)];
    assert.notDeepEqual(pixel(40, 62), [255, 255, 255], 'the second box outline is drawn on its left edge');
    assert.deepEqual(pixel(65, 62), [255, 255, 255], 'the inside of a box stays untouched');
    await assert.rejects(annotateShot({ input, output, boxes: [{ x1: 500, y1: 0, x2: 600, y2: 10 }] }), /lies outside/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
