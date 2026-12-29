import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {
  DEFAULT_BLANK_STDEV_THRESHOLD,
  analyzeScreenshotVariance,
} from '../scripts/lib/blank-screen.mjs';

async function solidPng(width, height, { r, g, b }) {
  return sharp({
    create: { width, height, channels: 4, background: { r, g, b, alpha: 1 } },
  }).png().toBuffer();
}

test('solid single-color PNG buffers flag blank: true with maxStdev < threshold', async () => {
  const white = await solidPng(200, 120, { r: 255, g: 255, b: 255 });
  const dark = await solidPng(200, 120, { r: 18, g: 20, b: 24 });

  const whiteRes = await analyzeScreenshotVariance(white);
  assert.equal(whiteRes.blank, true);
  assert.ok(whiteRes.maxStdev < DEFAULT_BLANK_STDEV_THRESHOLD);
  assert.ok(whiteRes.meanLuma > 250);

  const darkRes = await analyzeScreenshotVariance(dark);
  assert.equal(darkRes.blank, true);
  assert.ok(darkRes.maxStdev < DEFAULT_BLANK_STDEV_THRESHOLD);
  assert.ok(darkRes.meanLuma < 25);
});

test('sparse minimalist 2-3% text-coverage hero buffer passes with blank: false and maxStdev > 1.5', async () => {
  const width = 400;
  const height = 240;
  // ~2.5% dark ink stripes on a bright ground (simulating sparse editorial typography).
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
    <rect width="100%" height="100%" fill="#faf8f5"/>
    <rect x="40" y="96" width="180" height="8" fill="#181615"/>
    <rect x="40" y="112" width="140" height="5" fill="#181615"/>
    <rect x="40" y="128" width="90" height="4" fill="#55524e"/>
  </svg>`;
  const buf = await sharp(Buffer.from(svg)).png().toBuffer();
  const res = await analyzeScreenshotVariance(buf);
  assert.equal(res.blank, false);
  assert.ok(res.maxStdev > DEFAULT_BLANK_STDEV_THRESHOLD, `expected maxStdev > 1.5, got ${res.maxStdev}`);
});

test('synthetic multi-element textured buffer passes cleanly', async () => {
  const width = 320;
  const height = 200;
  const raw = Buffer.alloc(width * height * 3);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 3;
      raw[idx] = (x * 3 + y) % 256;
      raw[idx + 1] = (y * 5 + x) % 256;
      raw[idx + 2] = ((x ^ y) * 2) % 256;
    }
  }
  const buf = await sharp(raw, { raw: { width, height, channels: 3 } }).png().toBuffer();
  const res = await analyzeScreenshotVariance(buf);
  assert.equal(res.blank, false);
  assert.ok(res.maxStdev > 20);
});

test('threshold: 0 skips cleanly and injected/failing statsFn handles errors gracefully', async () => {
  const solid = await solidPng(40, 40, { r: 240, g: 240, b: 240 });
  const skipped = await analyzeScreenshotVariance(solid, { threshold: 0 });
  assert.equal(skipped.blank, false);
  assert.equal(skipped.skipped, true);

  const mocked = await analyzeScreenshotVariance(Buffer.from('fake-png'), {
    statsFn: async () => ({
      channels: [
        { mean: 200, stdev: 0.4 },
        { mean: 200, stdev: 0.5 },
        { mean: 200, stdev: 0.3 },
      ],
    }),
  });
  assert.equal(mocked.blank, true);
  assert.equal(mocked.maxStdev, 0.5);

  const errored = await analyzeScreenshotVariance(Buffer.from('bad'), {
    statsFn: async () => { throw new Error('corrupt image'); },
  });
  assert.equal(errored.blank, false);
  assert.equal(errored.skipped, true);
  assert.match(errored.reason, /corrupt image/);
});
