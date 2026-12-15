import { argumentsOf, bytesOf, isMain, requireFact } from './infrastructure-io.mjs';
import { stripVTControlCharacters } from 'node:util';
import { REVIEWED_EMDASH } from './emdash-reviewed.mjs';

// Releases whose native setup/admin/verify route was read and found to keep the same guard order.
export const HOSTED_AUTH_VERSIONS = ['1.3.0', '1.4.0', '1.5.0', '1.6.0', '1.7.1', REVIEWED_EMDASH];
// From 1.7 the route refuses with NOT_SUPPORTED before the session check when the site signs in
// through an external provider (Cloudflare Access): passkey setup cannot be reached there at all.
export const EXTERNAL_AUTH_GUARD_VERSIONS = ['1.7.1', REVIEWED_EMDASH];
// From 1.8 setup middleware closes setup-only routes with 404 NOT_FOUND once setup is complete,
// and production external-auth builds omit passkey setup routes entirely.
export const SETUP_GATE_404_VERSIONS = [REVIEWED_EMDASH];

export function checkAuthBuildLog(log) {
  requireFact(typeof log === 'string' && log.trim().length > 0, 'A complete successful build log is required');
  log = stripVTControlCharacters(log);
  requireFact(/\[build\]\s+Complete!/.test(log), 'Build completion marker missing; retain the full successful Astro build log');
  // Reject this specific functional warning, not unrelated size/deprecation warnings.
  requireFact(!/(?:Astro sessions are disabled|session[^\r\n]{0,120}(?:driver|store)[^\r\n]{0,120}(?:missing|not configured|unavailable|required|disabled)|(?:no|without|missing)[^\r\n]{0,60}session[^\r\n]{0,60}(?:driver|store)|Sign-in needs an Astro session driver)/i.test(log), 'Build reports a missing session driver; repair the supported adapter/session binding before owner setup');
}

async function jsonResponse(response) {
  requireFact(response.headers.get('content-type')?.includes('application/json'), 'Expected native JSON, not an Access/login/SPA response');
  const chunks = []; let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    requireFact(size <= 32768, 'Native probe response exceeds bound');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

/** Reviewed releases only: no cookies, authorization, nonce or challenge are sent. */
export async function checkHostedAuth({ origin, version, buildLog, fetcher = fetch }) {
  requireFact(HOSTED_AUTH_VERSIONS.includes(version), 'Probe contract is verified for EmDash ' + HOSTED_AUTH_VERSIONS.join(', ') + '; review the installed route before extending it');
  checkAuthBuildLog(buildLog);
  const url = new URL(origin);
  requireFact(url.protocol === 'https:' || (url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)), 'Use HTTPS, or HTTP only on loopback');
  requireFact(!url.username && !url.password && url.pathname === '/' && !url.search && !url.hash, 'Use an origin without credentials/path/query/fragment');
  const options = { redirect: 'manual', cache: 'no-store', credentials: 'omit', headers: { Accept: 'application/json' } };
  const status = await fetcher(new URL('/_emdash/api/setup/status', url), { ...options, signal: AbortSignal.timeout(10000) });
  const body = await jsonResponse(status);
  requireFact(status.status === 200 && body.success === true && typeof body.data?.needsSetup === 'boolean', 'Native setup status is unverified');
  // This route checks session presence before setup state and credential writes.
  // An empty body without a nonce cannot reach credential creation on the reviewed versions.
  const probe = await fetcher(new URL('/_emdash/api/setup/admin/verify', url), {
    ...options, method: 'POST', headers: { ...options.headers, Origin: url.origin, 'Content-Type': 'application/json', 'X-EmDash-Request': '1' }, body: '{}', signal: AbortSignal.timeout(10000),
  });
  if (SETUP_GATE_404_VERSIONS.includes(version) && probe.status === 404) {
    if (!body.data.needsSetup) {
      const result = await jsonResponse(probe);
      requireFact(result.success === false && result.error?.code === 'NOT_FOUND', 'Session/authentication preflight failed or is unverified; do not hand off owner setup or reset accounts');
      return { status: 'passed', origin: url.origin, contract: 'emdash-' + version, setupLocked: true, externalAuth: false, sessionGuardReached: false, scope: 'setup gate closed with 404 NOT_FOUND; owner passkey/login and session-store writes remain separate acceptance' };
    }
    if (body.data.authMode && body.data.authMode !== 'passkey') {
      return { status: 'passed', origin: url.origin, contract: 'emdash-' + version, setupLocked: false, externalAuth: true, sessionGuardReached: false, scope: 'external auth omitted passkey setup route (404); owner login remains separate acceptance' };
    }
  }
  const result = await jsonResponse(probe);
  const expected = body.data.needsSetup ? ['INVALID_STATE'] : ['SETUP_COMPLETE'];
  if (EXTERNAL_AUTH_GUARD_VERSIONS.includes(version)) expected.push('NOT_SUPPORTED');
  requireFact(probe.status === 400 && result.success === false && expected.includes(result.error?.code), 'Session/authentication preflight failed or is unverified; do not hand off owner setup or reset accounts');
  const externalAuth = result.error.code === 'NOT_SUPPORTED';
  return { status: 'passed', origin: url.origin, contract: 'emdash-' + version, setupLocked: !body.data.needsSetup, externalAuth, sessionGuardReached: !externalAuth, scope: 'session presence and native validation only; owner passkey/login and session-store writes remain separate acceptance' };
}

if (isMain(import.meta.url)) {
  try {
    if (process.argv.length === 3 && process.argv[2] === '--help') console.log('Non-consuming native preflight: --url https://preview.example --emdash-version ' + REVIEWED_EMDASH + ' --build-log <complete successful release log>. No credentials/cookies are sent; does not create a passkey, reset setup, or certify a successful session-store write.');
    else {
      const args = argumentsOf(process.argv.slice(2), ['--url', '--emdash-version', '--build-log']);
      requireFact(args.url && args['build-log'], 'URL and build log required');
      console.log(JSON.stringify(await checkHostedAuth({ origin: args.url, version: args['emdash-version'], buildLog: bytesOf(args['build-log'], 8 * 1024 * 1024).toString('utf8') }), null, 2));
    }
  } catch { console.error('Hosted sign-in is unverified. Check --help, complete build warnings, protected origin access and the installed native session contract. No credential was created.'); process.exitCode = 1; }
}
