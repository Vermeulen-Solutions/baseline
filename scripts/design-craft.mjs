#!/usr/bin/env node
// Offline procedural craft generators for wordmarks, two-ink prints, photo-text layouts,
// cutouts/bottle turns, isometric SVG spot illustrations, and smooth anti-banding gradients.
//
//   npm run design:craft -- sign "Bramley" [--cut arch|block|loop|stamp] [--ink 1a2b3c] [--paper f4f5f6] [--out audit/craft/sign]
//   npm run design:craft -- gradient 121d21,046c74,66d8bf,faf8bf [--shape fold] [--at low-left] [--out audit/craft/gradient]
//   npm run design:craft -- ink --image photo.jpg [--inks 172d94,f74528] [--screen dots|lines|grain|flat] [--out audit/craft/ink]
//   npm run design:craft -- layout photo.jpg --keep 35,20,61,73 --title "Heading" [--out audit/craft/layout]
//   npm run design:craft -- aperture product.jpg --mode studio --largest [--alt "Product"] [--out audit/craft/aperture]
//   npm run design:craft -- iso drawing.json [--static] [--sheet] [--stroke 1] [--out audit/craft/iso]
//
// Pure Node for `sign`, `gradient`, and `iso`; Playwright offline canvas lab (zero network) for `ink`, `layout`, and `aperture`.
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { randomInt } from 'node:crypto';
import { crc32, deflateSync } from 'node:zlib';
import { pathToFileURL } from 'node:url';
import { paintTools } from './lib/craft/paint-engine.mjs';
import { alphabet } from './lib/craft/sign-glyphs.mjs';
import { signMaker } from './lib/craft/sign-draw.mjs';
import { signTools } from './lib/craft/sign-source.mjs';
import { signMotion } from './lib/craft/sign-motion.mjs';
import { ranked } from './lib/craft/style-random.mjs';
import { inkScreen } from './lib/craft/ink-screen.mjs';
import { inkSource } from './lib/craft/ink-source.mjs';
import { makeStudy } from './lib/craft/layout-engine.mjs';
import {
  aperture,
  buildCheckStrip,
  buildPairStrip,
  computeCutoutPairDiff,
  estimateEdgeBackground,
  refineCutout,
} from './lib/craft/aperture-mask.mjs';
import { MATTING_BACKENDS, resolveApertureMatting } from './lib/craft/aperture-matting.mjs';
import { expose, plateCSS, plateFiles } from './lib/craft/aperture-plate.mjs';
import { bottle, turnFiles } from './lib/craft/lathe.mjs';
import { expandParts } from './lib/craft/iso-shapes.mjs';
import { hashIllustrationId, renderIllustration, renderReviewSheet, slugify, validateIllustration } from './lib/craft/iso-render.mjs';
import * as gradientEngine from './lib/craft/gradient-engine.mjs';
import { positions } from './lib/craft/positions.mjs';
import { readPictureDataUri, validateLocalPicture, withPictureLab } from './lib/craft/picture-lab.mjs';

function usage() {
  return [
    'Usage: npm run design:craft -- <sign|gradient|ink|layout|aperture|iso> [options]',
    '',
    '  sign "<Name>"         Vector wordmark (4 cuts: arch, block, loop, stamp; pure Node, no browser)',
    '                        [--cut arch|block|loop|stamp] [--layout auto|line|stack|1,3] [--align left|center|right]',
    '                        [--space -3..12] [--profile 78,114,132,114,78] [--upright] [--separate] [--motion]',
    '                        [--ink hex] [--paper hex] [--out dir] [--json]',
    '  gradient <c1,c2,...>  Smooth 2-6 color gradient + safe text area (pure Node, no browser)',
    '                        [--shape fold|sky|glass|fan|pleat|tide|veil|prism] [--angle 0-359] [--focus x,y]',
    '                        [--at none|low-left|...] [--ink auto|dark|light] [--grain 0-8] [--seed N] [--large]',
    '                        [--format webp|png] [--out dir] [--json]',
    '  ink                   Two-ink duotone/overprint separation (Playwright offline)',
    '                        (--image <file> | --plate <dark> --plate <bright>) [--inks darkHex,brightHex]',
    '                        [--paper hex] [--screen dots|lines|grain|flat] [--pitch 4-28] [--grain 0-100]',
    '                        [--size 160-2000] [--seed N] [--motion] [--alt "..."] [--out dir] [--json]',
    '  layout <photo>        Test headline/menu/action placements avoiding --keep boxes (Playwright offline)',
    '                        --keep l,t,r,b [--keep ...] --title "..." [--line "..."] [--action "..."]',
    '                        [--menu "A,B"] [--at low-left,...] [--weight 300-900] [--scale 0.65-1.4] [--out dir] [--json]',
    '  aperture <photo>      Subject cutout, window reveal, or round-bottle lathe (ONNX / Gemini / offline flood)',
    '                        [--mode light|dark|studio|bottle|room] [--backend auto|onnx|gemini|flood]',
    '                        [--subject "..."] [--install-onnx] [--strict-backend]',
    '                        [--box l,t,r,b] [--sample x,y] [--level 1-255]',
    '                        [--min 0.01-40] [--fill holes|hull|none] [--omit x,y] [--largest]',
    '                        [--no-defringe] [--no-hole-check] [--contact-shadow] [--shadow-spill]',
    '                        [--edge-fade [px]] [--pair <dirOrPng>]',
    '                        [--optical-size 64-2048] [--pad 0-0.4] [--no-check-strip]',
    '                        [--alt "..."] [--paper hex] [--out dir] [--json]',
    '  iso <spec.json>       Declarative 2:1 isometric SVG spot illustration (pure Node, no browser)',
    '                        [--static] [--sheet] [--stroke 0.5-4] [--id prefix] [--out dir] [--json]',
  ].join('\n');
}

function wrapCssLayer(css) {
  const text = String(css ?? '').trim();
  if (!text || /^@layer\b/m.test(text)) return text + '\n';
  const indented = text.split('\n').map((line) => (line ? `  ${line}` : '')).join('\n');
  return `@layer components {\n${indented}\n}\n`;
}

function writeOutFiles(dir, files) {
  const out = resolve(dir);
  mkdirSync(out, { recursive: true });
  for (const [rel, rawValue] of Object.entries(files)) {
    const value = rel.endsWith('.css') && typeof rawValue === 'string' ? wrapCssLayer(rawValue) : rawValue;
    const target = resolve(out, rel);
    mkdirSync(join(target, '..'), { recursive: true });
    writeFileSync(target, value);
  }
  return out;
}

function encodePng({ width, height, bytes }) {
  const u32 = (n) => { const b = Buffer.alloc(4); b.writeUInt32BE(n); return b; };
  const chunk = (id, data = Buffer.alloc(0)) => {
    const body = Buffer.concat([Buffer.from(id), data]);
    return Buffer.concat([u32(data.length), body, u32(crc32(body))]);
  };
  const rows = Buffer.alloc((1 + 3 * width) * height);
  let p = 0, i = 0;
  for (let y = 0; y < height; y++) {
    rows[p++] = 1;
    for (let x = 0; x < width; x++, i += 4) {
      for (let c = 0; c < 3; c++) rows[p++] = bytes[i + c] - (x ? bytes[i + c - 4] : 0);
    }
  }
  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', Buffer.concat([u32(width), u32(height), Buffer.from([8, 2, 0, 0, 0])])),
    chunk('sRGB', Buffer.from([0])),
    chunk('IDAT', deflateSync(rows, { level: 4 })),
    chunk('IEND'),
  ]);
}

function signProofHtml(choices) {
  const panel = ({ cut, files, ink, paper, ratio }) =>
    `<figure style="color:${ink};background:${paper}"><div>${files['sign.html']}</div><figcaption>${cut}${ratio < 3 ? ' · Check contrast' : ''}</figcaption></figure>`;
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Wordmark proof</title><link rel="stylesheet" href="sign.css">
<style>*{box-sizing:border-box}body,figure{margin:0}main{display:grid;grid-template-columns:repeat(${choices.length},minmax(0,1fr));min-height:100svh}figure{min-width:0;display:grid;grid-template-rows:1fr auto 1fr;align-items:end;justify-items:center;padding:clamp(16px,2.4vw,48px)}figure div{grid-row:2;width:100%;font:600 clamp(2rem,4vw,5rem)/1.07 system-ui;text-align:center;--ts-sign-height:56svh}figcaption{grid-row:3;padding:1.25rem 0 .25rem;font:500 1rem system-ui;overflow-wrap:anywhere}@media(max-width:48rem){main{grid-template-columns:100%}figure div{--ts-sign-height:28svh}}</style>
${choices[0].files['sign.js'] ? '<script defer src="sign.js"></script>' : ''}
</head><body><main aria-label="Wordmark proof">${choices.map(panel).join('\n')}</main></body></html>\n`;
}

export function runSign(args) {
  const options = Object.fromEntries(['cut', 'layout', 'align', 'ink', 'paper', 'space', 'profile', 'out'].map((k) => [k, { type: 'string' }]));
  for (const k of ['separate', 'motion', 'json', 'upright']) options[k] = { type: 'boolean' };
  const { positionals, values } = parseArgs({ args, allowPositionals: true, options });
  if (positionals.length !== 1) throw new Error('Provide one name in quotes for `sign`.');
  const opts = { ...values };
  if (values.space !== undefined) {
    if (!/^-?\d+$/.test(values.space)) throw new Error('Use a whole number from -3 to 12 for --space.');
    opts.space = Number(values.space);
  }
  const tools = signTools(signMaker(alphabet), paintTools(), signMotion);
  const { plain } = tools.text(positionals[0]);
  const cuts = opts.cut === undefined ? ranked(tools.cuts, plain, (id) => id) : [opts.cut];
  const choices = cuts.map((cut) => tools.design({ ...opts, cut, name: plain }));
  const files = { 'proof.html': signProofHtml(choices) };
  const summary = choices.map(({ files: set, ...info }) => {
    const prefix = cuts.length > 1 ? `${info.cut}/` : '';
    for (const [key, value] of Object.entries(set)) {
      files[key === 'sign.css' || key === 'sign.js' ? key : `${prefix}${key}`] = value;
    }
    return { ...info, html: `${prefix}sign.html` };
  });
  const outDir = values.out ?? join('audit', 'craft', 'sign', opts.cut ?? 'compare');
  const written = writeOutFiles(outDir, files);
  const warnings = summary.map((s) => `${s.cut}: SVG wordmark falls back to plain text below ${s.min}rem container width.`);
  return { tool: 'sign', folder: written.replaceAll('\\', '/'), choices: summary, warnings, files: Object.keys(files), json: values.json };
}

export async function runGradient(args) {
  const { positionals, values: v } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      ...Object.fromEntries(['shape', 'angle', 'focus', 'seed', 'at', 'ink', 'grain', 'format', 'out'].map((k) => [k, { type: 'string' }])),
      json: { type: 'boolean' },
      large: { type: 'boolean' },
    },
  });
  const format = (v.format ?? 'webp').toLowerCase();
  if (!['webp', 'png'].includes(format)) throw new Error('Use --format webp or png.');
  const colors = positionals[0]?.toLowerCase().split(',').map((s) => s.trim().replace(/^#/, ''));
  if (positionals.length !== 1 || !colors || colors.length < 2 || colors.length > 6 || !colors.every((c) => /^[0-9a-f]{6}$/.test(c)) || new Set(colors).size < 2) {
    throw new Error('Provide 2 to 6 comma-separated 6-digit hex colors, e.g. 121d21,046c74,66d8bf,faf8bf.');
  }
  const num = (key, raw, max) => {
    if (raw === undefined) return 0;
    if (!/^\d+$/.test(raw) || Number(raw) > max) throw new Error(`Use a whole number from 0 to ${max} for --${key}.`);
    return Number(raw);
  };
  const seed = v.seed === undefined ? randomInt(2 ** 32) : num('seed', v.seed, 2 ** 32 - 1);
  const shape = v.shape ?? gradientEngine.forms[seed % gradientEngine.forms.length];
  if (!gradientEngine.forms.includes(shape)) throw new Error(`Invalid --shape "${shape}". Use: ${gradientEngine.forms.join(', ')}.`);
  const at = v.at ?? 'none';
  const ink = v.ink ?? 'auto';
  if (at !== 'none' && !Object.hasOwn(positions, at)) throw new Error(`Invalid --at "${at}". Use: none, ${Object.keys(positions).join(', ')}.`);
  if (!['auto', 'light', 'dark'].includes(ink) || (at === 'none' && ink !== 'auto')) {
    throw new Error('Use --at with a reserved area when setting --ink light or dark.');
  }
  const focus = v.focus ? v.focus.split(',').map((n) => num('focus', n, 100)) : null;
  if (focus && focus.length !== 2) throw new Error('Use --focus x,y in percent.');
  const recipe = { colors, shape, seed, angle: num('angle', v.angle, 359), grain: num('grain', v.grain, 8), focus, at, ink };
  const sizes = v.large ? { wide: [2560, 1600], phone: [1170, 2532] } : { wide: [1440, 900], phone: [780, 1688] };
  let sharpMod = null;
  if (format === 'webp') {
    try { sharpMod = (await import('sharp')).default; } catch { /* fall back to PNG below */ }
  }
  const outFormat = format === 'webp' && sharpMod ? 'webp' : 'png';
  const files = { 'surface.css': gradientEngine.surfaceCSS(recipe, outFormat) };
  const report = { tool: 'gradient', format: outFormat, recipe, views: {} };
  for (const [view, dims] of Object.entries(sizes)) {
    const field = gradientEngine.paint(recipe, ...dims);
    const pngBytes = encodePng(field);
    const outBytes = outFormat === 'webp'
      ? await sharpMod(pngBytes).webp({ quality: 86, effort: 4 }).toBuffer()
      : pngBytes;
    files[`${view}.${outFormat}`] = outBytes;
    report.views[view] = { width: field.width, height: field.height, focus: field.focus, safe: field.safe, bytes: outBytes.length, format: outFormat };
  }
  files['gradient.json'] = JSON.stringify(report, null, 2) + '\n';
  const outDir = v.out ?? join('audit', 'craft', 'gradient', shape);
  const written = writeOutFiles(outDir, files);
  return { ...report, folder: written.replaceAll('\\', '/'), files: Object.keys(files), json: v.json };
}

export async function runInk(args) {
  const flags = ['motion', 'json'];
  const { values } = parseArgs({
    args,
    options: {
      ...Object.fromEntries([...flags, 'image', 'inks', 'size', 'paper', 'screen', 'pitch', 'grain', 'seed', 'alt', 'out'].map((k) => [k, { type: flags.includes(k) ? 'boolean' : 'string' }])),
      plate: { type: 'string', multiple: true },
    },
  });
  const { image, plate = [] } = values;
  const single = image !== undefined;
  if (single ? plate.length : plate.length !== 2) throw new Error('Pass either --image once or --plate twice.');
  const tools = inkSource();
  const spec = tools.options({ ...values, seed: values.seed ?? randomInt(2 ** 32) });
  const input = single ? [image] : plate;
  input.forEach((file) => readPictureDataUri(file));
  const data = await withPictureLab(async (page, read) => {
    const stills = [];
    let size;
    for (const file of input) {
      const { src, original } = await read(file);
      if (size && size !== original.join('x')) throw new Error('Two --plate images must share exact pixel dimensions.');
      size = original.join('x');
      stills.push(src);
    }
    await page.addScriptTag({ content: `window.__inkScreen = ${inkScreen.toString()};` });
    return page.evaluate(
      async ({ stills, spec }) => {
        const tool = window.__inkScreen();
        return tool.output(await tool.open(stills, spec.size), spec);
      },
      { stills, spec },
    );
  });
  const files = tools.files(data, spec);
  files['ink.json'] = JSON.stringify({ spec, files: Object.keys(files) }, null, 2) + '\n';
  const outDir = values.out ?? join('audit', 'craft', 'ink', spec.screen);
  const written = writeOutFiles(outDir, files);
  return { tool: 'ink', folder: written.replaceAll('\\', '/'), seed: spec.seed, files: Object.keys(files), json: values.json };
}

export async function runLayout(args) {
  const keys = ['title', 'line', 'action', 'menu', 'weight', 'scale', 'at', 'out'];
  const { positionals, values: v } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      ...Object.fromEntries(keys.map((k) => [k, { type: 'string' }])),
      keep: { type: 'string', multiple: true },
      json: { type: 'boolean' },
    },
  });
  if (positionals.length !== 1) throw new Error('Provide one local photo path for `layout`.');
  const file = validateLocalPicture(positionals[0]).file;
  readPictureDataUri(file);
  if (!v.title?.trim()) throw new Error('Provide --title "..." for `layout`.');
  const keeps = (v.keep ?? ['0,0,100,100']).slice(0, 4).map((raw) => {
    const parts = raw.split(',').map(Number);
    if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n) || n < 0 || n > 100) || parts[2] <= parts[0] || parts[3] <= parts[1]) {
      throw new Error(`Invalid --keep "${raw}". Use left,top,right,bottom in percent.`);
    }
    return parts;
  });
  const at = v.at ? v.at.split(',').map((s) => s.trim()).filter(Boolean) : Object.keys(positions);
  for (const pos of at) if (!Object.hasOwn(positions, pos)) throw new Error(`Invalid --at "${pos}".`);
  const input = {
    title: v.title.trim().slice(0, 64),
    line: (v.line ?? '').trim().slice(0, 70),
    action: (v.action ?? '').trim().slice(0, 26),
    menu: v.menu ? v.menu.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 3) : [],
    font: 'system',
    weight: v.weight ? Math.min(900, Math.max(300, Number(v.weight))) : 600,
    scale: v.scale ? Math.min(1.4, Math.max(0.65, Number(v.scale))) : 1,
    keep: keeps,
    at,
  };
  const result = await withPictureLab(async (page, read) => {
    const still = await read(file);
    return page.evaluate(makeStudy, { src: still.src, face: null, input, serialize: true });
  });
  const outDir = v.out ?? join('audit', 'craft', 'layout', 'study');
  const report = { tool: 'layout', input, native: result.native, studies: result.studies };
  const written = writeOutFiles(outDir, {
    'pairs.jpg': Buffer.from(result.jpg, 'base64'),
    'layout.json': JSON.stringify(report, null, 2) + '\n',
  });
  return { tool: 'layout', folder: written.replaceAll('\\', '/'), studies: result.studies.length, files: ['pairs.jpg', 'layout.json'], json: v.json };
}

function normalizeApertureArgs(args) {
  const normalized = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--edge-fade') {
      const next = args[i + 1];
      if (next === undefined || next.startsWith('--') || !/^-?\d+(?:\.\d+)?$/.test(next)) {
        normalized.push('--edge-fade', '6');
        continue;
      }
    }
    normalized.push(arg);
  }
  return normalized;
}

export async function runAperture(args, runtimeHooks = {}) {
  const { values: v, positionals } = parseArgs({
    args: normalizeApertureArgs(args),
    allowPositionals: true,
    options: {
      ...Object.fromEntries(['box', 'mode', 'backend', 'subject', 'sample', 'level', 'min', 'fill', 'alt', 'paper', 'out', 'optical-size', 'pad', 'edge-fade', 'pair'].map((k) => [k, { type: 'string' }])),
      omit: { type: 'string', multiple: true },
      json: { type: 'boolean' },
      largest: { type: 'boolean' },
      'install-onnx': { type: 'boolean' },
      'strict-backend': { type: 'boolean' },
      'no-defringe': { type: 'boolean' },
      'no-hole-check': { type: 'boolean' },
      'contact-shadow': { type: 'boolean' },
      'shadow-spill': { type: 'boolean' },
      'no-check-strip': { type: 'boolean' },
    },
  });
  if (positionals.length !== 1) throw new Error('Provide one local photo path for `aperture`.');
  const source = validateLocalPicture(positionals[0]).file;
  readPictureDataUri(source);
  const fill = v.fill ?? 'holes';
  if (!['holes', 'none', 'hull'].includes(fill)) throw new Error('Use holes, none, or hull for --fill.');
  if (v.mode !== undefined && (!['light', 'dark', 'studio', 'bottle', 'room'].includes(v.mode) || v.sample !== undefined)) {
    throw new Error('Use light, dark, studio, bottle, room, or --sample x,y.');
  }
  const backend = v.backend ?? (v.mode === 'room' ? 'auto' : 'flood');
  if (!MATTING_BACKENDS.includes(backend)) {
    throw new Error(`Invalid --backend "${backend}". Use: ${MATTING_BACKENDS.join(', ')}.`);
  }
  const opticalSize = v['optical-size'] === undefined ? null : Number(v['optical-size']);
  if (opticalSize !== null && (!Number.isInteger(opticalSize) || opticalSize < 64 || opticalSize > 2048)) {
    throw new Error('Use a whole number from 64 to 2048 for --optical-size.');
  }
  const pad = v.pad === undefined ? 0.1 : Number(v.pad);
  if (!Number.isFinite(pad) || pad < 0 || pad > 0.4) {
    throw new Error('Use a number from 0 to 0.4 for --pad.');
  }
  const edgeFadePx = v['edge-fade'] === undefined ? 0 : Number(v['edge-fade']);
  if (!Number.isFinite(edgeFadePx) || edgeFadePx < 0 || edgeFadePx > 32) {
    throw new Error('Use a number from 0 to 32 for --edge-fade.');
  }
  let pairInfo = null;
  if (v.pair !== undefined) {
    const resolvedPair = resolve(v.pair);
    if (!existsSync(resolvedPair)) {
      throw new Error(`--pair path not found: ${v.pair}`);
    }
    const isDir = statSync(resolvedPair).isDirectory();
    const baselinePngPath = isDir ? join(resolvedPair, 'cutout.png') : resolvedPair;
    if (!existsSync(baselinePngPath)) {
      throw new Error(`--pair baseline cutout not found: ${baselinePngPath}`);
    }
    const candidateJson = isDir
      ? join(resolvedPair, 'aperture.json')
      : (basename(resolvedPair) === 'cutout.png' ? join(dirname(resolvedPair), 'aperture.json') : null);
    pairInfo = {
      target: v.pair,
      baselinePngPath,
      baselineJsonPath: candidateJson && existsSync(candidateJson) ? candidateJson : null,
    };
  }
  const parseNums = (raw, size) => {
    const nums = raw.split(',').map(Number);
    if (nums.length !== size || nums.some((n) => !Number.isFinite(n) || n < 0 || n > 100)) {
      throw new Error(`Expected ${size} percent coordinates separated by commas.`);
    }
    return nums;
  };
  const box = parseNums(v.box ?? '0,0,100,100', 4);
  if (box[2] <= box[0] || box[3] <= box[1]) throw new Error('Give --box left,top,right,bottom in order.');
  const sample = v.sample ? parseNums(v.sample, 2) : undefined;
  const omit = (v.omit ?? []).slice(0, 64).map((raw) => parseNums(raw, 2));
  const floodMode = v.mode === 'room' ? 'studio' : v.mode;
  const opts = {
    mode: floodMode,
    box,
    fill,
    sample,
    omit,
    level: v.level === undefined ? undefined : Number(v.level),
    min: v.min === undefined ? 0.07 : Number(v.min),
    largest: Boolean(v.largest),
  };
  const paper = v.paper ? `#${v.paper.replace(/^#/, '').toLowerCase()}` : null;
  const alt = (v.alt ?? '').slice(0, 500);

  let sharpMod = null;
  try { sharpMod = (await import('sharp')).default; } catch { /* sharp optional */ }

  let data = null;
  let warnings = [];
  let backendUsed = 'flood';

  if (backend !== 'flood' && v.mode !== 'bottle' && sharpMod) {
    const srcInput = readFileSync(source);
    const meta = await sharpMod(srcInput, { limitInputPixels: 50_000_000 }).metadata();
    const swapped = (meta.orientation ?? 1) >= 5;
    const natW = (swapped ? meta.height : meta.width) ?? 1;
    const natH = (swapped ? meta.width : meta.height) ?? 1;
    if (!natW || !natH || natW * natH > 50_000_000) {
      throw new Error(`Could not decode image (must be readable and <= 50 MP): ${source}`);
    }
    const photoScale = Math.min(1, 2000 / Math.max(natW, natH));
    const photoW = Math.max(1, Math.round(natW * photoScale));
    const photoH = Math.max(1, Math.round(natH * photoScale));
    const photoWebpBuf = await sharpMod(srcInput, { limitInputPixels: 50_000_000 })
      .rotate()
      .resize(photoW, photoH, { fit: 'fill' })
      .webp({ quality: 94 })
      .toBuffer();
    const scale = Math.min(1, 1280 / Math.max(natW, natH));
    const workW = Math.max(1, Math.round(natW * scale));
    const workH = Math.max(1, Math.round(natH * scale));
    const webpBuf = workW === photoW && workH === photoH
      ? photoWebpBuf
      : await sharpMod(photoWebpBuf).resize(workW, workH, { fit: 'fill' }).webp({ quality: 92 }).toBuffer();

    const matting = await resolveApertureMatting({
      imageBuffer: webpBuf,
      mimeType: 'image/webp',
      width: workW,
      height: workH,
      backend,
      box,
      subject: v.subject ?? (alt || 'primary foreground subject'),
      installOnnx: Boolean(v['install-onnx']),
      strict: Boolean(v['strict-backend']),
      env: runtimeHooks.env ?? process.env,
      sharpMod,
      loaders: runtimeHooks.loaders ?? {},
    });
    warnings = [...(matting.warnings ?? [])];

    if (matting.ok && matting.maskDataUri) {
      backendUsed = matting.backendUsed;
      const rawWork = await sharpMod(webpBuf).ensureAlpha().raw().toBuffer();
      const edgeBg = estimateEdgeBackground({ width: workW, height: workH, data: rawWork });
      const derivedPaper = '#' + edgeBg.map((c) => Math.max(0, Math.min(255, Math.round(c))).toString(16).padStart(2, '0')).join('');
      const resolvedPaper = paper ?? derivedPaper;
      data = {
        w: photoW,
        h: photoH,
        src: `data:image/webp;base64,${photoWebpBuf.toString('base64')}`,
        mask: matting.maskDataUri,
        alt,
        paper: resolvedPaper,
        shape: null,
        report: {
          mode: v.mode ?? 'room',
          backend: backendUsed,
          backendRequested: backend,
          box,
          fill,
          largest: Boolean(v.largest),
          parts: matting.parts,
          bounds: matting.bounds,
          percent: matting.percent,
          paper: resolvedPaper,
          review: [],
        },
      };
    }
  }

  if (!data) {
    data = await withPictureLab(async (page, read) => {
      const { src } = await read(source);
      if (!src.startsWith('data:image/webp;base64,')) throw new Error('Browser did not return WebP canvas output.');
      const out = await page.evaluate(aperture, { src, options: opts });
      const shape = opts.mode === 'bottle' ? await bottle(page, out) : null;
      return { ...out, src, alt, paper: paper ?? out.report.paper, shape };
    });
    data.report.backend = 'flood';
    data.report.backendRequested = backend;
  }

  const js = `(${expose.toString()})();\n`;
  const { files } = plateFiles(data, plateCSS, js);
  if (data.shape) turnFiles(data, files);
  const photoBuf = Buffer.from(data.src.split(',')[1], 'base64');
  files['photo.webp'] = photoBuf;

  let refinement = null;
  if (data.report.bounds && data.report.percent < 100 && sharpMod) {
    const maskBuf = Buffer.from(data.mask.split(',')[1], 'base64');
    const maskMeta = await sharpMod(maskBuf).metadata();
    const mw = maskMeta.width ?? data.w;
    const mh = maskMeta.height ?? data.h;
    const srcRaw = await sharpMod(photoBuf).resize(mw, mh, { fit: 'fill' }).ensureAlpha().raw().toBuffer();
    const maskRaw = await sharpMod(maskBuf).resize(mw, mh, { fit: 'fill', kernel: 'nearest' }).ensureAlpha().raw().toBuffer();
    const alphaMask = new Uint8Array(mw * mh);
    for (let i = 0; i < mw * mh; i++) alphaMask[i] = maskRaw[i * 4 + 3];

    const refined = refineCutout(
      { width: mw, height: mh, data: srcRaw },
      alphaMask,
      {
        defringe: !v['no-defringe'],
        holeCheck: !v['no-hole-check'] && backendUsed === 'flood',
        contactShadow: Boolean(v['contact-shadow']),
        shadowSpill: Boolean(v['shadow-spill']),
        opticalSize,
        pad,
        edgeFadePx,
      },
    );
    const { cutout } = refined;
    files['cutout.png'] = await sharpMod(
      Buffer.from(cutout.data.buffer, cutout.data.byteOffset, cutout.data.byteLength),
      { raw: { width: cutout.width, height: cutout.height, channels: 4 } },
    ).png().toBuffer();

    let pairReport = null;
    if (pairInfo) {
      const baselineBuf = readFileSync(pairInfo.baselinePngPath);
      let diffStats;
      try {
        diffStats = await computeCutoutPairDiff(baselineBuf, files['cutout.png']);
      } catch (err) {
        if (!pairInfo.baselineJsonPath && /dimensions must match/i.test(err?.message || '')) {
          throw new Error(`${err.message} Pass a previous aperture cutout.png (or output folder), not an uncropped source photo.`);
        }
        throw err;
      }
      let haloDelta = diffStats.haloDelta;
      if (pairInfo.baselineJsonPath) {
        try {
          const baseMeta = JSON.parse(readFileSync(pairInfo.baselineJsonPath, 'utf8'));
          const baseHalo = baseMeta?.report?.haloScore;
          if (Number.isFinite(baseHalo)) {
            haloDelta = +(refined.haloScore - baseHalo).toFixed(2);
          }
        } catch { /* keep pixel-computed haloDelta */ }
      }
      files['cutout.pair.png'] = await buildPairStrip(baselineBuf, files['cutout.png'], diffStats);
      pairReport = {
        target: pairInfo.target,
        meanAlphaDiff: diffStats.meanAlphaDiff,
        changedAlphaPct: diffStats.changedAlphaPct,
        rmseRgb: diffStats.rmseRgb,
        haloDelta,
        pairStrip: 'cutout.pair.png',
      };
      data.report.pair = pairReport;
    }

    let checkStrip = null;
    if (!v['no-check-strip']) {
      const stripMaxW = 480;
      const stripScale = Math.min(1, stripMaxW / cutout.width);
      const sw = Math.max(1, Math.round(cutout.width * stripScale));
      const sh = Math.max(1, Math.round(cutout.height * stripScale));
      const stripSrc = stripScale < 1
        ? await sharpMod(files['cutout.png']).resize(sw, sh).ensureAlpha().raw().toBuffer()
        : cutout.data;
      const strip = buildCheckStrip({ width: sw, height: sh, data: stripSrc });
      files['cutout.check.png'] = await sharpMod(
        Buffer.from(strip.data.buffer, strip.data.byteOffset, strip.data.byteLength),
        { raw: { width: strip.width, height: strip.height, channels: 4 } },
      ).png().toBuffer();
      checkStrip = 'cutout.check.png';
    }

    data.report.haloScore = refined.haloScore;
    data.report.haloBefore = refined.haloBefore;
    data.report.holesDetected = refined.holesDetected;
    data.report.highlightsKept = refined.highlightsKept;
    data.report.edgeFadePx = refined.edgeFadePx;
    if (refined.scale !== null) {
      data.report.opticalSize = opticalSize;
      data.report.opticalScale = refined.scale;
      data.report.shadowClipped = refined.shadowClipped;
    }
    if (checkStrip) data.report.checkStrip = checkStrip;
    refinement = {
      haloScore: refined.haloScore,
      haloBefore: refined.haloBefore,
      holesDetected: refined.holesDetected,
      highlightsKept: refined.highlightsKept,
      edgeFadePx: refined.edgeFadePx,
      ...(pairReport ? { pair: pairReport } : {}),
      checkStrip,
    };
    files['use.txt'] += '\nInspect cutout.check.png on black, mid-grey and white before shipping cutout.png.\n';
  } else if (pairInfo) {
    throw new Error('--pair requires a non-empty cutout.png.');
  }

  files['aperture.json'] = JSON.stringify({ report: data.report, paper: data.paper, width: data.w, height: data.h, files: Object.keys(files) }, null, 2) + '\n';
  const outDir = v.out ?? join('audit', 'craft', 'aperture', v.mode ?? 'cutout');
  const written = writeOutFiles(outDir, files);
  return {
    tool: 'aperture',
    backendRequested: backend,
    backendUsed,
    folder: written.replaceAll('\\', '/'),
    ...(refinement ? refinement : {}),
    ...(warnings.length ? { warnings } : {}),
    files: Object.keys(files),
    json: v.json,
  };
}

export function runIso(args) {
  const { positionals, values: v } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      out: { type: 'string' },
      stroke: { type: 'string' },
      id: { type: 'string' },
      static: { type: 'boolean' },
      sheet: { type: 'boolean' },
      json: { type: 'boolean' },
    },
  });
  if (positionals.length !== 1) throw new Error('Provide one JSON spec path for `iso`.');
  const specPath = resolve(positionals[0]);
  if (!existsSync(specPath)) throw new Error(`Spec file not found: ${positionals[0]}`);
  let raw;
  try {
    raw = JSON.parse(readFileSync(specPath, 'utf8'));
  } catch (err) {
    throw new Error(`Invalid JSON in ${positionals[0]}: ${err.message}`);
  }
  const strokeWidth = v.stroke === undefined ? 1 : Number(v.stroke);
  if (!Number.isFinite(strokeWidth) || strokeWidth < 0.5 || strokeWidth > 4) {
    throw new Error('Use a number from 0.5 to 4 for --stroke.');
  }
  const animate = !v.static;
  const isSet = Array.isArray(raw);
  const entries = (isSet ? raw : [raw]).map((item) => (
    item && typeof item === 'object' && item.illustration
      ? item
      : { title: item?.subject ?? 'drawing', illustration: item }
  ));
  if (!entries.length) throw new Error('Spec array must contain at least one illustration.');

  const rendered = entries.map((entry, idx) => {
    const illustration = expandParts(entry.illustration);
    const errors = validateIllustration(illustration);
    if (errors.length) {
      throw new Error(`Invalid iso spec "${entry.title ?? `#${idx + 1}`}": ${errors.join('; ')}`);
    }
    const id = v.id
      ? `${v.id.replace(/[^a-zA-Z0-9_-]/g, '')}${isSet ? `-${idx}` : ''}`
      : hashIllustrationId(illustration, isSet ? `${idx}` : '');
    const svg = renderIllustration(illustration, { id, strokeWidth, animate });
    return { title: entry.title ?? illustration.subject, id, illustration, svg };
  });

  const files = {};
  if (!isSet && rendered.length === 1) {
    const name = `${slugify(basename(specPath, extname(specPath)))}.svg`;
    files[name] = rendered[0].svg;
  } else {
    rendered.forEach((r, idx) => {
      files[`${String(idx + 1).padStart(2, '0')}-${slugify(r.title)}.svg`] = r.svg;
    });
  }
  if (isSet || v.sheet) {
    files['index.html'] = renderReviewSheet(rendered);
  }
  const summary = rendered.map((r) => ({
    id: r.id,
    subject: r.illustration.subject,
    paths: r.illustration.paths.length,
    animated: animate,
  }));
  files['iso.json'] = JSON.stringify({ tool: 'iso', animated: animate, strokeWidth, items: summary, files: Object.keys(files) }, null, 2) + '\n';
  const outDir = v.out ?? join('audit', 'craft', 'iso', slugify(basename(specPath, extname(specPath))));
  const written = writeOutFiles(outDir, files);
  return { tool: 'iso', folder: written.replaceAll('\\', '/'), animated: animate, items: summary, files: Object.keys(files), json: v.json };
}

async function main() {
  const [tool, ...rest] = process.argv.slice(2);
  if (!tool || tool === '--help' || tool === '-h' || rest.includes('--help') || rest.includes('-h')) {
    console.log(usage());
    return;
  }
  let result;
  if (tool === 'sign') result = runSign(rest);
  else if (tool === 'gradient') result = await runGradient(rest);
  else if (tool === 'ink') result = await runInk(rest);
  else if (tool === 'layout') result = await runLayout(rest);
  else if (tool === 'aperture') result = await runAperture(rest);
  else if (tool === 'iso') result = runIso(rest);
  else throw new Error(`Unknown craft tool "${tool}". Use: sign, gradient, ink, layout, aperture, iso.`);
  const { json, ...summary } = result;
  console.log(json ? JSON.stringify(summary, null, 2) : `${tool}: wrote ${summary.files.length} file(s) to ${summary.folder}`);
  if (!json && summary.warnings?.length) {
    for (const w of summary.warnings) console.warn(`  note: ${w}`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href && existsSync(process.argv[1])) {
  main().catch((err) => {
    console.error(`design:craft: ${err.message}`);
    process.exitCode = 1;
  });
}
