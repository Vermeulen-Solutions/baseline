import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test('behavior: MegaMenu desktop WAI-ARIA disclosure, keyboard, safe-triangle hover, touch, axe, and View Transitions', async ({ page }, info) => {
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
  const response = await page.goto(`${origin}/_primitives-fixture`);
  expect(response.status()).toBe(200);

  const menu = page.locator('#fixture-mega-menu');
  await expect(menu).toHaveAttribute('data-mega-menu-enhanced', 'true');
  await expect(menu).toHaveAttribute('data-mega-menu-mode', 'desktop');

  // Verify WAI-ARIA Disclosure Navigation semantics (never role="menu" / role="menuitem")
  await expect(menu.locator('[role="menu"], [role="menuitem"]')).toHaveCount(0);

  const productsBtn = menu.locator('[data-mega-trigger="products"]');
  const resourcesBtn = menu.locator('[data-mega-trigger="resources"]');
  const companyBtn = menu.locator('[data-mega-trigger="company"]');
  const productsPanel = menu.locator('[data-mega-panel="products"]');
  const resourcesPanel = menu.locator('[data-mega-panel="resources"]');
  const companyPanel = menu.locator('[data-mega-panel="company"]');

  // Labeled panel uses ARIA 1.2 role="group"; unlabeled panel has no role
  await expect(productsPanel).toHaveAttribute('role', 'group');
  await expect(productsPanel).toHaveAttribute('aria-label', 'Products overview');
  await expect(resourcesPanel).not.toHaveAttribute('role');

  await expect(productsBtn).toBeVisible();
  await expect(productsBtn).toHaveAttribute('aria-expanded', 'false');
  await expect(productsPanel).toHaveAttribute('popover', 'auto');
  await expect(productsPanel).toBeHidden();

  // Axe scan at rest on desktop
  const axeRest = await new AxeBuilder({ page }).include('#fixture-mega-menu').analyze();
  expect(axeRest.violations).toEqual([]);

  // Click open stays open when mouse moves away and is not hijacked by hovering a sibling trigger
  await productsBtn.click();
  await expect(productsBtn).toHaveAttribute('aria-expanded', 'true');
  await expect(productsPanel).toBeVisible();
  await page.mouse.move(10, 10);
  await page.waitForTimeout(350);
  await expect(productsPanel).toBeVisible();
  const resBoxInit = await resourcesBtn.boundingBox();
  await page.mouse.move(resBoxInit.x + resBoxInit.width / 2, resBoxInit.y + resBoxInit.height / 2);
  await page.waitForTimeout(180);
  await expect(productsPanel).toBeVisible();
  await expect(resourcesPanel).toBeHidden();

  // Clicking non-focusable content (heading) inside an open panel does not trigger focus-leave dismissal
  await page.locator('#mm-link-widgets').focus();
  await page.locator('.mega-fixture-heading').first().click();
  await page.waitForTimeout(80);
  await expect(productsPanel).toBeVisible();

  // Axe scan while mega panel is open in Top Layer
  const axeOpen = await new AxeBuilder({ page }).include('#fixture-mega-menu').analyze();
  expect(axeOpen.violations).toEqual([]);

  // Viewport bounds check: open panel never overflows viewport horizontally
  const panelBounds = await productsPanel.boundingBox();
  expect(panelBounds.x).toBeGreaterThanOrEqual(0);
  expect(panelBounds.x + panelBounds.width).toBeLessThanOrEqual(1440);

  await productsBtn.click();
  await expect(productsBtn).toHaveAttribute('aria-expanded', 'false');
  await expect(productsPanel).toBeHidden();

  // Mutual exclusivity: opening Resources closes Products
  await productsBtn.click();
  await expect(productsPanel).toBeVisible();
  await resourcesBtn.click();
  await expect(resourcesPanel).toBeVisible();
  await expect(resourcesBtn).toHaveAttribute('aria-expanded', 'true');
  await expect(productsPanel).toBeHidden();
  await expect(productsBtn).toHaveAttribute('aria-expanded', 'false');

  // Outside click light-dismisses open panel
  await page.locator('#fixture-heading').click();
  await expect(resourcesPanel).toBeHidden();
  await expect(resourcesBtn).toHaveAttribute('aria-expanded', 'false');

  // Keyboard navigation: Enter opens, Tab moves directly into panel, Escape closes and returns focus
  await productsBtn.focus();
  await page.keyboard.press('Enter');
  await expect(productsPanel).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(page.locator('#mm-link-widgets')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(productsPanel).toBeHidden();
  await expect(productsBtn).toBeFocused();

  // ArrowDown on open trigger moves focus into first panel link
  await page.keyboard.press('Space');
  await expect(productsPanel).toBeVisible();
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('#mm-link-widgets')).toBeFocused();

  // Tabbing past last link in panel triggers focus-leave dismissal
  await page.locator('#mm-link-docs').focus();
  await page.keyboard.press('Tab');
  await expect(productsPanel).toBeHidden();
  await expect(resourcesBtn).toBeFocused();

  // Top-level ArrowRight / ArrowLeft / Home / End navigation (LTR and RTL)
  await productsBtn.focus();
  await page.keyboard.press('ArrowRight');
  await expect(resourcesBtn).toBeFocused();
  await page.keyboard.press('End');
  await expect(menu.locator('a.mega-menu__link', { hasText: 'Contact' })).toBeFocused();
  await page.keyboard.press('Home');
  await expect(productsBtn).toBeFocused();

  // Verify RTL reverses ArrowLeft/ArrowRight top-level navigation
  await menu.evaluate((el) => el.setAttribute('dir', 'rtl'));
  await productsBtn.focus();
  await page.keyboard.press('ArrowLeft');
  await expect(resourcesBtn).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(productsBtn).toBeFocused();
  await menu.evaluate((el) => el.removeAttribute('dir'));

  // Hybrid link + disclosure button work independently
  await companyBtn.click();
  await expect(companyPanel).toBeVisible();
  await expect(companyBtn).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Escape');
  await expect(companyPanel).toBeHidden();

  // Touch pointerenter does NOT trigger hover open
  await productsBtn.dispatchEvent('pointerenter', { pointerType: 'touch', clientX: 50, clientY: 20 });
  await page.waitForTimeout(160);
  await expect(productsPanel).toBeHidden();

  // Mouse hover opens after intent delay, slow diagonal aim (260ms, inside 450ms safe-triangle budget)
  // across adjacent trigger stays open, and moving into panel keeps it open
  const prodBox = await productsBtn.boundingBox();
  const resBox = await resourcesBtn.boundingBox();
  await page.mouse.move(prodBox.x + prodBox.width / 2, prodBox.y + prodBox.height / 2);
  await expect(productsPanel).toBeVisible({ timeout: 1000 });
  const openPanelBox = await productsPanel.boundingBox();
  await page.mouse.move(resBox.x + 12, resBox.y + resBox.height - 2, { steps: 3 });
  await page.waitForTimeout(130);
  await page.mouse.move(resBox.x + 30, resBox.y + resBox.height + 2, { steps: 3 });
  await page.waitForTimeout(130);
  await expect(productsPanel).toBeVisible();
  await expect(resourcesPanel).toBeHidden();
  await page.mouse.move(openPanelBox.x + Math.min(openPanelBox.width - 24, resBox.x + 24), openPanelBox.y + 24, { steps: 3 });
  await page.waitForTimeout(260);
  await expect(productsPanel).toBeVisible();

  // Hover-opened panel stays open when keyboard focus moves inside and mouse leaves (WCAG 1.4.13)
  await productsBtn.focus();
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('#mm-link-widgets')).toBeFocused();
  await page.mouse.move(10, 10);
  await page.waitForTimeout(350);
  await expect(productsPanel).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(productsPanel).toBeHidden();

  // Hover->click promotion within 300ms keeps panel open even after mouse leaves
  await page.mouse.move(prodBox.x + prodBox.width / 2, prodBox.y + prodBox.height / 2);
  await expect(productsPanel).toBeVisible({ timeout: 1000 });
  await page.mouse.click(prodBox.x + prodBox.width / 2, prodBox.y + prodBox.height / 2);
  await page.mouse.move(10, 10);
  await page.waitForTimeout(350);
  await expect(productsPanel).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(productsPanel).toBeHidden();

  // Hover open without focus inside closes after hoverCloseDelay when pointer moves away
  await page.mouse.move(prodBox.x + prodBox.width / 2, prodBox.y + prodBox.height / 2);
  await expect(productsPanel).toBeVisible({ timeout: 1000 });
  await page.mouse.move(10, 10);
  await expect(productsPanel).toBeHidden({ timeout: 1000 });

  // Reduced motion opens and closes instantaneously without errors
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await productsBtn.click();
  await expect(productsPanel).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(productsPanel).toBeHidden();

  // BFCache pageshow persisted closes open panels
  await productsBtn.click();
  await expect(productsPanel).toBeVisible();
  await page.evaluate(() => {
    const ev = new Event('pageshow');
    Object.defineProperty(ev, 'persisted', { value: true });
    window.dispatchEvent(ev);
  });
  await expect(productsPanel).toBeHidden();

  // View Transitions (<ClientRouter />) teardown and re-initialization
  await productsBtn.click();
  await expect(productsPanel).toBeVisible();
  const docHandle = await page.evaluateHandle(() => document);
  await page.evaluate(() => {
    window.__mmCtrlBefore = document.getElementById('fixture-mega-menu')?.__megaMenuController;
  });

  await page.locator('#nav-to-b').click();
  await page.waitForSelector('#page-b-marker');
  expect(await page.evaluate((d) => d === document, docHandle)).toBe(true);
  const tornDown = await page.evaluate(() => ({
    destroyed: window.__mmCtrlBefore?.isDestroyed,
    aborted: window.__mmCtrlBefore?.abortSignal?.aborted,
  }));
  expect(tornDown).toEqual({ destroyed: true, aborted: true });

  // Navigate back to Page A -> clean re-init and MutationObserver disconnect purge
  await page.locator('#nav-to-a').click();
  await page.waitForSelector('#fixture-mega-menu[data-mega-menu-enhanced="true"]');
  await page.locator('#fixture-mega-menu [data-mega-trigger="products"]').click();
  await expect(page.locator('#fixture-mega-menu [data-mega-panel="products"]')).toBeVisible();

  await page.evaluate(() => {
    const el = document.getElementById('fixture-mega-menu');
    window.__mmCtrlAfter = el?.__megaMenuController;
    el?.remove();
  });
  await page.waitForTimeout(50);
  expect(await page.evaluate(() => window.__mmCtrlAfter?.isDestroyed && window.__mmCtrlAfter?.abortSignal?.aborted)).toBe(true);

  // Verify /_styleguide specimen passes axe with panel open, flips above near viewport bottom,
  // and closes if a non-sticky menu scrolls completely offscreen
  const sgRes = await page.goto(`${origin}/_styleguide`);
  expect(sgRes.status()).toBe(200);
  const sgMenu = page.locator('#specimen-mega-menu');
  const sgCatBtn = sgMenu.locator('[data-mega-trigger="catalog"]');
  const sgCatPanel = sgMenu.locator('[data-mega-panel="catalog"]');
  await expect(sgMenu).toHaveAttribute('data-mega-menu-mode', 'desktop');
  await sgCatBtn.click();
  await expect(sgCatPanel).toBeVisible();
  const axeSg = await new AxeBuilder({ page }).include('#specimen-mega-menu').analyze();
  expect(axeSg.violations).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(sgCatPanel).toBeHidden();

  const nearBottom = await sgCatBtn.evaluate((el) => {
    const rect = el.getBoundingClientRect();
    window.scrollBy({ top: rect.top - (window.innerHeight - 80), behavior: 'instant' });
    const after = el.getBoundingClientRect();
    return { x: after.left + after.width / 2, y: after.top + after.height / 2, top: after.top };
  });
  await page.mouse.click(nearBottom.x, nearBottom.y);
  await expect(sgCatPanel).toBeVisible();
  await expect(sgCatPanel).toHaveAttribute('data-placement', 'top');
  const flippedBox = await sgCatPanel.boundingBox();
  expect(flippedBox.y).toBeGreaterThanOrEqual(0);
  expect(flippedBox.y + flippedBox.height).toBeLessThanOrEqual(nearBottom.top + 1);

  await sgCatBtn.evaluate(() => window.scrollBy({ top: 1000, behavior: 'instant' }));
  await expect(sgCatPanel).toBeHidden();

  expect(failedUrls).toEqual([]);
  expect(errors).toEqual([]);
});

test('behavior: MegaMenu tablet touch tap toggles cleanly without hover interference', async ({ browser }, info) => {
  test.skip(info.project.name && info.project.name !== 'chromium-1440', 'Tablet touch suite runs once');
  const origin = process.env.VISUAL_ORIGIN;
  const context = await browser.newContext({ viewport: { width: 1024, height: 768 }, hasTouch: true });
  try {
    const page = await context.newPage();
    const res = await page.goto(`${origin}/_primitives-fixture`);
    expect(res.status()).toBe(200);
    const prodBtn = page.locator('#fixture-mega-menu [data-mega-trigger="products"]');
    const prodPanel = page.locator('#fixture-mega-menu [data-mega-panel="products"]');
    await prodBtn.tap();
    await expect(prodPanel).toBeVisible();
    await page.waitForTimeout(300);
    await expect(prodPanel).toBeVisible();
    await prodBtn.tap();
    await expect(prodPanel).toBeHidden();
  } finally {
    await context.close();
  }
});

test('behavior: MegaMenu 390px/320px mobile disclosures, enlarged phone text reflow, Escape hierarchy, and axe', async ({ page }, info) => {
  test.skip(info.project.name && info.project.name !== 'chromium-390', 'Mobile suite runs once at 390px');
  await page.setViewportSize({ width: 390, height: 844 });

  const errors = [];
  const failedUrls = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('response', (res) => {
    if (res.status() >= 400 && new URL(res.url()).pathname !== '/favicon.ico') {
      failedUrls.push(`${res.status()} ${res.url()}`);
    }
  });

  const origin = process.env.VISUAL_ORIGIN;
  const response = await page.goto(`${origin}/_primitives-fixture`);
  expect(response.status()).toBe(200);

  const menu = page.locator('#fixture-mega-menu');
  await expect(menu).toHaveAttribute('data-mega-menu-mode', 'mobile');

  const mobileToggle = menu.locator('[data-mega-mobile-toggle]');
  const mobileClose = menu.locator('[data-mega-mobile-close]');
  const prodSummary = menu.locator('[data-mega-summary="products"]');
  const resSummary = menu.locator('[data-mega-summary="resources"]');

  // Mobile toggle tap target >= 44px
  const toggleBox = await mobileToggle.boundingBox();
  expect(toggleBox.height).toBeGreaterThanOrEqual(44);

  await mobileToggle.click();
  await expect(mobileToggle).toHaveAttribute('aria-expanded', 'true');
  await expect(mobileClose).toBeVisible();
  await expect(prodSummary).toBeVisible();

  // Open Products nested disclosure, then Resources -> native <details name> exclusivity closes Products
  await prodSummary.click();
  await expect(prodSummary).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('#mm-link-widgets')).toBeVisible();

  // Axe scan with mobile drawer and nested disclosure open
  const axeMobile = await new AxeBuilder({ page }).include('#fixture-mega-menu').analyze();
  expect(axeMobile.violations).toEqual([]);

  await resSummary.click();
  await expect(resSummary).toHaveAttribute('aria-expanded', 'true');
  await expect(prodSummary).toHaveAttribute('aria-expanded', 'false');

  // Escape inside nested disclosure closes nested disclosure first (focus -> summary),
  // second Escape closes mobile drawer (focus -> mobile toggle).
  await page.locator('#mm-link-guides').focus();
  await page.keyboard.press('Escape');
  await expect(resSummary).toHaveAttribute('aria-expanded', 'false');
  await expect(resSummary).toBeFocused();
  await expect(mobileToggle).toHaveAttribute('aria-expanded', 'true');

  await page.keyboard.press('Escape');
  await expect(mobileToggle).toHaveAttribute('aria-expanded', 'false');
  await expect(mobileToggle).toBeFocused();

  // Close button closes drawer and returns focus
  await mobileToggle.click();
  await mobileClose.click();
  await expect(mobileToggle).toHaveAttribute('aria-expanded', 'false');
  await expect(mobileToggle).toBeFocused();

  // Enlarged phone text reflow at 390px and 320px (130%, 160%, 200% root font size)
  await mobileToggle.click();
  await prodSummary.click();
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    for (const scale of [1.3, 1.6, 2.0]) {
      await page.evaluate((s) => {
        document.documentElement.style.fontSize = `${s * 100}%`;
      }, scale);
      const overflow = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      }));
      expect(overflow.scrollWidth, `No horizontal overflow at ${width}px @ ${scale * 100}% text`).toBeLessThanOrEqual(overflow.clientWidth + 1);
    }
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '';
    });

    // Text-only scaling (boxes unchanged, text scaled 1.5x and 2x)
    for (const scale of [1.5, 2.0]) {
      await page.evaluate((s) => {
        document.body.style.fontSize = `${s * 100}%`;
      }, scale);
      const overflow = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      }));
      expect(overflow.scrollWidth, `No horizontal overflow at ${width}px @ ${scale}x text-only`).toBeLessThanOrEqual(overflow.clientWidth + 1);
    }
    await page.evaluate(() => {
      document.body.style.fontSize = '';
    });
  }

  expect(failedUrls).toEqual([]);
  expect(errors).toEqual([]);
});

test('behavior: MegaMenu zero-JS fallback works natively on desktop and mobile', async ({ browser }, info) => {
  test.skip(info.project.name && info.project.name !== 'chromium-1440', 'Zero-JS fallback suite runs once');
  const origin = process.env.VISUAL_ORIGIN;
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 1440, height: 900 } });
  try {
    const page = await context.newPage();
    const res = await page.goto(`${origin}/_primitives-fixture`);
    expect(res.status()).toBe(200);

    const menu = page.locator('#fixture-mega-menu');
    // Enhanced trigger buttons remain hidden without JS (no inert controls)
    await expect(menu.locator('[data-mega-trigger="products"]')).toBeHidden();
    // Native <details name> disclosures work directly on desktop
    const prodSummary = menu.locator('[data-mega-summary="products"]');
    const resSummary = menu.locator('[data-mega-summary="resources"]');
    await expect(prodSummary).toBeVisible();
    await prodSummary.click();
    await expect(page.locator('#mm-link-widgets')).toBeVisible();
    await resSummary.click();
    await expect(page.locator('#mm-link-guides')).toBeVisible();
    await expect(page.locator('#mm-link-widgets')).toBeHidden();

    // Mobile zero-JS at 390px: drawer toggle + nested disclosures with zero horizontal overflow
    await page.setViewportSize({ width: 390, height: 844 });
    const mobileToggle = menu.locator('[data-mega-mobile-toggle]');
    await expect(mobileToggle).toBeVisible();
    await mobileToggle.click();
    await prodSummary.click();
    await expect(page.locator('#mm-link-widgets')).toBeVisible();
    const overflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth + 1);
  } finally {
    await context.close();
  }
});
