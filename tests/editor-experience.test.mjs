import test from 'node:test';
import assert from 'node:assert/strict';
import { compareByListThenTitle, compareByTermRankThenName, compareByWeekdayAndTime, startMinutes, termRanker, weekdayIndex } from '../src/lib/derived-order.ts';
import { dropIndex, move, orderChanges, orderImageUrl, orderRows } from '../src/plugins/editorial-order/order.ts';
import { TEXT as ORDER_TEXT } from '../src/plugins/editorial-order/config.ts';
import { choiceLabel, choiceOptions, entryLocale } from '../src/plugins/editor-ui/labels.ts';
import { isLoopbackConnectError, loopbackOrigins, parseArgs, parseCustomHeaders, planChanges, readbackMatches, resolveAuthConfigPath, resolveSessionAuth, validatePlan } from '../scripts/cms-admin-metadata.mjs';

const entry = data => ({ data });
const titles = list => list.map(item => item.data.title);

test('week order follows weekday, start time and title in several languages', () => {
  assert.equal(weekdayIndex('Mardi'), 2);
  assert.equal(weekdayIndex(' sunday '), 7);
  assert.equal(weekdayIndex(''), 99);
  assert.equal(startMinutes('16h30 – 18h00'), 990);
  assert.equal(startMinutes('9:15-10'), 555);
  assert.equal(startMinutes('16h'), 960);
  assert.equal(startMinutes(null), Number.POSITIVE_INFINITY);
  const slots = [
    entry({ title: 'B', day: 'Wednesday', time: '18h' }),
    entry({ title: 'Later', day: 'Monday', time: '19:00' }),
    entry({ title: 'No day', day: '', time: '08:00' }),
    entry({ title: 'Earlier', day: 'lundi', time: '17h30' }),
    entry({ title: 'A', day: 'Wednesday', time: '18h' }),
  ];
  assert.deepEqual(titles(slots.sort(compareByWeekdayAndTime())), ['Earlier', 'Later', 'A', 'B', 'No day']);
});

test('category list order then numeric title collation; unknown categories last', () => {
  const docs = [
    entry({ title: 'U12 rules', category: 'Rules' }),
    entry({ title: 'Statutes', category: 'Other' }),
    entry({ title: 'U8 rules', category: 'Rules' }),
    entry({ title: 'Form', category: 'Membership' }),
  ];
  assert.deepEqual(titles(docs.sort(compareByListThenTitle('category', ['Rules', 'Membership']))), ['U8 rules', 'U12 rules', 'Form', 'Statutes']);
});

test('people follow taxonomy order (parent before children, any locale) then name', () => {
  const roots = [{ id: 'board', translationGroup: 'g-board', children: [{ id: 'chair', translationGroup: 'g-chair' }, { id: 'vice', translationGroup: 'g-vice' }] }, { id: 'coach', slug: 'coach' }];
  const rank = termRanker(roots);
  assert.equal(rank({ id: 'other-locale-chair', translationGroup: 'g-chair' }), 1);
  assert.equal(rank({ id: 'unknown' }), 4);
  const people = [
    entry({ title: 'Zoe', roles: [{ id: 'coach', slug: 'coach' }] }),
    entry({ title: 'Ann', roles: [{ id: 'x', translationGroup: 'g-vice' }] }),
    entry({ title: 'Bob', roles: [{ id: 'coach' }, { id: 'y', translationGroup: 'g-chair' }] }),
    entry({ title: 'Amy', roles: [{ id: 'coach' }] }),
    entry({ title: 'Nobody', roles: [] }),
  ];
  assert.deepEqual(titles(people.sort(compareByTermRankThenName(roots, person => person.data.roles))), ['Bob', 'Ann', 'Amy', 'Zoe', 'Nobody']);
});

const item = (id, locale, group, order, extra = {}) => ({ id, locale, translationGroup: group, status: 'published', draftRevisionId: null, data: { title: id, sort_order: order }, ...extra });

test('order rows: one per translation group, preferred locale, missing numbers last', () => {
  const rows = orderRows([
    item('b-en', 'en', 'b', 1), item('b-fr', 'fr', 'b', 1),
    item('a-en', 'en', 'a', 2),
    item('c-fr', 'fr', 'c', null),
  ], { field: 'sort_order', preferredLocale: 'fr' });
  assert.deepEqual(rows.map(row => row.entry.id), ['b-fr', 'a-en', 'c-fr']);
});

test('move is a pure reorder that ignores out-of-range moves', () => {
  const list = ['a', 'b', 'c'];
  assert.deepEqual(move(list, 0, 2), ['b', 'c', 'a']);
  assert.deepEqual(list, ['a', 'b', 'c']);
  assert.equal(move(list, 1, 1), list);
  assert.equal(move(list, 0, 5), list);
});

test('order changes write 1..n only for moved rows and refuse published rows with unpublished edits', () => {
  const rows = orderRows([item('a', 'en', 'a', 1), item('b', 'en', 'b', 2), item('c', 'en', 'c', 3), item('d', 'en', 'd', null)], { field: 'sort_order', preferredLocale: 'en' });
  const moved = move(rows, 2, 0);
  const { changes, blocked } = orderChanges(moved, 'sort_order');
  assert.deepEqual(changes.map(change => [change.row.entry.id, change.position]), [['c', 1], ['a', 2], ['b', 3], ['d', 4]]);
  assert.deepEqual(blocked, []);
  const pending = orderRows([item('a', 'en', 'a', 1), item('b', 'en', 'b', 2, { draftRevisionId: 'r1' }), item('c', 'en', 'c', 3, { status: 'draft', draftRevisionId: 'r2' })], { field: 'sort_order', preferredLocale: 'en' });
  const result = orderChanges(move(pending, 0, 2), 'sort_order');
  assert.deepEqual(result.blocked.map(change => change.row.entry.id), ['b']);
  assert.deepEqual(orderChanges(pending, 'sort_order').changes, []);
});

test('drop index picks the row above whose midpoint the pointer is, or the last row', () => {
  const boxes = [{ top: 0, height: 40 }, { top: 40, height: 40 }, { top: 80, height: 40 }];
  assert.equal(dropIndex(boxes, 10), 0);
  assert.equal(dropIndex(boxes, 30), 1);
  assert.equal(dropIndex(boxes, 500), 2);
});

test('select labels: stored values unchanged, other-locale values hidden, current value decides locale', () => {
  const config = { labels: { indoor: 'En salle' }, localeValues: { fr: ['Lundi', 'Mardi'], en: ['Monday', 'Tuesday'] }, order: ['Lundi', 'Mardi', 'Monday', 'Tuesday'] };
  assert.equal(choiceLabel(config, 'indoor'), 'En salle');
  assert.equal(choiceLabel(config, 'outdoor'), 'outdoor');
  assert.equal(entryLocale(config, '?locale=fr', 'Tuesday', 'fr'), 'en');
  assert.equal(entryLocale(config, '?locale=en', '', 'fr'), 'en');
  assert.equal(entryLocale(config, '', null, 'fr'), 'fr');
  assert.deepEqual(choiceOptions(config, ['Tuesday', 'Mardi', 'Monday', 'Lundi', 'indoor'], 'fr'), [
    { value: 'Lundi', label: 'Lundi' }, { value: 'Mardi', label: 'Mardi' }, { value: 'indoor', label: 'En salle' },
  ]);
});

const schemas = () => ({
  events: { admin: { listColumns: ['title'] }, fields: [{ slug: 'day', label: 'Day', widget: null, validation: { options: ['Monday'] } }] },
});

test('admin-metadata plan: before/after diff, no option is dropped, idempotent', () => {
  const plan = validatePlan({
    fields: [{ collection: 'events', field: 'day', widget: 'site-editor-ui:choice', options: ['Monday', 'Tuesday'] }],
    collections: [{ collection: 'events', admin: { listColumns: ['day', 'time'], quickCreate: false } }],
  });
  const changes = planChanges(plan, schemas());
  assert.deepEqual(changes[0].body, { widget: 'site-editor-ui:choice', validation: { options: ['Monday', 'Tuesday'] } });
  assert.deepEqual(changes[0].before, { widget: null, options: ['Monday'] });
  assert.deepEqual(changes[1].body.admin, { listColumns: ['day', 'time'], quickCreate: false });
  assert.ok(changes.every(change => !change.applied));
  const after = { events: { admin: changes[1].body.admin, fields: [{ slug: 'day', label: 'Day', widget: 'site-editor-ui:choice', validation: { options: ['Monday', 'Tuesday'] } }] } };
  assert.ok(planChanges(plan, after).every(change => change.applied));
  assert.ok(changes.every(change => readbackMatches(change, after.events)));
  assert.ok(!readbackMatches(changes[0], schemas().events));
  assert.throws(() => planChanges(validatePlan({ fields: [{ collection: 'events', field: 'day', options: ['Tuesday'] }] }), schemas()), /drop stored options Monday/);
  assert.throws(() => planChanges(validatePlan({ fields: [{ collection: 'events', field: 'missing', label: 'x' }] }), schemas()), /not found/);
});

test('admin-metadata refuses unsupported plan keys, bad widgets and plain-http remote origins', () => {
  assert.throws(() => validatePlan({ fields: [{ collection: 'events', field: 'day', type: 'text' }] }), /unsupported keys type/);
  assert.throws(() => validatePlan({ fields: [{ collection: 'events', field: 'day', widget: 'choice' }] }), /widget must be/);
  assert.throws(() => parseArgs(['--base', 'http://example.org', '--plan', 'p.json']), /https/);
  assert.deepEqual(parseArgs(['--base', 'http://127.0.0.1:4321/x', '--plan', 'p.json']), { base: 'http://127.0.0.1:4321', plan: 'p.json', apply: false });
});

test('editorial order resolves thumbnails from EmDash 1.8 normalized media payloads and rejects unsafe URLs', () => {
  assert.equal(orderImageUrl({ id: '01ABC', provider: 'local', previewUrl: '/_emdash/api/media/file/logo.webp', meta: { storageKey: 'logo.webp' } }), '/_emdash/api/media/file/logo.webp');
  assert.equal(orderImageUrl({ id: '01ABC', provider: 'local', meta: { storageKey: 'only-key.png' } }), '/_emdash/api/media/file/only-key.png');
  assert.equal(orderImageUrl({ id: '01SUB', provider: 'local', meta: { storageKey: '2026/04/team logo.webp' } }), '/_emdash/api/media/file/2026/04/team%20logo.webp');
  assert.equal(orderImageUrl({ id: '01EXT', provider: 'external', src: 'https://cdn.example.test/logo.svg' }), 'https://cdn.example.test/logo.svg');
  assert.equal(orderImageUrl({ url: '/_emdash/api/media/file/legacy.jpg' }), '/_emdash/api/media/file/legacy.jpg');
  for (const invalid of [null, undefined, 'string', { url: 'javascript:alert(1)' }, { src: '//evil.example/x.png' }, { meta: { storageKey: '../escape.png' } }, { meta: { storageKey: 'a//b.png' } }, { meta: { storageKey: 'a/./b.png' } }]) {
    assert.equal(orderImageUrl(invalid), undefined);
  }
});

test('admin-metadata clears widgets with empty string for EmDash 1.8 updateFieldBody and honors XDG_CONFIG_HOME and EMDASH_HEADERS', () => {
  const withWidget = { events: { admin: {}, fields: [{ slug: 'day', label: 'Day', widget: 'site-editor-ui:choice', validation: { options: ['Monday'] } }] } };
  const clearPlan = validatePlan({ fields: [{ collection: 'events', field: 'day', widget: null }] });
  const clearChanges = planChanges(clearPlan, withWidget);
  assert.deepEqual(clearChanges[0].body, { widget: '' });
  assert.deepEqual(clearChanges[0].before, { widget: 'site-editor-ui:choice' });
  assert.equal(clearChanges[0].applied, false);
  assert.equal(readbackMatches(clearChanges[0], { fields: [{ slug: 'day', label: 'Day', widget: '' }] }), true);
  assert.equal(readbackMatches(clearChanges[0], { fields: [{ slug: 'day', label: 'Day', widget: null }] }), true);
  assert.equal(readbackMatches(clearChanges[0], { fields: [{ slug: 'day', label: 'Day' }] }), true);
  assert.equal(planChanges(clearPlan, { events: { admin: {}, fields: [{ slug: 'day', label: 'Day', widget: '' }] } })[0].applied, true);

  assert.match(resolveAuthConfigPath({ XDG_CONFIG_HOME: '/tmp/xdg' }, '/home/user'), /xdg[\\/]emdash[\\/]auth\.json$/);
  assert.match(resolveAuthConfigPath({}, '/home/user'), /home[\\/]user[\\/]\.config[\\/]emdash[\\/]auth\.json$/);
  assert.deepEqual(parseCustomHeaders('CF-Access-Client-Id: id-1\n   \nCF-Access-Client-Secret: sec-2\n'), {
    'CF-Access-Client-Id': 'id-1',
    'CF-Access-Client-Secret': 'sec-2',
  });
  assert.throws(() => parseCustomHeaders('malformed-header'), /Invalid EMDASH_HEADERS/);
  assert.deepEqual(
    resolveSessionAuth('http://127.0.0.1:4321', { env: { EMDASH_TOKEN: 'ec_pat_local' } }),
    { mode: 'token', token: 'ec_pat_local', customHeaders: {} },
  );
  assert.deepEqual(
    resolveSessionAuth('http://127.0.0.1:4321', { env: {} }),
    { mode: 'dev-bypass', customHeaders: {} },
  );
  assert.deepEqual(
    resolveSessionAuth('https://site.example', {
      env: { EMDASH_HEADERS: 'authorization: Bearer spoof\nCF-Access-Client-Id: id-1' },
      authStore: { 'https://site.example': { accessToken: 'tok-1', customHeaders: { 'X-Custom': 'yes', 'content-type': 'text/plain' } } },
    }),
    { mode: 'token', token: 'tok-1', customHeaders: { 'X-Custom': 'yes', 'CF-Access-Client-Id': 'id-1' } },
  );
});

test('admin plugin templates use container queries, readable alert text and an active-only beforeunload guard', async () => {
  const { readFileSync } = await import('node:fs');
  const orderCss = readFileSync(new URL('../src/plugins/editorial-order/styles.css', import.meta.url), 'utf8');
  const uiCss = readFileSync(new URL('../src/plugins/editor-ui/styles.css', import.meta.url), 'utf8');
  const orderTsx = readFileSync(new URL('../src/plugins/editorial-order/admin.tsx', import.meta.url), 'utf8');
  assert.match(orderCss, /container-type:\s*inline-size/);
  assert.match(orderCss, /@container\s*\(max-width:/);
  assert.match(orderCss, /\.site-order-message\.is-alert[^}]*color:/);
  assert.match(uiCss, /container-type:\s*inline-size/);
  assert.match(uiCss, /@container\s*\(max-width:/);
  assert.match(orderTsx, /if\s*\(!dirty\s*\|\|\s*saving\)\s*return;/);
  assert.match(orderTsx, /addEventListener\('beforeunload'/);
});

test('editorial order caches row rects at pointerdown, enforces drag slop, cancels cleanly and announces moves politely', async () => {
  const { readFileSync } = await import('node:fs');
  const orderTsx = readFileSync(new URL('../src/plugins/editorial-order/admin.tsx', import.meta.url), 'utf8');
  const orderCss = readFileSync(new URL('../src/plugins/editorial-order/styles.css', import.meta.url), 'utf8');

  assert.equal(ORDER_TEXT.moved('Alpha', 2, 4), 'Moved Alpha to position 2 of 4.');
  assert.match(orderTsx, /const DRAG_SLOP_PX = 4;/);
  assert.match(orderTsx, /onLostPointerCapture=/);
  assert.match(orderTsx, /event\.key === 'Escape' && dragState\.current/);
  assert.match(orderTsx, /role="status" aria-live="polite" aria-atomic="true"/);
  assert.match(orderTsx, /TEXT\.moved\(titleOf\(item\), to \+ 1, rows\.length\)/);
  assert.match(orderCss, /\.site-order-sr-only\s*\{/);

  // Ensure moveDrag reads cached rects and does not call getBoundingClientRect per pointermove.
  const moveDragMatch = orderTsx.match(/const moveDrag = [\s\S]*?\n  \};/);
  assert.ok(moveDragMatch, 'moveDrag handler must exist');
  assert.doesNotMatch(moveDragMatch[0], /getBoundingClientRect/);
});

test('editor-ui HELP explains revision restore interaction with locked fields and cms:admin-metadata accepts handover-policy lock widgets', async () => {
  const { HELP } = await import('../src/plugins/editor-ui/config.ts');
  const mistakeSection = HELP.find(section => section.id === 'mistake');
  assert.ok(mistakeSection, 'mistake section must exist in editor-ui HELP');
  const combinedHelpText = [...mistakeSection.steps, mistakeSection.note ?? ''].join(' ');
  assert.match(combinedHelpText, /Revisions/);
  assert.match(combinedHelpText, /Restore/);
  assert.match(combinedHelpText, /locked fields/i);
  assert.match(combinedHelpText, /Admin/);
  assert.doesNotMatch(mistakeSection.note ?? '', /\u2014/);

  const lockWidgetPlan = validatePlan({
    fields: [
      { collection: 'events', field: 'day', widget: 'site-handover-policy:locked-choice', options: ['Monday', 'Tuesday'] },
    ],
  });
  const changes = planChanges(lockWidgetPlan, schemas());
  assert.equal(changes[0].body.widget, 'site-handover-policy:locked-choice');
});

test('cms:admin-metadata fails over from IPv4 127.0.0.1 to IPv6 [::1] loopback on ECONNREFUSED and preserves Origin header', async (t) => {
  const http = await import('node:http');
  const fs = await import('node:fs');
  const os = await import('node:os');
  const path = await import('node:path');
  const { execFile } = await import('node:child_process');
  const { promisify } = await import('node:util');
  const execFileAsync = promisify(execFile);

  let currentWidget = null;
  const observedOrigins = [];

  const server = http.createServer((req, res) => {
    observedOrigins.push(req.headers.origin);
    const url = new URL(req.url || '/', 'http://[::1]');
    if (req.method === 'GET' && url.pathname === '/_emdash/api/auth/dev-bypass') {
      res.writeHead(200, { 'Set-Cookie': 'emdash_session=ipv6_dev_test; Path=/; HttpOnly' });
      res.end('ok');
      return;
    }
    if (req.method === 'GET' && url.pathname === '/_emdash/api/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: true, data: { version: '1.8.0' } }));
      return;
    }
    if (req.method === 'GET' && url.pathname === '/_emdash/api/schema/collections/pages') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        success: true,
        data: {
          item: {
            slug: 'pages',
            admin: {},
            fields: [{ slug: 'layout', label: 'Page layout', widget: currentWidget }],
          },
        },
      }));
      return;
    }
    if (req.method === 'PUT' && url.pathname === '/_emdash/api/schema/collections/pages/fields/layout') {
      // EmDash CSRF guard requires Origin to match the receiving server's origin
      const expectedOrigin = `http://${req.headers.host}`;
      if (req.headers.origin !== expectedOrigin) {
        res.writeHead(403, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: { message: `Origin mismatch: ${req.headers.origin} !== ${expectedOrigin}` } }));
        return;
      }
      let body = '';
      req.on('data', chunk => { body += chunk; });
      req.on('end', () => {
        const parsed = JSON.parse(body);
        currentWidget = parsed.widget;
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, data: {} }));
      });
      return;
    }
    res.writeHead(404);
    res.end();
  });

  const listenPort = await new Promise((resolve) => {
    server.once('error', () => resolve(null));
    server.listen(0, '::1', () => {
      const addr = server.address();
      resolve(typeof addr === 'object' && addr ? addr.port : null);
    });
  });
  if (!listenPort) {
    t.skip('IPv6 loopback ::1 is unavailable on this host');
    return;
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'baseline-meta-ipv6-'));
  const planPath = path.join(tmpDir, 'plan.json');
  fs.writeFileSync(planPath, JSON.stringify({
    emdashVersion: '1.8.0',
    fields: [{ collection: 'pages', field: 'layout', widget: 'site-handover-policy:locked-text' }],
  }), 'utf8');

  try {
    const scriptPath = path.resolve('scripts/cms-admin-metadata.mjs');
    const { stdout } = await execFileAsync(
      process.execPath,
      [scriptPath, '--base', `http://127.0.0.1:${listenPort}`, '--plan', planPath, '--apply'],
      { env: { ...process.env, EMDASH_TOKEN: '' } },
    );
    assert.match(stdout, /pages\.layout: applied and read back/);
    assert.equal(currentWidget, 'site-handover-policy:locked-text');
    assert.ok(observedOrigins.includes(`http://[::1]:${listenPort}`));

    assert.deepEqual(loopbackOrigins('https://example.org'), ['https://example.org']);
    assert.deepEqual(loopbackOrigins('http://127.0.0.1:4321'), [
      'http://127.0.0.1:4321',
      'http://[::1]:4321',
      'http://localhost:4321',
    ]);
    assert.deepEqual(loopbackOrigins('http://[::1]:4321'), [
      'http://[::1]:4321',
      'http://127.0.0.1:4321',
      'http://localhost:4321',
    ]);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }

  // Once the server is stopped, verify an actionable connection hint is printed when neither IPv4 nor IPv6 is listening.
  try {
    const scriptPath = path.resolve('scripts/cms-admin-metadata.mjs');
    await assert.rejects(
      execFileAsync(
        process.execPath,
        [scriptPath, '--base', `http://127.0.0.1:${listenPort}`, '--plan', planPath],
        { env: { ...process.env, EMDASH_TOKEN: '' } },
      ),
      /Cannot connect to http:\/\/127\.0\.0\.1:\d+ \(tried .*\[::1\].*\): start the EmDash dev server first/,
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('isLoopbackConnectError covers unavailable loopback families and audit:cms-roundtrip fails over from 127.0.0.1 to IPv6 [::1]', async (t) => {
  assert.equal(isLoopbackConnectError(Object.assign(new Error('fetch failed'), { cause: { code: 'ECONNREFUSED' } })), true);
  assert.equal(isLoopbackConnectError(Object.assign(new Error('fetch failed'), { cause: { code: 'EADDRNOTAVAIL' } })), true);
  assert.equal(isLoopbackConnectError(Object.assign(new Error('fetch failed'), { cause: { code: 'EAFNOSUPPORT' } })), true);
  assert.equal(isLoopbackConnectError(Object.assign(new Error('fetch failed'), { cause: { code: 'ENETUNREACH' } })), true);
  assert.equal(
    isLoopbackConnectError(Object.assign(new Error('fetch failed'), {
      cause: { errors: [{ code: 'ECONNREFUSED' }, { code: 'EADDRNOTAVAIL' }] },
    })),
    true,
  );
  assert.equal(isLoopbackConnectError(Object.assign(new Error('socket hang up'), { cause: { code: 'ECONNRESET' } })), false);

  const http = await import('node:http');
  const fs = await import('node:fs');
  const os = await import('node:os');
  const path = await import('node:path');
  const { execFile } = await import('node:child_process');
  const { promisify } = await import('node:util');
  const execFileAsync = promisify(execFile);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'baseline-roundtrip-ipv6-'));
  const disposableDb = path.join(tmpDir, 'disposable.db');
  const workingDb = path.join(tmpDir, 'working.db');

  let currentTitle = 'About Our Studio';
  fs.writeFileSync(workingDb, currentTitle, 'utf8');
  fs.writeFileSync(disposableDb, currentTitle, 'utf8');

  const server = http.createServer((req, res) => {
    const url = new URL(req.url || '/', 'http://[::1]');
    if (req.method === 'GET' && url.pathname === '/_emdash/api/auth/dev-bypass') {
      res.writeHead(200, { 'Set-Cookie': 'emdash_session=roundtrip_ipv6; Path=/; HttpOnly' });
      res.end('ok');
      return;
    }
    if (req.method === 'GET' && url.pathname === '/_emdash/api/content/pages') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        success: true,
        data: { items: [{ id: 'p-about', slug: 'about', data: { title: currentTitle } }] },
      }));
      return;
    }
    if (req.method === 'GET' && url.pathname === '/_emdash/api/content/pages/p-about') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        success: true,
        data: { _rev: 'rev-1', item: { id: 'p-about', slug: 'about', data: { title: currentTitle } } },
      }));
      return;
    }
    if (req.method === 'PUT' && url.pathname === '/_emdash/api/content/pages/p-about') {
      const expectedOrigin = `http://${req.headers.host}`;
      if (req.headers.origin !== expectedOrigin) {
        res.writeHead(403, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: { message: `Origin mismatch: ${req.headers.origin}` } }));
        return;
      }
      let body = '';
      req.on('data', chunk => { body += chunk; });
      req.on('end', () => {
        const parsed = JSON.parse(body);
        if (typeof parsed?.data?.title === 'string') {
          currentTitle = parsed.data.title;
          fs.writeFileSync(disposableDb, currentTitle, 'utf8');
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, data: { _rev: 'rev-2' } }));
      });
      return;
    }
    if (req.method === 'POST' && url.pathname === '/_emdash/api/content/pages/p-about/publish') {
      const expectedOrigin = `http://${req.headers.host}`;
      if (req.headers.origin !== expectedOrigin) {
        res.writeHead(403, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: { message: 'Origin mismatch on publish' } }));
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: true, data: {} }));
      return;
    }
    if (req.method === 'GET' && url.pathname === '/about') {
      const isEdit = String(req.headers.cookie || '').includes('emdash-edit-mode=true');
      const refAttr = isEdit
        ? ' data-emdash-ref="{&quot;collection&quot;:&quot;pages&quot;,&quot;id&quot;:&quot;p-about&quot;,&quot;field&quot;:&quot;title&quot;}"'
        : '';
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(`<!doctype html><html><body><main><h1${refAttr}>${currentTitle}</h1></main></body></html>`);
      return;
    }
    res.writeHead(404);
    res.end();
  });

  const listenPort = await new Promise((resolve) => {
    server.once('error', () => resolve(null));
    server.listen(0, '::1', () => {
      const addr = server.address();
      resolve(typeof addr === 'object' && addr ? addr.port : null);
    });
  });
  if (!listenPort) {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    t.skip('IPv6 loopback ::1 is unavailable on this host');
    return;
  }

  try {
    const scriptPath = path.resolve('scripts/cms-roundtrip.mjs');
    const { stdout } = await execFileAsync(
      process.execPath,
      [
        scriptPath,
        '--base', `http://127.0.0.1:${listenPort}`,
        '--db', disposableDb,
        '--working-db', workingDb,
        '--check', 'pages/about/title@/about',
      ],
    );
    assert.match(stdout, /CMS save and reload: all checks passed on the disposable copy/);
    assert.equal(currentTitle, 'About Our Studio');
    assert.equal(fs.readFileSync(workingDb, 'utf8'), 'About Our Studio');
  } finally {
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
