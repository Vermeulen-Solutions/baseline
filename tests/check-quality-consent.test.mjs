// Portable pre-consent / compliance checks: cookie, third-party origin, consent-refuse and
// privacy-link classification; the fixture-page browser run is opt-in (BASELINE_UI_BROWSER_TESTS=1).
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseArgs, preConsentCookieIssues, classifyThirdPartyRequests, consentBannerIssues,
  isAnalyticsUrl, privacyLinkIssues,
} from '../scripts/check-quality.mjs';

test('preConsentCookieIssues flags cookies before consent unless strictly-necessary allowed', () => {
  assert.deepEqual(preConsentCookieIssues('/', []), []);
  const flagged = preConsentCookieIssues('/', [{ name: '_ga' }, { name: 'cf_bm' }, { name: '_ga' }]);
  assert.deepEqual(flagged.map(i => [i.kind, i.value]), [['pre-consent-cookie', '_ga, cf_bm']]);
  assert.deepEqual(preConsentCookieIssues('/', [{ name: 'cf_bm' }], ['cf_bm']), []);
  assert.deepEqual(
    preConsentCookieIssues('/', [{ name: '_ga' }, { name: 'cf_bm' }], ['cf_bm']).map(i => i.value),
    ['_ga'],
  );
});

test('classifyThirdPartyRequests flags external origins and tracks --allow-origin exemptions seen', () => {
  const clean = classifyThirdPartyRequests({
    route: '/',
    siteOrigin: 'https://example.com',
    requestUrls: ['https://example.com/', 'https://example.com/app.js', 'data:image/png;base64,AAA'],
  });
  assert.deepEqual(clean, { issues: [], thirdPartyOrigins: [], allowedOriginsSeen: [] });

  const mixed = classifyThirdPartyRequests({
    route: '/',
    siteOrigin: 'https://example.com',
    requestUrls: [
      'https://example.com/',
      'https://static.cloudflareinsights.com/beacon.min.js',
      'https://www.googletagmanager.com/gtag/js',
      'https://fonts.googleapis.com/css2',
    ],
    allowOrigins: ['https://static.cloudflareinsights.com'],
  });
  assert.deepEqual(mixed.thirdPartyOrigins, ['https://fonts.googleapis.com', 'https://www.googletagmanager.com']);
  assert.deepEqual(mixed.allowedOriginsSeen, ['https://static.cloudflareinsights.com']);
  assert.deepEqual(
    mixed.issues.map(i => [i.kind, i.value]),
    [['pre-consent-third-party', 'https://fonts.googleapis.com, https://www.googletagmanager.com']],
  );
});

test('consentBannerIssues flags visible consent banners lacking a refuse control', () => {
  assert.deepEqual(consentBannerIssues('/', [
    {
      sig: 'section.consent-banner',
      hint: 'consent-banner',
      text: 'We use cookies to measure visits.',
      controls: [{ text: 'Accept all' }, { text: 'Reject all' }],
    },
    {
      sig: 'div#rgpd',
      hint: 'rgpd-banner',
      text: 'Nous utilisons des cookies.',
      controls: [{ text: 'Tout accepter' }, { text: 'Tout refuser' }],
    },
    {
      sig: 'div.cookie-bar',
      hint: 'cookie-bar',
      text: 'Cookies on this site.',
      controls: [{ text: 'Accepter' }, { text: 'Refuser' }],
    },
    {
      sig: 'dialog#newsletter',
      hint: 'newsletter',
      text: 'Join our mailing list for updates.',
      controls: [{ text: 'OK' }],
    },
  ]), []);

  const bad = consentBannerIssues('/', [
    {
      sig: 'div#cookie-notice',
      hint: 'cookie-notice',
      text: 'We use cookies to personalise content.',
      controls: [{ text: 'Accept all' }, { text: 'Cookie settings' }],
    },
  ]);
  assert.deepEqual(bad.map(i => [i.kind, i.value]), [['consent-no-refuse', 'div#cookie-notice']]);
});

test('privacyLinkIssues flags forms or analytics requests without a privacy link', () => {
  assert.equal(isAnalyticsUrl('https://static.cloudflareinsights.com/beacon.min.js'), true);
  assert.equal(isAnalyticsUrl('https://example.com/assets/app.js'), false);

  assert.deepEqual(privacyLinkIssues({ route: '/', hasForm: false, requestUrls: ['https://example.com/'], links: [] }), []);
  assert.deepEqual(
    privacyLinkIssues({ route: '/contact', hasForm: true, requestUrls: [], links: [{ href: '/about', text: 'About' }] }).map(i => [i.kind, i.value]),
    [['missing-privacy-link', 'a form']],
  );
  assert.deepEqual(
    privacyLinkIssues({
      route: '/',
      hasForm: false,
      requestUrls: ['https://www.googletagmanager.com/gtag/js?id=G-123'],
      links: [{ href: '/legal', text: 'Legal' }],
    }).map(i => [i.kind, i.value]),
    [['missing-privacy-link', 'analytics requests']],
  );
  for (const link of [
    { href: '/privacy', text: 'Notice' },
    { href: '/politique-de-confidentialite', text: 'Mentions' },
    { href: '/legal', text: 'Datenschutz' },
    { href: '/legal', text: 'Política de privacidad' },
  ]) {
    assert.deepEqual(privacyLinkIssues({ route: '/', hasForm: true, requestUrls: [], links: [link] }), []);
  }
});

if (process.env.BASELINE_UI_BROWSER_TESTS === '1') {
  test('browser pre-consent / compliance mode checks cookies, third-party beacons, consent banners and privacy links', { timeout: 300000 }, async () => {
    const { createServer } = await import('node:http');
    const { checkQuality } = await import('../scripts/check-quality.mjs');

    let thirdPartyPort = 0;
    const thirdPartyServer = createServer((req, res) => {
      if (req.url === '/beacon.js') {
        res.writeHead(200, { 'content-type': 'application/javascript' });
        res.end('/* cookie-free beacon */');
        return;
      }
      if (req.url === '/tracker.js') {
        res.writeHead(200, { 'content-type': 'application/javascript' });
        res.end('/* unallowed tracker */');
        return;
      }
      res.writeHead(404);
      res.end();
    });
    await new Promise(resolve => thirdPartyServer.listen(0, '127.0.0.1', resolve));
    thirdPartyPort = thirdPartyServer.address().port;

    let sitePort = 0;
    const siteServer = createServer((req, res) => {
      const beaconOrigin = `http://localhost:${thirdPartyPort}`;
      if (req.url === '/fail') {
        res.writeHead(200, {
          'content-type': 'text/html',
          'set-cookie': 'tracking_id=abc123; Path=/',
        });
        res.end(`<!doctype html><html lang="en"><body>
          <script src="${beaconOrigin}/tracker.js"></script>
          <div class="cookie-banner" role="dialog" aria-label="Cookie consent">
            <p>We use cookies for analytics.</p>
            <button type="button">Accept all</button>
            <button type="button">Manage preferences</button>
          </div>
          <form action="/submit"><input type="email" name="email"><button>Send</button></form>
        </body></html>`);
        return;
      }
      if (req.url === '/tier1') {
        res.writeHead(200, { 'content-type': 'text/html' });
        res.end(`<!doctype html><html lang="en"><body>
          <script src="${beaconOrigin}/beacon.js"></script>
          <main><h1>Tier 1</h1></main>
          <footer><a href="/privacy">Privacy notice</a></footer>
        </body></html>`);
        return;
      }
      if (req.url === '/tier2') {
        res.writeHead(200, { 'content-type': 'text/html' });
        res.end(`<!doctype html><html lang="fr"><body>
          <section data-consent-banner>
            <p>Nous utilisons des cookies pour mesurer l'audience.</p>
            <button type="button">Tout accepter</button>
            <button type="button">Tout refuser</button>
          </section>
          <form action="/contact"><input name="msg"><button>Envoyer</button></form>
          <footer><a href="/confidentialite">Confidentialité</a></footer>
        </body></html>`);
        return;
      }
      res.writeHead(404);
      res.end('Not found');
    });
    await new Promise(resolve => siteServer.listen(0, '127.0.0.1', resolve));
    sitePort = siteServer.address().port;

    try {
      const base = `http://127.0.0.1:${sitePort}`;
      const beaconOrigin = `http://localhost:${thirdPartyPort}`;

      const failResult = await checkQuality(parseArgs(['--base', base, '--routes', '/fail', '--only', 'pre-consent']));
      assert.deepEqual(
        failResult.issues.map(i => i.kind).sort(),
        ['consent-no-refuse', 'missing-privacy-link', 'pre-consent-cookie', 'pre-consent-third-party'],
      );
      assert.ok(failResult.notChecked.some(n => n.check === 'route-quality'));
      assert.ok(failResult.notChecked.some(n => n.check === 'axe'));

      const passResult = await checkQuality(parseArgs([
        '--base', base, '--routes', '/tier1,/tier2', '--compliance', '--allow-origin', beaconOrigin,
      ]));
      assert.deepEqual(passResult.issues, []);
      assert.deepEqual(passResult.allowedOriginsSeen, [beaconOrigin]);
      assert.ok(passResult.notChecked.some(n => n.check === 'route-quality'));
    } finally {
      siteServer.close();
      thirdPartyServer.close();
    }
  });
}
