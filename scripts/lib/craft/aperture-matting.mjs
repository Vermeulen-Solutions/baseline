// On-demand foreground matting backends for `design:craft -- aperture` on real rooms / cluttered scenes.
// Keeps `package.json` and `npm ci` lean:
//   1. Lazy-loaded local ONNX matting (`@imgly/background-removal-node` from project or user cache dir)
//   2. Optional `GEMINI_API_KEY` segmentation (`gemini-2.5-flash` box_2d + grayscale probability mask)
//   3. Clean fallback to the offline flood-fill / chroma separator when neither is available.

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawnNpmSync } from '../../process-runner.mjs';

export const MATTING_BACKENDS = Object.freeze(['auto', 'onnx', 'gemini', 'flood']);
const ONNX_PACKAGE_NAME = '@imgly/background-removal-node';
const PINNED_ONNX_PKG = `${ONNX_PACKAGE_NAME}@1.4.5`;

export function resolveOnnxCacheDir(
  env = process.env,
  platform = process.platform,
  homeDir = os.homedir(),
) {
  const pathImpl = platform === 'win32' ? path.win32 : path.posix;
  const override = String(env?.BASELINE_ONNX_CACHE_DIR || '').trim();
  if (override) return pathImpl.resolve(override);
  if (platform === 'win32') {
    const localAppData = String(env?.LOCALAPPDATA || '').trim() || pathImpl.join(homeDir, 'AppData', 'Local');
    return pathImpl.join(localAppData, 'baseline-onnx');
  }
  return pathImpl.join(homeDir, '.cache', 'baseline-onnx');
}

function scrubSecret(message, secret) {
  const text = String(message || 'unknown matting error');
  if (!secret) return text;
  return text.split(secret).join('[REDACTED]');
}

export async function buildMattingMaskPayload(alphaMask, width, height, { box = [0, 0, 100, 100], sharpMod } = {}) {
  const L = Math.min(width, Math.max(0, Math.floor((width * box[0]) / 100)));
  const T = Math.min(height, Math.max(0, Math.floor((height * box[1]) / 100)));
  const R = Math.min(width, Math.ceil((width * box[2]) / 100));
  const B = Math.min(height, Math.ceil((height * box[3]) / 100));

  const clipped = new Uint8Array(width * height);
  let left = width;
  let right = 0;
  let top = height;
  let bottom = 0;
  let area = 0;

  for (let y = T; y < B; y += 1) {
    for (let x = L; x < R; x += 1) {
      const idx = y * width + x;
      const a = alphaMask[idx];
      if (a < 8) continue;
      clipped[idx] = a;
      if (a >= 32) {
        if (x < left) left = x;
        if (x + 1 > right) right = x + 1;
        if (y < top) top = y;
        if (y + 1 > bottom) bottom = y + 1;
        area += 1;
      }
    }
  }

  const bounds = area > 0
    ? [left / width, top / height, right / width, bottom / height].map((v) => Number(v.toFixed(6)))
    : null;
  const percent = Number(((100 * area) / Math.max(1, width * height)).toFixed(3));

  let maskDataUri = null;
  if (sharpMod) {
    const rgba = Buffer.alloc(width * height * 4);
    for (let i = 0; i < width * height; i += 1) {
      rgba[i * 4 + 3] = clipped[i];
    }
    const pngBuf = await sharpMod(rgba, {
      raw: { width, height, channels: 4 },
    }).png().toBuffer();
    maskDataUri = `data:image/png;base64,${pngBuf.toString('base64')}`;
  }

  return {
    alphaMask: clipped,
    bounds,
    percent,
    parts: bounds ? 1 : 0,
    maskDataUri,
  };
}

const ONNX_CHILD_SCRIPT = [
  "import { readFileSync, writeFileSync } from 'node:fs';",
  'const [entryUrl, publicPath, inPath, outPath, mime] = process.argv.slice(1);',
  'const rawMod = await import(entryUrl);',
  'const mod = rawMod.default ?? rawMod;',
  "const removeFn = typeof mod === 'function' ? mod : (typeof mod?.removeBackground === 'function' ? mod.removeBackground : null);",
  "if (!removeFn) { throw new Error('removeBackground function not exported by ONNX module'); }",
  'const inputBuf = readFileSync(inPath);',
  'const result = await removeFn(new Blob([inputBuf], { type: mime }), { publicPath });',
  'let outBuf;',
  'if (Buffer.isBuffer(result)) { outBuf = result; }',
  'else if (result instanceof Uint8Array) { outBuf = Buffer.from(result.buffer, result.byteOffset, result.byteLength); }',
  "else if (result && typeof result.arrayBuffer === 'function') { outBuf = Buffer.from(await result.arrayBuffer()); }",
  "else { throw new Error('ONNX matting returned an unsupported output buffer.'); }",
  'writeFileSync(outPath, outBuf);',
].join('\n');

export function ensureOnnxCachePackageJson(cacheDir) {
  mkdirSync(cacheDir, { recursive: true });
  const cachePkgJson = path.join(cacheDir, 'package.json');
  let pkg = { name: 'baseline-onnx-cache', private: true, version: '0.0.0' };
  if (existsSync(cachePkgJson)) {
    try {
      const parsed = JSON.parse(readFileSync(cachePkgJson, 'utf8'));
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        pkg = parsed;
      }
    } catch {}
  }
  const existingAllow =
    pkg.allowScripts && typeof pkg.allowScripts === 'object' && !Array.isArray(pkg.allowScripts)
      ? pkg.allowScripts
      : {};
  pkg.allowScripts = {
    ...existingAllow,
    'onnxruntime-node': true,
    sharp: true,
  };
  writeFileSync(cachePkgJson, JSON.stringify(pkg, null, 2) + '\n', 'utf8');
  return cachePkgJson;
}

export function computeOnnxModuleUrls(resolvedPath) {
  const entryUrl = pathToFileURL(resolvedPath).href;
  const entryDir = path.dirname(resolvedPath);
  const dirWithSep = entryDir.endsWith(path.sep) ? entryDir : entryDir + path.sep;
  const publicPath = pathToFileURL(dirWithSep).href;
  return { entryUrl, publicPath };
}

function tryResolveOnnxFromPkgJson(pkgJsonPath) {
  if (!existsSync(pkgJsonPath)) return null;
  try {
    const req = createRequire(pkgJsonPath);
    return req.resolve(ONNX_PACKAGE_NAME);
  } catch {
    return null;
  }
}

async function resolveOnnxEntryPath({ cacheDir, installOnnx = false, runInstall, env = process.env } = {}) {
  const localResolved = tryResolveOnnxFromPkgJson(path.join(process.cwd(), 'package.json'));
  if (localResolved) return localResolved;

  const cachePkgJson = path.join(cacheDir, 'package.json');
  const cachedResolved = tryResolveOnnxFromPkgJson(cachePkgJson);
  if (cachedResolved) return cachedResolved;

  if (!installOnnx) return null;

  ensureOnnxCachePackageJson(cacheDir);

  if (typeof runInstall === 'function') {
    await runInstall(cacheDir, PINNED_ONNX_PKG);
  } else {
    const res = spawnNpmSync(
      ['install', '--no-audit', '--no-fund', '--save-exact', '--prefix', cacheDir, PINNED_ONNX_PKG],
      { encoding: 'utf8', timeout: 180000, env },
    );
    if (res.error) {
      throw new Error(`On-demand ONNX install failed: ${res.error.message}`);
    }
    if (res.status !== 0) {
      const stderrTail = String(res.stderr || '')
        .trim()
        .split(/\r?\n/)
        .filter(Boolean)
        .slice(-4)
        .join(' | ');
      throw new Error(
        `On-demand ONNX install exited with status ${res.status}${stderrTail ? ` (${stderrTail})` : ''}`,
      );
    }
  }

  return tryResolveOnnxFromPkgJson(cachePkgJson);
}

async function decodeMattingOutputBuffer(outBuf, { width, height, box, sharpMod }) {
  const raw = await sharpMod(outBuf).resize(width, height, { fit: 'fill' }).ensureAlpha().raw().toBuffer();
  const alpha = new Uint8Array(width * height);
  for (let i = 0; i < width * height; i += 1) {
    alpha[i] = raw[i * 4 + 3];
  }
  const payload = await buildMattingMaskPayload(alpha, width, height, { box, sharpMod });
  if (!payload.bounds) {
    return { ok: false, available: true, reason: 'ONNX matting produced an empty foreground mask.' };
  }
  return { ok: true, backend: 'onnx', ...payload };
}

export async function tryOnnxMatting({
  imageBuffer,
  mimeType = 'image/webp',
  width,
  height,
  box = [0, 0, 100, 100],
  installOnnx = false,
  env = process.env,
  sharpMod,
  loadOnnxModule,
  runInstall,
} = {}) {
  if (!sharpMod) {
    return { ok: false, available: false, reason: 'sharp is required to decode ONNX matting masks.' };
  }
  const cacheDir = resolveOnnxCacheDir(env);

  // Fast in-process path when unit tests inject `loadOnnxModule`.
  if (typeof loadOnnxModule === 'function') {
    let mod = null;
    try {
      mod = await loadOnnxModule({ cacheDir, installOnnx });
    } catch (err) {
      return { ok: false, available: false, reason: `ONNX loader failed: ${err?.message || err}` };
    }
    const removeFn = typeof mod === 'function'
      ? mod
      : (typeof mod?.removeBackground === 'function' ? mod.removeBackground : null);
    if (!removeFn) {
      return {
        ok: false,
        available: false,
        reason: 'Local ONNX matting (@imgly/background-removal-node) is not installed; pass --install-onnx or set GEMINI_API_KEY.',
      };
    }
    try {
      const inputBlob = new Blob([imageBuffer], { type: mimeType });
      const result = await removeFn(inputBlob);
      let outBuf;
      if (Buffer.isBuffer(result)) {
        outBuf = result;
      } else if (result instanceof Uint8Array) {
        outBuf = Buffer.from(result.buffer, result.byteOffset, result.byteLength);
      } else if (result && typeof result.arrayBuffer === 'function') {
        outBuf = Buffer.from(await result.arrayBuffer());
      } else {
        return { ok: false, available: true, reason: 'ONNX matting returned an unsupported output buffer.' };
      }
      return await decodeMattingOutputBuffer(outBuf, { width, height, box, sharpMod });
    } catch (err) {
      return { ok: false, available: true, reason: `ONNX matting failed: ${err?.message || err}` };
    }
  }

  // Child-process isolated path: avoids sharp@0.32 vs sharp@0.35 libvips symbol clashes and frees ~300 MB ONNX RAM on exit.
  let resolvedPath = null;
  try {
    resolvedPath = await resolveOnnxEntryPath({ cacheDir, installOnnx, runInstall, env });
  } catch (err) {
    return { ok: false, available: false, reason: `ONNX loader failed: ${err?.message || err}` };
  }

  if (!resolvedPath) {
    return {
      ok: false,
      available: false,
      reason: 'Local ONNX matting (@imgly/background-removal-node) is not installed; pass --install-onnx or set GEMINI_API_KEY.',
    };
  }

  const { entryUrl, publicPath } = computeOnnxModuleUrls(resolvedPath);
  const tmpDir = mkdtempSync(path.join(os.tmpdir(), 'baseline-onnx-'));
  const tmpInPath = path.join(tmpDir, 'input.bin');
  const tmpOutPath = path.join(tmpDir, 'output.png');

  try {
    writeFileSync(tmpInPath, imageBuffer);
    const childRes = spawnSync(
      process.execPath,
      ['--input-type=module', '-e', ONNX_CHILD_SCRIPT, '--', entryUrl, publicPath, tmpInPath, tmpOutPath, mimeType],
      { encoding: 'utf8', timeout: 120000, maxBuffer: 16 * 1024 * 1024, env },
    );
    if (childRes.error) {
      return { ok: false, available: true, reason: `ONNX matting failed: ${childRes.error.message}` };
    }
    if (childRes.status !== 0 || !existsSync(tmpOutPath)) {
      const detail = String(childRes.stderr || '').trim().split(/\r?\n/).filter(Boolean).slice(-3).join(' | ');
      return {
        ok: false,
        available: true,
        reason: `ONNX matting failed: child exited with status ${childRes.status}${detail ? ` (${detail})` : ''}`,
      };
    }
    const outBuf = readFileSync(tmpOutPath);
    return await decodeMattingOutputBuffer(outBuf, { width, height, box, sharpMod });
  } catch (err) {
    return { ok: false, available: true, reason: `ONNX matting failed: ${err?.message || err}` };
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
}

function extractJsonBlock(rawText) {
  const trimmed = String(rawText || '').trim();
  if (!trimmed) return null;
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  try {
    return JSON.parse(candidate);
  } catch {
    const startArr = candidate.indexOf('[');
    const endArr = candidate.lastIndexOf(']');
    if (startArr >= 0 && endArr > startArr) {
      try { return JSON.parse(candidate.slice(startArr, endArr + 1)); } catch {}
    }
    return null;
  }
}

export async function tryGeminiSegmentation({
  imageBuffer,
  mimeType = 'image/webp',
  width,
  height,
  box = [0, 0, 100, 100],
  subject = 'primary foreground subject',
  env = process.env,
  fetchImpl = globalThis.fetch,
  sharpMod,
  model = 'gemini-2.5-flash',
} = {}) {
  const apiKey = String(env?.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    return { ok: false, available: false, reason: 'GEMINI_API_KEY is not set in the environment.' };
  }
  if (!sharpMod) {
    return { ok: false, available: false, reason: 'sharp is required to decode Gemini segmentation masks.' };
  }
  if (typeof fetchImpl !== 'function') {
    return { ok: false, available: false, reason: 'fetch is unavailable for Gemini segmentation.' };
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const cleanSubject = String(subject || 'primary foreground subject').replace(/[\r\n]+/g, ' ').trim().slice(0, 160);
  const prompt = `Give the segmentation masks for the ${cleanSubject}. Output a JSON list of segmentation masks where each entry contains the 2D bounding box in the key "box_2d", the segmentation mask in key "mask", and the text label in the key "label".`;

  try {
    const response = await fetchImpl(endpoint, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              {
                inlineData: {
                  mimeType,
                  data: Buffer.from(imageBuffer).toString('base64'),
                },
              },
              { text: prompt },
            ],
          },
        ],
        generationConfig: {
          temperature: 0,
          responseMimeType: 'application/json',
          thinkingConfig: { thinkingBudget: 0 },
        },
      }),
    });

    if (!response.ok) {
      return {
        ok: false,
        available: true,
        reason: `Gemini segmentation HTTP ${response.status}`,
      };
    }

    const payload = await response.json();
    const parts = payload?.candidates?.[0]?.content?.parts;
    const textPart = Array.isArray(parts) ? parts.map((p) => p?.text || '').join('\n') : '';
    const parsed = extractJsonBlock(textPart);
    const items = Array.isArray(parsed) ? parsed : (parsed && typeof parsed === 'object' ? [parsed] : []);

    const fullAlpha = new Uint8Array(width * height);
    let wroteAny = false;

    for (const item of items.slice(0, 4)) {
      if (!item || !Array.isArray(item.box_2d) || item.box_2d.length !== 4 || typeof item.mask !== 'string') continue;
      const [y0Norm, x0Norm, y1Norm, x1Norm] = item.box_2d.map(Number);
      if ([y0Norm, x0Norm, y1Norm, x1Norm].some((n) => !Number.isFinite(n))) continue;
      const x0 = Math.min(width - 1, Math.max(0, Math.round((x0Norm / 1000) * width)));
      const y0 = Math.min(height - 1, Math.max(0, Math.round((y0Norm / 1000) * height)));
      const x1 = Math.min(width, Math.max(x0 + 1, Math.round((x1Norm / 1000) * width)));
      const y1 = Math.min(height, Math.max(y0 + 1, Math.round((y1Norm / 1000) * height)));
      const boxW = x1 - x0;
      const boxH = y1 - y0;

      const b64 = item.mask.includes(',') ? item.mask.split(',')[1] : item.mask;
      const maskBuf = Buffer.from(b64.trim(), 'base64');
      if (!maskBuf.length) continue;

      const maskRaw = await sharpMod(maskBuf).resize(boxW, boxH, { fit: 'fill' }).ensureAlpha().raw().toBuffer();
      let minA = 255;
      let maxA = 0;
      for (let i = 0; i < boxW * boxH; i += 1) {
        const a = maskRaw[i * 4 + 3];
        if (a < minA) minA = a;
        if (a > maxA) maxA = a;
      }
      // Gemini 2.5 segmentation masks encode foreground probability in grayscale luminance with opaque A=255.
      const useAlphaChannel = minA < 250 && maxA > 5;

      for (let my = 0; my < boxH; my += 1) {
        for (let mx = 0; mx < boxW; mx += 1) {
          const srcIdx = (my * boxW + mx) * 4;
          const val = useAlphaChannel ? maskRaw[srcIdx + 3] : maskRaw[srcIdx];
          const dstIdx = (y0 + my) * width + (x0 + mx);
          if (val > fullAlpha[dstIdx]) {
            fullAlpha[dstIdx] = val;
            if (val >= 32) wroteAny = true;
          }
        }
      }
    }

    if (!wroteAny) {
      return { ok: false, available: true, reason: 'Gemini segmentation returned no non-empty foreground mask.' };
    }

    const maskPayload = await buildMattingMaskPayload(fullAlpha, width, height, { box, sharpMod });
    if (!maskPayload.bounds) {
      return { ok: false, available: true, reason: 'Gemini segmentation mask fell outside --box.' };
    }
    return { ok: true, backend: 'gemini', ...maskPayload };
  } catch (err) {
    return {
      ok: false,
      available: true,
      reason: `Gemini segmentation failed: ${scrubSecret(err?.message || err, apiKey)}`,
    };
  }
}

export async function resolveApertureMatting({
  imageBuffer,
  mimeType = 'image/webp',
  width,
  height,
  backend = 'auto',
  box = [0, 0, 100, 100],
  subject = 'primary foreground subject',
  installOnnx = false,
  strict = false,
  env = process.env,
  sharpMod,
  loaders = {},
} = {}) {
  if (!MATTING_BACKENDS.includes(backend)) {
    throw new Error(`Invalid --backend "${backend}". Use: ${MATTING_BACKENDS.join(', ')}.`);
  }
  if (backend === 'flood') {
    return { ok: false, backendRequested: 'flood', backendUsed: 'flood', warnings: [] };
  }

  const warnings = [];

  if (backend === 'auto' || backend === 'onnx') {
    const onnxRes = await tryOnnxMatting({
      imageBuffer,
      mimeType,
      width,
      height,
      box,
      installOnnx,
      env,
      sharpMod,
      loadOnnxModule: loaders.loadOnnxModule,
      runInstall: loaders.runInstall,
    });
    if (onnxRes.ok) {
      return { ...onnxRes, backendRequested: backend, backendUsed: 'onnx', warnings };
    }
    if (strict && backend === 'onnx') {
      throw new Error(onnxRes.reason);
    }
    warnings.push(onnxRes.reason);
    if (backend === 'onnx') {
      warnings.push('Falling back to offline flood-fill cutout.');
      return { ok: false, backendRequested: backend, backendUsed: 'flood', warnings };
    }
  }

  if (backend === 'auto' || backend === 'gemini') {
    const geminiRes = await tryGeminiSegmentation({
      imageBuffer,
      mimeType,
      width,
      height,
      box,
      subject,
      env,
      fetchImpl: loaders.fetchImpl ?? globalThis.fetch,
      sharpMod,
      model: loaders.geminiModel,
    });
    if (geminiRes.ok) {
      return { ...geminiRes, backendRequested: backend, backendUsed: 'gemini', warnings };
    }
    if (strict && backend === 'gemini') {
      throw new Error(geminiRes.reason);
    }
    warnings.push(geminiRes.reason);
  }

  warnings.push('Falling back to offline flood-fill cutout.');
  return { ok: false, backendRequested: backend, backendUsed: 'flood', warnings };
}
