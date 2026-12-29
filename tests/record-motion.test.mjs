import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  parseArgs,
  ffmpegArgs,
  mp4Args,
  partPathFor,
  probeOutput,
  filmstripLayout,
  parsePathSpec,
  computeSteppedPathStops,
  record,
  recordMotion,
} from '../scripts/record-motion.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));

// Portable: argument and conversion logic only; no browser or ffmpeg is launched.
test('record:motion validates its arguments and refuses converted routes', () => {
  assert.throws(() => parseArgs(['--base', 'http://127.0.0.1:4321', '--out', 'x.gif', '--route', 'C:/Program Files/Git/']), /MSYS_NO_PATHCONV=1/);
  assert.throws(() => parseArgs(['--base', '127.0.0.1', '--out', 'x.gif']), /http\(s\) origin/);
  assert.throws(() => parseArgs(['--base', 'http://127.0.0.1:4321', '--out', 'x.avi']), /file\.gif\|file\.webm\|file\.mp4/);
  assert.throws(() => parseArgs(['--base', 'http://127.0.0.1:4321', '--out', 'x.gif', '--speed', '40']), /--speed/);
  assert.throws(() => parseArgs(['--base', 'http://127.0.0.1:4321', '--out', 'x.gif', '--css', 'missing.css']), /--css file not found/);
  const options = parseArgs(['--base', 'http://127.0.0.1:4321', '--out', 'clip.gif', '--speed', '4', '--gif-width', '640', '--click', '[data-pause]']);
  assert.equal(options.route, '/'); assert.equal(options.speed, 4); assert.equal(options.gifWidth, 640); assert.deepEqual(options.click, ['[data-pause]']);
  assert.equal(options.navigate, null); assert.equal(options.back, false);
  const mp4 = parseArgs(['--base', 'http://127.0.0.1:4321', '--out', 'clip.mp4', '--fps', '24']);
  assert.equal(mp4.out, 'clip.mp4'); assert.equal(mp4.fps, 24); assert.equal(mp4.fpsSet, true);
});

test('record:motion supports --wheel, --skip defaults and overrides, and --filmstrip contact sheet options', () => {
  // Opening arrival (top of page) defaults --skip to 0.
  const opening = parseArgs(['--base', 'http://127.0.0.1:4321', '--out', 'open.mp4']);
  assert.equal(opening.skip, 0);
  assert.equal(opening.wheel, false);

  // --wheel defaults --skip to 0 even when --scroll is non-zero.
  const wheel = parseArgs(['--base', 'http://127.0.0.1:4321', '--out', 'scroll.mp4', '--wheel', '--scroll', '400']);
  assert.equal(wheel.wheel, true);
  assert.equal(wheel.skip, 0);

  // Non-opening pre-scrolled static clip retains 0.8s skip by default, and --skip overrides explicitly.
  const scrolled = parseArgs(['--base', 'http://127.0.0.1:4321', '--out', 'mid.gif', '--scroll', '800']);
  assert.equal(scrolled.skip, 0.8);
  const customSkip = parseArgs(['--base', 'http://127.0.0.1:4321', '--out', 'open.mp4', '--skip', '1.25']);
  assert.equal(customSkip.skip, 1.25);
  assert.throws(() => parseArgs(['--base', 'http://127.0.0.1:4321', '--out', 'x.mp4', '--skip', '-1']), /--skip/);
  assert.throws(() => parseArgs(['--base', 'http://127.0.0.1:4321', '--out', 'x.mp4', '--width', '0']), /--width must be a positive integer/);
  assert.throws(() => parseArgs(['--base', 'http://127.0.0.1:4321', '--out', 'x.mp4', '--fps', '0']), /--fps must be a positive integer/);

  // --filmstrip works standalone or alongside --out, and validates .png extension.
  const stripOnly = parseArgs(['--base', 'http://127.0.0.1:4321', '--wheel', '--filmstrip', 'strip.png', '--filmstrip-frames', '6']);
  assert.equal(stripOnly.filmstrip, 'strip.png');
  assert.equal(stripOnly.filmstripFrames, 6);
  assert.equal(stripOnly.out, undefined);
  assert.throws(() => parseArgs(['--base', 'http://127.0.0.1:4321', '--filmstrip', 'strip.jpg']), /--filmstrip must point to a \.png/);
  assert.throws(() => parseArgs(['--base', 'http://127.0.0.1:4321', '--filmstrip', 'strip.png', '--filmstrip-frames', '1']), /--filmstrip-frames/);

  // Pure contact sheet layout computes non-overlapping grid cells.
  const layout = filmstripLayout(8, { thumbWidth: 320, thumbHeight: 180 });
  assert.equal(layout.cols, 4);
  assert.equal(layout.rows, 2);
  assert.equal(layout.cells.length, 8);
  assert.ok(layout.cells[1].x > layout.cells[0].x + layout.cells[0].width);
  assert.ok(layout.cells[4].y > layout.cells[0].y + layout.cells[0].height);

  // Verify GSAP timeScale hook is wired alongside CDP playback rate.
  const src = fs.readFileSync(path.join(ROOT, 'scripts/record-motion.mjs'), 'utf8');
  assert.match(src, /window\.__baselineMotion\?\.gsap\?\.globalTimeline\?\.timeScale/);
  assert.match(src, /window\.gsap\?\.globalTimeline\?\.timeScale/);
});

test('record:motion can film a page change, and back, from a link the clip clicks', () => {
  const options = parseArgs(['--base', 'http://127.0.0.1:4321', '--out', 'change.gif', '--route', '/works/', '--navigate', '.card a', '--back']);
  assert.equal(options.navigate, '.card a');
  assert.equal(options.back, true);
  assert.throws(() => parseArgs(['--base', 'http://127.0.0.1:4321', '--out', 'x.gif', '--back']), /--back needs --navigate/);
});

test('GIF conversion uses a generated palette at the requested frame rate and width', () => {
  const args = ffmpegArgs('in.webm', 'out.gif', { fps: 12, gifWidth: 720, seconds: 5 });
  assert.equal(args.at(-1), 'out.gif');
  assert.ok(args.includes('in.webm'));
  assert.match(args[args.indexOf('-vf') + 1], /^fps=12,scale=720:-1.*palettegen.*paletteuse/);
  assert.equal(args[args.indexOf('-t') + 1], '5');
  assert.equal(args[args.indexOf('-ss') + 1], '0.8');
});

test('MP4 preset uses H.264 yuv420p faststart with even dimensions, atomic .part paths, and graceful ffprobe verification', () => {
  const args = mp4Args('in.webm', 'out.mp4', { fps: 30, seconds: 6 });
  assert.equal(args.at(-1), 'out.mp4');
  assert.ok(args.includes('libx264'));
  assert.ok(args.includes('yuv420p'));
  assert.ok(args.includes('+faststart'));
  assert.match(args[args.indexOf('-vf') + 1], /fps=30,scale=trunc\(iw\/2\)\*2:trunc\(ih\/2\)\*2/);
  assert.equal(args[args.indexOf('-ss') + 1], '0.8');

  const part = partPathFor('evidence/clip.mp4');
  assert.match(part, /\.clip\.part\.mp4$/);

  const ok = probeOutput('clip.mp4', {
    run: () => ({ status: 0, stdout: JSON.stringify({ format: { duration: '6.0' }, streams: [{ codec_name: 'h264', width: 1280, height: 720, nb_frames: '180' }] }) }),
  });
  assert.deepEqual(ok, { verified: true, skipped: false, codec: 'h264', width: 1280, height: 720, duration: 6, nbFrames: 180 });

  const missing = probeOutput('clip.mp4', { run: () => ({ error: Object.assign(new Error('not found'), { code: 'ENOENT' }) }) });
  assert.equal(missing.verified, false);
  assert.equal(missing.skipped, true);
  assert.match(missing.reason, /ENOENT/);

  const empty = probeOutput('clip.mp4', { run: () => ({ status: 0, stdout: JSON.stringify({ format: { duration: '0' }, streams: [{ codec_name: 'h264', width: 1280, height: 720 }] }) }) });
  assert.equal(empty.verified, false);
  assert.equal(empty.skipped, false);
  assert.match(empty.reason, /invalid duration/);
});

test('record:motion exports record/recordMotion and computes deterministic stepped --path stops', () => {
  assert.equal(typeof record, 'function');
  assert.equal(recordMotion, record);

  assert.deepEqual(parsePathSpec('linear'), [{ t: 0, pct: 0 }, { t: 1, pct: 100 }]);
  assert.deepEqual(parsePathSpec('scrub'), [
    { t: 0, pct: 0 },
    { t: 0.25, pct: 25 },
    { t: 0.5, pct: 50 },
    { t: 0.75, pct: 75 },
    { t: 1, pct: 100 },
  ]);

  const listStops = computeSteppedPathStops('0,25,65,100', { totalFrames: 4, seconds: 3 });
  assert.deepEqual(listStops.map((s) => s.progressPct), [0, 25, 65, 100]);
  assert.deepEqual(listStops.map((s) => s.timeSec), [0, 1, 2, 3]);

  const kfStops = computeSteppedPathStops('0:0,50:40,100:100', { totalFrames: 5, seconds: 4 });
  assert.deepEqual(kfStops.map((s) => s.progressPct), [0, 20, 40, 70, 100]);
  assert.deepEqual(kfStops.map((s) => s.timeSec), [0, 1, 2, 3, 4]);

  assert.throws(() => parsePathSpec(''), /--path requires/);
  assert.throws(() => parsePathSpec('50'), /at least two/);
  assert.throws(() => parsePathSpec('0,120'), /between 0 and 100/);
  assert.throws(() => parsePathSpec('0,50:40'), /cannot mix/);
  assert.throws(() => parsePathSpec('50:20,50:80'), /conflicting scroll values/);

  const parsedPath = parseArgs(['--base', 'http://127.0.0.1:4321', '--out', 'stepped.mp4', '--path', '0,25,65,100', '--filmstrip', 'strip.png']);
  assert.equal(parsedPath.path, '0,25,65,100');
  assert.equal(parsedPath.skip, 0);
  assert.equal(parsedPath.filmstrip, 'strip.png');
  assert.throws(
    () => parseArgs(['--base', 'http://127.0.0.1:4321', '--out', 'x.mp4', '--wheel', '--path', 'linear']),
    /Cannot combine --path with --wheel/,
  );
  assert.throws(
    () => parseArgs(['--base', 'http://127.0.0.1:4321', '--out', 'x.mp4', '--path', '0,200']),
    /between 0 and 100/,
  );
});
