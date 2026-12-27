import { existsSync } from 'node:fs';
import { test, expect, chromium, firefox, webkit } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test('behavior: PopoverMenu desktop interactions, anchor positioning, keyboard, Escape/focus return, modal stacking, axe, and View Transitions', async ({ page }, info) => {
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

  const actionsRoot = page.locator('#fixture-popover-actions');
  const actionsTrigger = actionsRoot.locator('[data-popover-trigger]');
  const actionsPanel = actionsRoot.locator('[data-popover-panel]');

  // Enhanced upgrade hides zero-JS <details> and fallbackHref links
  await expect(actionsRoot).toHaveAttribute('data-popover-enhanced', 'true');
  await expect(actionsRoot.locator('[data-popover-disclosure]')).toBeHidden();
  await expect(actionsTrigger).toBeVisible();
  await expect(actionsTrigger).toHaveAttribute('aria-expanded', 'false');
  await expect(actionsPanel).toHaveAttribute('popover', 'auto');
  await expect(actionsPanel).toBeHidden();

  await expect(page.locator('[data-popover-fallback="fixture-popover-fallback"]')).toBeHidden();
  await expect(page.locator('#fixture-popover-fallback [data-popover-trigger]')).toBeVisible();

  // Custom slot="trigger" transferred into enhanced button with accessible aria-label
  const customTrigger = page.locator('#fixture-popover-custom-trigger [data-popover-trigger]');
  await expect(customTrigger).toBeVisible();
  await expect(customTrigger).toHaveAttribute('aria-label', 'More item actions');
  await expect(customTrigger.locator('.popover-fixture-badge')).toBeVisible();

  // Open via click, check geometry, positioning, and axe-core
  await actionsTrigger.click();
  await expect(actionsPanel).toBeVisible();
  await expect(actionsTrigger).toHaveAttribute('aria-expanded', 'true');

  const triggerBox = await actionsTrigger.boundingBox();
  const panelBox = await actionsPanel.boundingBox();
  expect(panelBox.y).toBeGreaterThanOrEqual(triggerBox.y + triggerBox.height - 2);
  expect(panelBox.x).toBeGreaterThanOrEqual(0);
  expect(panelBox.x + panelBox.width).toBeLessThanOrEqual(1440);

  const axeOpen = await new AxeBuilder({ page }).include('.popover-fixture').analyze();
  expect(axeOpen.violations).toEqual([]);

  // data-popover-keep-open button keeps panel open on click
  await page.locator('#popover-keep-open-btn').click();
  await expect(actionsPanel).toBeVisible();

  // Ordinary action button closes panel and restores focus to trigger
  await page.locator('#popover-action-btn').click();
  await expect(actionsPanel).toBeHidden();
  await expect(actionsTrigger).toHaveAttribute('aria-expanded', 'false');
  await expect(actionsTrigger).toBeFocused();

  // Keyboard ArrowDown on closed trigger opens panel and focuses first item
  await page.keyboard.press('ArrowDown');
  await expect(actionsPanel).toBeVisible();
  await expect(page.locator('#popover-action-link')).toBeFocused();

  // ArrowDown / End / Home inside panel navigate focusable items
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('#popover-action-btn')).toBeFocused();
  await page.keyboard.press('End');
  await expect(page.locator('#popover-keep-open-btn')).toBeFocused();
  await page.keyboard.press('Home');
  await expect(page.locator('#popover-action-link')).toBeFocused();

  // Escape closes panel and restores focus to trigger
  await page.keyboard.press('Escape');
  await expect(actionsPanel).toBeHidden();
  await expect(actionsTrigger).toBeFocused();

  // Mutual exclusivity: opening locale menu closes actions menu
  await actionsTrigger.click();
  await expect(actionsPanel).toBeVisible();
  const localeTrigger = page.locator('#fixture-popover-locale [data-popover-trigger]');
  const localePanel = page.locator('#fixture-popover-locale [data-popover-panel]');
  await localeTrigger.click();
  await expect(localePanel).toBeVisible();
  await expect(actionsPanel).toBeHidden();
  await expect(actionsTrigger).toHaveAttribute('aria-expanded', 'false');

  // Outside click light-dismisses locale menu
  await page.mouse.click(4, 4);
  await expect(localePanel).toBeHidden();
  await expect(localeTrigger).toHaveAttribute('aria-expanded', 'false');

  // closeOnSelect={false} keeps panel open when clicking action button
  const customPanel = page.locator('#fixture-popover-custom-trigger [data-popover-panel]');
  await customTrigger.click();
  await expect(customPanel).toBeVisible();
  await page.locator('#popover-sticky-btn').click();
  await expect(customPanel).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(customPanel).toBeHidden();
  await expect(customTrigger).toBeFocused();

  // placement="top" opens above trigger when space exists above
  const topRoot = page.locator('#fixture-popover-top');
  const topTrigger = topRoot.locator('[data-popover-trigger]');
  const topPanel = topRoot.locator('[data-popover-panel]');
  await topTrigger.scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollBy(0, -240));
  await topTrigger.click();
  await expect(topPanel).toBeVisible();
  const topTrigBox = await topTrigger.boundingBox();
  const topPanelBox = await topPanel.boundingBox();
  if (topTrigBox.y > 220) {
    expect(topPanelBox.y + topPanelBox.height).toBeLessThanOrEqual(topTrigBox.y + 4);
  }
  await page.keyboard.press('Escape');
  await expect(topPanel).toBeHidden();

  // PopoverMenu inside Modal: first Escape closes only the PopoverMenu, second Escape closes the Modal
  const popoverModalTrigger = page.locator('[data-modal-open="fixture-popover-in-modal"]');
  const popoverModal = page.locator('#fixture-popover-in-modal');
  const innerTrigger = page.locator('#fixture-inner-popover [data-popover-trigger]');
  const innerPanel = page.locator('#fixture-inner-popover [data-popover-panel]');
  await popoverModalTrigger.click();
  await expect(popoverModal).toBeVisible();
  await innerTrigger.click();
  await expect(innerPanel).toBeVisible();
  await page.locator('#inner-popover-btn').focus();
  await page.keyboard.press('Escape');
  await expect(innerPanel).toBeHidden();
  await expect(popoverModal).toBeVisible();
  await expect(innerTrigger).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(popoverModal).toBeHidden();
  await expect(popoverModalTrigger).toBeFocused();

  // View Transitions teardown: open PopoverMenu closes cleanly across ClientRouter swap and re-inits on return
  await actionsTrigger.click();
  await expect(actionsPanel).toBeVisible();
  await page.evaluate(() => document.getElementById('nav-to-b')?.click());
  await expect(page.locator('#page-b-marker')).toBeVisible();

  await page.locator('#nav-to-a').click();
  await expect(page.locator('#fixture-popover-actions')).toHaveAttribute('data-popover-enhanced', 'true');
  await page.locator('#fixture-popover-actions [data-popover-trigger]').click();
  await expect(page.locator('#fixture-popover-actions [data-popover-panel]')).toBeVisible();
  await page.keyboard.press('Escape');
  const closingPointerEvents = await page.evaluate(() => {
    const panel = document.querySelector('#fixture-popover-actions [data-popover-panel]');
    return panel ? getComputedStyle(panel).pointerEvents : '';
  });
  expect(closingPointerEvents).toBe('none');
  await expect(page.locator('#fixture-popover-actions [data-popover-panel]')).toBeHidden();

  // Dark surface contrast check via axe-core
  await page.evaluate(() => {
    const host = document.querySelector('#fixture-popover-locale')?.parentElement;
    if (host) {
      host.setAttribute('data-surface', 'dark');
      host.style.background = 'var(--color-surface)';
      host.style.color = 'var(--color-text)';
    }
  });
  await page.locator('#fixture-popover-locale [data-popover-trigger]').click();
  await expect(page.locator('#fixture-popover-locale [data-popover-panel]')).toBeVisible();
  await page.waitForFunction(() => {
    const panel = document.querySelector('#fixture-popover-locale [data-popover-panel]');
    return panel ? getComputedStyle(panel).opacity === '1' : false;
  });
  const axeDark = await new AxeBuilder({ page }).include('#fixture-popover-locale').analyze();
  expect(axeDark.violations).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(page.locator('#fixture-popover-locale [data-popover-panel]')).toBeHidden();

  // Styleguide axe scan with specimen PopoverMenu open
  await page.goto(`${origin}/_styleguide/`);
  await expect(page.locator('#specimen-popover-menu')).toHaveAttribute('data-popover-enhanced', 'true');
  await page.locator('#specimen-popover-menu [data-popover-trigger]').click();
  await expect(page.locator('#specimen-popover-menu [data-popover-panel]')).toBeVisible();
  const axeStyleguide = await new AxeBuilder({ page }).include('#specimen-popover-menu').analyze();
  expect(axeStyleguide.violations).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(page.locator('#specimen-popover-menu [data-popover-panel]')).toBeHidden();

  expect(failedUrls).toEqual([]);
  expect(errors).toEqual([]);
});

test('behavior: PopoverMenu safe positioned fallback when Popover API and CSS Anchor Positioning are absent', async ({ page }, info) => {
  test.skip(info.project.name && info.project.name !== 'chromium-1440', 'Fallback path runs once on chromium-1440');
  await page.setViewportSize({ width: 390, height: 800 });

  await page.addInitScript(() => {
    delete HTMLElement.prototype.showPopover;
    delete HTMLElement.prototype.hidePopover;
    const origSupports = CSS.supports.bind(CSS);
    CSS.supports = (prop, val) => {
      if (typeof prop === 'string' && /(?:anchor-name|position-anchor|position-area|position-try)/.test(prop)) {
        return false;
      }
      return val === undefined ? origSupports(prop) : origSupports(prop, val);
    };
  });

  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));

  const origin = process.env.VISUAL_ORIGIN;
  await page.goto(`${origin}/_primitives-fixture`);

  const edgeRoot = page.locator('#fixture-popover-edge');
  const edgeTrigger = edgeRoot.locator('[data-popover-trigger]');
  const edgePanel = edgeRoot.locator('[data-popover-panel]');

  await expect(edgeRoot).toHaveAttribute('data-popover-enhanced', 'true');
  await expect(edgePanel).not.toHaveAttribute('popover', 'auto');
  await expect(edgePanel).toBeHidden();

  // Open right-edge trigger at 390px in fallback mode and confirm viewport clamping
  await edgeTrigger.scrollIntoViewIfNeeded();
  await edgeTrigger.click();
  await expect(edgePanel).toBeVisible();
  await expect(edgePanel).toHaveAttribute('data-popover-positioning', 'fallback');

  const box = await edgePanel.boundingBox();
  expect(box.x).toBeGreaterThanOrEqual(7);
  expect(box.x + box.width).toBeLessThanOrEqual(383);

  // Outside click closes fallback popover
  await page.mouse.click(4, 4);
  await expect(edgePanel).toBeHidden();

  // Reopen via keyboard ArrowDown and dismiss via Escape with focus return
  await edgeTrigger.focus();
  await page.keyboard.press('ArrowDown');
  await expect(edgePanel).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(edgePanel).toBeHidden();
  await expect(edgeTrigger).toBeFocused();

  expect(errors).toEqual([]);
});

test('behavior: PopoverMenu cross-browser LTR/RTL, 390px edge collision clamping, keyboard, and axe across Chromium, Firefox, and WebKit', async ({}, info) => {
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
      // 1) Desktop LTR + RTL check
      const desktopContext = await browser.newContext({
        viewport: { width: 1280, height: 800 },
        reducedMotion: 'reduce',
      });
      const desktopPage = await desktopContext.newPage();
      const desktopErrors = [];
      desktopPage.on('pageerror', (err) => desktopErrors.push(err.message));

      const res = await desktopPage.goto(`${origin}/_primitives-fixture`);
      expect(res.status(), `${engine.name} desktop status`).toBe(200);

      // RTL start-aligned popover aligns panel right edge near trigger right edge and stays in bounds
      const rtlRoot = desktopPage.locator('#fixture-popover-rtl');
      const rtlTrigger = rtlRoot.locator('[data-popover-trigger]');
      const rtlPanel = rtlRoot.locator('[data-popover-panel]');
      await expect(rtlRoot, `${engine.name} RTL enhanced`).toHaveAttribute('data-popover-enhanced', 'true');
      await rtlTrigger.scrollIntoViewIfNeeded();
      await rtlTrigger.focus();
      await desktopPage.keyboard.press('ArrowDown');
      await expect(rtlPanel, `${engine.name} RTL open`).toBeVisible();
      await expect(desktopPage.locator('#popover-rtl-item-1'), `${engine.name} RTL item 1 focused`).toBeFocused();

      const rtlTrigBox = await rtlTrigger.boundingBox();
      const rtlPanelBox = await rtlPanel.boundingBox();
      expect(rtlPanelBox.x, `${engine.name} RTL panel left in bounds`).toBeGreaterThanOrEqual(0);
      expect(rtlPanelBox.x + rtlPanelBox.width, `${engine.name} RTL panel right in bounds`).toBeLessThanOrEqual(1281);
      // In RTL start alignment, panel right edge anchors near trigger right edge
      expect(Math.abs((rtlPanelBox.x + rtlPanelBox.width) - (rtlTrigBox.x + rtlTrigBox.width)), `${engine.name} RTL start edge alignment`).toBeLessThanOrEqual(24);

      const axeRtl = await new AxeBuilder({ page: desktopPage }).include('#fixture-popover-rtl-host').analyze();
      expect(axeRtl.violations, `${engine.name} RTL axe`).toEqual([]);

      // ArrowDown then Escape restores focus to RTL trigger
      await desktopPage.keyboard.press('ArrowDown');
      await expect(desktopPage.locator('#popover-rtl-item-2'), `${engine.name} RTL item 2 focused`).toBeFocused();
      await desktopPage.keyboard.press('Escape');
      await expect(rtlPanel, `${engine.name} RTL closed on Escape`).toBeHidden();
      await expect(rtlTrigger, `${engine.name} RTL focus returned`).toBeFocused();

      // Pointer-opening trigger then pressing Escape restores focus across all engines (including WebKit)
      const actionsTrigger = desktopPage.locator('#fixture-popover-actions [data-popover-trigger]');
      const actionsPanel = desktopPage.locator('#fixture-popover-actions [data-popover-panel]');
      await actionsTrigger.scrollIntoViewIfNeeded();
      await desktopPage.evaluate(() => document.activeElement?.blur?.());
      await actionsTrigger.click();
      await expect(actionsPanel, `${engine.name} click-open visible`).toBeVisible();
      await desktopPage.keyboard.press('Escape');
      await expect(actionsPanel, `${engine.name} click-open Escape closes`).toBeHidden();
      await expect(actionsTrigger, `${engine.name} click-open Escape restores trigger focus`).toBeFocused();

      // Transformed ancestor keeps anchored/fallback panel aligned with trigger (catches Firefox Anchor Positioning offset)
      await desktopPage.evaluate(() => {
        const host = document.querySelector('#fixture-popover-actions')?.parentElement;
        if (host) host.style.transform = 'translateX(40px)';
      });
      await actionsTrigger.click();
      await expect(actionsPanel, `${engine.name} transformed-ancestor open`).toBeVisible();
      await expect.poll(
        () =>
          desktopPage.evaluate(() => {
            const trig = document.querySelector('#fixture-popover-actions [data-popover-trigger]').getBoundingClientRect();
            const panel = document.querySelector('#fixture-popover-actions [data-popover-panel]').getBoundingClientRect();
            return Math.abs(panel.left - trig.left);
          }),
        { message: `${engine.name} transformed-ancestor horizontal alignment` },
      ).toBeLessThanOrEqual(4);
      await desktopPage.keyboard.press('Escape');
      await expect(actionsPanel).toBeHidden();

      expect(desktopErrors, `${engine.name} desktop pageerrors`).toEqual([]);
      await desktopContext.close();

      // 2) Mobile 390px edge collision check (LTR right-edge + RTL end-edge)
      const mobileContext = await browser.newContext({
        viewport: { width: 390, height: 800 },
        reducedMotion: 'reduce',
      });
      const mobilePage = await mobileContext.newPage();
      const mobileErrors = [];
      mobilePage.on('pageerror', (err) => mobileErrors.push(err.message));

      await mobilePage.goto(`${origin}/_primitives-fixture`);

      const edgeTrigger = mobilePage.locator('#fixture-popover-edge [data-popover-trigger]');
      const edgePanel = mobilePage.locator('#fixture-popover-edge [data-popover-panel]');
      await edgeTrigger.scrollIntoViewIfNeeded();
      await edgeTrigger.click();
      await expect(edgePanel, `${engine.name} 390px edge open`).toBeVisible();

      const edgeBox = await edgePanel.boundingBox();
      expect(edgeBox.x, `${engine.name} 390px edge left`).toBeGreaterThanOrEqual(0);
      expect(edgeBox.x + edgeBox.width, `${engine.name} 390px edge right`).toBeLessThanOrEqual(391);

      const overflow390 = await mobilePage.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 1,
      );
      expect(overflow390, `${engine.name} 390px page horizontal overflow`).toBe(false);

      await mobilePage.keyboard.press('Escape');
      await expect(edgePanel, `${engine.name} 390px edge closed`).toBeHidden();

      // RTL end-aligned popover at 390px also stays strictly inside viewport
      const rtlEndTrigger = mobilePage.locator('#fixture-popover-rtl-end [data-popover-trigger]');
      const rtlEndPanel = mobilePage.locator('#fixture-popover-rtl-end [data-popover-panel]');
      await rtlEndTrigger.scrollIntoViewIfNeeded();
      await rtlEndTrigger.click();
      await expect(rtlEndPanel, `${engine.name} 390px RTL end open`).toBeVisible();
      const rtlEndBox = await rtlEndPanel.boundingBox();
      expect(rtlEndBox.x, `${engine.name} 390px RTL end left`).toBeGreaterThanOrEqual(0);
      expect(rtlEndBox.x + rtlEndBox.width, `${engine.name} 390px RTL end right`).toBeLessThanOrEqual(391);
      await mobilePage.keyboard.press('Escape');
      await expect(rtlEndPanel).toBeHidden();

      expect(mobileErrors, `${engine.name} 390px pageerrors`).toEqual([]);
      await mobileContext.close();
    } finally {
      await browser.close();
    }
  }

  expect(testedEngines).toBeGreaterThanOrEqual(1);
});

test('behavior: PopoverMenu mobile 390px and 320px reflow under enlarged accessibility text sizes and reduced motion', async ({ page }, info) => {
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

      const trigger = page.locator('#fixture-popover-edge [data-popover-trigger]');
      const panel = page.locator('#fixture-popover-edge [data-popover-panel]');
      await trigger.scrollIntoViewIfNeeded();

      const trigBox = await trigger.boundingBox();
      expect(trigBox.height, `${width}px ${sc.name} target height`).toBeGreaterThanOrEqual(43);

      await trigger.click();
      await expect(panel).toBeVisible();

      const panelBox = await panel.boundingBox();
      expect(panelBox.x, `${width}px ${sc.name} panel left`).toBeGreaterThanOrEqual(-1);
      expect(panelBox.x + panelBox.width, `${width}px ${sc.name} panel right`).toBeLessThanOrEqual(width + 1);

      const pageOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 1,
      );
      expect(pageOverflow, `${width}px ${sc.name} page horizontal overflow`).toBe(false);

      await page.keyboard.press('Escape');
      await expect(panel).toBeHidden();
    }

    await page.evaluate(() => {
      document.documentElement.style.fontSize = '';
      document.body.style.fontSize = '';
    });

    await page.locator('#fixture-popover-edge [data-popover-trigger]').click();
    const axeMobile = await new AxeBuilder({ page }).include('#fixture-popover-edge').analyze();
    expect(axeMobile.violations).toEqual([]);
    await page.keyboard.press('Escape');
  }

  expect(errors).toEqual([]);
});

test('behavior: PopoverMenu zero-JS fallback (<details> disclosure and fallbackHref direct link)', async ({ browser }, info) => {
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

    // Default mode: <details> disclosure opens natively with 0 KB JS and hides JS-only trigger
    const actionsRoot = page.locator('#fixture-popover-actions');
    const summary = actionsRoot.locator('[data-popover-summary]');
    const jsTrigger = actionsRoot.locator('[data-popover-trigger]');
    const panel = actionsRoot.locator('[data-popover-panel]');

    await expect(jsTrigger).toBeHidden();
    await expect(summary).toBeVisible();
    await expect(panel).toBeHidden();

    await summary.click();
    await expect(panel).toBeVisible();
    await expect(page.locator('#popover-action-link')).toBeVisible();

    await summary.click();
    await expect(panel).toBeHidden();

    // fallbackHref mode: direct <a> link visible while JS trigger and panel stay hidden
    const fallbackLink = page.locator('[data-popover-fallback="fixture-popover-fallback"]');
    const fallbackTrigger = page.locator('#fixture-popover-fallback [data-popover-trigger]');
    const fallbackPanel = page.locator('#fixture-popover-fallback [data-popover-panel]');

    await expect(fallbackLink).toBeVisible();
    await expect(fallbackLink).toHaveAttribute('href', '#section-architecture');
    await expect(fallbackTrigger).toBeHidden();
    await expect(fallbackPanel).toBeHidden();
  } finally {
    await context.close();
  }
});
