export const DEFAULT_BLANK_STDEV_THRESHOLD = 1.5;

/**
 * Analyzes a PNG buffer via `sharp(pngBuffer).removeAlpha().stats()` (or an injected `statsFn` for tests).
 * Returns `{ blank, maxStdev, meanLuma, channels }` or `{ blank: false, skipped: true, reason }`.
 */
export async function analyzeScreenshotVariance(pngBuffer, {
  threshold = DEFAULT_BLANK_STDEV_THRESHOLD,
  statsFn = null,
} = {}) {
  if (!Number.isFinite(threshold) || threshold <= 0) {
    return { blank: false, skipped: true, reason: 'threshold <= 0' };
  }
  if (!pngBuffer || (typeof pngBuffer.length === 'number' && pngBuffer.length === 0)) {
    return { blank: false, skipped: true, reason: 'empty buffer' };
  }
  try {
    const readStats = statsFn ?? (async (buf) => {
      const { default: sharp } = await import('sharp');
      return sharp(buf).removeAlpha().stats();
    });
    const stats = await readStats(pngBuffer);
    const channels = stats?.channels;
    if (!Array.isArray(channels) || channels.length === 0) {
      return { blank: false, skipped: true, reason: 'missing channel stats' };
    }
    const r = channels[0];
    const g = channels[1] ?? r;
    const b = channels[2] ?? r;
    const maxStdev = Math.max(Number(r?.stdev ?? 0), Number(g?.stdev ?? 0), Number(b?.stdev ?? 0));
    const meanLuma = 0.2126 * Number(r?.mean ?? 0) + 0.7152 * Number(g?.mean ?? 0) + 0.0722 * Number(b?.mean ?? 0);
    if (!Number.isFinite(maxStdev) || !Number.isFinite(meanLuma)) {
      return { blank: false, skipped: true, reason: 'non-finite channel stats' };
    }
    return {
      blank: maxStdev < threshold,
      maxStdev,
      meanLuma,
      channels: [r, g, b],
    };
  } catch (error) {
    return {
      blank: false,
      skipped: true,
      reason: error?.message ? String(error.message).split('\n')[0] : 'stats failed',
    };
  }
}
