#!/usr/bin/env node
// Short motion clips for design reviews on surfaces that accept images only:
// records a real route with headless Chromium and converts it to a GIF/MP4/WebM,
// and/or composites an annotated PNG filmstrip contact sheet (works without ffmpeg).
//
//   npm run record:motion -- --base http://127.0.0.1:4321 --route / --out ../evidence/hero.gif
//   npm run record:motion -- --base http://127.0.0.1:4321 --route / --wheel --out ../evidence/scroll.mp4
//   npm run record:motion -- --base http://127.0.0.1:4321 --route / --wheel --filmstrip ../evidence/scroll-strip.png
//   npm run record:motion -- --base http://127.0.0.1:4321 --route / --css concept.css --speed 4 --out hero-4x.gif
//
// --speed multiplies CSS animation playback (via the DevTools Animation domain) and GSAP
// globalTimeline.timeScale so a slow loop fits a short clip; label such clips honestly ("4x faster").
// --wheel drives a real page.mouse.wheel(0, dy) sweep from top to bottom. --skip sets seconds trimmed
// from the start (defaults to 0 for opening arrivals and --wheel, 0.8 otherwise). --scroll positions
// the page first; --click presses controls; --navigate clicks a link after a second; --back returns
// by history two seconds after arrival. Needs ffmpeg on PATH for GIF/MP4; without it the WebM is kept.
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, existsSync, unlinkSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { msysToNative, reachableBase } from './capture-routes.mjs';

export function parseArgs(argv) {
  const out = {
    route: '/',
    width: 1280,
    height: 720,
    seconds: 6,
    speed: 1,
    scroll: 0,
    fps: 12,
    gifWidth: 720,
    css: [],
    click: [],
    navigate: null,
    back: false,
    wheel: false,
    path: null,
    skip: 0,
    skipSet: false,
    filmstrip: null,
    filmstripFrames: 8,
  };
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i], value = () => { const v = argv[++i]; if (v === undefined || v.startsWith('--')) throw Error('Missing value for ' + flag); return v; };
    if (flag === '--help' || flag === '-h') out.help = true;
    else if (flag === '--base') out.base = value();
    else if (flag === '--route') out.route = value();
    else if (flag === '--out') out.out = msysToNative(value());
    else if (flag === '--filmstrip') out.filmstrip = msysToNative(value());
    else if (flag === '--filmstrip-frames') out.filmstripFrames = Number(value());
    else if (flag === '--wheel') out.wheel = true;
    else if (flag === '--path') out.path = value().trim();
    else if (flag === '--skip') { out.skip = Number(value()); out.skipSet = true; }
    else if (flag === '--css') out.css = value().split(',').map(s => msysToNative(s.trim())).filter(Boolean);
    else if (flag === '--click') out.click = value().split(',').map(s => s.trim()).filter(Boolean);
    else if (flag === '--navigate') out.navigate = value().trim();
    else if (flag === '--back') out.back = true;
    else if (flag === '--fps') { out.fps = Number(value()); out.fpsSet = true; }
    else if (['--width', '--height', '--seconds', '--speed', '--scroll', '--gif-width'].includes(flag)) out[flag.slice(2).replace(/-(\w)/g, (_, c) => c.toUpperCase())] = Number(value());
    else throw Error('Unknown option: ' + flag);
  }
  if (out.help) return out;
  if (!out.base || !/^https?:\/\//.test(out.base)) throw Error('--base must be an http(s) origin, for example http://127.0.0.1:4321');
  if (/^[A-Za-z]:[\\/]/.test(out.route)) throw Error(`Route "${out.route}" looks like a Windows path: Git Bash converted it. Re-run with MSYS_NO_PATHCONV=1.`);
  if (!out.route.startsWith('/')) throw Error('--route must start with /');
  if (!out.out && !out.filmstrip) throw Error('--out <file.gif|file.webm|file.mp4> (or --filmstrip <file.png>) is required');
  if (out.out && !/\.(gif|webm|mp4)$/i.test(out.out)) throw Error('--out <file.gif|file.webm|file.mp4> is required');
  if (out.filmstrip && !/\.png$/i.test(out.filmstrip)) throw Error('--filmstrip must point to a .png file');
  for (const file of out.css) if (!existsSync(file)) throw Error(`--css file not found: ${file}`);
  if (!(out.seconds > 0 && out.seconds <= 30)) throw Error('--seconds must be between 0 and 30');
  if (out.back && !out.navigate) throw Error('--back needs --navigate: it returns from the page the clip navigated to');
  if (out.wheel && out.path) throw Error('Cannot combine --path with --wheel');
  if (out.path !== null) parsePathSpec(out.path);
  if (!(out.speed >= 0.25 && out.speed <= 16)) throw Error('--speed must be between 0.25 and 16');
  if (out.skipSet && (!Number.isFinite(out.skip) || out.skip < 0 || out.skip > 30)) throw Error('--skip must be a number between 0 and 30');
  if (!Number.isInteger(out.filmstripFrames) || out.filmstripFrames < 2 || out.filmstripFrames > 24) throw Error('--filmstrip-frames must be an integer between 2 and 24');
  for (const key of ['width', 'height', 'fps', 'gifWidth']) if (!Number.isInteger(out[key]) || out[key] < 1) throw Error(`--${key} must be a positive integer`);
  if (!Number.isInteger(out.scroll) || out.scroll < 0) throw Error('--scroll must be a non-negative integer');
  if (!out.skipSet) {
    // Opening arrivals (top of page, no pre-scroll/click/navigation), --wheel, and --path start at 0s.
    const isOpeningArrival = out.scroll === 0 && !out.navigate && out.click.length === 0;
    out.skip = (out.wheel || out.path || isOpeningArrival) ? 0 : 0.8;
  }
  return out;
}

export function parsePathSpec(raw) {
  if (typeof raw !== 'string' || !raw.trim()) {
    throw Error('--path requires a preset ("linear" | "scrub"), progress list ("0,25,60,100"), or keyframes ("0:0,50:40,100:100").');
  }
  const clean = raw.trim().toLowerCase();
  if (clean === 'linear') return [{ t: 0, pct: 0 }, { t: 1, pct: 100 }];
  if (clean === 'scrub') return [{ t: 0, pct: 0 }, { t: 0.25, pct: 25 }, { t: 0.5, pct: 50 }, { t: 0.75, pct: 75 }, { t: 1, pct: 100 }];

  const parts = raw.split(',').map(s => s.trim());
  if (parts.length < 2 || parts.some(p => !p)) {
    throw Error(`Invalid --path "${raw}": provide at least two comma-separated stops.`);
  }
  const hasColon = parts.some(p => p.includes(':'));
  if (hasColon && !parts.every(p => p.includes(':'))) {
    throw Error(`Invalid --path "${raw}": cannot mix plain percentages with timePct:scrollPct keyframes.`);
  }

  if (!hasColon) {
    const stops = parts.map((token, index) => {
      if (!/^-?(?:\d+\.?\d*|\.\d+)$/.test(token)) {
        throw Error(`Invalid --path percentage "${token}".`);
      }
      const pct = Number(token);
      if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
        throw Error(`Invalid --path percentage "${token}": must be between 0 and 100.`);
      }
      return { t: +(index / (parts.length - 1)).toFixed(6), pct };
    });
    return stops;
  }

  const keyframes = parts.map((token) => {
    const pair = token.split(':').map(s => s.trim());
    if (pair.length !== 2 || !/^-?(?:\d+\.?\d*|\.\d+)$/.test(pair[0]) || !/^-?(?:\d+\.?\d*|\.\d+)$/.test(pair[1])) {
      throw Error(`Invalid --path keyframe "${token}": expected timePct:scrollPct.`);
    }
    const timePct = Number(pair[0]);
    const scrollPct = Number(pair[1]);
    if (!Number.isFinite(timePct) || timePct < 0 || timePct > 100 || !Number.isFinite(scrollPct) || scrollPct < 0 || scrollPct > 100) {
      throw Error(`Invalid --path keyframe "${token}": values must be between 0 and 100.`);
    }
    return { t: +(timePct / 100).toFixed(6), pct: scrollPct };
  });

  keyframes.sort((a, b) => a.t - b.t);
  for (let i = 1; i < keyframes.length; i += 1) {
    if (keyframes[i].t === keyframes[i - 1].t && keyframes[i].pct !== keyframes[i - 1].pct) {
      throw Error(`Invalid --path "${raw}": conflicting scroll values at t=${Math.round(keyframes[i].t * 100)}%.`);
    }
  }
  return keyframes;
}

export function computeSteppedPathStops(spec, { totalFrames, seconds = 1 } = {}) {
  const keyframes = typeof spec === 'string' ? parsePathSpec(spec) : spec;
  if (!Array.isArray(keyframes) || keyframes.length < 2) {
    throw Error('Path stops require at least two keyframes.');
  }
  const frames = Math.max(2, Math.round(Number(totalFrames) || 2));
  const durationSec = Number.isFinite(Number(seconds)) && Number(seconds) > 0 ? Number(seconds) : 1;
  const stops = [];
  for (let frame = 0; frame < frames; frame += 1) {
    const t = frame / (frames - 1);
    let pct;
    if (t <= keyframes[0].t) {
      pct = keyframes[0].pct;
    } else if (t >= keyframes[keyframes.length - 1].t) {
      pct = keyframes[keyframes.length - 1].pct;
    } else {
      pct = keyframes[keyframes.length - 1].pct;
      for (let i = 0; i < keyframes.length - 1; i += 1) {
        const k0 = keyframes[i];
        const k1 = keyframes[i + 1];
        if (t >= k0.t && t <= k1.t) {
          const span = k1.t - k0.t;
          const u = span > 0 ? (t - k0.t) / span : 0;
          pct = k0.pct + (k1.pct - k0.pct) * u;
          break;
        }
      }
    }
    stops.push({
      frame,
      t: +t.toFixed(6),
      timeSec: +(t * durationSec).toFixed(4),
      progressPct: +pct.toFixed(3),
    });
  }
  return stops;
}

export function ffmpegArgs(input, output, { fps, gifWidth, skip = 0.8, seconds }) {
  return ['-y', '-loglevel', 'error', '-ss', String(skip), '-t', String(seconds), '-i', input,
    '-vf', `fps=${fps},scale=${gifWidth}:-1:flags=lanczos,split[s0][s1];[s0]palettegen=max_colors=128[p];[s1][p]paletteuse=dither=bayer`, output];
}

/** Sibling temporary path preserving the output extension so ffmpeg selects the right muxer while writes stay atomic. */
export function partPathFor(outputPath) {
  const resolved = path.resolve(outputPath);
  const ext = path.extname(resolved);
  const base = path.basename(resolved, ext);
  return path.join(path.dirname(resolved), `.${base}.part${ext}`);
}

export function mp4Args(input, output, { fps = 30, skip = 0.8, seconds }) {
  return ['-y', '-loglevel', 'error', '-ss', String(skip), '-t', String(seconds), '-i', input,
    '-vf', `fps=${fps},scale=trunc(iw/2)*2:trunc(ih/2)*2`,
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', '-movflags', '+faststart', '-an', output];
}

/** Pure contact-sheet geometry for --filmstrip PNG compositing. */
export function filmstripLayout(frameCount, { thumbWidth = 360, thumbHeight = 202, columns = 4, padding = 16, gap = 14, labelHeight = 26, headerHeight = 40 } = {}) {
  const count = Math.max(1, Number(frameCount) || 1);
  const cols = Math.max(1, Math.min(columns, count));
  const rows = Math.ceil(count / cols);
  const cellHeight = thumbHeight + labelHeight;
  const width = padding * 2 + cols * thumbWidth + (cols - 1) * gap;
  const height = headerHeight + padding * 2 + rows * cellHeight + (rows - 1) * gap;
  const cells = [];
  for (let i = 0; i < count; i += 1) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    cells.push({
      index: i,
      x: padding + col * (thumbWidth + gap),
      y: headerHeight + padding + row * (cellHeight + gap),
      width: thumbWidth,
      height: thumbHeight,
      labelY: headerHeight + padding + row * (cellHeight + gap) + thumbHeight + 17,
    });
  }
  return { width, height, cols, rows, headerHeight, thumbWidth, thumbHeight, cells };
}

/** Verify encoded media timing and stream presence with ffprobe; skips gracefully when ffprobe is unavailable. */
export function probeOutput(filePath, { run = spawnSync } = {}) {
  const probe = run('ffprobe', [
    '-v', 'error',
    '-show_entries', 'format=duration',
    '-show_entries', 'stream=codec_name,width,height,nb_frames',
    '-of', 'json',
    filePath,
  ], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  if (probe?.error) {
    return { verified: false, skipped: true, reason: `ffprobe unavailable (${probe.error.code || probe.error.message}); post-encode verification skipped.` };
  }
  if (probe.status !== 0) {
    return { verified: false, skipped: false, reason: `ffprobe rejected ${path.basename(filePath)}: ${(probe.stderr || '').trim() || `exit ${probe.status}`}` };
  }
  let parsed;
  try { parsed = JSON.parse(probe.stdout || '{}'); } catch {
    return { verified: false, skipped: false, reason: 'ffprobe returned unreadable JSON.' };
  }
  const stream = Array.isArray(parsed.streams) ? parsed.streams[0] : null;
  if (!stream || !(Number(stream.width) > 0) || !(Number(stream.height) > 0)) {
    return { verified: false, skipped: false, reason: `ffprobe found no valid video stream in ${path.basename(filePath)}.` };
  }
  const duration = parsed.format?.duration !== undefined ? Number(parsed.format.duration) : null;
  if (duration !== null && (!Number.isFinite(duration) || duration <= 0)) {
    return { verified: false, skipped: false, reason: `ffprobe reported invalid duration (${parsed.format.duration}) for ${path.basename(filePath)}.` };
  }
  return {
    verified: true,
    skipped: false,
    codec: stream.codec_name ?? null,
    width: Number(stream.width),
    height: Number(stream.height),
    duration,
    nbFrames: stream.nb_frames !== undefined && stream.nb_frames !== 'N/A' ? Number(stream.nb_frames) : null,
  };
}

function moveFileAtomically(src, dest) {
  const part = partPathFor(dest);
  try {
    try { renameSync(src, part); } catch (error) {
      if (error?.code !== 'EXDEV') throw error;
      copyFileSync(src, part);
    }
    renameSync(part, dest);
  } catch (error) {
    try { if (existsSync(part)) unlinkSync(part); } catch {}
    throw error;
  }
}

async function renderFilmstripPng(browser, frames, { title, outPath, viewportWidth, viewportHeight }) {
  const aspect = viewportHeight / Math.max(1, viewportWidth);
  const thumbWidth = 360;
  const thumbHeight = Math.max(120, Math.round(thumbWidth * aspect));
  const layout = filmstripLayout(frames.length, { thumbWidth, thumbHeight });
  const sheetCtx = await browser.newContext({ viewport: { width: layout.width, height: layout.height }, deviceScaleFactor: 1 });
  const sheetPage = await sheetCtx.newPage();
  try {
    const payload = frames.map((f) => ({
      label: f.label,
      dataUrl: `data:image/png;base64,${f.buffer.toString('base64')}`,
    }));
    const pngBase64 = await sheetPage.evaluate(async ({ layout, title, items }) => {
      const canvas = document.createElement('canvas');
      canvas.width = layout.width;
      canvas.height = layout.height;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#111215';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#1c1e24';
      ctx.fillRect(0, 0, canvas.width, layout.headerHeight);
      ctx.fillStyle = '#f4f4f5';
      ctx.font = '600 14px system-ui, -apple-system, sans-serif';
      ctx.fillText(title, 16, 25);

      for (let i = 0; i < items.length; i += 1) {
        const cell = layout.cells[i];
        const img = new Image();
        await new Promise((resolve, reject) => {
          img.onload = resolve;
          img.onerror = reject;
          img.src = items[i].dataUrl;
        });
        ctx.drawImage(img, cell.x, cell.y, cell.width, cell.height);
        ctx.strokeStyle = 'rgba(255,255,255,0.16)';
        ctx.lineWidth = 1;
        ctx.strokeRect(cell.x + 0.5, cell.y + 0.5, cell.width - 1, cell.height - 1);
        ctx.fillStyle = '#d4d4d8';
        ctx.font = '500 12px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.fillText(items[i].label, cell.x, cell.labelY);
      }
      return canvas.toDataURL('image/png').replace(/^data:image\/png;base64,/, '');
    }, { layout, title, items: payload });

    mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true });
    writeFileSync(outPath, Buffer.from(pngBase64, 'base64'));
  } finally {
    await sheetCtx.close();
  }
}

async function scalePlaybackSpeed(context, page, speed) {
  if (speed === 1) return;
  const cdp = await context.newCDPSession(page);
  await cdp.send('Animation.enable');
  await cdp.send('Animation.setPlaybackRate', { playbackRate: speed });
  await page.evaluate((s) => {
    window.__baselineMotion?.gsap?.globalTimeline?.timeScale?.(s);
    window.gsap?.globalTimeline?.timeScale?.(s);
  }, speed);
}

export async function record(rawOptions) {
  const options = {
    route: '/',
    width: 1280,
    height: 720,
    seconds: 6,
    speed: 1,
    scroll: 0,
    fps: 12,
    gifWidth: 720,
    css: [],
    click: [],
    navigate: null,
    back: false,
    wheel: false,
    path: null,
    skip: 0,
    filmstrip: null,
    filmstripFrames: 8,
    ...rawOptions,
  };
  if (options.base) options.base = await reachableBase(options.base);
  const { createRequire } = await import('node:module');
  let chromium;
  for (const base of [path.join(process.cwd(), 'package.json'), import.meta.url]) { try { ({ chromium } = createRequire(base)('@playwright/test')); break; } catch {} }
  if (!chromium) throw Error('record:motion needs @playwright/test and an installed Chromium (npx playwright install chromium).');
  const dir = mkdtempSync(path.join(os.tmpdir(), 'record-motion-'));
  const browser = await chromium.launch();
  try {
    const steppedMode = Boolean(options.path);
    const contextOpts = {
      viewport: { width: options.width, height: options.height },
      ...(options.out && !steppedMode ? { recordVideo: { dir, size: { width: options.width, height: options.height } } } : {}),
    };
    const context = await browser.newContext(contextOpts);
    const page = await context.newPage();
    await page.goto(new URL(options.route, options.base).href, { waitUntil: 'networkidle', timeout: 90000 });
    for (const file of options.css) await page.addStyleTag({ content: readFileSync(file, 'utf8') });
    for (const selector of options.click) { const target = page.locator(selector).first(); if (await target.count()) await target.click(); }
    await scalePlaybackSpeed(context, page, options.speed);

    if (options.scroll > 0 && !steppedMode) {
      await page.evaluate(y => window.scrollTo({ top: y, left: 0, behavior: 'instant' }), options.scroll);
    }

    const filmstripShots = [];
    const wantStrip = Boolean(options.filmstrip);
    const stripCount = options.filmstripFrames;
    const snapFrame = async (label) => {
      if (!wantStrip) return;
      const scrollY = await page.evaluate(() => Math.round(window.scrollY));
      const buffer = await page.screenshot({ type: 'png' });
      filmstripShots.push({ label: `${label} · y=${scrollY}px`, buffer });
    };

    if (options.navigate) {
      // A real mouse press on the link, so a style that opens from the click point opens from it.
      await page.waitForTimeout(1000);
      const link = page.locator(options.navigate).first();
      if (!(await link.count())) throw Error(`--navigate: nothing on ${options.route} matches ${options.navigate}`);
      await link.scrollIntoViewIfNeeded();
      const box = await link.boundingBox();
      if (!box) throw Error(`--navigate: ${options.navigate} is not visible`);
      const before = page.url();
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      await page.waitForURL((url) => url.href !== before, { timeout: 15000 });
      if (options.back) { await page.waitForTimeout(2000); await page.goBack(); }
    }

    let steppedFrameCount = 0;
    const framesDir = path.join(dir, 'frames');
    if (steppedMode) {
      const totalFrames = Math.max(2, Math.round(options.fps * options.seconds));
      const stops = computeSteppedPathStops(options.path, { totalFrames, seconds: options.seconds });
      mkdirSync(framesDir, { recursive: true });

      const captureIndices = new Set();
      if (wantStrip) {
        for (let k = 0; k < stripCount; k += 1) {
          captureIndices.add(Math.round((k / (stripCount - 1)) * (totalFrames - 1)));
        }
      }

      // Freeze wall-clock drift (including WebGL ShaderSurface & AmbientVideo rAF loops) so every frame seeks deterministically to its exact timestamp.
      await page.evaluate(() => {
        document.documentElement.dataset.baselineMotionPaused = 'true';
        window.dispatchEvent(new CustomEvent('baseline:motion-pause', { detail: { paused: true } }));
        try { window.smoothScroll?.stop?.(); } catch {}
        window.__baselineMotion?.gsap?.globalTimeline?.pause?.();
        window.gsap?.globalTimeline?.pause?.();
        if (typeof document.getAnimations === 'function') {
          for (const anim of document.getAnimations()) {
            try { anim.pause(); } catch {}
          }
        }
      });

      for (const stop of stops) {
        const scrollY = await page.evaluate(({ progressPct, timeSec }) => {
          try { window.smoothScroll?.stop?.(); } catch {}
          const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
          const targetY = maxScroll * (progressPct / 100);
          try { window.smoothScroll?.scrollTo?.(targetY, { immediate: true, force: true }); } catch {}
          window.scrollTo({ top: targetY, left: 0, behavior: 'instant' });
          window.__baselineMotion?.gsap?.globalTimeline?.time?.(timeSec);
          window.gsap?.globalTimeline?.time?.(timeSec);
          const stApi = window.__baselineMotion?.ScrollTrigger || window.ScrollTrigger;
          stApi?.update?.();
          for (const st of stApi?.getAll?.() ?? []) {
            try { st.getTween?.()?.progress?.(1); } catch {}
          }
          if (typeof document.getAnimations === 'function') {
            for (const anim of document.getAnimations()) {
              try {
                const timing = anim.effect?.getTiming?.();
                const dur = timing?.duration;
                const endTime = anim.effect?.getComputedTiming?.()?.endTime;
                const hasFiniteDuration = dur !== 'auto' && Number.isFinite(Number(endTime)) && Number(endTime) > 0;
                if (hasFiniteDuration) {
                  anim.currentTime = timeSec * 1000;
                }
              } catch {}
            }
          }
          window.dispatchEvent(new CustomEvent('baseline:shader-redraw', {
            detail: { time: timeSec, scroll: progressPct / 100 },
          }));
          return Math.round(window.scrollY);
        }, { progressPct: stop.progressPct, timeSec: stop.timeSec });

        await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
        const buffer = await page.screenshot({ type: 'png', animations: 'allow' });
        writeFileSync(path.join(framesDir, `frame-${String(stop.frame + 1).padStart(5, '0')}.png`), buffer);
        steppedFrameCount += 1;
        if (captureIndices.has(stop.frame)) {
          filmstripShots.push({ label: `${Math.round(stop.progressPct)}% · t=${stop.timeSec.toFixed(2)}s · y=${scrollY}px`, buffer });
        }
      }
    } else if (options.wheel) {
      await page.mouse.move(Math.round(options.width / 2), Math.round(options.height / 2));
      const maxScroll = await page.evaluate(() => Math.max(0, document.documentElement.scrollHeight - window.innerHeight));
      const startY = await page.evaluate(() => window.scrollY);
      const remaining = Math.max(0, maxScroll - startY);
      const intervalMs = 40;
      const totalSteps = Math.max(10, Math.round((options.seconds * 1000) / intervalMs));
      const stepDy = remaining > 0 ? remaining / totalSteps : 0;
      const captureIndices = new Set();
      if (wantStrip) {
        for (let k = 0; k < stripCount; k += 1) {
          captureIndices.add(Math.round((k / (stripCount - 1)) * totalSteps));
        }
      }
      await page.waitForTimeout(150);
      for (let step = 0; step <= totalSteps; step += 1) {
        if (captureIndices.has(step)) {
          const pct = Math.round((step / totalSteps) * 100);
          await snapFrame(`${pct}%`);
        }
        if (step < totalSteps) {
          if (stepDy > 0) await page.mouse.wheel(0, stepDy);
          await page.waitForTimeout(intervalMs);
        }
      }
      await page.waitForTimeout(300);
    } else if (wantStrip) {
      const totalMs = Math.round(options.seconds * 1000);
      const stepMs = Math.max(50, Math.round(totalMs / (stripCount - 1)));
      for (let k = 0; k < stripCount; k += 1) {
        const sec = ((k * stepMs) / 1000).toFixed(1);
        await snapFrame(`t=${sec}s`);
        if (k < stripCount - 1) await page.waitForTimeout(stepMs);
      }
      await page.waitForTimeout(300);
    } else {
      await page.waitForTimeout(Math.round((options.seconds + 1) * 1000));
    }

    await context.close();

    if (wantStrip && filmstripShots.length > 0) {
      const modeLabel = steppedMode ? `stepped path (${options.path})` : (options.wheel ? 'wheel sweep' : `${options.seconds}s capture`);
      const speedLabel = options.speed !== 1 ? ` · ${options.speed}x` : '';
      await renderFilmstripPng(browser, filmstripShots, {
        title: `${options.route} (${options.width}x${options.height}, ${modeLabel}${speedLabel})`,
        outPath: options.filmstrip,
        viewportWidth: options.width,
        viewportHeight: options.height,
      });
    }

    if (!options.out) {
      return { out: options.filmstrip, format: 'filmstrip', filmstrip: options.filmstrip, frames: filmstripShots.length };
    }

    mkdirSync(path.dirname(path.resolve(options.out)), { recursive: true });

    if (steppedMode) {
      const framePattern = path.join(framesDir, 'frame-%05d.png');
      const partOut = partPathFor(options.out);
      const wantMp4 = /\.mp4$/i.test(options.out);
      const wantGif = /\.gif$/i.test(options.out);
      const encodeFps = wantMp4 && !options.fpsSet ? Math.max(12, options.fps) : options.fps;
      let encodeArgs;
      if (wantGif) {
        encodeArgs = ['-y', '-loglevel', 'error', '-framerate', String(encodeFps), '-i', framePattern,
          '-vf', `fps=${encodeFps},scale=${options.gifWidth}:-1:flags=lanczos,split[s0][s1];[s0]palettegen=max_colors=128[p];[s1][p]paletteuse=dither=bayer`, partOut];
      } else if (wantMp4) {
        encodeArgs = ['-y', '-loglevel', 'error', '-framerate', String(encodeFps), '-i', framePattern,
          '-vf', `fps=${encodeFps},scale=trunc(iw/2)*2:trunc(ih/2)*2`,
          '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', '-movflags', '+faststart', '-an', partOut];
      } else {
        encodeArgs = ['-y', '-loglevel', 'error', '-framerate', String(encodeFps), '-i', framePattern,
          '-vf', `fps=${encodeFps},scale=trunc(iw/2)*2:trunc(ih/2)*2`,
          '-c:v', 'libvpx-vp9', '-pix_fmt', 'yuv420p', '-b:v', '0', '-crf', '30', '-an', partOut];
      }
      const ffmpeg = spawnSync('ffmpeg', encodeArgs, { stdio: ['ignore', 'ignore', 'pipe'] });
      if (ffmpeg.error || ffmpeg.status !== 0) {
        try { if (existsSync(partOut)) unlinkSync(partOut); } catch {}
        const fallbackStrip = wantStrip ? options.filmstrip : options.out.replace(/\.(gif|mp4|webm)$/i, '.png');
        if (!wantStrip) {
          const indices = [];
          const count = Math.min(options.filmstripFrames, steppedFrameCount);
          for (let k = 0; k < count; k += 1) {
            indices.push(Math.round((k / Math.max(1, count - 1)) * (steppedFrameCount - 1)));
          }
          const fallbackShots = indices.map((idx) => ({
            label: `frame ${idx + 1}/${steppedFrameCount}`,
            buffer: readFileSync(path.join(framesDir, `frame-${String(idx + 1).padStart(5, '0')}.png`)),
          }));
          await renderFilmstripPng(browser, fallbackShots, {
            title: `${options.route} (${options.width}x${options.height}, stepped path ${options.path})`,
            outPath: fallbackStrip,
            viewportWidth: options.width,
            viewportHeight: options.height,
          });
        }
        const fmt = wantMp4 ? 'MP4' : wantGif ? 'GIF' : 'WebM';
        return {
          out: fallbackStrip,
          format: 'filmstrip',
          frames: steppedFrameCount,
          ...(wantStrip ? { filmstrip: options.filmstrip } : {}),
          note: `ffmpeg was not available or failed; wrote a stepped PNG filmstrip instead. Install ffmpeg to encode ${fmt}.`,
        };
      }
      const probe = probeOutput(partOut);
      if (!probe.verified && !probe.skipped) {
        try { if (existsSync(partOut)) unlinkSync(partOut); } catch {}
        throw Error(probe.reason);
      }
      renameSync(partOut, options.out);
      const format = wantMp4 ? 'mp4' : wantGif ? 'gif' : 'webm';
      return {
        out: options.out,
        format,
        probe,
        frames: steppedFrameCount,
        ...(wantStrip ? { filmstrip: options.filmstrip } : {}),
        ...(probe.skipped ? { note: probe.reason } : {}),
      };
    }

    const video = readdirSync(dir).find(f => f.endsWith('.webm'));
    if (!video) throw Error('No recording was produced');
    const webm = path.join(dir, video);
    if (/\.webm$/i.test(options.out)) {
      moveFileAtomically(webm, options.out);
      const probe = probeOutput(options.out);
      if (!probe.verified && !probe.skipped) throw Error(probe.reason);
      return { out: options.out, format: 'webm', probe, ...(wantStrip ? { filmstrip: options.filmstrip } : {}), ...(probe.skipped ? { note: probe.reason } : {}) };
    }
    const wantMp4 = /\.mp4$/i.test(options.out);
    const partOut = partPathFor(options.out);
    const encodeArgs = wantMp4
      ? mp4Args(webm, partOut, { ...options, fps: options.fpsSet ? options.fps : 30 })
      : ffmpegArgs(webm, partOut, options);
    const ffmpeg = spawnSync('ffmpeg', encodeArgs, { stdio: ['ignore', 'ignore', 'pipe'] });
    if (ffmpeg.error || ffmpeg.status !== 0) {
      try { if (existsSync(partOut)) unlinkSync(partOut); } catch {}
      const fallback = options.out.replace(/\.(gif|mp4)$/i, '.webm');
      moveFileAtomically(webm, fallback);
      const fmt = wantMp4 ? 'MP4' : 'GIF';
      return { out: fallback, format: 'webm', ...(wantStrip ? { filmstrip: options.filmstrip } : {}), note: `ffmpeg was not available or failed; kept the WebM recording. Install ffmpeg to produce a ${fmt}.` };
    }
    const probe = probeOutput(partOut);
    if (!probe.verified && !probe.skipped) {
      try { if (existsSync(partOut)) unlinkSync(partOut); } catch {}
      throw Error(probe.reason);
    }
    renameSync(partOut, options.out);
    return { out: options.out, format: wantMp4 ? 'mp4' : 'gif', probe, ...(wantStrip ? { filmstrip: options.filmstrip } : {}), ...(probe.skipped ? { note: probe.reason } : {}) };
  } finally { await browser.close(); rmSync(dir, { recursive: true, force: true }); }
}

export const recordMotion = record;

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try {
    const options = parseArgs(process.argv.slice(2));
    if (!options.help && options.base) options.base = await reachableBase(options.base);
    if (options.help) console.log('Usage: record:motion -- --base <origin> --route / [--out clip.<gif|mp4|webm>] [--filmstrip strip.png] [--filmstrip-frames 8] [--wheel | --path <linear|scrub|0,25,60,100|0:0,50:40,100:100>] [--skip 0] [--css overlay.css] [--click selector] [--navigate a-selector [--back]] [--speed 4] [--seconds 6] [--scroll 0] [--width 1280 --height 720] [--fps 12 --gif-width 720]\nGit Bash: prefix with MSYS_NO_PATHCONV=1 when the route is "/".');
    else {
      const result = await record(options);
      console.log(`${result.format}: ${result.out}${result.filmstrip && result.format !== 'filmstrip' ? `\nfilmstrip: ${result.filmstrip}` : ''}${options.speed !== 1 ? ` (animations ${options.speed}x faster: label the clip)` : ''}${result.note ? `\n${result.note}` : ''}`);
    }
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
