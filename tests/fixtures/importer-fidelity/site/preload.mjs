// Child-only synthetic transport. Production DNS/SSRF code is not changed.
// Logical public URLs exercise the real validators; all actual I/O is loopback.
const original = globalThis.fetch;
const fixture = new URL(process.env.IMPORTER_PROTOCOL_ORIGIN);
const cms = new URL(process.env.IMPORTER_CMS_ORIGIN);
const cmsPort = Number(cms.port);
const isAllowedCmsLoopback = url => {
  if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) return false;
  if (url.port === cms.port) return true;
  const port = Number(url.port);
  // Astro/Vite falls back sequentially (port + 1, + 2, ...) if another process races to the reserved port.
  return Number.isInteger(cmsPort) && Number.isInteger(port) && port > cmsPort && port <= cmsPort + 16;
};
globalThis.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input);
  if (url.origin === 'https://cloudflare-dns.com' && url.pathname === '/dns-query' && url.searchParams.get('name') === 'wordpress.example.test') {
    return Response.json({ Status: 0, Answer: url.searchParams.get('type') === 'AAAA' ? [] : [{ type: 1, data: '93.184.216.34' }] });
  }
  if (url.origin === 'https://wordpress.example.test') {
    const rewritten = new URL(url.pathname + url.search, fixture);
    return original(input instanceof Request ? new Request(rewritten, input) : rewritten, init);
  }
  if ([fixture.origin, cms.origin].includes(url.origin) || isAllowedCmsLoopback(url)) return original(input, init);
  throw Error('Importer rehearsal refused undeclared network origin: ' + url.origin);
};

// From EmDash 1.8, hostFetch uses a pinned Node transport on Node 22/24 unless overridden.
// Route validated hops through globalThis.fetch above so synthetic hosts stay on loopback.
globalThis[Symbol.for('emdash.egress.defaultTransport')] = {
  async fetch(input) {
    return {
      response: await globalThis.fetch(input.url.href, {
        ...input.init,
        method: input.method,
        headers: input.headers,
        body: input.body,
        redirect: 'manual',
        signal: input.signal,
      }),
      connectedAddress: null,
    };
  },
};
