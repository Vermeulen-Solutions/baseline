import { connect as netConnect } from 'node:net';
import { fileURLToPath } from 'node:url';

export const SCRIPT = fileURLToPath(new URL('../../scripts/design-review.mjs', import.meta.url));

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
    let beforePath = '';
    let afterPath = '';
    try { beforePath = before?.contentWindow?.location?.pathname || ''; } catch {}
    try { afterPath = after?.contentWindow?.location?.pathname || ''; } catch {}
    const beforeDoc = before?.contentDocument;
    const afterDoc = after?.contentDocument;
    return beforePath.includes(`/__review/rounds/${id}/`)
      && beforeDoc?.readyState === 'complete'
      && Boolean(beforeDoc?.getElementById(elId))
      && afterPath !== ''
      && afterPath !== 'blank'
      && afterDoc?.readyState === 'complete'
      && Boolean(afterDoc?.getElementById(elId));
  }, { id: roundId, elId: targetId }, { timeout: 10000 });
}
