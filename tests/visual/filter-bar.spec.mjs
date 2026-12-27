import { existsSync } from 'node:fs';
import { test, expect, chromium, firefox, webkit } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test('behavior: FilterBar desktop form/links/multi-facet/sort/URL sync/popstate/empty-state/Announcer/axe/View Transitions', async ({ page }, info) => {
  test.skip(info.project.name && info.project.name !== 'chromium-1440', 'Desktop suite runs once at 1440px');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });

  const errors = [];
  const failedUrls = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('response', (res) => {
    if (res.status() >= 400 && new URL(res.url()).pathname !== '/favicon.ico') {
      failedUrls.push(`${res.status()} ${res.url()}`);
    }
  });
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !msg.text().includes('Failed to load resource')) {
      errors.push(msg.text());
    }
  });

  const origin = process.env.VISUAL_ORIGIN;
  await page.addInitScript(() => {
    window.__filterBarInitCounts = {};
    document.addEventListener('baseline:filter-bar-change', (ev) => {
      if (ev.detail?.reason === 'init') {
        window.__filterBarInitCounts[ev.detail.id] =
          (window.__filterBarInitCounts[ev.detail.id] || 0) + 1;
      }
    });
  });
  const response = await page.goto(`${origin}/_primitives-fixture?ref=promo`);
  expect(response.status()).toBe(200);

  const formRoot = page.locator('#fixture-filter-form');
  const formList = page.locator('#fixture-filter-form-list');
  const politeAnnouncer = page.locator('#site-announcer [data-announcer-polite]');

  await expect(formRoot).toHaveAttribute('data-filter-bar-enhanced', 'true');
  const formInitCount = await page.evaluate(() => window.__filterBarInitCounts['fixture-filter-form'] || 0);
  expect(formInitCount).toBe(1);
  await expect(formRoot.locator('[data-filter-bar-submit]')).toBeHidden();
  await expect(formRoot.locator('[data-filter-bar-count]')).toHaveText('Showing 4 of 4 items');
  await expect(formRoot.locator('[data-filter-bar-empty]')).toBeHidden();
  await expect(formRoot.locator('.filter-bar__status [data-filter-bar-reset]')).toBeHidden();

  // Initial axe-core scan across all FilterBar fixtures
  const axeInitial = await new AxeBuilder({ page }).include('.filter-fixture').analyze();
  expect(axeInitial.violations).toEqual([]);

  // Click Guides button (aria-pressed) -> filters list, updates URL preserving ref=promo, announces count
  const guidesBtn = formRoot.locator('button[data-filter-value="guides"]');
  const workshopsBtn = formRoot.locator('button[data-filter-value="workshops"]');
  const archivesBtn = formRoot.locator('button[data-filter-value="archives"]');
  const allBtn = formRoot.locator('button[data-filter-value="all"]');

  await guidesBtn.click();
  await expect(guidesBtn).toHaveAttribute('aria-pressed', 'true');
  await expect(allBtn).toHaveAttribute('aria-pressed', 'false');
  await expect(formList.locator('[data-filter-bar-item]:visible')).toHaveCount(2);
  await expect(formRoot.locator('[data-filter-bar-count]')).toHaveText('Showing 2 of 4 items');
  await expect(politeAnnouncer).toHaveText('Showing 2 of 4 items');
  expect(new URL(page.url()).search).toBe('?ref=promo&fcat=guides');
  await expect(formRoot.locator('.filter-bar__status [data-filter-bar-reset]')).toBeVisible();
  // Sibling URL-synced FilterBar immediately refreshes its link hrefs with fcat=guides
  const siblingNotesHref = await page
    .locator('#fixture-filter-links a[data-filter-value="notes"]')
    .getAttribute('href');
  expect(siblingNotesHref).toContain('fcat=guides');
  expect(siblingNotesHref).toContain('ref=promo');

  // Sort by price ascending -> reorders DOM items and announces sortedStatus
  const sortSelect = formRoot.locator('[data-filter-bar-sort]');
  await sortSelect.selectOption('price-asc');
  expect(new URL(page.url()).search).toBe('?ref=promo&fcat=guides&fsort=price-asc');
  await expect(politeAnnouncer).toHaveText('Showing 2 of 4 items, sorted by Price low to high');
  const orderedIds = await formList.locator('[data-filter-bar-item]').evaluateAll((els) => els.map((e) => e.id));
  expect(orderedIds).toEqual(['ff-item-2', 'ff-item-4', 'ff-item-3', 'ff-item-1']);

  // Click Workshops -> pushes another history entry
  await workshopsBtn.click();
  await expect(workshopsBtn).toHaveAttribute('aria-pressed', 'true');
  expect(new URL(page.url()).search).toBe('?ref=promo&fcat=workshops&fsort=price-asc');

  // Browser Back steps back to guides + price-asc via popstate WITHOUT sibling bars overwriting Announcer
  await page.goBack();
  await expect(guidesBtn).toHaveAttribute('aria-pressed', 'true');
  expect(new URL(page.url()).search).toBe('?ref=promo&fcat=guides&fsort=price-asc');
  await expect(politeAnnouncer).toHaveText('Showing 2 of 4 items');

  // Browser Back again steps back to guides + default order
  await page.goBack();
  await expect(guidesBtn).toHaveAttribute('aria-pressed', 'true');
  await expect(sortSelect).toHaveValue('default');
  expect(new URL(page.url()).search).toBe('?ref=promo&fcat=guides');
  const restoredOrder = await formList.locator('[data-filter-bar-item]').evaluateAll((els) => els.map((e) => e.id));
  expect(restoredOrder).toEqual(['ff-item-1', 'ff-item-2', 'ff-item-3', 'ff-item-4']);

  // Browser Back all the way onto the initial ClientRouter entry (?ref=promo), then Forward back onto FilterBar entry
  await page.goBack();
  expect(new URL(page.url()).search).toBe('?ref=promo');
  await expect(formRoot).toHaveAttribute('data-filter-bar-enhanced', 'true');
  await expect(allBtn).toHaveAttribute('aria-pressed', 'true');
  await expect(formList.locator('[data-filter-bar-item]:visible')).toHaveCount(4);

  await page.goForward();
  expect(new URL(page.url()).search).toBe('?ref=promo&fcat=guides');
  await expect(guidesBtn).toHaveAttribute('aria-pressed', 'true');
  await expect(formList.locator('[data-filter-bar-item]:visible')).toHaveCount(2);

  // Browser Forward steps forward again to guides + price-asc
  await page.goForward();
  await expect(sortSelect).toHaveValue('price-asc');
  expect(new URL(page.url()).search).toBe('?ref=promo&fcat=guides&fsort=price-asc');

  // Keyboard Enter on status-bar Reset link hides the link and returns focus to first filter control
  const statusReset = formRoot.locator('.filter-bar__status [data-filter-bar-reset]');
  await statusReset.focus();
  await page.keyboard.press('Enter');
  await expect(statusReset).toBeHidden();
  await expect(allBtn).toHaveAttribute('aria-pressed', 'true');
  await expect(allBtn).toBeFocused();
  expect(new URL(page.url()).search).toBe('?ref=promo');

  // Explicit empty state when choosing Archives (0 matches) + Reset returns focus to first control
  await archivesBtn.click();
  await expect(formList.locator('[data-filter-bar-item]:visible')).toHaveCount(0);
  const emptyState = formRoot.locator('[data-filter-bar-empty]');
  await expect(emptyState).toBeVisible();
  await expect(politeAnnouncer).toHaveText('No items match the current filters');

  const axeEmpty = await new AxeBuilder({ page }).include('#fixture-filter-form').analyze();
  expect(axeEmpty.violations).toEqual([]);

  const emptyReset = emptyState.locator('[data-filter-bar-reset]');
  await emptyReset.focus();
  await page.keyboard.press('Enter');
  await expect(emptyState).toBeHidden();
  await expect(formList.locator('[data-filter-bar-item]:visible')).toHaveCount(4);
  await expect(allBtn).toHaveAttribute('aria-pressed', 'true');
  await expect(allBtn).toBeFocused();
  expect(new URL(page.url()).search).toBe('?ref=promo');

  // Multi-facet form mode (radios + checkboxes): event + security => 0 results => Reset restores 3
  const multiRoot = page.locator('#fixture-filter-multi');
  const multiList = page.locator('#fixture-filter-multi-list');
  await multiRoot.locator('input[name="mtype"][value="event"]').check();
  await expect(multiList.locator('[data-filter-bar-item]:visible')).toHaveCount(1);
  await multiRoot.locator('input[name="mtopic"][value="security"]').check();
  await expect(multiList.locator('[data-filter-bar-item]:visible')).toHaveCount(0);
  await expect(multiRoot.locator('[data-filter-bar-empty]')).toBeVisible();
  await multiRoot.locator('[data-filter-bar-empty] [data-filter-bar-reset]').click();
  await expect(multiList.locator('[data-filter-bar-item]:visible')).toHaveCount(3);
  await expect(multiRoot.locator('[data-filter-bar-empty]')).toBeHidden();

  // Links mode (aria-current + dynamic href + no full reload)
  const linksRoot = page.locator('#fixture-filter-links');
  const linksList = page.locator('#fixture-filter-links-list');
  const notesLink = linksRoot.locator('a[data-filter-value="notes"]');
  const allLinksOpt = linksRoot.locator('a[data-filter-value="all"]');
  await page.evaluate(() => { window.__filterNoReloadSentinel = 'alive'; });
  await notesLink.click();
  expect(await page.evaluate(() => window.__filterNoReloadSentinel)).toBe('alive');
  await expect(notesLink).toHaveAttribute('aria-current', 'true');
  await expect(allLinksOpt).not.toHaveAttribute('aria-current', 'true');
  await expect(linksList.locator('[data-filter-bar-item]:visible')).toHaveCount(1);
  expect(new URL(page.url()).searchParams.get('lcat')).toBe('notes');
  expect(new URL(page.url()).searchParams.get('ref')).toBe('promo');

  // Custom slot="empty" + select facet in slotted FilterBar
  const slottedRoot = page.locator('#fixture-filter-slotted');
  await slottedRoot.locator('select[name="sday"]').selectOption('sun');
  await expect(page.locator('#fixture-custom-empty')).toBeVisible();
  await page.locator('#fixture-custom-empty [data-filter-bar-reset]').click();
  await expect(page.locator('#fixture-custom-empty')).toBeHidden();
  await expect(slottedRoot.locator('[data-filter-bar-item]:visible')).toHaveCount(1);

  // Shareable URL direct hydration: load a fresh URL with filter + sort params
  await page.goto(`${origin}/_primitives-fixture?ref=share&fcat=workshops&fsort=title-asc`);
  await expect(page.locator('#fixture-filter-form')).toHaveAttribute('data-filter-bar-enhanced', 'true');
  await expect(page.locator('#fixture-filter-form button[data-filter-value="workshops"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#fixture-filter-form [data-filter-bar-sort]')).toHaveValue('title-asc');
  await expect(page.locator('#fixture-filter-form-list [data-filter-bar-item]:visible')).toHaveCount(2);
  const sharedOrder = await page.locator('#fixture-filter-form-list [data-filter-bar-item]:visible').evaluateAll((els) => els.map((e) => e.id));
  expect(sharedOrder).toEqual(['ff-item-3', 'ff-item-1']);

  // View Transitions teardown across ClientRouter swap and clean re-init on return
  await page.locator('#nav-to-b').click();
  await expect(page.locator('#page-b-marker')).toBeVisible();
  await page.locator('#nav-to-a').click();
  await expect(page.locator('#fixture-filter-form')).toHaveAttribute('data-filter-bar-enhanced', 'true');
  await page.locator('#fixture-filter-form button[data-filter-value="guides"]').click();
  await expect(page.locator('#fixture-filter-form-list [data-filter-bar-item]:visible')).toHaveCount(2);

  // Dark surface contrast check via axe-core
  await page.evaluate(() => {
    const host = document.querySelector('#fixture-filter-form');
    if (host) {
      host.setAttribute('data-surface', 'dark');
      host.style.background = 'var(--color-surface)';
      host.style.color = 'var(--color-text)';
      host.style.padding = '1rem';
    }
  });
  const axeDark = await new AxeBuilder({ page }).include('#fixture-filter-form').analyze();
  expect(axeDark.violations).toEqual([]);

  // Styleguide axe scan for LTR and RTL FilterBar specimens
  await page.goto(`${origin}/_styleguide/`);
  await expect(page.locator('#specimen-filter-bar')).toHaveAttribute('data-filter-bar-enhanced', 'true');
  await page.locator('#specimen-filter-bar button[data-filter-value="guide"]').click();
  await expect(page.locator('#specimen-filter-list [data-filter-bar-item]:visible')).toHaveCount(2);
  const axeStyleguide = await new AxeBuilder({ page })
    .include('#specimen-filter-bar')
    .include('#specimen-filter-bar-rtl')
    .analyze();
  expect(axeStyleguide.violations).toEqual([]);

  expect(failedUrls).toEqual([]);
  expect(errors).toEqual([]);
});

test('behavior: FilterBar cross-browser LTR/RTL, keyboard, popstate, and axe across Chromium, Firefox, and WebKit', async ({}, info) => {
  test.skip(info.project.name && info.project.name !== 'chromium-1440', 'Cross-browser matrix runs once');
  const origin = process.env.VISUAL_ORIGIN;
  const engines = [
    { name: 'chromium', type: chromium },
    { name: 'firefox', type: firefox },
    { name: 'webkit', type: webkit },
  ];

  let testedEngines = 0;
  for (const engine of engines) {
    if (!existsSync(engine.type.executablePath())) continue;
    testedEngines += 1;

    const browser = await engine.type.launch({
      headless: true,
      channel: engine.name === 'chromium' ? 'chromium' : undefined,
    });
    try {
      const context = await browser.newContext({
        viewport: { width: 1280, height: 800 },
        reducedMotion: 'reduce',
      });
      const page = await context.newPage();
      const pageErrors = [];
      page.on('pageerror', (err) => pageErrors.push(err.message));

      const res = await page.goto(`${origin}/_primitives-fixture`);
      expect(res.status(), `${engine.name} status`).toBe(200);

      // RTL FilterBar links mode: keyboard activation, empty state, and Reset focus return
      const rtlRoot = page.locator('#fixture-filter-rtl');
      await expect(rtlRoot, `${engine.name} RTL enhanced`).toHaveAttribute('data-filter-bar-enhanced', 'true');

      const rtlGuides = rtlRoot.locator('a[data-filter-value="guides"]');
      const rtlEmptyOpt = rtlRoot.locator('a[data-filter-value="empty"]');
      const rtlAllOpt = rtlRoot.locator('a[data-filter-value="all"]');

      await rtlGuides.scrollIntoViewIfNeeded();
      await rtlGuides.focus();
      await page.keyboard.press('Enter');
      await expect(rtlGuides, `${engine.name} RTL aria-current`).toHaveAttribute('aria-current', 'true');
      await expect(rtlRoot.locator('[data-filter-bar-item]:visible'), `${engine.name} RTL visible count`).toHaveCount(1);

      await rtlEmptyOpt.click();
      await expect(rtlRoot.locator('[data-filter-bar-empty]'), `${engine.name} RTL empty state`).toBeVisible();
      const axeRtl = await new AxeBuilder({ page }).include('#fixture-filter-rtl-host').analyze();
      expect(axeRtl.violations, `${engine.name} RTL axe`).toEqual([]);

      await rtlRoot.locator('[data-filter-bar-empty] [data-filter-bar-reset]').click();
      await expect(rtlRoot.locator('[data-filter-bar-empty]'), `${engine.name} RTL reset hides empty`).toBeHidden();
      await expect(rtlRoot.locator('[data-filter-bar-item]:visible'), `${engine.name} RTL reset count`).toHaveCount(2);
      await expect(rtlAllOpt, `${engine.name} RTL reset restores focus`).toBeFocused();

      // URL sync + Back/Forward popstate across engines
      const formRoot = page.locator('#fixture-filter-form');
      await formRoot.locator('button[data-filter-value="guides"]').click();
      await formRoot.locator('button[data-filter-value="workshops"]').click();
      expect(new URL(page.url()).searchParams.get('fcat'), `${engine.name} workshops URL`).toBe('workshops');
      await page.goBack();
      expect(new URL(page.url()).searchParams.get('fcat'), `${engine.name} popstate back URL`).toBe('guides');
      await expect(formRoot.locator('button[data-filter-value="guides"]'), `${engine.name} popstate back pressed`).toHaveAttribute('aria-pressed', 'true');
      await page.goForward();
      expect(new URL(page.url()).searchParams.get('fcat'), `${engine.name} popstate forward URL`).toBe('workshops');
      await expect(formRoot.locator('button[data-filter-value="workshops"]'), `${engine.name} popstate forward pressed`).toHaveAttribute('aria-pressed', 'true');

      expect(pageErrors, `${engine.name} pageerrors`).toEqual([]);
      await context.close();
    } finally {
      await browser.close();
    }
  }

  expect(testedEngines).toBeGreaterThanOrEqual(1);
});

test('behavior: FilterBar mobile 390px and 320px reflow under enlarged accessibility text sizes and reduced motion', async ({ page }, info) => {
  test.skip(info.project.name && info.project.name !== 'chromium-1440', 'Mobile reflow suite runs once');
  await page.emulateMedia({ reducedMotion: 'reduce' });

  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));

  const origin = process.env.VISUAL_ORIGIN;
  const scaleCases = [
    { name: 'default', rootPct: '100%', bodyPct: '100%' },
    { name: 'root-130', rootPct: '130%', bodyPct: '100%' },
    { name: 'root-160', rootPct: '160%', bodyPct: '100%' },
    { name: 'root-200', rootPct: '200%', bodyPct: '100%' },
    { name: 'text-1.5x', rootPct: '100%', bodyPct: '150%' },
    { name: 'text-2x', rootPct: '100%', bodyPct: '200%' },
  ];

  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 740 });
    await page.goto(`${origin}/_primitives-fixture`);

    for (const sc of scaleCases) {
      await page.evaluate(({ rootPct, bodyPct }) => {
        document.documentElement.style.fontSize = rootPct;
        document.body.style.fontSize = bodyPct;
      }, sc);

      const btn = page.locator('#fixture-filter-form button[data-filter-value="guides"]');
      const sort = page.locator('#fixture-filter-form [data-filter-bar-sort]');
      await btn.scrollIntoViewIfNeeded();

      const btnBox = await btn.boundingBox();
      const sortBox = await sort.boundingBox();
      expect(btnBox.height, `${width}px ${sc.name} button touch height`).toBeGreaterThanOrEqual(43);
      expect(sortBox.height, `${width}px ${sc.name} select touch height`).toBeGreaterThanOrEqual(43);

      const pageOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 1,
      );
      expect(pageOverflow, `${width}px ${sc.name} page horizontal overflow`).toBe(false);
    }

    await page.evaluate(() => {
      document.documentElement.style.fontSize = '';
      document.body.style.fontSize = '';
    });

    const axeMobile = await new AxeBuilder({ page }).include('.filter-fixture').analyze();
    expect(axeMobile.violations).toEqual([]);
  }

  expect(errors).toEqual([]);
});

test('behavior: FilterBar zero-JS fallback (real links and <form method="get"> submission)', async ({ browser }, info) => {
  test.skip(info.project.name && info.project.name !== 'chromium-1440', 'Zero-JS suite runs once');
  const origin = process.env.VISUAL_ORIGIN;
  const context = await browser.newContext({
    javaScriptEnabled: false,
    viewport: { width: 1280, height: 800 },
  });

  try {
    const page = await context.newPage();
    const response = await page.goto(`${origin}/_primitives-fixture`);
    expect(response.status()).toBe(200);

    // Form mode keeps submit button visible and submits GET query string natively
    const formRoot = page.locator('#fixture-filter-form');
    await expect(formRoot.locator('[data-filter-bar-submit]')).toBeVisible();
    await Promise.all([
      page.waitForURL(/\bfcat=guides\b/),
      formRoot.locator('button[data-filter-value="guides"]').click(),
    ]);
    expect(new URL(page.url()).searchParams.get('fcat')).toBe('guides');

    // Multi-facet form submits checked checkboxes + radio via GET when clicking Apply
    await page.goto(`${origin}/_primitives-fixture`);
    const multiRoot = page.locator('#fixture-filter-multi');
    await multiRoot.locator('input[name="mtype"][value="article"]').check();
    await multiRoot.locator('input[name="mtopic"][value="css"]').check();
    await Promise.all([
      page.waitForURL(/\bmtype=article\b/),
      multiRoot.locator('[data-filter-bar-submit]').click(),
    ]);
    const submitted = new URL(page.url()).searchParams;
    expect(submitted.get('mtype')).toBe('article');
    expect(submitted.getAll('mtopic')).toEqual(['css']);

    // Links mode navigates natively via real <a href> query strings
    await page.goto(`${origin}/_primitives-fixture`);
    const linksRoot = page.locator('#fixture-filter-links');
    await Promise.all([
      page.waitForURL(/\blcat=notes\b/),
      linksRoot.locator('a[data-filter-value="notes"]').click(),
    ]);
    expect(new URL(page.url()).searchParams.get('lcat')).toBe('notes');
  } finally {
    await context.close();
  }
});
