import { createServer } from 'node:net';
import { randomInt } from 'node:crypto';
import { once } from 'node:events';

const DYNAMIC_PORT_MIN = 49152;
const DYNAMIC_PORT_MAX = 65535;
const DYNAMIC_PORT_SPAN = DYNAMIC_PORT_MAX - DYNAMIC_PORT_MIN + 1;
// Avoid handing out a recently closed port in the same process: Node's global
// undici fetch pool caches keep-alive sockets per origin (127.0.0.1:<port>),
// so immediate port reuse after server.closeAllConnections() triggers ECONNRESET.
// Shared via a global symbol so self-contained scripts (such as design-review.mjs)
// participate without introducing a cross-file import.
const usedLoopbackPorts = (globalThis[Symbol.for('baseline.usedLoopbackPorts')] ??= new Set());

function nextFreshLoopbackPort() {
  if (usedLoopbackPorts.size >= DYNAMIC_PORT_SPAN) usedLoopbackPorts.clear();
  for (let tries = 0; tries < 64; tries++) {
    const candidate = randomInt(DYNAMIC_PORT_MIN, DYNAMIC_PORT_MAX + 1);
    if (!usedLoopbackPorts.has(candidate)) {
      usedLoopbackPorts.add(candidate);
      return candidate;
    }
  }
  const start = randomInt(0, DYNAMIC_PORT_SPAN);
  for (let offset = 0; offset < DYNAMIC_PORT_SPAN; offset++) {
    const candidate = DYNAMIC_PORT_MIN + ((start + offset) % DYNAMIC_PORT_SPAN);
    if (!usedLoopbackPorts.has(candidate)) {
      usedLoopbackPorts.add(candidate);
      return candidate;
    }
  }
  return randomInt(DYNAMIC_PORT_MIN, DYNAMIC_PORT_MAX + 1);
}

// Fetch/browser blocked ports are below this dynamic/private range:
// https://fetch.spec.whatwg.org/#port-blocking
// Some Windows configurations assign PORT=0 from those lower ports instead.
export async function listenLoopback(server, { nextPort = nextFreshLoopbackPort, attempts = 32 } = {}) {
  if (server.listening) throw Error('Loopback server is already listening');
  if (!Number.isInteger(attempts) || attempts < 1 || attempts > 64) throw Error('Loopback attempts must be between 1 and 64');
  for (let attempt = 0; attempt < attempts; attempt++) {
    const port = nextPort();
    if (!Number.isInteger(port) || port < DYNAMIC_PORT_MIN || port > DYNAMIC_PORT_MAX) throw Error('Loopback port must be in 49152–65535');
    try {
      const ready = once(server, 'listening');
      server.listen(port, '127.0.0.1');
      await ready;
      usedLoopbackPorts.add(port);
      return port;
    } catch (error) {
      if (!['EADDRINUSE', 'EACCES'].includes(error.code)) throw error;
      if (attempt === attempts - 1) throw Error(`No loopback port available after ${attempts} attempts`, { cause: error });
    }
  }
}

// A child must bind after the reservation is released. A different process can
// still race to that port; startup must fail if the child cannot become ready.
export async function availableLoopbackPort(options) {
  const server = createServer();
  try { return await listenLoopback(server, options); }
  finally { if (server.listening) await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve())); }
}

const ansiEscape = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, 'g');

export function printedLoopbackOrigin(logs) {
  const plain = String(logs ?? '').replace(ansiEscape, '');
  const matches = [...plain.matchAll(/\bLocal\s+(http:\/\/127\.0\.0\.1:\d+)\b/g)];
  return matches.length ? matches.at(-1)[1] : undefined;
}
