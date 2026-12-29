  // Feature #1: Visual Taste Compass (4-up live thumbnail matrix + 2D taste pad + plain nudges)
  const COMPASS_NUDGE_DEFS = [
    { id: 'warmer', label: 'Warmer', opposite: 'cooler' },
    { id: 'cooler', label: 'Cooler', opposite: 'warmer' },
    { id: 'tighter', label: 'Tighter', opposite: 'more-air' },
    { id: 'more-air', label: 'More air', opposite: 'tighter' },
    { id: 'bolder-type', label: 'Bolder type', opposite: 'quieter-type' },
    { id: 'quieter-type', label: 'Quieter type', opposite: 'bolder-type' },
    { id: 'higher-contrast', label: 'Higher contrast', opposite: 'softer-contrast' },
    { id: 'softer-contrast', label: 'Softer contrast', opposite: 'higher-contrast' },
    { id: 'sharper-edges', label: 'Sharper edges', opposite: 'softer-corners' },
    { id: 'softer-corners', label: 'Softer corners', opposite: 'sharper-edges' },
  ];
  const compassState = {
    x: 50, // 0 Quiet <-> 100 Expressive
    y: 50, // 0 Editorial <-> 100 Architectural
    spread: 28,
    step: 1,
    selectedIdx: 0,
    nudges: new Set(),
    lineage: [],
    candidates: [],
  };
  let cancelCompassDrag = () => false;

  const hslToHex = (h, s, l) => {
    const hn = ((Number(h) % 360) + 360) % 360;
    const sn = Math.max(0, Math.min(100, Number(s))) / 100;
    const ln = Math.max(0, Math.min(100, Number(l))) / 100;
    const c = (1 - Math.abs(2 * ln - 1)) * sn;
    const x = c * (1 - Math.abs(((hn / 60) % 2) - 1));
    const m = ln - c / 2;
    let r = 0, g = 0, b = 0;
    if (hn < 60) { r = c; g = x; b = 0; }
    else if (hn < 120) { r = x; g = c; b = 0; }
    else if (hn < 180) { r = 0; g = c; b = x; }
    else if (hn < 240) { r = 0; g = x; b = c; }
    else if (hn < 300) { r = x; g = 0; b = c; }
    else { r = c; g = 0; b = x; }
    const toHex = (v) => Math.max(0, Math.min(255, Math.round((v + m) * 255))).toString(16).padStart(2, '0');
    return '#' + toHex(r) + toHex(g) + toHex(b);
  };
  const rgbToHue = (hex) => {
    const rgb = hexToRgb(hex);
    if (!rgb) return null;
    const r = rgb[0] / 255, g = rgb[1] / 255, b = rgb[2] / 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    const d = max - min;
    if (d < 0.02) return null;
    let h = 0;
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    return Math.round(((h * 60) + 360) % 360);
  };
  const pickCompassFonts = (isArch) => {
    const opts = Array.isArray(reviewContext?.fontOptions) ? reviewContext.fontOptions : [];
    const primaryFamily = (display) => String(display || '').split(',')[0].replace(/["']/g, '').trim();
    const isSerifFamily = (fam) => /serif|garamond|newsreader|fraunces|playfair|instrument|lora|merriweather|baskerville|crimson|bodoni|cormorant|georgia|iowan|caslon|minion/i.test(fam);
    const isSansFamily = (fam) => !isSerifFamily(fam) && /grotesk|grotesque|sans|inter|space|mono|helvetica|syne|manrope|plus jakarta|dm sans|archivo|geist|outfit|sora|work sans|ibm plex/i.test(fam);
    const editorialOpt = opts.find((o) => {
      const fam = primaryFamily(o?.display);
      return fam && isSerifFamily(fam);
    });
    const archOpt = opts.find((o) => {
      const fam = primaryFamily(o?.display);
      return fam && isSansFamily(fam);
    });
    if (isArch) {
      // Only swap to a sans display face when the site/faces already declare one; never replace
      // an editorial serif display face with a heavy generic system sans fallback.
      return archOpt?.display
        ? { display: archOpt.display, body: archOpt.body || archOpt.display }
        : { display: '', body: '' };
    }
    return editorialOpt?.display
      ? { display: editorialOpt.display, body: editorialOpt.body || 'system-ui, -apple-system, sans-serif' }
      : { display: 'Georgia, "Iowan Old Style", "Times New Roman", serif', body: 'system-ui, -apple-system, sans-serif' };
  };
  const ensureMinContrastHex = (hue, sat, startL, bgHexes, minRatio, lighter, fallbackHex) => {
    const bgs = bgHexes.filter(Boolean);
    const passesAll = (hex) => bgs.every((bg) => (contrastRatio(hex, bg) || 0) >= minRatio);
    let l = Math.round(startL);
    for (let step = 0; step < 32; step++) {
      const clampedL = Math.max(8, Math.min(96, l));
      const cand = hslToHex(hue, sat, clampedL);
      if (passesAll(cand)) return cand;
      if ((lighter && clampedL >= 96) || (!lighter && clampedL <= 8)) break;
      l += lighter ? 3 : -3;
    }
    return fallbackHex;
  };
  const ensureActionPair = (hue, sat, startL, pageHex, isDarkGround, fallbackAction) => {
    let l = Math.round(startL);
    for (let step = 0; step < 32; step++) {
      const clampedL = Math.max(10, Math.min(92, l));
      const cand = hslToHex(hue, sat, clampedL);
      const onDark = contrastRatio('#111114', cand) || 1;
      const onLight = contrastRatio('#ffffff', cand) || 1;
      const bestOn = onDark >= onLight ? '#111114' : '#ffffff';
      const bestOnRatio = Math.max(onDark, onLight);
      if ((contrastRatio(cand, pageHex) || 0) >= 3.2 && bestOnRatio >= 4.7) {
        return { actionHex: cand, onActionHex: bestOn };
      }
      if ((isDarkGround && clampedL >= 92) || (!isDarkGround && clampedL <= 10)) break;
      l += isDarkGround ? 3 : -3;
    }
    const onDark = contrastRatio('#111114', fallbackAction) || 1;
    const onLight = contrastRatio('#ffffff', fallbackAction) || 1;
    return { actionHex: fallbackAction, onActionHex: onDark >= onLight ? '#111114' : '#ffffff' };
  };
  const buildCompassCandidate = (px, py, nudges, slotIdx) => {
    const x = Math.max(0, Math.min(100, Math.round(px)));
    const y = Math.max(0, Math.min(100, Math.round(py)));
    const energy = (x - 50) / 50; // -1 Quiet .. +1 Expressive
    const arch = (y - 50) / 50;   // -1 Editorial .. +1 Architectural
    const baseActionHue = rgbToHue(moodInitialBaseline.colors['--color-action'] || moodBaseline.colors['--color-action']);

    const warmShift = (nudges.has('warmer') ? -20 : 0) + (nudges.has('cooler') ? 24 : 0);
    const contrastBoost = (nudges.has('higher-contrast') ? 1 : 0) - (nudges.has('softer-contrast') ? 1 : 0);
    // Distinct slot-indexed micro-offsets keep all 4 cards visibly distinct even after multi-step convergence.
    const slotLShift = [-4, -1, 2, 5][slotIdx % 4] || 0;
    const slotHueShift = [-14, 12, -8, 16][slotIdx % 4] || 0;

    // Distinct ground archetypes across quadrants + continuous (x, y) shifts inside every quadrant.
    const isDarkGround = (x >= 56 && y >= 54) || (slotIdx === 3 && x >= 44 && y >= 44);
    const isWarmEditorial = y < 50;
    let groundHue = isWarmEditorial ? (38 - energy * 8 + slotHueShift * 0.4) : (214 + energy * 10 + slotHueShift * 0.5);
    if (nudges.has('warmer')) groundHue = 30 + slotHueShift * 0.35;
    else if (nudges.has('cooler')) groundHue = 220 + slotHueShift * 0.35;

    let pageHex;
    let surfaceHex;
    let borderHex;
    let textHex;
    let mutedHex;
    let actionHex;
    let onActionHex;
    let linkHex;
    let toneWord = '';

    if (isDarkGround) {
      const baseDarkL = Math.max(6, Math.min(20, Math.round(12 - (x - 60) * 0.06 - (y - 60) * 0.04 + slotLShift - contrastBoost * 2)));
      const darkS = Math.max(8, Math.min(28, Math.round((isWarmEditorial ? 15 : 17) + (x - 50) * 0.1 + (slotIdx % 2 ? 4 : -2))));
      pageHex = hslToHex(groundHue, darkS, baseDarkL);
      surfaceHex = hslToHex(groundHue, darkS + 3, baseDarkL + 7);
      borderHex = hslToHex(groundHue, darkS + 1, baseDarkL + 18);
      textHex = contrastBoost < 0 ? '#e7e5e4' : '#f8f6f1';
      mutedHex = ensureMinContrastHex(groundHue, 6, 70, [pageHex, surfaceHex], 4.8, true, '#d4d4d8');
      const actHue = ((baseActionHue ?? (isWarmEditorial ? 24 : 38)) + warmShift + slotHueShift + Math.round((x - 50) * 0.4) + 360) % 360;
      const actS = Math.min(88, 74 + Math.round(Math.max(0, energy) * 12));
      const actL = Math.max(48, Math.min(64, Math.round(55 + slotLShift * 0.9)));
      ({ actionHex, onActionHex } = ensureActionPair(actHue, actS, actL, pageHex, true, '#f59e0b'));
      linkHex = ensureMinContrastHex(actHue, Math.min(90, actS), Math.max(66, actL + 12), [pageHex, surfaceHex], 4.8, true, '#f8f6f1');
      toneWord = baseDarkL <= 8 ? 'obsidian ink' : (baseDarkL <= 11 ? 'darkroom ink' : (baseDarkL <= 14 ? 'charcoal slate' : 'graphite dusk'));
    } else if (isWarmEditorial && x >= 52) {
      // Expressive Editorial: rich warm parchment / stone tonal ground varying smoothly with (x, y)
      const toneL = Math.max(83, Math.min(96, Math.round(92 - (x - 52) * 0.12 + (50 - y) * 0.04 + slotLShift + contrastBoost * 3)));
      const toneS = Math.max(10, Math.min(36, Math.round((nudges.has('cooler') ? 12 : 22) + (x - 50) * 0.22)));
      pageHex = hslToHex(34 + warmShift * 0.3 + slotHueShift * 0.4, toneS, toneL);
      surfaceHex = hslToHex(34 + warmShift * 0.3 + slotHueShift * 0.4, Math.min(40, toneS + 5), Math.max(76, toneL - 6));
      borderHex = hslToHex(30, 18, Math.max(66, toneL - 16));
      textHex = contrastBoost > 0 ? '#110f0d' : '#1c1917';
      mutedHex = ensureMinContrastHex(30, 8, 34, [pageHex, surfaceHex], 4.8, false, '#292524');
      const actHue = ((baseActionHue ?? 12) + warmShift + slotHueShift * 1.2 + Math.round((y - 25) * 0.5) + 360) % 360;
      ({ actionHex, onActionHex } = ensureActionPair(actHue, 68, Math.max(32, Math.min(44, Math.round(38 + slotLShift))), pageHex, false, '#1c1917'));
      linkHex = ensureMinContrastHex(actHue, 68, 34, [pageHex, surfaceHex], 4.8, false, '#1c1917');
      toneWord = toneL <= 87 ? 'ochre parchment' : (toneL >= 93 ? 'bright linen' : 'warm parchment');
    } else if (!isWarmEditorial) {
      // Quiet Architectural: crisp gallery alabaster to cool stone ground varying smoothly with (x, y)
      const lightL = Math.max(88, Math.min(99, Math.round(97 - (x * 0.08) + slotLShift + contrastBoost * 2.5)));
      const lightS = Math.max(6, Math.min(22, Math.round((nudges.has('warmer') ? 12 : 10) + (y - 50) * 0.16)));
      pageHex = hslToHex(214 + warmShift * 0.35 + slotHueShift * 0.45, lightS, lightL);
      surfaceHex = hslToHex(214 + warmShift * 0.35 + slotHueShift * 0.45, lightS + 3, Math.max(82, lightL - 5));
      borderHex = hslToHex(215, 14, Math.max(70, lightL - 18));
      textHex = contrastBoost > 0 ? '#09090b' : '#18181b';
      mutedHex = ensureMinContrastHex(220, 6, 36, [pageHex, surfaceHex], 4.8, false, '#27272a');
      const actHue = ((baseActionHue ?? 220) + warmShift + slotHueShift * 1.2 + Math.round((x - 25) * 0.5) + 360) % 360;
      const actS = Math.min(82, 64 + Math.round(Math.max(0, arch) * 14));
      ({ actionHex, onActionHex } = ensureActionPair(actHue, actS, Math.max(32, Math.min(44, Math.round(38 + slotLShift))), pageHex, false, '#18181b'));
      linkHex = ensureMinContrastHex(actHue, actS, 36, [pageHex, surfaceHex], 4.8, false, '#18181b');
      toneWord = lightL <= 92 ? 'cool stone' : (lightL >= 97 ? 'crisp alabaster' : 'gallery light');
    } else {
      // Quiet Editorial: calm warm paper varying smoothly from ivory to cream/oatmeal
      const paperL = Math.max(89, Math.min(99, Math.round(97 - (x * 0.07) - (y * 0.04) + slotLShift + contrastBoost * 2.5)));
      const paperS = Math.max(8, Math.min(28, Math.round((nudges.has('cooler') ? 9 : 17) + (x * 0.14))));
      pageHex = hslToHex(40 + warmShift * 0.3 + slotHueShift * 0.4, paperS, paperL);
      surfaceHex = hslToHex(40 + warmShift * 0.3 + slotHueShift * 0.4, paperS + 2, Math.max(82, paperL - 5));
      borderHex = hslToHex(38, 14, Math.max(72, paperL - 16));
      textHex = '#23201c';
      mutedHex = ensureMinContrastHex(36, 8, 36, [pageHex, surfaceHex], 4.8, false, '#292524');
      const actHue = ((baseActionHue ?? 162) + warmShift + slotHueShift * 1.3 + Math.round((y - 25) * 0.6) + 360) % 360;
      ({ actionHex, onActionHex } = ensureActionPair(actHue, 46, Math.max(28, Math.min(40, Math.round(33 + slotLShift))), pageHex, false, '#23201c'));
      linkHex = ensureMinContrastHex(actHue, 50, 32, [pageHex, surfaceHex], 4.8, false, '#23201c');
      toneWord = paperL <= 92 ? 'oatmeal paper' : (paperL >= 97 ? 'ivory paper' : 'warm paper');
    }

    // Guarantee WCAG AA/AAA text/page legibility
    let ratio = contrastRatio(textHex, pageHex) || 7;
    if (ratio < 7 && !isDarkGround) {
      textHex = '#111114';
      ratio = contrastRatio(textHex, pageHex) || 12;
    } else if (ratio < 7 && isDarkGround) {
      textHex = '#fafaf9';
      ratio = contrastRatio(textHex, pageHex) || 12;
    }

    let displayScale = 1.0 + energy * 0.18 + (isWarmEditorial ? 0.03 : 0);
    if (nudges.has('bolder-type')) displayScale += 0.1;
    if (nudges.has('quieter-type')) displayScale -= 0.09;
    displayScale = Math.max(0.82, Math.min(1.32, Math.round(displayScale * 100) / 100));

    let rhythmScale = 1.04 - arch * 0.14 - energy * 0.04;
    if (nudges.has('tighter')) rhythmScale -= 0.12;
    if (nudges.has('more-air')) rhythmScale += 0.14;
    rhythmScale = Math.max(0.74, Math.min(1.34, Math.round(rhythmScale * 100) / 100));

    let radiusPx = Math.round(Math.max(0, 14 - y * 0.14 - Math.max(0, energy) * 3));
    if (nudges.has('sharper-edges')) radiusPx = 0;
    if (nudges.has('softer-corners')) radiusPx = Math.max(radiusPx, 18);
    radiusPx = Math.max(0, Math.min(28, radiusPx));

    const fontSpec = pickCompassFonts(!isWarmEditorial);
    const hasExplicitSansFace = Boolean(!isWarmEditorial && fontSpec?.display);
    // Keep display weights refined (500–700 max) instead of crushing headlines into 800-weight bricks.
    let displayWeight = isWarmEditorial
      ? (x >= 55 ? 600 : 500)
      : (hasExplicitSansFace ? (x >= 55 ? 700 : 600) : (x >= 55 ? 600 : 500));
    if (nudges.has('bolder-type')) displayWeight = Math.min(700, displayWeight + 100);
    if (nudges.has('quieter-type')) displayWeight = Math.max(400, displayWeight - 100);
    const displayTracking = !isWarmEditorial ? (x >= 55 ? '-0.02em' : '-0.015em') : (x >= 55 ? '-0.01em' : '0em');

    const quadrant = (x >= 50 ? 'Expressive' : 'Quiet') + ' ' + (y >= 50 ? 'Architectural' : 'Editorial');
    const edgeWord = radiusPx <= 2 ? 'sharp edges' : (radiusPx >= 12 ? 'soft corners' : 'tailored corners');
    const typeWord = isWarmEditorial ? 'editorial serif' : (hasExplicitSansFace ? 'crisp sans' : 'refined display');
    const summary = toneWord + ' · ' + typeWord + ' · ' + edgeWord;
    const tokens = {
      '--color-page': pageHex,
      '--color-surface': surfaceHex,
      '--color-border': borderHex,
      '--color-text': textHex,
      '--color-muted': mutedHex,
      '--color-action': actionHex,
      '--color-on-action': onActionHex,
      '--color-link': linkHex,
    };
    const cleanFontSpec = fontSpec && (fontSpec.display || fontSpec.body) ? fontSpec : undefined;
    const moodPayload = {
      compass: true,
      colors: tokens,
      displayScale,
      rhythmScale,
      radiusPx,
      displayWeight,
      displayTracking,
      ...(cleanFontSpec ? { fontSpec: cleanFontSpec } : {}),
    };
    return {
      slotIdx,
      x,
      y,
      quadrant,
      label: quadrant,
      toneWord,
      summary,
      tokens,
      displayScale,
      rhythmScale,
      radiusPx,
      displayWeight,
      displayTracking,
      fontSpec: cleanFontSpec,
      contrast: Math.round(ratio * 100) / 100,
      moodPayload,
    };
  };

  const computeCompassCandidates = () => {
    const cx = compassState.x;
    const cy = compassState.y;
    const d = compassState.spread;
    const coords = [
      [Math.max(4, cx - d), Math.max(4, cy - d)],
      [Math.min(96, cx + d), Math.max(4, cy - d)],
      [Math.max(4, cx - d), Math.min(96, cy + d)],
      [Math.min(96, cx + d), Math.min(96, cy + d)],
    ];
    const list = coords.map(([px, py], idx) => buildCompassCandidate(px, py, compassState.nudges, idx));
    // When zoomed into one quadrant on Step 2+, qualify duplicate quadrant names so all 4 cards stay distinguishable.
    const counts = new Map();
    for (const c of list) counts.set(c.quadrant, (counts.get(c.quadrant) || 0) + 1);
    const seenLabels = new Set();
    const dirTags = ['calmer · editorial', 'bolder · editorial', 'calmer · crisp', 'bolder · deep'];
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      if ((counts.get(c.quadrant) || 0) > 1) {
        let candidateLabel = c.toneWord ? (c.quadrant + ' · ' + c.toneWord) : (c.quadrant + ' · ' + dirTags[i % 4]);
        if (seenLabels.has(candidateLabel)) {
          candidateLabel = c.quadrant + ' · ' + dirTags[i % 4];
        }
        c.label = candidateLabel;
      }
      seenLabels.add(c.label);
    }
    compassState.candidates = list;
  };

  const scaleCompassPreview = (wrap) => {
    if (!wrap) return;
    const ifr = wrap.querySelector('iframe');
    if (!ifr) return;
    const availW = Math.max(160, wrap.clientWidth);
    const availH = Math.max(140, wrap.clientHeight);
    const scale = Math.min(1, availW / compassWidth);
    const rawH = Math.max(480, Math.round(availH / Math.max(0.12, scale)));
    const scaledW = compassWidth * scale;
    ifr.style.width = compassWidth + 'px';
    ifr.style.height = rawH + 'px';
    ifr.style.left = Math.max(0, Math.floor((availW - scaledW) / 2)) + 'px';
    ifr.style.transform = 'scale(' + scale.toFixed(4) + ')';
  };

  const syncCompassWinnerUi = () => {
    const chosen = compassState.candidates[compassState.selectedIdx] || compassState.candidates[0];
    if (!chosen) return;
    if (compassWinnerName) compassWinnerName.textContent = chosen.label;
    if (compassWinnerDesc) {
      const nudgeList = Array.from(compassState.nudges);
      compassWinnerDesc.textContent = chosen.summary + (nudgeList.length ? (' · ' + nudgeList.join(', ')) : '');
    }
    if (compassWinnerWcag) {
      const r = chosen.contrast || 7;
      compassWinnerWcag.hidden = false;
      compassWinnerWcag.className = 'wcag-badge ' + (r >= 7 ? 'wcag-aaa' : (r >= 4.5 ? 'wcag-aa' : 'wcag-fail'));
      compassWinnerWcag.textContent = (r >= 7 ? 'AAA ' : (r >= 4.5 ? 'AA ' : 'FAIL ')) + r.toFixed(1) + ':1';
    }
    if (compassWinnerSwatches) {
      compassWinnerSwatches.innerHTML = '';
      for (const k of ['--color-page', '--color-surface', '--color-text', '--color-action']) {
        const sw = document.createElement('span');
        sw.className = 'compass-swatch';
        sw.style.background = chosen.tokens[k];
        sw.title = k + ': ' + chosen.tokens[k];
        compassWinnerSwatches.appendChild(sw);
      }
    }
    if (compassGrid) {
      for (const card of compassGrid.querySelectorAll('.compass-card')) {
        const idx = Number(card.dataset.compassIdx);
        const sel = idx === compassState.selectedIdx;
        card.dataset.selected = String(sel);
        const selBtn = card.querySelector('[data-compass-select]');
        if (selBtn) {
          selBtn.setAttribute('aria-pressed', String(sel));
          selBtn.textContent = sel ? 'Selected' : 'Select';
        }
      }
    }
  };

  const syncCompassPadUi = () => {
    if (compassPuck) {
      compassPuck.style.left = compassState.x + '%';
      compassPuck.style.top = compassState.y + '%';
    }
    if (compassPadRing) {
      const pct = Math.max(16, Math.min(82, compassState.spread * 2));
      compassPadRing.style.left = compassState.x + '%';
      compassPadRing.style.top = compassState.y + '%';
      compassPadRing.style.width = pct + '%';
      compassPadRing.style.height = pct + '%';
    }
    if (compassCoordReadout) {
      compassCoordReadout.textContent = 'Quiet↔Expressive ' + compassState.x + '% · Editorial↔Arch ' + compassState.y + '%';
    }
    if (compassStepLabel) {
      const nudgeCnt = compassState.nudges.size;
      compassStepLabel.textContent = 'Step ' + compassState.step + ' · 4 live directions' + (nudgeCnt ? (' · ' + nudgeCnt + ' nudge' + (nudgeCnt === 1 ? '' : 's')) : '');
    }
    if (compassLineage) {
      compassLineage.textContent = compassState.lineage.length
        ? ('Path: ' + compassState.lineage.slice(-3).join(' → '))
        : 'Click "Closer to that one" on any preview to converge.';
    }
    if (compassClearNudgesBtn) compassClearNudgesBtn.hidden = compassState.nudges.size === 0;
  };

  const pushCompassMoodsToFrames = () => {
    computeCompassCandidates();
    syncCompassPadUi();
    if (!compassGrid) return;
    const cards = compassGrid.querySelectorAll('.compass-card');
    cards.forEach((card, idx) => {
      const cand = compassState.candidates[idx];
      if (!cand) return;
      const titleEl = card.querySelector('.compass-card__title');
      if (titleEl) titleEl.textContent = (idx + 1) + ' · ' + cand.label;
      const footDesc = card.querySelector('.compass-card__desc');
      if (footDesc) footDesc.textContent = cand.summary;
      const swWrap = card.querySelector('.compass-swatches');
      if (swWrap) {
        swWrap.innerHTML = '';
        for (const k of ['--color-page', '--color-surface', '--color-text', '--color-action']) {
          const dot = document.createElement('span');
          dot.className = 'compass-swatch';
          dot.style.background = cand.tokens[k];
          swWrap.appendChild(dot);
        }
      }
      const ifr = card.querySelector('iframe');
      if (ifr) {
        const meta = compassFrames.get(ifr);
        if (meta) meta.candidateIdx = idx;
        postToFrame(ifr, { type: 'baseline-review:cmd', action: 'apply-mood', mood: cand.moodPayload });
      }
    });
    syncCompassWinnerUi();
  };

  const renderCompassNudges = () => {
    if (!compassNudgesEl) return;
    compassNudgesEl.innerHTML = '';
    for (const def of COMPASS_NUDGE_DEFS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chip chip--amber';
      btn.dataset.compassNudge = def.id;
      btn.textContent = def.label;
      btn.setAttribute('aria-pressed', String(compassState.nudges.has(def.id)));
      btn.addEventListener('click', () => {
        if (compassState.nudges.has(def.id)) {
          compassState.nudges.delete(def.id);
        } else {
          if (def.opposite) compassState.nudges.delete(def.opposite);
          compassState.nudges.add(def.id);
        }
        renderCompassNudges();
        pushCompassMoodsToFrames();
      });
      compassNudgesEl.appendChild(btn);
    }
  };

  const mountCompassGrid = () => {
    if (!compassGrid) return;
    if (compassResizeObserver) { compassResizeObserver.disconnect(); compassResizeObserver = null; }
    compassFrames.clear();
    neutralizeAndClearIframes(compassGrid);
    computeCompassCandidates();
    compassResizeObserver = createRafResizeObserver((target) => scaleCompassPreview(target));
    const routeSrc = lastPath || '/';
    for (let idx = 0; idx < 4; idx++) {
      const cand = compassState.candidates[idx];
      const card = document.createElement('article');
      card.className = 'compass-card';
      card.dataset.compassIdx = String(idx);
      card.dataset.selected = String(idx === compassState.selectedIdx);

      const head = document.createElement('div');
      head.className = 'compass-card__head';
      const titleWrap = document.createElement('div');
      titleWrap.className = 'compass-card__title-wrap';
      const titleEl = document.createElement('span');
      titleEl.className = 'compass-card__title';
      titleEl.textContent = (idx + 1) + ' · ' + cand.label;
      titleWrap.appendChild(titleEl);

      const acts = document.createElement('div');
      acts.className = 'compass-card__acts';
      const closerBtn = document.createElement('button');
      closerBtn.type = 'button';
      closerBtn.className = 'btn btn--sm btn--primary';
      closerBtn.dataset.compassCloser = String(idx);
      closerBtn.textContent = 'Closer to that one';
      closerBtn.addEventListener('click', () => {
        const picked = compassState.candidates[idx];
        if (!picked) return;
        compassState.x = Math.round(compassState.x * 0.25 + picked.x * 0.75);
        compassState.y = Math.round(compassState.y * 0.25 + picked.y * 0.75);
        compassState.spread = Math.max(8, Math.round(compassState.spread * 0.68));
        compassState.step += 1;
        compassState.selectedIdx = idx;
        compassState.lineage.push(picked.label);
        pushCompassMoodsToFrames();
      });
      const selBtn = document.createElement('button');
      selBtn.type = 'button';
      selBtn.className = 'btn btn--sm btn--ghost';
      selBtn.dataset.compassSelect = String(idx);
      selBtn.setAttribute('aria-pressed', String(idx === compassState.selectedIdx));
      selBtn.textContent = idx === compassState.selectedIdx ? 'Selected' : 'Select';
      selBtn.addEventListener('click', () => {
        compassState.selectedIdx = idx;
        syncCompassWinnerUi();
      });
      acts.append(closerBtn, selBtn);
      head.append(titleWrap, acts);

      const wrap = document.createElement('div');
      wrap.className = 'compass-card__frame-wrap';
      wrap.addEventListener('click', () => {
        compassState.selectedIdx = idx;
        syncCompassWinnerUi();
      });
      const ifr = document.createElement('iframe');
      ifr.title = 'Taste Compass direction ' + (idx + 1) + ': ' + cand.label;
      ifr.src = routeSrc;
      const meta = {
        candidateIdx: idx,
        initialized: false,
        init: () => {
          meta.initialized = true;
          postToFrame(ifr, { type: 'baseline-review:shell-ready', pane: compassWidth === 390 ? 'phone' : 'desktop', hidePins: true });
          if (stressPreset !== 'real') postToFrame(ifr, { type: 'baseline-review:cmd', action: 'set-stress', preset: stressPreset });
          replayRootTunerEditsToFrame(ifr);
          const curCand = compassState.candidates[meta.candidateIdx];
          if (curCand) postToFrame(ifr, { type: 'baseline-review:cmd', action: 'apply-mood', mood: curCand.moodPayload });
        },
      };
      compassFrames.set(ifr, meta);
      ifr.addEventListener('load', () => {
        meta.init();
        scaleCompassPreview(wrap);
      });
      wrap.appendChild(ifr);
      if (compassResizeObserver) compassResizeObserver.observe(wrap);

      const foot = document.createElement('div');
      foot.className = 'compass-card__foot';
      const swWrap = document.createElement('div');
      swWrap.className = 'compass-swatches';
      for (const k of ['--color-page', '--color-surface', '--color-text', '--color-action']) {
        const dot = document.createElement('span');
        dot.className = 'compass-swatch';
        dot.style.background = cand.tokens[k];
        swWrap.appendChild(dot);
      }
      const desc = document.createElement('span');
      desc.className = 'compass-card__desc';
      desc.textContent = cand.summary;
      foot.append(swWrap, desc);

      card.append(head, wrap, foot);
      compassGrid.appendChild(card);
      window.requestAnimationFrame(() => scaleCompassPreview(wrap));
    }
    renderCompassNudges();
    syncCompassPadUi();
    syncCompassWinnerUi();
  };

  const teardownCompassGrid = () => {
    const prevFocus = compassPrevFocus;
    compassPrevFocus = null;
    compassMode = false;
    if (compassResizeObserver) { compassResizeObserver.disconnect(); compassResizeObserver = null; }
    compassFrames.clear();
    if (compassGrid) neutralizeAndClearIframes(compassGrid);
    if (compassStage) compassStage.hidden = true;
    restoreStageFocus(prevFocus, compassOpenBtn, compassStage);
  };

  const setCompassMode = (on) => {
    const enable = Boolean(on);
    if (!enable) {
      if (!compassMode) return;
      teardownCompassGrid();
      setMode({ dual: dualMode, compare: compareMode, full: fullMode });
      return;
    }
    if (!compassMode) compassPrevFocus = document.activeElement;
    disarmTunePick();
    disarmFocalPick();
    closePops();
    if (activeTab === 'design') selectTab(lastMainTab || 'notes');
    if (typeof stopScrubberPlay === 'function') stopScrubberPlay();
    viewMode = 'page';
    if (typeof teardownRoundCurtain === 'function') teardownRoundCurtain();
    else roundCompareMode = false;
    teardownSiteGrid();
    teardownRemixCompareGrid();
    stageFit.hidden = true;
    dualStage.hidden = true;
    if (compareStage) compareStage.hidden = true;
    if (siteStage) siteStage.hidden = true;
    if (roundStage) roundStage.hidden = true;
    compassMode = true;
    if (compassStage) compassStage.hidden = false;
    syncSize();
    mountCompassGrid();
    renderStagingStrips();
  };

  if (compassOpenBtn) compassOpenBtn.addEventListener('click', () => setCompassMode(true));
  if (harnessCompassBtn) harnessCompassBtn.addEventListener('click', () => setCompassMode(true));
  if (compassExitBtn) compassExitBtn.addEventListener('click', () => setCompassMode(false));
  if (compassResetBtn) {
    compassResetBtn.addEventListener('click', () => {
      compassState.x = 50;
      compassState.y = 50;
      compassState.spread = 28;
      compassState.step = 1;
      compassState.selectedIdx = 0;
      compassState.nudges.clear();
      compassState.lineage = [];
      renderCompassNudges();
      pushCompassMoodsToFrames();
    });
  }
  if (compassClearNudgesBtn) {
    compassClearNudgesBtn.addEventListener('click', () => {
      compassState.nudges.clear();
      renderCompassNudges();
      pushCompassMoodsToFrames();
    });
  }
  for (const wb of compassWidthBtns) {
    wb.addEventListener('click', () => {
      const nextW = Number(wb.dataset.compassW) === 390 ? 390 : 1440;
      if (nextW === compassWidth) return;
      compassWidth = nextW;
      for (const b of compassWidthBtns) b.setAttribute('aria-pressed', String(Number(b.dataset.compassW) === compassWidth));
      if (compassMode && compassGrid) {
        for (const wrap of compassGrid.querySelectorAll('.compass-card__frame-wrap')) scaleCompassPreview(wrap);
      }
    });
  }
  if (compassPad) {
    let padDrag = null;
    const setPadFromEvent = (e) => {
      const r = compassPad.getBoundingClientRect();
      const nx = Math.max(5, Math.min(95, Math.round(((e.clientX - r.left) / Math.max(1, r.width)) * 100)));
      const ny = Math.max(5, Math.min(95, Math.round(((e.clientY - r.top) / Math.max(1, r.height)) * 100)));
      compassState.x = nx;
      compassState.y = ny;
      pushCompassMoodsToFrames();
    };
    const endPadDrag = (e, { restore = false } = {}) => {
      if (!padDrag) return false;
      const d = padDrag;
      padDrag = null;
      document.documentElement.style.userSelect = d.prevUserSelect;
      try { compassPad.releasePointerCapture(e?.pointerId ?? d.pointerId); } catch {}
      if (restore) {
        compassState.x = d.startX;
        compassState.y = d.startY;
        pushCompassMoodsToFrames();
      }
      return true;
    };
    cancelCompassDrag = () => endPadDrag(null, { restore: true });
    compassPad.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      padDrag = { pointerId: e.pointerId, startX: compassState.x, startY: compassState.y, prevUserSelect: document.documentElement.style.userSelect };
      document.documentElement.style.userSelect = 'none';
      try { compassPad.setPointerCapture(e.pointerId); } catch {}
      setPadFromEvent(e);
    });
    compassPad.addEventListener('pointermove', (e) => { if (padDrag) setPadFromEvent(e); });
    compassPad.addEventListener('pointerup', (e) => endPadDrag(e));
    compassPad.addEventListener('pointercancel', (e) => endPadDrag(e));
    compassPad.addEventListener('lostpointercapture', (e) => endPadDrag(e));
    compassPad.addEventListener('keydown', (e) => {
      const step = e.shiftKey ? 15 : 5;
      if (e.key === 'ArrowLeft') { e.preventDefault(); compassState.x = Math.max(5, compassState.x - step); pushCompassMoodsToFrames(); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); compassState.x = Math.min(95, compassState.x + step); pushCompassMoodsToFrames(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); compassState.y = Math.max(5, compassState.y - step); pushCompassMoodsToFrames(); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); compassState.y = Math.min(95, compassState.y + step); pushCompassMoodsToFrames(); }
      else if (e.key === 'Home') { e.preventDefault(); compassState.x = 50; compassState.y = 50; pushCompassMoodsToFrames(); }
    });
  }
  if (compassPromoteBtn) {
    compassPromoteBtn.addEventListener('click', async () => {
      const chosen = compassState.candidates[compassState.selectedIdx] || compassState.candidates[0];
      if (!chosen) return;
      compassPromoteBtn.disabled = true;
      compassPromoteBtn.textContent = 'Promoting…';
      try {
        const nudgesArr = Array.from(compassState.nudges);
        const res = await fetch('/__review/comments', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            kind: 'compass',
            page: lastPath || '/',
            selector: ':root',
            label: 'Taste Compass',
            ...(stressPreset !== 'real' ? { stressPreset } : {}),
            compassSpec: {
              x: chosen.x,
              y: chosen.y,
              quadrant: chosen.quadrant,
              label: chosen.label,
              summary: chosen.summary,
              step: compassState.step,
              nudges: nudgesArr,
              tokens: chosen.tokens,
              displayScale: chosen.displayScale,
              rhythmScale: chosen.rhythmScale,
              radiusPx: chosen.radiusPx,
              displayWeight: chosen.displayWeight,
              displayTracking: chosen.displayTracking,
              fontSpec: chosen.fontSpec,
              contrast: chosen.contrast,
            },
            text: 'Taste Compass winner: ' + chosen.label + (nudgesArr.length ? (' (' + nudgesArr.join(', ') + ')') : '') + ' — update src/styles/global.css and Art Direction Record',
          }),
        });
        if (res.ok) {
          // Apply the promoted direction live on the main preview stage without queuing duplicate kind:"tune" diffs,
          // and sync Tune swatches & WCAG contrast immediately to the promoted direction.
          promotedCompassMood = chosen.moodPayload;
          moodState.colors = {};
          moodState.displayScale = 1;
          moodState.rhythmScale = 1;
          moodState.radiusPx = null;
          moodState.displayToken = null;
          moodState.rhythmToken = null;
          moodState.radiusToken = null;
          moodState.fontPair = '';
          moodState.fontSpec = null;
          moodDisplay.value = '1'; moodDisplayVal.textContent = '1.00×'; moodDisplay.setAttribute('aria-valuetext', '1.00×');
          moodRhythm.value = '1'; moodRhythmVal.textContent = '1.00×'; moodRhythm.setAttribute('aria-valuetext', '1.00×');
          const effRad = typeof chosen.radiusPx === 'number' ? chosen.radiusPx : moodBaseline.radiusPx;
          moodRadius.value = String(effRad ?? 16);
          const radTxt = effRad !== null && effRad !== undefined ? effRad + 'px' : 'default';
          moodRadiusVal.textContent = radTxt; moodRadius.setAttribute('aria-valuetext', radTxt);
          moodFont.value = '';
          renderMoodColors();
          renderMoodContrast();
          updateAllSnapHints();
          setCompassMode(false);
          for (const f of allPreviewFrames()) {
            postToFrame(f, { type: 'baseline-review:cmd', action: 'apply-mood', mood: promotedCompassMood });
          }
          for (const f of allSiteFrames()) {
            postToFrame(f, { type: 'baseline-review:cmd', action: 'apply-mood', mood: promotedCompassMood });
          }
          await loadNotes();
          renderSendManifest();
          selectTab('notes');
        }
      } finally {
        compassPromoteBtn.disabled = false;
        compassPromoteBtn.textContent = 'Promote direction';
      }
    });
  }
