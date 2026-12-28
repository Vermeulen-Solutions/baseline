import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { runSign, runGradient, runIso, runAperture } from '../scripts/design-craft.mjs';
import {
  applyEdgeFade,
  buildCheckStrip,
  buildPairStrip,
  computeCutoutPairDiff,
  computeHaloScore,
  detectRingHoles,
  opticalFit,
  refineCutout,
} from '../scripts/lib/craft/aperture-mask.mjs';
import {
  computeOnnxModuleUrls,
  ensureOnnxCachePackageJson,
  resolveApertureMatting,
  resolveOnnxCacheDir,
  tryGeminiSegmentation,
  tryOnnxMatting,
} from '../scripts/lib/craft/aperture-matting.mjs';
import { expandParts, splitAtTurns } from '../scripts/lib/craft/iso-shapes.mjs';
import { hashIllustrationId, renderIllustration, renderReviewSheet, validateIllustration } from '../scripts/lib/craft/iso-render.mjs';
import { inkSource } from '../scripts/lib/craft/ink-source.mjs';
import { validateLocalPicture, isValidImageSignature } from '../scripts/lib/craft/picture-lab.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const cli = path.join(root, 'scripts', 'design-craft.mjs');

function makeTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test('runSign writes four cuts with layered CSS, proof.html, warnings, and contrast ratio', () => {
  const dir = makeTempDir('baseline-craft-sign-');
  try {
    const result = runSign(['Northbound', '--ink', '162b44', '--paper', 'f4f3ef', '--out', dir]);
    assert.equal(result.tool, 'sign');
    assert.equal(result.choices.length, 4);
    assert.ok(result.warnings.length === 4);
    assert.ok(fs.existsSync(path.join(dir, 'proof.html')));
    const signCss = fs.readFileSync(path.join(dir, 'sign.css'), 'utf8');
    assert.match(signCss, /^@layer components \{/);
    for (const cut of ['stamp', 'block', 'arch', 'loop']) {
      assert.ok(fs.existsSync(path.join(dir, cut, 'wide.svg')), `missing ${cut}/wide.svg`);
      assert.ok(fs.existsSync(path.join(dir, cut, 'sign.html')), `missing ${cut}/sign.html`);
    }
    assert.ok(result.choices.every((c) => c.ratio > 10));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('runGradient writes WebP by default, supports --format png, wraps surface.css in @layer components', async () => {
  const dir = makeTempDir('baseline-craft-grad-');
  const pngDir = makeTempDir('baseline-craft-grad-png-');
  try {
    const result = await runGradient(['121d21,046c74,66d8bf,faf8bf', '--shape', 'fold', '--at', 'low-left', '--seed', '11', '--out', dir]);
    assert.equal(result.tool, 'gradient');
    assert.equal(result.format, 'webp');
    assert.equal(result.views.wide.width, 1440);
    assert.equal(result.views.wide.height, 900);
    assert.equal(result.views.phone.width, 780);
    assert.equal(result.views.phone.height, 1688);
    assert.ok(result.views.wide.safe.contrast >= 4.5);
    const webpBytes = fs.readFileSync(path.join(dir, 'wide.webp'));
    assert.ok(isValidImageSignature(webpBytes, 'webp'));
    const webpCss = fs.readFileSync(path.join(dir, 'surface.css'), 'utf8');
    assert.match(webpCss, /^@layer components \{/);
    assert.match(webpCss, /url\("\.\/wide\.webp"\)/);
    assert.match(webpCss, /url\("\.\/phone\.webp"\)/);
    assert.ok(fs.existsSync(path.join(dir, 'gradient.json')));

    const pngRes = await runGradient(['121d21,046c74,66d8bf,faf8bf', '--shape', 'fold', '--at', 'low-left', '--seed', '11', '--format', 'png', '--out', pngDir]);
    assert.equal(pngRes.format, 'png');
    assert.ok(isValidImageSignature(fs.readFileSync(path.join(pngDir, 'wide.png')), 'png'));
    const pngCss = fs.readFileSync(path.join(pngDir, 'surface.css'), 'utf8');
    assert.match(pngCss, /url\("\.\/wide\.png"\)/);
    assert.match(pngCss, /url\("\.\/phone\.png"\)/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
    fs.rmSync(pngDir, { recursive: true, force: true });
  }
});

test('picture-lab validates magic bytes and rejects remote URLs or mismatched extensions', () => {
  assert.throws(() => validateLocalPicture('https://example.com/photo.png'), /local image/);
  assert.throws(() => validateLocalPicture('\\\\server\\share\\photo.png'), /local image/);

  assert.equal(isValidImageSignature(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), 'png'), true);
  assert.equal(isValidImageSignature(Buffer.from([0xff, 0xd8, 0xff]), 'jpeg'), true);
  assert.equal(isValidImageSignature(Buffer.from('RIFFxxxxWEBP'), 'webp'), true);
  assert.equal(isValidImageSignature(Buffer.from('xxxxftypavif'), 'avif'), true);
  assert.equal(isValidImageSignature(Buffer.from('not a png file'), 'png'), false);

  const dir = makeTempDir('baseline-craft-pic-');
  try {
    const fake = path.join(dir, 'fake.png');
    fs.writeFileSync(fake, 'not actually png');
    assert.ok(validateLocalPicture(fake).mime === 'png');
    const badCli = spawnSync(process.execPath, [cli, 'layout', fake, '--title', 'Test', '--out', path.join(dir, 'out')], { encoding: 'utf8' });
    assert.equal(badCli.status, 1);
    assert.match(badCli.stderr, /signature/i);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('design-craft CLI prints usage and rejects unknown tools', () => {
  const help = spawnSync(process.execPath, [cli, '--help'], { encoding: 'utf8' });
  assert.equal(help.status, 0, help.stderr);
  assert.match(help.stdout, /sign/);
  assert.match(help.stdout, /gradient/);
  assert.match(help.stdout, /ink/);
  assert.match(help.stdout, /layout/);
  assert.match(help.stdout, /aperture/);
  assert.match(help.stdout, /iso/);
  assert.match(help.stdout, /--contact-shadow/);
  assert.match(help.stdout, /--optical-size/);

  const unknown = spawnSync(process.execPath, [cli, 'bogus'], { encoding: 'utf8' });
  assert.equal(unknown.status, 1);
  assert.match(unknown.stderr, /Unknown craft tool/);
});

test('ink CSS keeps focus-visible outside (hover: hover) and uses defined duration tokens', () => {
  const { styles } = inkSource();
  assert.match(styles, /var\(--duration-slower/);
  const hoverMedia = /@media[^{]*hover:\s*hover[^{]*\{([\s\S]*?)\n\}/.exec(styles)?.[1] ?? '';
  assert.ok(hoverMedia.includes(':hover'));
  assert.ok(!hoverMedia.includes(':focus-visible'), ':focus-visible must not be gated inside @media (hover: hover)');
  assert.match(styles, /@media \(prefers-reduced-motion: no-preference\) \{[\s\S]*:focus-visible/);
});

function makeSyntheticRgba(width, height, bg = [255, 255, 255, 255]) {
  const data = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    data[i * 4] = bg[0];
    data[i * 4 + 1] = bg[1];
    data[i * 4 + 2] = bg[2];
    data[i * 4 + 3] = bg[3];
  }
  return { width, height, data };
}

function setPx(img, x, y, r, g, b, a = 255) {
  const o = (y * img.width + x) * 4;
  img.data[o] = r;
  img.data[o + 1] = g;
  img.data[o + 2] = b;
  img.data[o + 3] = a;
}

test('aperture refineCutout unmixes studio rim halos and lowers haloScore', () => {
  const w = 80;
  const h = 80;
  const img = makeSyntheticRgba(w, h, [255, 255, 255, 255]);
  const mask = new Uint8Array(w * h);

  // Dark object [28, 42, 66] with a 2 px bright halo ring blended toward white.
  for (let y = 18; y < 62; y++) {
    for (let x = 18; x < 62; x++) {
      const edgeDist = Math.min(x - 18, 61 - x, y - 18, 61 - y);
      mask[y * w + x] = 255;
      if (edgeDist === 0) setPx(img, x, y, 210, 214, 222);
      else if (edgeDist === 1) setPx(img, x, y, 128, 138, 154);
      else setPx(img, x, y, 28, 42, 66);
    }
  }

  const result = refineCutout(img, mask, { defringe: true, holeCheck: false, closeRadius: 0 });
  assert.ok(result.haloBefore > 20, `expected bright halo before defringing, got ${result.haloBefore}`);
  assert.ok(result.haloScore < result.haloBefore, `expected haloScore (${result.haloScore}) < haloBefore (${result.haloBefore})`);
  assert.ok(result.haloScore < 10, `expected near-zero halo after unmixing, got ${result.haloScore}`);
  assert.equal(computeHaloScore(result.cutout), result.haloScore);
});

test('aperture detectRingHoles opens real enclosed holes and keeps glossy highlights', () => {
  const w = 100;
  const h = 80;
  const img = makeSyntheticRgba(w, h, [255, 255, 255, 255]);
  const bgMask = new Uint8Array(w * h).fill(1);

  // Left half: dark body [30, 35, 45] enclosing a white handle opening (real hole).
  for (let y = 12; y < 68; y++) {
    for (let x = 8; x < 46; x++) {
      bgMask[y * w + x] = 0;
      setPx(img, x, y, 30, 35, 45);
    }
  }
  for (let y = 30; y < 50; y++) {
    for (let x = 20; x < 34; x++) {
      setPx(img, x, y, 255, 255, 255);
    }
  }

  // Right half: pale grey body [205, 205, 205] enclosing a bright glossy highlight (not a hole).
  for (let y = 12; y < 68; y++) {
    for (let x = 54; x < 92; x++) {
      bgMask[y * w + x] = 0;
      setPx(img, x, y, 205, 205, 205);
    }
  }
  for (let y = 30; y < 50; y++) {
    for (let x = 66; x < 80; x++) {
      setPx(img, x, y, 252, 252, 252);
    }
  }

  const { holesMask, holesDetected, highlightsKept } = detectRingHoles(img, bgMask, [255, 255, 255], { tolerance: 28 });
  assert.equal(holesDetected, 1);
  assert.equal(highlightsKept, 1);
  assert.equal(holesMask[40 * w + 27], 1, 'real enclosed hole center should be opened');
  assert.equal(holesMask[40 * w + 73], 0, 'glossy highlight center should stay filled');
});

test('aperture contactShadow converts neutral shadow to translucent black alpha', () => {
  const w = 80;
  const h = 80;
  const img = makeSyntheticRgba(w, h, [255, 255, 255, 255]);
  const mask = new Uint8Array(w * h);

  // Dark object body.
  for (let y = 14; y < 50; y++) {
    for (let x = 22; x < 58; x++) {
      mask[y * w + x] = 255;
      setPx(img, x, y, 40, 50, 70);
    }
  }
  // Smooth neutral shadow ramp below object.
  for (let y = 50; y < 62; y++) {
    const shade = Math.min(255, 222 + (y - 50) * 3);
    for (let x = 22; x < 58; x++) {
      setPx(img, x, y, shade, shade, shade);
    }
  }

  const withShadow = refineCutout(img, mask, { contactShadow: true, defringe: true, holeCheck: false, closeRadius: 0 });
  const withoutShadow = refineCutout(img, mask, { contactShadow: false, defringe: true, holeCheck: false, closeRadius: 0 });
  const shadowIdx = (55 * w + 40) * 4;
  assert.ok(withShadow.cutout.data[shadowIdx + 3] > 0 && withShadow.cutout.data[shadowIdx + 3] < 200, 'shadow should become translucent');
  assert.equal(withShadow.cutout.data[shadowIdx], 0, 'shadow RGB should be black');
  assert.equal(withoutShadow.cutout.data[shadowIdx + 3], 0, 'shadow should stay transparent when disabled');
});

test('aperture opticalFit scales dense squares smaller than airy outlines', () => {
  const w = 100;
  const h = 100;
  const dense = makeSyntheticRgba(w, h, [0, 0, 0, 0]);
  const airy = makeSyntheticRgba(w, h, [0, 0, 0, 0]);

  for (let y = 20; y < 80; y++) {
    for (let x = 20; x < 80; x++) {
      setPx(dense, x, y, 30, 40, 50, 255);
      const onRing = x < 24 || x >= 76 || y < 24 || y >= 76;
      if (onRing) setPx(airy, x, y, 30, 40, 50, 255);
    }
  }

  const fitDense = opticalFit(dense, { size: 128, pad: 0.1 });
  const fitAiry = opticalFit(airy, { size: 128, pad: 0.1 });
  assert.equal(fitDense.width, 128);
  assert.equal(fitDense.height, 128);
  assert.ok(fitDense.scale < fitAiry.scale, `dense scale (${fitDense.scale}) should be smaller than airy scale (${fitAiry.scale})`);
});

test('aperture buildCheckStrip emits valid 3x-wide dark/grey/white QA PNG via sharp', async () => {
  const img = makeSyntheticRgba(40, 30, [0, 0, 0, 0]);
  for (let y = 8; y < 22; y++) {
    for (let x = 10; x < 30; x++) setPx(img, x, y, 200, 60, 40, 255);
  }
  const strip = buildCheckStrip(img);
  assert.equal(strip.width, 120);
  assert.equal(strip.height, 30);

  const png = await sharp(Buffer.from(strip.data.buffer, strip.data.byteOffset, strip.data.byteLength), {
    raw: { width: strip.width, height: strip.height, channels: 4 },
  }).png().toBuffer();
  assert.ok(isValidImageSignature(png, 'png'));
  const meta = await sharp(png).metadata();
  assert.equal(meta.width, 120);
  assert.equal(meta.height, 30);

  // Sample top-left corner of each panel (fully transparent source pixel -> exact ground colour).
  assert.deepEqual([...strip.data.slice(0, 3)], [17, 17, 19]);
  assert.deepEqual([...strip.data.slice(40 * 4, 40 * 4 + 3)], [128, 128, 132]);
  assert.deepEqual([...strip.data.slice(80 * 4, 80 * 4 + 3)], [255, 255, 255]);
});

test('iso expands boxes, cylinders with de Casteljau splits, connectors, and renders valid SVG', () => {
  const spec = {
    subject: 'Stacked storage node',
    view: 'iso',
    parts: [
      { box: { origin: [0, 0, 0], size: [60, 44, 18], r: 6 }, tone: 'primary' },
      { cylinder: { center: [30, 22, 18], r: 14, h: 12 }, tone: 'highlight' },
      { line: [[30, 36], [30, 56], [50, 56]], arrow: 'end', z: 18, tone: 'secondary' },
      { matrix: [10, 10, 3, 2], mode: 'twinkle', z: 18, pitch: 5, r: 1 },
    ],
  };

  const expanded = expandParts(spec);
  assert.deepEqual(validateIllustration(expanded), []);
  assert.ok(expanded.paths.some((p) => p.occludes === true), 'extruded solids must emit occluding paths');

  // Verify splitAtTurns splits curved quadratic/cubic segments where projected x turns.
  const curve = [[[0, 0], [40, 0], [40, 40], [0, 40]]];
  const turned = splitAtTurns(curve);
  assert.ok(turned.length > 1, 'splitAtTurns must subdivide curves at screen-x extrema');

  const svg = renderIllustration(expanded, { animate: true });
  assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
  assert.match(svg, /role="img" aria-label="Stacked storage node"/);
  assert.match(svg, /<mask id="iso-[0-9a-f]{8}-occ-/);
  assert.match(svg, /@media \(prefers-reduced-motion: no-preference\)/);
  assert.doesNotMatch(svg, /prefers-reduced-motion:\s*reduce/);
  assert.doesNotMatch(svg, /!important/);

  const staticSvg = renderIllustration(expanded, { animate: false });
  assert.doesNotMatch(staticSvg, /<style>/);
});

test('iso produces deterministic SHA-256 IDs with zero collisions across specs and review sheet', () => {
  const specA = expandParts({
    subject: 'Primary module',
    view: 'iso',
    parts: [
      { box: { origin: [0, 0, 0], size: [40, 40, 20] } },
      { cylinder: { center: [20, 20, 20], r: 10, h: 8 } },
    ],
  });
  const specB = expandParts({
    subject: 'Secondary relay',
    view: 'iso',
    parts: [
      { box: { origin: [0, 0, 0], size: [50, 28, 14], r: 4 } },
      { box: { origin: [10, 8, 14], size: [30, 12, 10], r: 2 } },
    ],
  });

  const idA1 = hashIllustrationId(specA);
  const idA2 = hashIllustrationId(specA);
  const idB = hashIllustrationId(specB);
  assert.equal(idA1, idA2);
  assert.notEqual(idA1, idB);

  const svgA = renderIllustration(specA, { id: idA1, animate: true });
  const svgB = renderIllustration(specB, { id: idB, animate: true });
  const collectIds = (html) => [...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
  const combinedIds = [...collectIds(svgA), ...collectIds(svgB)];
  assert.ok(combinedIds.length > 4);
  assert.equal(new Set(combinedIds).size, combinedIds.length, 'no duplicate IDs across two inline SVGs');

  const sheet = renderReviewSheet([
    { title: 'Module A', id: idA1, svg: svgA },
    { title: 'Relay B', id: idB, svg: svgB },
  ]);
  const sheetIds = collectIds(sheet);
  assert.equal(new Set(sheetIds).size, sheetIds.length, 'review sheet must have unique IDs across light and dark panels');
});

test('iso CLI runs cleanly, rejects malformed specs, and supports direct Windows module execution', () => {
  const dir = makeTempDir('baseline-craft-iso-');
  try {
    const validPath = path.join(dir, 'node.json');
    fs.writeFileSync(validPath, JSON.stringify({
      subject: 'Metric cube',
      view: 'iso',
      parts: [
        { box: { origin: [0, 0, 0], size: [36, 36, 24], r: 4 } },
        { cylinder: { center: [18, 18, 24], r: 9, h: 6 } },
      ],
    }));

    const outDir = path.join(dir, 'out');
    const res = runIso([validPath, '--sheet', '--out', outDir]);
    assert.equal(res.tool, 'iso');
    assert.equal(res.items.length, 1);
    assert.ok(fs.existsSync(path.join(outDir, 'node.svg')));
    assert.ok(fs.existsSync(path.join(outDir, 'index.html')));
    assert.ok(fs.existsSync(path.join(outDir, 'iso.json')));

    // Direct standalone invocation of both iso modules (guards Windows pathToFileURL check).
    const shapesRun = spawnSync(process.execPath, [path.join(root, 'scripts', 'lib', 'craft', 'iso-shapes.mjs'), validPath], { encoding: 'utf8' });
    assert.equal(shapesRun.status, 0, shapesRun.stderr);
    assert.match(shapesRun.stdout, /Metric cube/);

    const renderRun = spawnSync(process.execPath, [path.join(root, 'scripts', 'lib', 'craft', 'iso-render.mjs'), validPath, '--static'], { encoding: 'utf8' });
    assert.equal(renderRun.status, 0, renderRun.stderr);
    assert.ok(fs.existsSync(path.join(dir, 'node.svg')));

    // Malformed specs must fail cleanly.
    const badJson = path.join(dir, 'bad.json');
    fs.writeFileSync(badJson, '{not valid json');
    assert.throws(() => runIso([badJson, '--out', path.join(dir, 'bad-out')]), /Invalid JSON/);

    const badSpec = path.join(dir, 'bad-spec.json');
    fs.writeFileSync(badSpec, JSON.stringify({ subject: '', parts: [{ bogus: [1, 2] }] }));
    assert.throws(() => runIso([badSpec, '--out', path.join(dir, 'bad-spec-out')]), /Unknown iso part/);

    assert.throws(() => expandParts({
      subject: 'Bad extrusion',
      view: 'iso',
      parts: [{ rect: [0, 0, 20, 20], plane: 'xz', h: 10 }],
    }), /xy top plane/);

    assert.throws(() => expandParts({
      subject: 'Bad box',
      view: 'iso',
      parts: [{ box: { origin: [0, 0], size: [10, -5, 10] } }],
    }), /positive finite/);

    const badValidation = validateIllustration({
      subject: 'Open occluder',
      paths: [
        { d: 'M10 10L50 10L50 50', tone: 'primary', occludes: true },
        { d: 'M20 20L300 20', tone: 'bogus' },
      ],
    });
    assert.ok(badValidation.some((e) => /close every subpath/.test(e)));
    assert.ok(badValidation.some((e) => /outside/.test(e)));
    assert.ok(badValidation.some((e) => /tone/.test(e)));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('aperture matting supports lazy ONNX, GEMINI_API_KEY grayscale masks with secret scrubbing, and clean fallback', async () => {
  const dir = makeTempDir('baseline-craft-matting-');
  try {
    // 1. User-level ONNX cache directory resolves outside the project tree on both Windows and POSIX.
    assert.equal(
      resolveOnnxCacheDir({ LOCALAPPDATA: 'C:\\Users\\Dev\\AppData\\Local' }, 'win32', 'C:\\Users\\Dev'),
      path.win32.join('C:\\Users\\Dev\\AppData\\Local', 'baseline-onnx'),
    );
    assert.equal(
      resolveOnnxCacheDir({}, 'win32', 'C:\\Users\\Dev'),
      'C:\\Users\\Dev\\AppData\\Local\\baseline-onnx',
    );
    assert.equal(
      resolveOnnxCacheDir({}, 'linux', '/home/dev'),
      path.posix.join('/home/dev', '.cache', 'baseline-onnx'),
    );

    // Build a synthetic room photo (96x72) with a foreground vessel in the center.
    const w = 96;
    const h = 72;
    const room = makeSyntheticRgba(w, h, [215, 206, 194, 255]);
    for (let y = 16; y < 58; y++) {
      for (let x = 30; x < 66; x++) setPx(room, x, y, 42, 58, 74, 255);
    }
    const photoPath = path.join(dir, 'room.png');
    const photoPng = await sharp(Buffer.from(room.data.buffer), { raw: { width: w, height: h, channels: 4 } }).png().toBuffer();
    fs.writeFileSync(photoPath, photoPng);

    // 2. Lazy ONNX path via runAperture produces cutout.png, cutout.check.png, plate.css, and aperture.json without launching Chromium.
    const onnxMaskRgba = makeSyntheticRgba(w, h, [0, 0, 0, 0]);
    for (let y = 16; y < 58; y++) {
      for (let x = 30; x < 66; x++) setPx(onnxMaskRgba, x, y, 42, 58, 74, 255);
    }
    const onnxPng = await sharp(Buffer.from(onnxMaskRgba.data.buffer), { raw: { width: w, height: h, channels: 4 } }).png().toBuffer();
    const onnxOut = path.join(dir, 'out-onnx');
    const onnxRes = await runAperture(
      [photoPath, '--mode', 'room', '--backend', 'onnx', '--alt', 'Stoneware vessel', '--out', onnxOut],
      {
        env: {},
        loaders: {
          loadOnnxModule: async () => async () => new Blob([onnxPng], { type: 'image/png' }),
        },
      },
    );
    assert.equal(onnxRes.backendUsed, 'onnx');
    assert.ok(fs.existsSync(path.join(onnxOut, 'cutout.png')));
    assert.ok(fs.existsSync(path.join(onnxOut, 'cutout.check.png')));
    assert.ok(fs.existsSync(path.join(onnxOut, 'aperture.css')));
    assert.ok(fs.existsSync(path.join(onnxOut, 'mask.css')));
    const onnxReport = JSON.parse(fs.readFileSync(path.join(onnxOut, 'aperture.json'), 'utf8'));
    assert.equal(onnxReport.report.backend, 'onnx');
    assert.ok(onnxReport.report.percent > 15 && onnxReport.report.percent < 60);

    // 3. Gemini 2.5 grayscale probability mask path uses x-goog-api-key header (never URL query) and scrubs secrets on errors.
    const boxMaskGray = Buffer.alloc(24 * 24, 255);
    const grayMaskPng = await sharp(boxMaskGray, { raw: { width: 24, height: 24, channels: 1 } }).png().toBuffer();
    let seenUrl = '';
    let seenHeaders = {};
    const geminiOut = path.join(dir, 'out-gemini');
    const fakeKey = 'TEST_GEMINI_TOKEN_DO_NOT_LOG_991';
    const geminiRes = await runAperture(
      [photoPath, '--backend', 'auto', '--subject', 'stoneware vessel', '--out', geminiOut],
      {
        env: { GEMINI_API_KEY: fakeKey },
        loaders: {
          loadOnnxModule: async () => null,
          fetchImpl: async (url, init) => {
            seenUrl = String(url);
            seenHeaders = init?.headers || {};
            return {
              ok: true,
              status: 200,
              json: async () => ({
                candidates: [{
                  content: {
                    parts: [{
                      text: JSON.stringify([{
                        box_2d: [220, 310, 805, 685],
                        label: 'stoneware vessel',
                        mask: `data:image/png;base64,${grayMaskPng.toString('base64')}`,
                      }]),
                    }],
                  },
                }],
              }),
            };
          },
        },
      },
    );
    assert.equal(geminiRes.backendUsed, 'gemini');
    assert.ok(!seenUrl.includes(fakeKey), 'API key must never appear in request URL');
    assert.equal(seenHeaders['x-goog-api-key'], fakeKey);
    assert.ok(fs.existsSync(path.join(geminiOut, 'cutout.png')));

    // Secret scrubbing when fetch throws an exception containing the token.
    const scrubbed = await tryGeminiSegmentation({
      imageBuffer: photoPng,
      mimeType: 'image/png',
      width: w,
      height: h,
      env: { GEMINI_API_KEY: fakeKey },
      sharpMod: sharp,
      fetchImpl: async () => {
        throw new Error(`Socket failed with header ${fakeKey}`);
      },
    });
    assert.equal(scrubbed.ok, false);
    assert.ok(!scrubbed.reason.includes(fakeKey), 'secret must be scrubbed from failure reason');

    // 4. Clean fallback when neither ONNX nor GEMINI_API_KEY is available.
    const fallback = await resolveApertureMatting({
      imageBuffer: photoPng,
      width: w,
      height: h,
      backend: 'auto',
      env: {},
      sharpMod: sharp,
      loaders: { loadOnnxModule: async () => null },
    });
    assert.equal(fallback.ok, false);
    assert.equal(fallback.backendUsed, 'flood');
    assert.ok(fallback.warnings.some((msg) => /ONNX/.test(msg)));
    assert.ok(fallback.warnings.some((msg) => /GEMINI_API_KEY/.test(msg)));
    assert.ok(fallback.warnings.some((msg) => /Falling back/.test(msg)));

    // 5. npm 11 allowScripts merge, trailing-slash publicPath URL, and child-process isolation path.
    const fakeCacheDir = path.join(dir, 'onnx-cache');
    fs.mkdirSync(fakeCacheDir, { recursive: true });
    fs.writeFileSync(
      path.join(fakeCacheDir, 'package.json'),
      JSON.stringify({ name: 'baseline-onnx-cache', private: true, allowScripts: { custom: true } }, null, 2),
      'utf8',
    );
    const cachePkgPath = ensureOnnxCachePackageJson(fakeCacheDir);
    const cachePkg = JSON.parse(fs.readFileSync(cachePkgPath, 'utf8'));
    assert.deepEqual(cachePkg.allowScripts, {
      custom: true,
      'onnxruntime-node': true,
      sharp: true,
    });

    const fakePkgDir = path.join(fakeCacheDir, 'node_modules', '@imgly', 'background-removal-node', 'dist');
    fs.mkdirSync(fakePkgDir, { recursive: true });
    fs.writeFileSync(
      path.join(fakeCacheDir, 'node_modules', '@imgly', 'background-removal-node', 'package.json'),
      JSON.stringify({ name: '@imgly/background-removal-node', version: '1.4.5', main: './dist/index.mjs' }),
      'utf8',
    );
    const fakeEntry = path.join(fakePkgDir, 'index.mjs');
    const urls = computeOnnxModuleUrls(fakeEntry);
    assert.ok(urls.entryUrl.startsWith('file:///'));
    assert.ok(urls.publicPath.startsWith('file:///') && urls.publicPath.endsWith('/'), 'publicPath must end with trailing slash');

    const expectedPngB64 = onnxPng.toString('base64');
    fs.writeFileSync(
      fakeEntry,
      [
        'export async function removeBackground(blob, config) {',
        "  if (!config || typeof config.publicPath !== 'string' || !config.publicPath.endsWith('/')) {",
        "    throw new Error('missing trailing-slash publicPath');",
        '  }',
        '  if (!(blob instanceof Blob) || blob.size === 0) {',
        "    throw new Error('expected non-empty input Blob');",
        '  }',
        `  return new Blob([Buffer.from('${expectedPngB64}', 'base64')], { type: 'image/png' });`,
        '}',
      ].join('\n'),
      'utf8',
    );

    const isolatedRes = await tryOnnxMatting({
      imageBuffer: photoPng,
      mimeType: 'image/png',
      width: w,
      height: h,
      env: { BASELINE_ONNX_CACHE_DIR: fakeCacheDir },
      sharpMod: sharp,
    });
    assert.equal(isolatedRes.ok, true, isolatedRes.reason);
    assert.equal(isolatedRes.backend, 'onnx');
    assert.ok(isolatedRes.percent > 15 && isolatedRes.percent < 60);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('aperture applyEdgeFade feathers boundary pixels while preserving interior and background alpha', () => {
  const w = 64;
  const h = 64;
  const rgba = makeSyntheticRgba(w, h, [0, 0, 0, 0]);
  for (let y = 12; y < 52; y++) {
    for (let x = 12; x < 52; x++) {
      setPx(rgba, x, y, 60, 80, 110, 255);
    }
  }
  applyEdgeFade(rgba.data, w, h, 6);
  // Outside transparent background remains strictly 0.
  assert.equal(rgba.data[(5 * w + 5) * 4 + 3], 0);
  // 1px inside boundary is feathered (> 0 and < 255).
  const rimAlpha = rgba.data[(12 * w + 32) * 4 + 3];
  assert.ok(rimAlpha > 0 && rimAlpha < 255, `expected feathered rim alpha, got ${rimAlpha}`);
  // 3px inside boundary is mid-feathered and higher than 1px inside.
  const midAlpha = rgba.data[(14 * w + 32) * 4 + 3];
  assert.ok(midAlpha > rimAlpha && midAlpha < 255, `expected increasing feather alpha, got ${midAlpha}`);
  // Deep interior (> 6px inside) remains untouched at 255.
  assert.equal(rgba.data[(32 * w + 32) * 4 + 3], 255);

  const mask = new Uint8Array(w * h);
  for (let y = 12; y < 52; y++) {
    for (let x = 12; x < 52; x++) mask[y * w + x] = 255;
  }
  const src = makeSyntheticRgba(w, h, [240, 240, 240, 255]);
  for (let y = 12; y < 52; y++) {
    for (let x = 12; x < 52; x++) setPx(src, x, y, 40, 50, 70, 255);
  }
  const refined = refineCutout(src, mask, { edgeFadePx: 5, holeCheck: false, closeRadius: 0 });
  assert.equal(refined.edgeFadePx, 5);
  assert.equal(refined.cutout.data[(32 * w + 32) * 4 + 3], 255);
  assert.ok(refined.cutout.data[(12 * w + 32) * 4 + 3] < 255);
});

test('aperture --edge-fade and --pair diffing write cutout.pair.png, reject mismatched sizes, and record stats', async () => {
  const dir = makeTempDir('baseline-craft-pair-');
  try {
    const w = 80;
    const h = 64;
    const scene = makeSyntheticRgba(w, h, [230, 225, 220, 255]);
    for (let y = 14; y < 50; y++) {
      for (let x = 20; x < 60; x++) setPx(scene, x, y, 36, 48, 68, 255);
    }
    const photoPath = path.join(dir, 'subject.png');
    const photoPng = await sharp(Buffer.from(scene.data.buffer), { raw: { width: w, height: h, channels: 4 } }).png().toBuffer();
    fs.writeFileSync(photoPath, photoPng);

    const maskA = makeSyntheticRgba(w, h, [0, 0, 0, 0]);
    for (let y = 14; y < 50; y++) {
      for (let x = 20; x < 60; x++) setPx(maskA, x, y, 36, 48, 68, 255);
    }
    const maskAPng = await sharp(Buffer.from(maskA.data.buffer), { raw: { width: w, height: h, channels: 4 } }).png().toBuffer();

    const baseOut = path.join(dir, 'baseline');
    const baseRes = await runAperture(
      [photoPath, '--mode', 'room', '--backend', 'onnx', '--edge-fade', '0', '--out', baseOut],
      { env: {}, loaders: { loadOnnxModule: async () => async () => new Blob([maskAPng], { type: 'image/png' }) } },
    );
    assert.equal(baseRes.edgeFadePx, 0);

    // Bare --edge-fade defaults to 6px (even when followed by another flag) and --pair <dir> writes cutout.pair.png.
    const fadeOut = path.join(dir, 'faded');
    const fadeRes = await runAperture(
      [photoPath, '--mode', 'room', '--backend', 'onnx', '--edge-fade', '--pair', baseOut, '--out', fadeOut],
      { env: {}, loaders: { loadOnnxModule: async () => async () => new Blob([maskAPng], { type: 'image/png' }) } },
    );
    assert.equal(fadeRes.edgeFadePx, 6);
    assert.ok(fadeRes.pair);
    assert.equal(fadeRes.pair.pairStrip, 'cutout.pair.png');
    assert.ok(fadeRes.pair.meanAlphaDiff > 0);
    assert.ok(fadeRes.pair.changedAlphaPct > 0);
    assert.ok(fs.existsSync(path.join(fadeOut, 'cutout.pair.png')));

    const fadeJson = JSON.parse(fs.readFileSync(path.join(fadeOut, 'aperture.json'), 'utf8'));
    assert.equal(fadeJson.report.edgeFadePx, 6);
    assert.equal(fadeJson.report.pair.pairStrip, 'cutout.pair.png');

    // --edge-fade=8 parsing works too.
    const eqOut = path.join(dir, 'faded-eq');
    const eqRes = await runAperture(
      ['--edge-fade=8', photoPath, '--mode', 'room', '--backend', 'onnx', '--out', eqOut],
      { env: {}, loaders: { loadOnnxModule: async () => async () => new Blob([maskAPng], { type: 'image/png' }) } },
    );
    assert.equal(eqRes.edgeFadePx, 8);

    // Direct 3-channel vs 4-channel pair diff & 4-panel strip dimensions.
    const rgbPng = await sharp(Buffer.from(scene.data.buffer), { raw: { width: w, height: h, channels: 4 } }).removeAlpha().png().toBuffer();
    const diff = await computeCutoutPairDiff(rgbPng, fs.readFileSync(path.join(fadeOut, 'cutout.png')));
    assert.equal(diff.width, w);
    assert.equal(diff.height, h);
    assert.ok(diff.changedAlphaPct > 0);
    const pairStripBuf = await buildPairStrip(rgbPng, fs.readFileSync(path.join(fadeOut, 'cutout.png')), diff);
    const pairMeta = await sharp(pairStripBuf).metadata();
    assert.equal(pairMeta.width, w * 4);
    assert.equal(pairMeta.height, h);

    // Mismatched dimensions fail deterministically with both WxH named.
    const wrongSizePng = await sharp({
      create: { width: 40, height: 30, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
    }).png().toBuffer();
    await assert.rejects(
      () => computeCutoutPairDiff(wrongSizePng, fs.readFileSync(path.join(fadeOut, 'cutout.png'))),
      /40x30 vs 80x64/,
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
