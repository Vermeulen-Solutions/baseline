import test from 'node:test';
import assert from 'node:assert/strict';
import { parseArgs, ffmpegArgs, mp4Args, partPathFor, probeOutput } from '../scripts/record-motion.mjs';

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
});

test('MP4 preset uses H.264 yuv420p faststart with even dimensions, atomic .part paths, and graceful ffprobe verification', () => {
  const args = mp4Args('in.webm', 'out.mp4', { fps: 30, seconds: 6 });
  assert.equal(args.at(-1), 'out.mp4');
  assert.ok(args.includes('libx264'));
  assert.ok(args.includes('yuv420p'));
  assert.ok(args.includes('+faststart'));
  assert.match(args[args.indexOf('-vf') + 1], /fps=30,scale=trunc\(iw\/2\)\*2:trunc\(ih\/2\)\*2/);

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
