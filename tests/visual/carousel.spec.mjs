import { existsSync } from 'node:fs';
import { test, expect, chromium, firefox, webkit } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test('behavior: Carousel desktop controls, boundary focus preservation, keyboard, indicators, Announcer, axe, and View Transitions', async ({ page }, info) => {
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

  // Single-item carousel keeps its controls hidden
  const oneCarousel = page.locator('#fixture-carousel-one');
  await expect(oneCarousel).toHaveAttribute('data-carousel-enhanced', 'true');
  await expect(oneCarousel.locator('[data-carousel-controls]')).toBeHidden();

  // Single-slide showcase carousel: exact 1:1 stepping, boundary focus preservation, indicators, Announcer
  const single = page.locator('#fixture-carousel-single');
  const singleTrack = single.locator('[data-carousel-track]');
  const singlePrev = single.locator('[data-carousel-prev]');
  const singleNext = single.locator('[data-carousel-next]');
  const singleCounter = single.locator('[data-carousel-counter]');
  const politeRegion = page.locator('#site-announcer [data-announcer-polite]');

  await expect(single).toHaveAttribute('data-carousel-enhanced', 'true');
  await expect(single).toHaveAttribute('aria-labelledby', 'fixture-single-carousel-heading');
  await expect(singlePrev).toHaveAttribute('aria-disabled', 'true');
  await expect(singleNext).not.toHaveAttribute('aria-disabled', 'true');
  await expect(singleCounter).toHaveText('1 / 4');

  // Axe scan on all carousel fixtures at rest
  const axeAtRest = await new AxeBuilder({ page }).include('.carousel-fixture').analyze();
  expect(axeAtRest.violations).toEqual([]);

  // Step through all 4 slides via keyboard Enter on Next button; focus must stay on Next at the end boundary
  await singleNext.focus();
  await page.keyboard.press('Enter');
  await expect(singleCounter).toHaveText('2 / 4');
  await expect(singlePrev).not.toHaveAttribute('aria-disabled', 'true');
  await expect(politeRegion).toHaveText('Slide 2 of 4');

  // Rapid double-press Enter chains smoothly to slide 4 without getting stuck mid-animation
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await expect(singleCounter).toHaveText('4 / 4');
  await expect(singleNext).toHaveAttribute('aria-disabled', 'true');
  await expect(singleNext).toBeFocused();
  await expect(politeRegion).toHaveText('Slide 4 of 4');

  // Wait for smooth scroll to settle and verify real scrollLeft advanced
  await expect.poll(async () => singleTrack.evaluate((el) => Math.round(el.scrollLeft))).toBeGreaterThan(500);

  // Clicking indicator 1 returns to slide 1 and marks aria-current="true"
  const ind0 = single.locator('[data-carousel-indicator="0"]');
  await ind0.click();
  await expect(singleCounter).toHaveText('1 / 4');
  await expect(ind0).toHaveAttribute('aria-current', 'true');
  await expect(singlePrev).toHaveAttribute('aria-disabled', 'true');
  await expect.poll(async () => singleTrack.evaluate((el) => Math.round(el.scrollLeft))).toBeLessThanOrEqual(2);

  // Track keyboard navigation: ArrowRight, End, Home
  await singleTrack.focus();
  await page.keyboard.press('ArrowRight');
  await expect(singleCounter).toHaveText('2 / 4');
  await page.keyboard.press('End');
  await expect(singleCounter).toHaveText('4 / 4');
  await page.keyboard.press('Home');
  await expect(singleCounter).toHaveText('1 / 4');

  // Manual scroll updates counter, indicator aria-current, and Announcer after settling
  await singleTrack.evaluate((el) => {
    el.dispatchEvent(new WheelEvent('wheel', { deltaX: 400 }));
    el.scrollTo({ left: el.clientWidth * 2, behavior: 'instant' });
  });
  await expect(singleCounter).toHaveText('3 / 4');
  await expect(single.locator('[data-carousel-indicator="2"]')).toHaveAttribute('aria-current', 'true');
  await expect(politeRegion).toHaveText('Slide 3 of 4');

  // Multi-card reel carousel advances cleanly and reaches end boundary without counter bounce-back
  const reel = page.locator('#fixture-carousel-reel');
  const reelPrev = reel.locator('[data-carousel-prev]');
  const reelNext = reel.locator('[data-carousel-next]');
  const reelTrack = reel.locator('[data-carousel-track]');
  const reelCounter = reel.locator('[data-carousel-counter]');
  await expect(reel).toHaveAttribute('data-carousel-enhanced', 'true');
  await expect(reelPrev).toHaveAttribute('aria-disabled', 'true');

  // Click Next until end boundary is reached (never hangs)
  for (let i = 0; i < 6; i += 1) {
    const disabled = await reelNext.getAttribute('aria-disabled');
    if (disabled === 'true') break;
    await reelNext.click();
    await page.waitForTimeout(150);
  }
  await expect(reelNext).toHaveAttribute('aria-disabled', 'true');
  await expect(reelPrev).not.toHaveAttribute('aria-disabled', 'true');
  const endCounterBeforeSettle = await reelCounter.textContent();
  await page.waitForTimeout(700);
  await expect(reelCounter).toHaveText(endCounterBeforeSettle);
  const endScroll = await reelTrack.evaluate((el) => el.scrollLeft);
  expect(endScroll).toBeGreaterThan(0);

  // Click Prev once and verify track moves strictly backward (never stuck on clamped trailing slides)
  await reelPrev.click();
  await expect.poll(async () => reelTrack.evaluate((el) => el.scrollLeft)).toBeLessThan(endScroll - 10);

  // Centered uneven-width reel with --carousel-scroll-padding starts at 1 / 5 (not 2 / 5) and returns to 1 / 5
  const center = page.locator('#fixture-carousel-center');
  const centerPrev = center.locator('[data-carousel-prev]');
  const centerNext = center.locator('[data-carousel-next]');
  const centerCounter = center.locator('[data-carousel-counter]');
  await expect(center).toHaveAttribute('data-carousel-enhanced', 'true');
  await expect(centerCounter).toHaveText('1 / 5');
  await expect(centerPrev).toHaveAttribute('aria-disabled', 'true');
  await centerNext.click();
  await expect(centerPrev).not.toHaveAttribute('aria-disabled', 'true');
  await page.waitForTimeout(700);
  await centerPrev.click();
  await expect(centerCounter).toHaveText('1 / 5');
  await expect(centerPrev).toHaveAttribute('aria-disabled', 'true');

  // Carousel mounted inside a closed <details> becomes scrollable with active controls once revealed
  const detailsCarousel = page.locator('#fixture-carousel-in-details');
  await page.locator('#fixture-carousel-details-summary').click();
  await expect(detailsCarousel.locator('[data-carousel-controls]')).toBeVisible();
  await expect(detailsCarousel.locator('[data-carousel-next]')).not.toHaveAttribute('aria-disabled', 'true');
  await detailsCarousel.locator('[data-carousel-next]').click();
  await expect(detailsCarousel.locator('[data-carousel-counter]')).toHaveText('2 / 3');

  // Dynamic slide mutations preserve indicator focus, respect Alt+Arrow, detect slide.hidden, and keep nested LTR chevrons unflipped
  const dynamicChecks = await page.evaluate(async () => {
    const root = document.getElementById('fixture-carousel-single');
    const track = root.querySelector('[data-carousel-track]');
    const counter = root.querySelector('[data-carousel-counter]');
    const ind1 = root.querySelector('[data-carousel-indicator="1"]');
    ind1.focus();

    // Alt+ArrowRight must not be hijacked on indicator buttons
    const altEv = new KeyboardEvent('keydown', { key: 'ArrowRight', altKey: true, bubbles: true, cancelable: true });
    ind1.dispatchEvent(altEv);

    // Appending a slide keeps focus on indicator 1
    const added = document.createElement('a');
    added.href = '#section-architecture';
    added.className = 'carousel-fixture-slide';
    added.textContent = 'Direct link slide';
    track.appendChild(added);
    await new Promise((r) => setTimeout(r, 60));
    const focusAfterAppend = document.activeElement?.getAttribute('data-carousel-indicator');
    const linkAttrs = {
      role: added.getAttribute('role'),
      ariaLabel: added.getAttribute('aria-label'),
    };
    const countAfterAppend = counter.textContent;

    // Equal-height slide.hidden = true updates counter via MutationObserver
    track.style.height = '180px';
    added.hidden = true;
    await new Promise((r) => setTimeout(r, 60));
    const countAfterHide = counter.textContent;
    added.hidden = false;
    await new Promise((r) => setTimeout(r, 60));

    // Removing focused last indicator shifts focus cleanly to new last indicator
    const lastInd = root.querySelector('[data-carousel-indicator="4"]');
    lastInd.focus();
    added.remove();
    track.style.height = '';
    await new Promise((r) => setTimeout(r, 60));
    const focusAfterRemove = document.activeElement?.getAttribute('data-carousel-indicator');

    // Nested LTR inside RTL must NOT mirror chevron icons
    const rtlWrap = document.createElement('div');
    rtlWrap.dir = 'rtl';
    const ltrWrap = document.createElement('div');
    ltrWrap.dir = 'ltr';
    const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    icon.setAttribute('class', 'carousel__icon');
    ltrWrap.appendChild(icon);
    rtlWrap.appendChild(ltrWrap);
    document.body.appendChild(rtlWrap);
    const nestedIconTransform = getComputedStyle(icon).transform;
    rtlWrap.remove();

    return {
      altPrevented: altEv.defaultPrevented,
      focusAfterAppend,
      linkAttrs,
      countAfterAppend,
      countAfterHide,
      focusAfterRemove,
      nestedIconTransform,
    };
  });
  expect(dynamicChecks.altPrevented).toBe(false);
  expect(dynamicChecks.focusAfterAppend).toBe('1');
  expect(dynamicChecks.linkAttrs).toEqual({ role: null, ariaLabel: null });
  expect(dynamicChecks.countAfterAppend).toContain('/ 5');
  expect(dynamicChecks.countAfterHide).toContain('/ 4');
  expect(dynamicChecks.focusAfterRemove).toBe('3');
  expect(dynamicChecks.nestedIconTransform).toBe('none');

  // View Transitions teardown and re-initialization across Page A -> Page B -> Page A
  await page.locator('#nav-to-b').click();
  await expect(page.locator('#page-b-marker')).toBeVisible();
  await page.locator('#nav-to-a').click();
  await expect(page.locator('#fixture-carousel-single')).toHaveAttribute('data-carousel-enhanced', 'true');
  await page.locator('#fixture-carousel-single [data-carousel-next]').click();
  await expect(page.locator('#fixture-carousel-single [data-carousel-counter]')).toHaveText('2 / 4');

  // BFCache pageshow(persisted=true) keeps controller healthy with zero errors
  await page.evaluate(() => {
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
  });
  await page.locator('#fixture-carousel-single [data-carousel-prev]').click();
  await expect(page.locator('#fixture-carousel-single [data-carousel-counter]')).toHaveText('1 / 4');

  // Styleguide /_styleguide/ specimens are both scrollable, step cleanly without bounce-back, and pass axe
  await page.goto(`${origin}/_styleguide/`);
  const specLtr = page.locator('#specimen-carousel');
  const specRtl = page.locator('#specimen-carousel-rtl');
  await expect(specLtr).toHaveAttribute('data-carousel-enhanced', 'true');
  await expect(specRtl).toHaveAttribute('data-carousel-enhanced', 'true');
  await expect(specLtr.locator('[data-carousel-next]')).not.toHaveAttribute('aria-disabled', 'true');
  await expect(specRtl.locator('[data-carousel-next]')).not.toHaveAttribute('aria-disabled', 'true');
  await specLtr.locator('[data-carousel-next]').click();
  await expect(specLtr.locator('[data-carousel-counter]')).toHaveText('2 / 5');
  await page.waitForTimeout(700);
  await expect(specLtr.locator('[data-carousel-counter]')).toHaveText('2 / 5');
  const axeStyleguide = await new AxeBuilder({ page })
    .include('#specimen-carousel')
    .include('#specimen-carousel-rtl')
    .analyze();
  expect(axeStyleguide.violations).toEqual([]);

  expect(failedUrls).toEqual([]);
  expect(errors).toEqual([]);
});

test('behavior: Carousel cross-browser RTL scrolling, keyboard arrows, and axe across Chromium, Firefox, and WebKit', async ({}, info) => {
  test.skip(info.project.name && info.project.name !== 'chromium-1440', 'Cross-browser RTL matrix runs once');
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
      const errors = [];
      page.on('pageerror', (err) => errors.push(err.message));

      const response = await page.goto(`${origin}/_primitives-fixture`);
      expect(response.status(), `${engine.name} status`).toBe(200);

      const rtl = page.locator('#fixture-carousel-rtl');
      const track = rtl.locator('[data-carousel-track]');
      const prevBtn = rtl.locator('[data-carousel-prev]');
      const nextBtn = rtl.locator('[data-carousel-next]');
      const counter = rtl.locator('[data-carousel-counter]');

      await expect(rtl, `${engine.name} enhanced`).toHaveAttribute('data-carousel-enhanced', 'true');
      await expect(prevBtn, `${engine.name} start prev disabled`).toHaveAttribute('aria-disabled', 'true');
      await expect(nextBtn, `${engine.name} start next enabled`).not.toHaveAttribute('aria-disabled', 'true');
      await expect(counter, `${engine.name} initial counter`).toHaveText('1 / 3');

      // Slide 1 right edge aligns with track right edge at start in RTL
      const initialAlignment = await rtl.evaluate((el) => {
        const t = el.querySelector('[data-carousel-track]').getBoundingClientRect();
        const s0 = el.querySelector('#rtl-slide-1').getBoundingClientRect();
        return Math.abs(t.right - s0.right);
      });
      expect(initialAlignment, `${engine.name} RTL slide 1 start alignment`).toBeLessThanOrEqual(4);

      // Click Next: scrolls visually leftward in RTL so Slide 2 aligns with track right edge
      await nextBtn.click();
      await expect(counter, `${engine.name} counter after Next`).toHaveText('2 / 3');
      await expect(prevBtn, `${engine.name} prev enabled after Next`).not.toHaveAttribute('aria-disabled', 'true');

      await expect
        .poll(
          async () =>
            rtl.evaluate((el) => {
              const t = el.querySelector('[data-carousel-track]').getBoundingClientRect();
              const s1 = el.querySelector('#rtl-slide-2').getBoundingClientRect();
              return Math.abs(t.right - s1.right);
            }),
          { message: `${engine.name} RTL slide 2 alignment after Next` },
        )
        .toBeLessThanOrEqual(4);

      // Track keyboard in RTL: ArrowLeft advances to slide 3 (end), ArrowRight returns to slide 2
      await track.focus();
      await page.keyboard.press('ArrowLeft');
      await expect(counter, `${engine.name} counter after RTL ArrowLeft`).toHaveText('3 / 3');
      await expect(nextBtn, `${engine.name} end next disabled`).toHaveAttribute('aria-disabled', 'true');

      await expect
        .poll(
          async () =>
            rtl.evaluate((el) => {
              const t = el.querySelector('[data-carousel-track]').getBoundingClientRect();
              const s2 = el.querySelector('#rtl-slide-3').getBoundingClientRect();
              return Math.abs(t.right - s2.right);
            }),
          { message: `${engine.name} RTL slide 3 alignment after ArrowLeft` },
        )
        .toBeLessThanOrEqual(4);

      await page.keyboard.press('ArrowRight');
      await expect(counter, `${engine.name} counter after RTL ArrowRight`).toHaveText('2 / 3');

      // Click Prev returns cleanly to slide 1
      await prevBtn.click();
      await expect(counter, `${engine.name} counter after Prev`).toHaveText('1 / 3');
      await expect(prevBtn, `${engine.name} start prev re-disabled`).toHaveAttribute('aria-disabled', 'true');

      // Axe check in each browser engine
      const axeRtl = await new AxeBuilder({ page }).include('#fixture-carousel-rtl-host').analyze();
      expect(axeRtl.violations, `${engine.name} RTL axe violations`).toEqual([]);
      expect(errors, `${engine.name} pageerrors`).toEqual([]);

      await context.close();
    } finally {
      await browser.close();
    }
  }

  expect(testedEngines).toBeGreaterThanOrEqual(1);
});

test('behavior: Carousel mobile 390px and 320px reflow under enlarged accessibility text sizes and reduced motion', async ({ page }, info) => {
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

      for (const id of ['fixture-carousel-reel', 'fixture-carousel-single']) {
        const root = page.locator(`#${id}`);
        const box = await root.boundingBox();
        expect(box.x, `${width}px ${sc.name} ${id} left`).toBeGreaterThanOrEqual(-1);
        expect(box.x + box.width, `${width}px ${sc.name} ${id} right`).toBeLessThanOrEqual(width + 1);

        const nextBtn = root.locator('[data-carousel-next]');
        const btnBox = await nextBtn.boundingBox();
        expect(btnBox.width, `${width}px ${sc.name} ${id} target width`).toBeGreaterThanOrEqual(43);
        expect(btnBox.height, `${width}px ${sc.name} ${id} target height`).toBeGreaterThanOrEqual(43);
      }

      // Page itself must never gain horizontal overflow from the carousel
      const pageOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 1,
      );
      expect(pageOverflow, `${width}px ${sc.name} page horizontal overflow`).toBe(false);
    }

    // Reset scaling and confirm instant reduced-motion scroll and zero axe violations
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '';
      document.body.style.fontSize = '';
    });

    const single = page.locator('#fixture-carousel-single');
    await single.locator('[data-carousel-next]').click();
    // Instant scroll lands immediately at full slide width without waiting for smooth animation
    const instantScroll = await single.locator('[data-carousel-track]').evaluate((el) => Math.round(el.scrollLeft));
    expect(instantScroll).toBeGreaterThan(200);

    const axeMobile = await new AxeBuilder({ page }).include('.carousel-fixture').analyze();
    expect(axeMobile.violations).toEqual([]);
  }

  expect(errors).toEqual([]);
});

test('behavior: Carousel zero-JS fallback keeps track keyboard-scrollable and hides JS-only controls', async ({ browser }, info) => {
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

    const single = page.locator('#fixture-carousel-single');
    const track = single.locator('[data-carousel-track]');
    const controls = single.locator('[data-carousel-controls]');

    // Controls stay hidden when JS is off (no dead buttons)
    await expect(controls).toBeHidden();
    await expect(single).not.toHaveAttribute('data-carousel-enhanced', 'true');

    // Track remains keyboard-focusable and natively scrollable with CSS scroll-snap
    await expect(track).toHaveAttribute('tabindex', '0');
    const trackMetrics = await track.evaluate((el) => {
      const style = getComputedStyle(el);
      return {
        overflowX: style.overflowX,
        scrollSnapType: style.scrollSnapType,
        canScroll: el.scrollWidth > el.clientWidth,
      };
    });
    expect(trackMetrics.overflowX).toBe('auto');
    expect(trackMetrics.scrollSnapType).toContain('mandatory');
    expect(trackMetrics.canScroll).toBe(true);
  } finally {
    await context.close();
  }
});
