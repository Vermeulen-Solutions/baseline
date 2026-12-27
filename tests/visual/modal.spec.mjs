import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test('behavior: Modal/Drawer desktop variants, backdrop-drag guard, focus return, scroll lock, RTL, axe, and View Transitions', async ({ page }, info) => {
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

  const centerModal = page.locator('#fixture-modal-center');
  const centerTrigger = page.locator('[data-modal-open="fixture-modal-center"]');
  await expect(centerModal).toHaveAttribute('data-modal-enhanced', 'true');
  await expect(centerModal).not.toHaveAttribute('open', '');
  await expect(centerModal).toHaveAttribute('aria-labelledby', 'fixture-modal-center-title');
  await expect(centerModal).toHaveAttribute('aria-describedby', 'fixture-modal-center-description');

  // Fallback modal hides its fallback link and exposes its enhanced trigger when JS runs
  await expect(page.locator('[data-modal-fallback="fixture-modal-fallback"]')).toBeHidden();
  await expect(page.locator('[data-modal-trigger-for="fixture-modal-fallback"]')).toBeVisible();

  // Open center modal via keyboard Enter, verify scroll lock, aria-expanded, and geometry
  await centerTrigger.focus();
  await page.keyboard.press('Enter');
  await expect(centerModal).toBeVisible();
  await expect(centerTrigger).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('html')).toHaveAttribute('data-modal-scroll-lock', 'true');

  const centerBox = await centerModal.boundingBox();
  expect(centerBox.x).toBeGreaterThan(100);
  expect(centerBox.x + centerBox.width).toBeLessThan(1340);
  expect(centerBox.y).toBeGreaterThan(20);

  // Axe scan while centered modal is open
  const axeCenter = await new AxeBuilder({ page }).include('#fixture-modal-center').analyze();
  expect(axeCenter.violations).toEqual([]);

  // Text-selection drag from inside dialog onto backdrop MUST NOT dismiss (native closedby="any")
  const selectableBox = await page.locator('#modal-selectable-text').boundingBox();
  await page.mouse.move(selectableBox.x + 20, selectableBox.y + 8);
  await page.mouse.down();
  await page.mouse.move(10, 10, { steps: 6 });
  await page.mouse.up();
  await page.waitForTimeout(80);
  await expect(centerModal).toBeVisible();

  // Genuine backdrop click closes dialog and restores focus to trigger
  await page.mouse.click(10, 10);
  await expect(centerModal).toBeHidden();
  await expect(centerTrigger).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('html')).not.toHaveAttribute('data-modal-scroll-lock', 'true');
  await expect(centerTrigger).toBeFocused();

  // Native Invoker Command button opens modal, confirm button sets returnValue, focus returns
  const nativeInvoker = page.locator('#fixture-native-invoker');
  await nativeInvoker.click();
  await expect(centerModal).toBeVisible();
  await expect(nativeInvoker).toHaveAttribute('aria-expanded', 'true');
  await page.locator('#modal-confirm-btn').click();
  await expect(centerModal).toBeHidden();
  expect(await centerModal.evaluate((el) => el.returnValue)).toBe('confirmed');
  await expect(nativeInvoker).toBeFocused();

  // Escape closes dialog and restores focus
  await centerTrigger.click();
  await expect(centerModal).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(centerModal).toBeHidden();
  await expect(centerTrigger).toBeFocused();

  // drawer-start variant: pinned to left edge in LTR, full viewport height
  const startDrawer = page.locator('#fixture-drawer-start');
  const startTrigger = page.locator('[data-modal-open="fixture-drawer-start"]');
  await startTrigger.click();
  await expect(startDrawer).toBeVisible();
  const startBox = await startDrawer.boundingBox();
  expect(startBox.x).toBeLessThanOrEqual(1);
  expect(startBox.y).toBeLessThanOrEqual(1);
  expect(startBox.height).toBeGreaterThanOrEqual(895);
  await page.keyboard.press('Escape');
  await expect(startDrawer).toBeHidden();
  await expect(startTrigger).toBeFocused();

  // drawer-end + nested stacked modal: right edge in LTR, reference-counted scroll lock, focus return chain
  const endDrawer = page.locator('#fixture-drawer-end');
  const endTrigger = page.locator('#fixture-drawer-end-trigger');
  const nestedModal = page.locator('#fixture-modal-nested');
  const nestedTrigger = page.locator('#open-nested-modal-btn');

  await endTrigger.click();
  await expect(endDrawer).toBeVisible();
  const endBox = await endDrawer.boundingBox();
  expect(endBox.x + endBox.width).toBeGreaterThanOrEqual(1438);
  expect(endBox.height).toBeGreaterThanOrEqual(895);

  await nestedTrigger.click();
  await expect(nestedModal).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-modal-scroll-lock', 'true');

  // Close nested modal: parent drawer remains open and scroll lock remains active
  await page.keyboard.press('Escape');
  await expect(nestedModal).toBeHidden();
  await expect(endDrawer).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-modal-scroll-lock', 'true');
  await expect(nestedTrigger).toBeFocused();

  // Close parent drawer: scroll lock clears and focus returns to external trigger
  await page.keyboard.press('Escape');
  await expect(endDrawer).toBeHidden();
  await expect(page.locator('html')).not.toHaveAttribute('data-modal-scroll-lock', 'true');
  await expect(endTrigger).toBeFocused();

  // sheet-bottom variant: anchored to bottom edge
  const bottomSheet = page.locator('#fixture-sheet-bottom');
  const sheetTrigger = page.locator('[data-modal-open="fixture-sheet-bottom"]');
  await sheetTrigger.click();
  await expect(bottomSheet).toBeVisible();
  const sheetBox = await bottomSheet.boundingBox();
  expect(sheetBox.y + sheetBox.height).toBeGreaterThanOrEqual(898);
  await page.keyboard.press('Escape');
  await expect(bottomSheet).toBeHidden();

  // closedBy="closerequest": backdrop click does not dismiss, Escape does
  const crModal = page.locator('#fixture-modal-closerequest');
  const crTrigger = page.locator('[data-modal-open="fixture-modal-closerequest"]');
  await crTrigger.click();
  await expect(crModal).toBeVisible();
  await page.mouse.click(10, 10);
  await page.waitForTimeout(80);
  await expect(crModal).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(crModal).toBeHidden();

  // closedBy="none": initialFocus focuses Acknowledge; neither backdrop click nor Escape dismisses
  const lockedModal = page.locator('#fixture-modal-none');
  const lockedTrigger = page.locator('[data-modal-open="fixture-modal-none"]');
  await lockedTrigger.click();
  await expect(lockedModal).toBeVisible();
  await expect(page.locator('#modal-none-confirm')).toBeFocused();
  await page.mouse.click(10, 10);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(80);
  await expect(lockedModal).toBeVisible();
  await page.locator('#modal-none-confirm').click();
  await expect(lockedModal).toBeHidden();
  expect(await lockedModal.evaluate((el) => el.returnValue)).toBe('acknowledged');
  await expect(lockedTrigger).toBeFocused();

  // RTL drawer-start mirrors logically to right edge of viewport AND stays visible on-screen under motion ON
  const rtlDrawer = page.locator('#fixture-drawer-rtl');
  const rtlTrigger = page.locator('[data-modal-open="fixture-drawer-rtl"]');
  await rtlTrigger.click();
  await expect(rtlDrawer).toBeVisible();
  await page.waitForTimeout(300);
  const rtlBox = await rtlDrawer.boundingBox();
  expect(rtlBox.x).toBeGreaterThan(900);
  expect(rtlBox.x).toBeLessThan(1438);
  expect(rtlBox.x + rtlBox.width).toBeGreaterThanOrEqual(1438);
  expect(rtlBox.x + rtlBox.width).toBeLessThanOrEqual(1441);
  const axeRtl = await new AxeBuilder({ page }).include('#fixture-drawer-rtl').analyze();
  expect(axeRtl.violations).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(rtlDrawer).toBeHidden();

  // RTL drawer-end mirrors logically to left edge of viewport AND stays visible on-screen under motion ON
  const rtlEndDrawer = page.locator('#fixture-drawer-rtl-end');
  const rtlEndTrigger = page.locator('[data-modal-open="fixture-drawer-rtl-end"]');
  await rtlEndTrigger.click();
  await expect(rtlEndDrawer).toBeVisible();
  await page.waitForTimeout(300);
  const rtlEndBox = await rtlEndDrawer.boundingBox();
  expect(rtlEndBox.x).toBeGreaterThanOrEqual(-1);
  expect(rtlEndBox.x).toBeLessThanOrEqual(1);
  expect(rtlEndBox.x + rtlEndBox.width).toBeGreaterThan(100);
  expect(rtlEndBox.x + rtlEndBox.width).toBeLessThan(600);
  await page.keyboard.press('Escape');
  await expect(rtlEndDrawer).toBeHidden();

  // <form method="dialog"> with footer submit button (form="fixture-dialog-form"): validation runs before close
  const formModal = page.locator('#fixture-modal-form');
  const formTrigger = page.locator('[data-modal-open="fixture-modal-form"]');
  await formTrigger.click();
  await expect(formModal).toBeVisible();
  await page.locator('#fixture-dialog-form-submit').click();
  await page.waitForTimeout(60);
  await expect(formModal).toBeVisible();
  await page.locator('#fixture-dialog-form-input').fill('OK-42');
  await page.locator('#fixture-dialog-form-submit').click();
  await expect(formModal).toBeHidden();
  expect(await formModal.evaluate((el) => el.returnValue)).toBe('submitted');
  await expect(formTrigger).toBeFocused();

  // Disabled invoker on close falls back cleanly to the remaining enabled trigger
  await nativeInvoker.click();
  await expect(centerModal).toBeVisible();
  await nativeInvoker.evaluate((el) => { el.disabled = true; });
  await page.keyboard.press('Escape');
  await expect(centerModal).toBeHidden();
  await expect(centerTrigger).toBeFocused();
  await nativeInvoker.evaluate((el) => { el.disabled = false; });

  // Direct dialog.showModal() reconciles scroll lock, body tabindex, and baseline:modal-open
  const directState = await page.evaluate(async () => {
    const dlg = document.getElementById('fixture-sheet-bottom');
    let openEvents = 0;
    const onOpen = () => { openEvents += 1; };
    dlg.addEventListener('baseline:modal-open', onOpen);
    dlg.showModal();
    await new Promise((r) => setTimeout(r, 80));
    const state = {
      open: dlg.open,
      scrollLock: document.documentElement.getAttribute('data-modal-scroll-lock'),
      openEvents,
    };
    dlg.removeEventListener('baseline:modal-open', onOpen);
    dlg.close();
    return state;
  });
  expect(directState).toEqual({ open: true, scrollLock: 'true', openEvents: 1 });

  // View Transitions teardown: open modal closes cleanly and releases scroll lock across ClientRouter swap
  await centerTrigger.click();
  await expect(centerModal).toBeVisible();
  await page.evaluate(() => document.getElementById('nav-to-b')?.click());
  await expect(page.locator('#page-b-marker')).toBeVisible();
  await expect(page.locator('html')).not.toHaveAttribute('data-modal-scroll-lock', 'true');

  // Return to Page A and confirm clean re-initialization
  await page.locator('#nav-to-a').click();
  await expect(page.locator('#fixture-modal-center')).toHaveAttribute('data-modal-enhanced', 'true');
  await page.locator('[data-modal-open="fixture-modal-center"]').click();
  await expect(page.locator('#fixture-modal-center')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#fixture-modal-center')).toBeHidden();

  // Styleguide axe scan (at rest and with specimen modal open)
  await page.goto(`${origin}/_styleguide/`);
  await expect(page.locator('#specimen-modal')).toHaveAttribute('data-modal-enhanced', 'true');
  await page.locator('[data-modal-open="specimen-modal"]').click();
  await expect(page.locator('#specimen-modal')).toBeVisible();
  const axeStyleguide = await new AxeBuilder({ page }).include('#specimen-modal').analyze();
  expect(axeStyleguide.violations).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(page.locator('#specimen-modal')).toBeHidden();

  expect(failedUrls).toEqual([]);
  expect(errors).toEqual([]);
});

test('behavior: Modal backdrop-drag guard fallback when native closedBy is absent (Safari/Firefox path)', async ({ page }, info) => {
  test.skip(info.project.name && info.project.name !== 'chromium-1440', 'Fallback guard test runs once on chromium-1440');
  await page.setViewportSize({ width: 1440, height: 900 });

  // Simulate a browser without HTMLDialogElement.prototype.closedBy or native Invoker Commands
  await page.addInitScript(() => {
    delete HTMLDialogElement.prototype.closedBy;
    delete HTMLButtonElement.prototype.commandForElement;
  });

  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));

  const origin = process.env.VISUAL_ORIGIN;
  await page.goto(`${origin}/_primitives-fixture`);
  await page.evaluate(() => {
    document.querySelectorAll('dialog[closedby]').forEach((d) => d.removeAttribute('closedby'));
  });

  const modal = page.locator('#fixture-modal-center');
  const trigger = page.locator('[data-modal-open="fixture-modal-center"]');
  await trigger.click();
  await expect(modal).toBeVisible();

  // Text-selection drag from inside dialog onto backdrop MUST NOT dismiss
  const textBox = await page.locator('#modal-selectable-text').boundingBox();
  await page.mouse.move(textBox.x + 15, textBox.y + 8);
  await page.mouse.down();
  await page.mouse.move(12, 12, { steps: 6 });
  await page.mouse.up();
  await page.waitForTimeout(80);
  await expect(modal).toBeVisible();

  // Drag starting on backdrop and ending inside dialog MUST NOT dismiss
  await page.mouse.move(12, 12);
  await page.mouse.down();
  await page.mouse.move(textBox.x + 15, textBox.y + 8, { steps: 6 });
  await page.mouse.up();
  await page.waitForTimeout(80);
  await expect(modal).toBeVisible();

  // Genuine backdrop click DOES dismiss
  await page.mouse.click(12, 12);
  await expect(modal).toBeHidden();
  await expect(trigger).toBeFocused();

  // External commandfor trigger still opens via delegated click fallback when native Invoker Commands are absent
  await page.locator('#fixture-native-invoker').click();
  await expect(modal).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(modal).toBeHidden();
  await expect(page.locator('#fixture-native-invoker')).toBeFocused();

  // closedBy="none" still blocks Escape via cancel prevention when native closedBy is absent
  const locked = page.locator('#fixture-modal-none');
  await page.locator('[data-modal-open="fixture-modal-none"]').click();
  await expect(locked).toBeVisible();
  await page.keyboard.press('Escape');
  await page.waitForTimeout(80);
  await expect(locked).toBeVisible();
  await page.locator('#modal-none-confirm').click();
  await expect(locked).toBeHidden();

  expect(errors).toEqual([]);
});

test('behavior: Modal/Drawer mobile 390px and 320px reflow under enlarged accessibility text sizes and reduced motion', async ({ page }, info) => {
  test.skip(info.project.name && info.project.name !== 'chromium-1440', 'Mobile reflow suite runs once');
  await page.emulateMedia({ reducedMotion: 'reduce' });

  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));

  const origin = process.env.VISUAL_ORIGIN;

  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 700 });
    await page.goto(`${origin}/_primitives-fixture`);

    // Verify centered modal, drawer-end, and bottom sheet at default + enlarged root (130%, 160%, 200%) + text-only scaling (1.5x, 2x)
    const scaleCases = [
      { name: 'default', rootPct: '100%', bodyPct: '100%' },
      { name: 'root-130', rootPct: '130%', bodyPct: '100%' },
      { name: 'root-160', rootPct: '160%', bodyPct: '100%' },
      { name: 'root-200', rootPct: '200%', bodyPct: '100%' },
      { name: 'text-1.5x', rootPct: '100%', bodyPct: '150%' },
      { name: 'text-2x', rootPct: '100%', bodyPct: '200%' },
    ];

    for (const sc of scaleCases) {
      await page.evaluate(({ rootPct, bodyPct }) => {
        document.documentElement.style.fontSize = rootPct;
        document.body.style.fontSize = bodyPct;
      }, sc);

      for (const [dialogId, triggerSel] of [
        ['fixture-modal-center', '[data-modal-open="fixture-modal-center"]'],
        ['fixture-drawer-end', '#fixture-drawer-end-trigger'],
        ['fixture-sheet-bottom', '[data-modal-open="fixture-sheet-bottom"]'],
      ]) {
        await page.locator(triggerSel).click();
        const dlg = page.locator(`#${dialogId}`);
        await expect(dlg).toBeVisible();

        const box = await dlg.boundingBox();
        expect(box.x, `${width}px ${sc.name} ${dialogId} left`).toBeGreaterThanOrEqual(-1);
        expect(box.x + box.width, `${width}px ${sc.name} ${dialogId} right`).toBeLessThanOrEqual(width + 1);
        expect(box.height, `${width}px ${sc.name} ${dialogId} height`).toBeLessThanOrEqual(701);

        // Close button must remain visible inside the viewport
        const closeBtn = dlg.locator('.modal__close');
        await expect(closeBtn).toBeVisible();
        const closeBox = await closeBtn.boundingBox();
        expect(closeBox.x + closeBox.width, `${width}px ${sc.name} ${dialogId} close right`).toBeLessThanOrEqual(width + 1);

        // Page must not overflow horizontally while modal is open
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
        expect(overflow, `${width}px ${sc.name} ${dialogId} overflow`).toBe(false);

        await closeBtn.click();
        await expect(dlg).toBeHidden();
      }
    }

    // Reset scaling and run axe on open bottom sheet at narrow width
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '';
      document.body.style.fontSize = '';
    });
    await page.locator('[data-modal-open="fixture-sheet-bottom"]').click();
    const axeSheet = await new AxeBuilder({ page }).include('#fixture-sheet-bottom').analyze();
    expect(axeSheet.violations).toEqual([]);
    await page.keyboard.press('Escape');
  }

  // Short landscape viewport (800x400 <= 28rem): @media (max-height: 28rem) shifts scroll to .modal__panel
  await page.setViewportSize({ width: 800, height: 400 });
  await page.goto(`${origin}/_primitives-fixture`);
  await page.locator('[data-modal-open="fixture-sheet-bottom"]').click();
  const shortSheet = page.locator('#fixture-sheet-bottom');
  await expect(shortSheet).toBeVisible();
  const shortLayout = await shortSheet.evaluate((dlg) => {
    const panel = dlg.querySelector('[data-modal-panel]');
    const body = dlg.querySelector('[data-modal-body]');
    const footer = dlg.querySelector('.modal__footer');
    return {
      panelOverflowY: getComputedStyle(panel).overflowY,
      panelScrollable: panel.scrollHeight > panel.clientHeight + 1,
      panelTabindex: panel.getAttribute('tabindex'),
      bodyOverflowY: getComputedStyle(body).overflowY,
      bodyTabindex: body.getAttribute('tabindex'),
      bodyBottom: Math.round(body.getBoundingClientRect().bottom),
      footerTop: Math.round(footer.getBoundingClientRect().top),
    };
  });
  expect(shortLayout.panelOverflowY).toBe('auto');
  expect(shortLayout.panelScrollable).toBe(true);
  expect(shortLayout.panelTabindex).toBe('0');
  expect(shortLayout.bodyOverflowY).toBe('visible');
  expect(shortLayout.bodyTabindex).toBeNull();
  expect(shortLayout.bodyBottom).toBeLessThanOrEqual(shortLayout.footerTop + 1);
  const axeShort = await new AxeBuilder({ page }).include('#fixture-sheet-bottom').analyze();
  expect(axeShort.violations).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(shortSheet).toBeHidden();

  expect(errors).toEqual([]);
});

test('behavior: Modal zero-JS fallback (fallbackHref link and native Invoker Commands)', async ({ browser }, info) => {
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

    // fallbackHref modal exposes ordinary <a> link and hides JS-only trigger without JS
    const fallbackLink = page.locator('[data-modal-fallback="fixture-modal-fallback"]');
    const fallbackTrigger = page.locator('[data-modal-trigger-for="fixture-modal-fallback"]');
    await expect(fallbackLink).toBeVisible();
    await expect(fallbackLink).toHaveAttribute('href', '#section-architecture');
    await expect(fallbackTrigger).toBeHidden();

    // Without fallbackHref, Chromium's native Invoker Commands (commandfor/command) open & close the modal with 0 KB JS
    const centerModal = page.locator('#fixture-modal-center');
    const centerTrigger = page.locator('[data-modal-open="fixture-modal-center"]');
    await expect(centerTrigger).toBeVisible();
    await expect(centerTrigger).toHaveAttribute('commandfor', 'fixture-modal-center');
    await expect(centerTrigger).toHaveAttribute('command', 'show-modal');

    await centerTrigger.click();
    await expect(centerModal).toBeVisible();
    // Pure CSS :has(dialog.modal[open]) locks root scroll even without JavaScript
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).overflowY)).toBe('hidden');

    await centerModal.locator('.modal__close').click();
    await expect(centerModal).toBeHidden();
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).overflowY)).not.toBe('hidden');
  } finally {
    await context.close();
  }
});
