import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { runSign, runGradient } from '../scripts/design-craft.mjs';
import { validateLocalPicture, isValidImageSignature } from '../scripts/lib/craft/picture-lab.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const cli = path.join(root, 'scripts', 'design-craft.mjs');

function makeTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test('runSign writes four cuts with proof.html, CSS, and contrast ratio', () => {
  const dir = makeTempDir('baseline-craft-sign-');
  try {
    const result = runSign(['Northbound', '--ink', '162b44', '--paper', 'f4f3ef', '--out', dir]);
    assert.equal(result.tool, 'sign');
    assert.equal(result.choices.length, 4);
    assert.ok(fs.existsSync(path.join(dir, 'proof.html')));
    assert.ok(fs.existsSync(path.join(dir, 'sign.css')));
    for (const cut of ['stamp', 'block', 'arch', 'loop']) {
      assert.ok(fs.existsSync(path.join(dir, cut, 'wide.svg')), `missing ${cut}/wide.svg`);
      assert.ok(fs.existsSync(path.join(dir, cut, 'sign.html')), `missing ${cut}/sign.html`);
    }
    assert.ok(result.choices.every((c) => c.ratio > 10));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('runGradient writes desktop and phone PNGs, surface.css, and safe contrast metadata', () => {
  const dir = makeTempDir('baseline-craft-grad-');
  try {
    const result = runGradient(['121d21,046c74,66d8bf,faf8bf', '--shape', 'fold', '--at', 'low-left', '--seed', '11', '--out', dir]);
    assert.equal(result.tool, 'gradient');
    assert.equal(result.views.wide.width, 1440);
    assert.equal(result.views.wide.height, 900);
    assert.equal(result.views.phone.width, 780);
    assert.equal(result.views.phone.height, 1688);
    assert.ok(result.views.wide.safe.contrast >= 4.5);
    const pngBytes = fs.readFileSync(path.join(dir, 'wide.png'));
    assert.ok(isValidImageSignature(pngBytes, 'png'));
    assert.ok(fs.existsSync(path.join(dir, 'surface.css')));
    assert.ok(fs.existsSync(path.join(dir, 'gradient.json')));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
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

  const unknown = spawnSync(process.execPath, [cli, 'bogus'], { encoding: 'utf8' });
  assert.equal(unknown.status, 1);
  assert.match(unknown.stderr, /Unknown craft tool/);
});
