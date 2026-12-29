import { connect as netConnect } from 'node:net';
import { fileURLToPath } from 'node:url';
import { readWaitHeartbeat } from '../../scripts/design-review.mjs';

export const SCRIPT = fileURLToPath(new URL('../../scripts/design-review.mjs', import.meta.url));

/**
 * Deterministically waits until a spawned `design:review wait` process has written
 * its active heartbeat and established its baseline timestamp, replacing blind startup sleeps.
 */
export async function waitForWaitListening(storePath, timeoutMs = 6000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (readWaitHeartbeat(storePath).listening) return true;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  throw new Error(`Timed out waiting for design:review wait heartbeat on ${storePath}`);
}

/**
 * Terminates a spawned child process and awaits its OS exit event before temp directory
 * cleanup, preventing Windows EPERM/EBUSY file-handle races on rmSync.
 */
export async function stopChildProcess(proc, timeoutMs = 2000) {
  if (!proc || proc.exitCode !== null || proc.signalCode !== null) return;
  const exited = new Promise((resolve) => proc.once('exit', resolve));
  try {
    proc.kill();
  } catch {
    return;
  }
  await Promise.race([exited, new Promise((resolve) => setTimeout(resolve, timeoutMs))]);
}

/**
 * Settles two animation/layout frames inside a Playwright page (plus any active Dual-pane
 * or single-pane child frames) without arbitrary fixed wall-clock sleeps.
 */
export async function settleLayoutFrames(page) {
  await page.evaluate(() => new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(resolve));
  }));
}

export async function sendRawHttp(port, rawRequest) {
  return new Promise((resolve, reject) => {
    const socket = netConnect({ host: '127.0.0.1', port }, () => socket.write(rawRequest));
    let response = '';
    socket.setEncoding('utf8');
    socket.on('data', (chunk) => { response += chunk; });
    socket.on('end', () => resolve(response));
    socket.on('error', reject);
  });
}

/**
 * Deterministically waits for the Round Time Machine before/after iframes to finish
 * loading the selected round snapshot before inspecting computed styles or DOM.
 */
export async function waitForRoundSnapshotFrames(page, roundId, targetId = 'hero') {
  await page.waitForFunction(({ id, elId }) => {
    const before = document.getElementById('round-frame-before');
    const after = document.getElementById('round-frame-after');
    const beforeAttr = before?.getAttribute('src') || '';
    const afterAttr = after?.getAttribute('src') || '';
    if (!beforeAttr || beforeAttr === 'about:blank' || !afterAttr || afterAttr === 'about:blank') return false;
    let beforeHref = '';
    let afterHref = '';
    let expectedBeforeHref = '';
    let expectedAfterHref = '';
    try {
      beforeHref = before?.contentWindow?.location?.href || '';
      afterHref = after?.contentWindow?.location?.href || '';
      expectedBeforeHref = new URL(beforeAttr, window.location.origin).href;
      expectedAfterHref = new URL(afterAttr, window.location.origin).href;
    } catch {
      return false;
    }
    const beforeDoc = before?.contentDocument;
    const afterDoc = after?.contentDocument;
    return expectedBeforeHref.includes(`/__review/rounds/${id}/`)
      && beforeHref === expectedBeforeHref
      && beforeDoc?.readyState === 'complete'
      && Boolean(beforeDoc?.getElementById(elId))
      && afterHref === expectedAfterHref
      && afterDoc?.readyState === 'complete'
      && Boolean(afterDoc?.getElementById(elId));
  }, { id: roundId, elId: targetId }, { timeout: 10000 });
}
