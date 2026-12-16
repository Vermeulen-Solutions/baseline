#!/usr/bin/env node
// Draw numbered boxes on a screenshot, so a review note can point at "1", "2" instead of describing
// where on the page a problem sits.
//
//   node scripts/annotate-shot.mjs <in.png> --out <out.png> --box x1,y1,x2,y2[,label] [--box …]
//   node scripts/annotate-shot.mjs <in.png> --out <out.png> --boxes boxes.json
//
// boxes.json holds an array of { x1, y1, x2, y2, label } corners, or of { x, y, width, height, label }
// rectangles as returned by getBoundingClientRect() or a Playwright locator's boundingBox(). Values are
// image pixels: multiply CSS pixels by the device scale factor of the capture first.
// Boxes are clamped to the image; an inverted or empty box (x2 <= x1 or y2 <= y1), or one that lies
// wholly outside the image, is refused. Each box gets a numbered badge (with its label) above it, or
// inside its top edge when there is no room above, and kept within the right edge of the image.
// Uses the installed sharp with an SVG overlay; the output has the input's dimensions.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const usage = 'Usage: node scripts/annotate-shot.mjs <in.png> --out <out.png> (--box x1,y1,x2,y2[,label] [--box …] | --boxes boxes.json) [--color #d61f69]';
const LABEL_LIMIT = 80;

const finite = (value, name, index) => {
  const number = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  if (typeof number !== 'number' || !Number.isFinite(number)) throw Error(`Box ${index}: ${name} must be a number, got ${JSON.stringify(value)}`);
  return number;
};

/** { x1, y1, x2, y2, label } or { x, y, width, height, label } -> corners. Refuses inverted or empty boxes. */
export function normalizeBox(input, index = 1) {
  if (!input || typeof input !== 'object') throw Error(`Box ${index}: expected an object with x1,y1,x2,y2 or x,y,width,height`);
  const corners = ['x1', 'y1', 'x2', 'y2'].every(key => input[key] !== undefined);
  const rect = ['x', 'y', 'width', 'height'].every(key => input[key] !== undefined);
  if (!corners && !rect) throw Error(`Box ${index}: expected x1,y1,x2,y2 or x,y,width,height`);
  let x1, y1, x2, y2;
  if (corners) [x1, y1, x2, y2] = ['x1', 'y1', 'x2', 'y2'].map(key => finite(input[key], key, index));
  else {
    const [x, y, width, height] = ['x', 'y', 'width', 'height'].map(key => finite(input[key], key, index));
    [x1, y1, x2, y2] = [x, y, x + width, y + height];
  }
  if (x2 <= x1 || y2 <= y1) throw Error(`Box ${index} is inverted or empty (${x1},${y1} to ${x2},${y2}): x2 must be greater than x1 and y2 greater than y1`);
  const label = input.label === undefined || input.label === null ? '' : String(input.label).trim();
  return { x1, y1, x2, y2, label };
}

/** "x1,y1,x2,y2[,label]" (the label may itself contain commas). */
export function parseBoxArgument(value, index = 1) {
  const parts = String(value).split(',');
  if (parts.length < 4) throw Error(`--box takes x1,y1,x2,y2[,label]; got "${value}"`);
  const [x1, y1, x2, y2] = parts;
  return normalizeBox({ x1, y1, x2, y2, label: parts.slice(4).join(',') }, index);
}

/** Clamp a normalized box to a width x height image; refuses a box that lies wholly outside it. */
export function clampBox(box, width, height, index = 1) {
  const clamp = (value, max) => Math.min(Math.max(Math.round(value), 0), max);
  const clamped = { ...box, x1: clamp(box.x1, width), y1: clamp(box.y1, height), x2: clamp(box.x2, width), y2: clamp(box.y2, height) };
  if (clamped.x2 <= clamped.x1 || clamped.y2 <= clamped.y1) throw Error(`Box ${index} (${box.x1},${box.y1} to ${box.x2},${box.y2}) lies outside the ${width}x${height} image`);
  return clamped;
}

/** Text drawn in a badge: the number, then the label when there is one. */
export function badgeText(number, label = '') {
  const text = String(label).replace(/\s+/g, ' ').trim();
  const short = text.length > LABEL_LIMIT ? `${text.slice(0, LABEL_LIMIT - 1)}…` : text;
  return short ? `${number} ${short}` : String(number);
}

/** Size of the type, stroke and badge for an image, so marks stay legible on large captures. */
export function overlayMetrics(width, height) {
  const fontSize = Math.min(Math.max(Math.round(Math.min(width, height) / 40), 12), 28);
  return { fontSize, stroke: Math.max(2, Math.round(fontSize / 6)), padding: Math.round(fontSize / 3), badgeHeight: Math.round(fontSize * 1.5) };
}

/**
 * Where a badge goes: above the box, or inside its top edge when the box touches the image top
 * (no room above); shifted left to stay inside the right edge, never left of 0.
 */
export function badgePlacement(box, { width, badgeWidth, badgeHeight }) {
  const inside = box.y1 - badgeHeight < 0;
  const y = inside ? box.y1 : box.y1 - badgeHeight;
  const x = Math.max(0, Math.min(box.x1, width - badgeWidth));
  return { x, y, inside };
}

/** Escape text for an SVG text node or attribute, dropping characters XML cannot hold. */
export function escapeXml(value) {
  return String(value)
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

/** One SVG the size of the image: an outline per clamped box and a numbered badge for each. */
export function buildOverlaySvg(boxes, width, height, { color = '#d61f69' } = {}) {
  if (!/^#[0-9a-f]{3,8}$/i.test(color)) throw Error(`--color takes a hex colour such as #d61f69; got "${color}"`);
  const { fontSize, stroke, padding, badgeHeight } = overlayMetrics(width, height);
  const marks = boxes.map((box, index) => {
    const text = badgeText(index + 1, box.label);
    const badgeWidth = Math.ceil(text.length * fontSize * 0.62) + padding * 2;
    const place = badgePlacement(box, { width, badgeWidth, badgeHeight });
    const inset = stroke / 2;
    return [
      `<rect x="${box.x1 + inset}" y="${box.y1 + inset}" width="${Math.max(box.x2 - box.x1 - stroke, 1)}" height="${Math.max(box.y2 - box.y1 - stroke, 1)}" fill="none" stroke="${color}" stroke-width="${stroke}"/>`,
      `<rect x="${place.x}" y="${place.y}" width="${badgeWidth}" height="${badgeHeight}" fill="${color}"/>`,
      `<text x="${place.x + padding}" y="${place.y + Math.round(badgeHeight * 0.72)}" font-family="Arial, Helvetica, sans-serif" font-size="${fontSize}" font-weight="700" fill="#ffffff">${escapeXml(text)}</text>`,
    ].join('');
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${marks.join('')}</svg>`;
}

/** Boxes from a JSON file's parsed value: an array of boxes, { boxes: [...] }, or a single box. */
export function boxesFromJson(value) {
  const list = Array.isArray(value) ? value : Array.isArray(value?.boxes) ? value.boxes : [value];
  return list.map((box, index) => normalizeBox(box, index + 1));
}

export function parseArgs(argv) {
  const out = { input: null, out: null, boxes: [], boxesFile: null, color: '#d61f69' };
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i];
    const value = () => { const v = argv[++i]; if (v === undefined || v.startsWith('--')) throw Error(`Missing value for ${flag}`); return v; };
    if (flag === '--help' || flag === '-h') out.help = true;
    else if (flag === '--out') out.out = value();
    else if (flag === '--box') out.boxes.push(parseBoxArgument(value(), out.boxes.length + 1));
    else if (flag === '--boxes') out.boxesFile = value();
    else if (flag === '--color') out.color = value();
    else if (flag.startsWith('--')) throw Error(`Unknown option: ${flag}`);
    else if (out.input === null) out.input = flag;
    else throw Error(`Unexpected argument: ${flag}`);
  }
  if (out.help) return out;
  if (!out.input) throw Error('Give the input screenshot');
  if (!out.out) throw Error('--out <out.png> is required');
  if (!out.boxes.length && !out.boxesFile) throw Error('Give at least one --box or a --boxes file');
  if (path.resolve(out.input) === path.resolve(out.out)) throw Error('--out must differ from the input: the original screenshot is kept');
  return out;
}

/** Composite the boxes onto the input image and write the output; returns the dimensions and clamped boxes. */
export async function annotateShot({ input, output, boxes, color = '#d61f69' }) {
  if (!boxes?.length) throw Error('Give at least one box');
  if (typeof input === 'string' && typeof output === 'string' && path.resolve(input) === path.resolve(output)) throw Error('The output must differ from the input');
  const { default: sharp } = await import('sharp');
  const image = sharp(input);
  const { width, height } = await image.metadata();
  if (!width || !height) throw Error('Cannot read the image dimensions');
  const clamped = boxes.map((box, index) => clampBox(normalizeBox(box, index + 1), width, height, index + 1));
  const svg = buildOverlaySvg(clamped, width, height, { color });
  const pipeline = image.composite([{ input: Buffer.from(svg), top: 0, left: 0 }]).png();
  const result = output ? await pipeline.toFile(output) : { buffer: await pipeline.toBuffer() };
  return { width, height, boxes: clamped, ...(result.buffer ? { buffer: result.buffer } : {}) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try {
    const options = parseArgs(process.argv.slice(2));
    if (options.help) console.log(usage);
    else {
      const boxes = [...options.boxes, ...(options.boxesFile ? boxesFromJson(JSON.parse(readFileSync(options.boxesFile, 'utf8'))) : [])];
      const result = await annotateShot({ input: options.input, output: options.out, boxes, color: options.color });
      console.log(`${options.out}: ${result.boxes.length} box(es) on ${result.width}x${result.height}`);
      result.boxes.forEach((box, index) => console.log(`  ${index + 1}  ${box.x1},${box.y1} to ${box.x2},${box.y2}${box.label ? `  ${box.label}` : ''}`));
    }
  } catch (error) { console.error(`${error.message}\n${usage}`); process.exitCode = 1; }
}
