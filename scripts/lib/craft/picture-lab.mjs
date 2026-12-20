// Offline image validation and Playwright canvas lab for scripts/design-craft.mjs.
// Uses Baseline's installed Playwright runtime and blocks all network requests inside the tab.
import { lstatSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { extname, join, resolve } from 'node:path';

const MAX_BYTES = 12 * 2 ** 20;
const MAX_PIXELS = 50e6;
const MIME_BY_EXT = new Map([
  ['jpg', 'jpeg'],
  ['jpeg', 'jpeg'],
  ['webp', 'webp'],
  ['avif', 'avif'],
  ['png', 'png'],
]);

export function validateLocalPicture(name) {
  if (typeof name !== 'string' || !name || name.includes('://') || /^[/\\]{2}/.test(name)) {
    throw new Error('Provide one local image file path (JPEG, PNG, WebP, or AVIF up to 12 MiB).');
  }
  const file = resolve(name);
  const mime = MIME_BY_EXT.get(extname(file).slice(1).toLowerCase());
  const stat = lstatSync(file, { throwIfNoEntry: false });
  if (!mime || !stat?.isFile() || !stat.size || stat.size > MAX_BYTES) {
    throw new Error(`Use a regular JPEG, PNG, WebP, or AVIF file up to 12 MiB: ${name}`);
  }
  return { file, mime };
}

export function isValidImageSignature(bytes, mime) {
  const match = (offset, ...codes) => codes.every((b, i) => bytes[offset + i] === b);
  return (
    (mime === 'jpeg' && match(0, 255, 216)) ||
    (mime === 'png' && match(0, 137, 80, 78, 71, 13, 10, 26, 10)) ||
    (mime === 'webp' && match(0, 82, 73, 70, 70) && match(8, 87, 69, 66, 80)) ||
    (mime === 'avif' && match(4, 102, 116, 121, 112))
  );
}

export function readPictureDataUri(name) {
  const { file, mime } = validateLocalPicture(name);
  const bytes = readFileSync(file);
  if (!isValidImageSignature(bytes, mime)) {
    throw new Error(`File signature does not match .${mime} format: ${name}`);
  }
  return `data:image/${mime};base64,${bytes.toString('base64')}`;
}

async function decodeNormalized(uri) {
  const image = new Image();
  image.src = uri;
  try {
    await image.decode();
  } catch {
    return null;
  }
  const w = image.naturalWidth;
  const h = image.naturalHeight;
  if (!w || !h || w * h > 50e6) return null;
  const scale = Math.min(1, 2000 / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w * scale));
  canvas.height = Math.max(1, Math.round(h * scale));
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  return { src: canvas.toDataURL('image/webp', 0.96), original: [w, h] };
}

function loadPlaywright() {
  for (const base of [join(process.cwd(), 'package.json'), import.meta.url]) {
    const require = createRequire(base);
    for (const mod of ['@playwright/test', 'playwright', 'playwright-core']) {
      try {
        return require(mod);
      } catch {
        // try next installed package
      }
    }
  }
  throw new Error('Playwright is not installed. Run npm install (or install @playwright/test + npx playwright install chromium).');
}

export async function withPictureLab(use) {
  const { chromium } = loadPlaywright();
  const browser = await chromium.launch({
    headless: true,
    args: ['--mute-audio', '--disable-extensions', '--disable-background-networking'],
  });
  try {
    const context = await browser.newContext({ offline: true });
    const page = await context.newPage();
    await page.route('**/*', (route) => {
      const url = route.request().url();
      if (url.startsWith('data:') || url.startsWith('blob:') || url === 'about:blank') return route.continue();
      return route.abort();
    });
    const read = async (file) => {
      const uri = readPictureDataUri(file);
      const still = await page.evaluate(decodeNormalized, uri);
      if (!still?.src) throw new Error(`Could not decode image (must be readable and <= ${MAX_PIXELS / 1e6} MP): ${file}`);
      return still;
    };
    return await use(page, read);
  } finally {
    await browser.close();
  }
}
