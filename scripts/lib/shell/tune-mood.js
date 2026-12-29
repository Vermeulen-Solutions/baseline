  // Design tab: Mood + Element Tune
  const moodDisplay = document.getElementById('mood-display');
  const moodDisplayVal = document.getElementById('mood-display-val');
  const moodDisplaySnap = document.getElementById('mood-display-snap');
  const moodRhythm = document.getElementById('mood-rhythm');
  const moodRhythmVal = document.getElementById('mood-rhythm-val');
  const moodRhythmSnap = document.getElementById('mood-rhythm-snap');
  const moodRadius = document.getElementById('mood-radius');
  const moodRadiusVal = document.getElementById('mood-radius-val');
  const moodRadiusSnap = document.getElementById('mood-radius-snap');
  const moodFont = document.getElementById('mood-font');
  const moodColorsEl = document.getElementById('mood-colors');
  const moodContrastEl = document.getElementById('mood-contrast');
  const moodReset = document.getElementById('mood-reset');
  const moodSend = document.getElementById('mood-send');
  const tunePickBtn = document.getElementById('tune-pick-btn');
  const tuneElWrap = document.getElementById('tune-element-wrap');
  const tuneRootWrap = document.getElementById('tune-root-wrap');

  const moodInitialBaseline = { colors: {}, radiusPx: null, displayBasePx: null, rhythmBasePx: null };
  const moodBaseline = { colors: {}, radiusPx: null, displayBasePx: null, rhythmBasePx: null };
  const moodState = { colors: {}, displayScale: 1, rhythmScale: 1, radiusPx: null, displayToken: null, rhythmToken: null, radiusToken: null, fontPair: '', fontSpec: null };
  let scaleTokens = { spacing: [], text: [], radius: [] };
  let elementSnapUpdaters = [];
  let moodBaselineFrozen = false;
  const collectRootTunerTargets = () => {
    const targets = dualMode ? [dualDeskFrame, dualPhoneFrame] : [activeFrame()];
    if (typeof remixCompareFrames !== 'undefined') {
      for (const cmpFrame of remixCompareFrames.keys()) {
        if (cmpFrame && !targets.includes(cmpFrame)) targets.push(cmpFrame);
      }
    }
    for (const sf of allSiteFrames()) {
      if (sf && !targets.includes(sf)) targets.push(sf);
    }
    if (roundCompareMode && roundFrameAfter && !targets.includes(roundFrameAfter)) {
      targets.push(roundFrameAfter);
    }
    return targets.filter(Boolean);
  };
  window.addEventListener('message', (event) => {
    if (event.origin !== window.location.origin) return;
    const data = event.data;
    if (!data || typeof data !== 'object' || data.type !== 'baseline-review:tuner-data') return;
    const af = activeFrame();
    if (af && event.source && event.source !== af.contentWindow) return;
    if (data.shader && typeof data.shader === 'object') {
      if (!shaderPresetOverride && data.shader.present && data.shader.activePreset) {
        shaderBaselinePreset = data.shader.activePreset;
      }
      latestShaderMeta = {
        ...data.shader,
        ...(shaderPresetOverride ? { activePreset: shaderPresetOverride } : {}),
      };
    } else {
      latestShaderMeta = null;
    }
  });

  const findNearestToken = (valuePx, candidates) => {
    const num = Number(valuePx);
    if (!Number.isFinite(num) || num < 0 || !Array.isArray(candidates) || !candidates.length) return null;
    let best = null;
    let bestDist = Infinity;
    for (const item of candidates) {
      if (!item || typeof item.name !== 'string') continue;
      const px = Number(item.px);
      if (!Number.isFinite(px) || px < 0) continue;
      const dist = Math.abs(px - num);
      if (dist < bestDist) {
        bestDist = dist;
        best = { name: item.name, px: Math.round(px * 100) / 100, delta: Math.round((num - px) * 100) / 100, exact: dist < 0.5 };
      }
    }
    return best;
  };
  const formatPxShort = (px) => {
    const rounded = Math.round(Number(px) * 10) / 10;
    return (Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1)) + 'px';
  };
  const renderDialSnap = (snapEl, { valuePx, candidates, snappedToken, onSnap }) => {
    if (!snapEl) return;
    if (reviewMode !== 'harden') {
      snapEl.hidden = true;
      snapEl.innerHTML = '';
      delete snapEl.dataset.snapped;
      return;
    }
    const matchedSnapped = snappedToken && Array.isArray(candidates)
      ? candidates.find((item) => item && item.name === snappedToken && Number.isFinite(Number(item.px)))
      : null;
    const nearest = matchedSnapped
      ? { name: matchedSnapped.name, px: Math.round(Number(matchedSnapped.px) * 100) / 100, delta: 0, exact: true }
      : findNearestToken(valuePx, candidates);
    if (!nearest) {
      snapEl.hidden = true;
      snapEl.innerHTML = '';
      delete snapEl.dataset.snapped;
      return;
    }
    const isSnapped = Boolean(matchedSnapped) || snappedToken === nearest.name;
    snapEl.hidden = false;
    snapEl.dataset.snapped = String(isSnapped);
    snapEl.dataset.nearestToken = nearest.name;
    snapEl.innerHTML = '';
    const lbl = document.createElement('span');
    lbl.className = 'dial-snap__label';
    const prefix = isSnapped ? '= ' : '~ ';
    const labelTxt = prefix + 'var(' + nearest.name + ') ' + formatPxShort(nearest.px);
    lbl.textContent = labelTxt;
    lbl.title = 'Nearest Baseline token: var(' + nearest.name + ') (' + formatPxShort(nearest.px) + ')';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'dial-snap__btn';
    btn.textContent = isSnapped ? 'Snapped' : 'Snap';
    btn.disabled = isSnapped;
    btn.title = isSnapped ? 'Snapped to var(' + nearest.name + ')' : 'Snap to var(' + nearest.name + ') (' + formatPxShort(nearest.px) + ')';
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      onSnap(nearest);
    });
    snapEl.append(lbl, btn);
  };
  const spacingCandidatesForSection = () => {
    const list = Array.isArray(scaleTokens?.spacing) ? scaleTokens.spacing : [];
    const sectionTok = list.find((t) => t.name === '--spacing-section');
    return sectionTok ? [sectionTok, ...list.filter((t) => t.name !== '--spacing-section')] : list;
  };
  const reachableMacroCandidates = (candidates, basePx, minScale, maxScale) => {
    if (!Array.isArray(candidates) || !candidates.length) return [];
    if (!Number.isFinite(basePx) || basePx <= 0) return candidates;
    const minPx = basePx * minScale - 0.5;
    const maxPx = basePx * maxScale + 0.5;
    const inRange = candidates.filter((item) => {
      const px = Number(item?.px);
      return Number.isFinite(px) && px >= minPx && px <= maxPx;
    });
    return inRange.length ? inRange : candidates;
  };
  const updateMacroSnapHints = () => {
    const displayCandidates = reachableMacroCandidates(scaleTokens?.text || [], moodBaseline.displayBasePx, 0.8, 1.25);
    renderDialSnap(moodDisplaySnap, {
      valuePx: moodBaseline.displayBasePx ? moodBaseline.displayBasePx * moodState.displayScale : NaN,
      candidates: displayCandidates,
      snappedToken: moodState.displayToken,
      onSnap: (nearest) => {
        if (!moodBaseline.displayBasePx) return;
        const targetScale = Math.min(1.25, Math.max(0.8, Math.round((nearest.px / moodBaseline.displayBasePx) * 100) / 100));
        moodState.displayScale = targetScale;
        moodState.displayToken = nearest.name;
        moodDisplay.value = String(targetScale);
        const txt = targetScale.toFixed(2) + '×';
        moodDisplayVal.textContent = txt;
        moodDisplay.setAttribute('aria-valuetext', txt);
        broadcastMood();
        updateMacroSnapHints();
      },
    });
    const rhythmCandidates = reachableMacroCandidates(spacingCandidatesForSection(), moodBaseline.rhythmBasePx, 0.7, 1.35);
    renderDialSnap(moodRhythmSnap, {
      valuePx: moodBaseline.rhythmBasePx ? moodBaseline.rhythmBasePx * moodState.rhythmScale : NaN,
      candidates: rhythmCandidates,
      snappedToken: moodState.rhythmToken,
      onSnap: (nearest) => {
        if (!moodBaseline.rhythmBasePx) return;
        const targetScale = Math.min(1.35, Math.max(0.7, Math.round((nearest.px / moodBaseline.rhythmBasePx) * 100) / 100));
        moodState.rhythmScale = targetScale;
        moodState.rhythmToken = nearest.name;
        moodRhythm.value = String(targetScale);
        const txt = targetScale.toFixed(2) + '×';
        moodRhythmVal.textContent = txt;
        moodRhythm.setAttribute('aria-valuetext', txt);
        broadcastMood();
        updateMacroSnapHints();
      },
    });
    const effectiveRadiusPx = moodState.radiusPx !== null ? moodState.radiusPx : moodBaseline.radiusPx;
    const allRadii = Array.isArray(scaleTokens?.radius) ? scaleTokens.radius : [];
    const finiteRadii = allRadii.filter((item) => Number.isFinite(Number(item?.px)) && Number(item.px) <= 48);
    renderDialSnap(moodRadiusSnap, {
      valuePx: effectiveRadiusPx !== null ? effectiveRadiusPx : NaN,
      candidates: finiteRadii.length ? finiteRadii : allRadii,
      snappedToken: moodState.radiusToken,
      onSnap: (nearest) => {
        const snappedPx = Math.min(48, Math.max(0, Math.round(nearest.px)));
        if (snappedPx > Number(moodRadius.max)) moodRadius.max = String(snappedPx);
        moodState.radiusPx = snappedPx;
        moodState.radiusToken = nearest.name;
        moodRadius.value = String(snappedPx);
        const txt = snappedPx + 'px';
        moodRadiusVal.textContent = txt;
        moodRadius.setAttribute('aria-valuetext', txt);
        broadcastMood();
        updateMacroSnapHints();
      },
    });
  };
  const updateAllSnapHints = () => {
    updateMacroSnapHints();
    for (const fn of elementSnapUpdaters) {
      try { fn(); } catch {}
    }
  };

  const hexToRgb = (hex) => {
    const m = String(hex || '').trim().match(/^#([0-9a-f]{6})$/i);
    if (!m) return null;
    const n = parseInt(m[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  const relLum = (rgb) => {
    const f = (c) => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(rgb[0]) + 0.7152 * f(rgb[1]) + 0.0722 * f(rgb[2]);
  };
  const contrastRatio = (a, b) => {
    const ra = hexToRgb(a); const rb = hexToRgb(b);
    if (!ra || !rb) return null;
    const l1 = relLum(ra); const l2 = relLum(rb);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  };
  const curHex = (name) => moodState.colors[name] || promotedCompassMood?.colors?.[name] || moodBaseline.colors[name] || '';
  const renderMoodContrast = () => {
    const pairs = [
      ['text / page', '--color-text', '--color-page'],
      ['text / surface', '--color-text', '--color-surface'],
      ['muted / page', '--color-muted', '--color-page'],
      ['link / page', '--color-link', '--color-page'],
      ['on-action / action', '--color-on-action', '--color-action'],
      ['action / page', '--color-action', '--color-page'],
    ];
    moodContrastEl.innerHTML = '';
    let any = false;
    for (const [lbl, fg, bg] of pairs) {
      const r = contrastRatio(curHex(fg), curHex(bg));
      if (!r) continue;
      any = true;
      const row = document.createElement('div');
      row.className = 'wcag-row';
      const badgeCls = r >= 7 ? 'wcag-aaa' : (r >= 4.5 ? 'wcag-aa' : (r >= 3 ? 'wcag-large' : 'wcag-fail'));
      const badgeTxt = r >= 7 ? 'AAA' : (r >= 4.5 ? 'AA' : (r >= 3 ? 'AA Lg' : 'FAIL'));
      row.innerHTML = '<span>' + lbl + '</span><span class="row"><span class="size">' + r.toFixed(2) + ':1</span><span class="wcag-badge ' + badgeCls + '">' + badgeTxt + '</span></span>';
      moodContrastEl.appendChild(row);
    }
    if (!any) moodContrastEl.innerHTML = '<span class="size">No matching color pairs detected.</span>';
  };
  const broadcastMood = () => {
    const payload = effectiveMoodPayload();
    const targets = dualMode ? [dualDeskFrame, dualPhoneFrame] : [frame];
    for (const f of targets) postToFrame(f, { type: 'baseline-review:cmd', action: 'apply-mood', mood: payload });
    if (viewMode === 'site') {
      if (siteThumbMode && hasAnyLiveMood()) {
        renderSiteGrid();
        renderSendManifest();
        return;
      }
      for (const f of allSiteFrames()) postToFrame(f, { type: 'baseline-review:cmd', action: 'apply-mood', mood: payload });
    }
    renderSendManifest();
  };
  const renderMoodColors = () => {
    const seen = new Set(Object.keys(moodBaseline.colors));
    const names = Object.keys(moodBaseline.colors);
    if (promotedCompassMood?.colors) {
      for (const k of Object.keys(promotedCompassMood.colors)) {
        if (!seen.has(k)) {
          seen.add(k);
          names.push(k);
        }
      }
    }
    moodColorsEl.innerHTML = '';
    if (!names.length) {
      moodColorsEl.innerHTML = '<span class="size">No :root palette tokens detected.</span>';
      return;
    }
    for (const name of names) {
      const row = document.createElement('div');
      row.className = 'mood-color';
      const val = curHex(name) || '#000000';
      const picker = document.createElement('input');
      picker.type = 'color';
      picker.value = /^#[0-9a-f]{6}$/i.test(val) ? val : '#000000';
      picker.setAttribute('aria-label', name);
      const nm = document.createElement('span');
      nm.className = 'mood-color-name';
      nm.textContent = name;
      const hx = document.createElement('span');
      hx.className = 'mood-color-hex';
      hx.textContent = val;
      picker.addEventListener('input', () => {
        moodState.colors[name] = picker.value;
        hx.textContent = picker.value;
        renderMoodContrast();
        broadcastMood();
      });
      row.append(picker, nm, hx);
      moodColorsEl.appendChild(row);
    }
  };

  const TOKEN_LABELS = {
    '--text-body': 'Body text',
    '--text-display': 'Display text',
    '--radius-control': 'Control radius',
    '--radius-pill': 'Pill radius',
    '--radius-media': 'Media radius',
    '--spacing-section': 'Section padding',
    '--spacing-content': 'Content gap',
    '--spacing-grid': 'Grid gap',
    '--measure-reading': 'Reading width',
    '--measure-content': 'Content width',
    '--measure-wide': 'Wide width',
    '--duration-fast': 'Fast motion',
    '--duration-normal': 'Normal motion',
    '--duration-slow': 'Slow motion',
    '--duration-stage': 'Stage motion',
    '--shader-speed': 'Shader speed',
    '--shader-intensity': 'Shader intensity',
    '--shader-rig-amplitude': 'Rig amplitude',
    '--shader-wipe': 'Wipe progress',
  };
  const isAdvancedToken = (prop) => /^--(duration|measure|ease|z|opacity|shadow)-/i.test(String(prop || ''));
  const ELEMENT_SNAP_GROUP = {
    'font-size': 'text',
    padding: 'spacing',
    gap: 'spacing',
    'border-radius': 'radius',
  };
  const buildDialEl = (c) => {
    const wrap = document.createElement('div');
    wrap.className = 'dial';
    const top = document.createElement('div');
    top.className = 'dial-top';
    const nm = document.createElement('span');
    const friendly = TOKEN_LABELS[c.property] || c.label || c.property;
    nm.textContent = friendly;
    nm.title = c.property || '';
    nm.style.fontSize = '11px';
    const valEl = document.createElement('span');
    valEl.className = 'dial-val';
    valEl.setAttribute('aria-hidden', 'true');
    const existingChange = tunerChanges.find((tc) => tc.target === c.targetSelector && tc.property === c.property);
    let snappedToken = existingChange?.token || c.inlineToken || null;
    const preservedNum = existingChange && !snappedToken ? Number.parseFloat(String(existingChange.after ?? '')) : NaN;
    const initNum = Number.isFinite(preservedNum) ? Math.min(Number(c.max), Math.max(Number(c.min), preservedNum)) : c.value;
    const initValText = snappedToken ? ('var(' + snappedToken + ')') : (existingChange?.after || (initNum + (c.unit || '')));
    valEl.textContent = initValText;
    top.append(nm, valEl);
    const inp = document.createElement('input');
    inp.type = 'range';
    inp.setAttribute('aria-label', friendly);
    inp.setAttribute('aria-valuetext', initValText);
    inp.min = String(c.min);
    inp.max = String(c.max);
    inp.step = String(c.step);
    inp.value = String(initNum);

    const upsertLocalTunerChange = (afterVal, tok) => {
      const idx = tunerChanges.findIndex((tc) => tc.target === c.targetSelector && tc.property === c.property);
      const beforeVal = idx >= 0 ? tunerChanges[idx].before : (c.initialDisplay || (c.value + (c.unit || '')));
      const nextEntry = { target: c.targetSelector, property: c.property, before: beforeVal, after: afterVal, ...(tok ? { token: tok } : {}) };
      if (idx >= 0) tunerChanges[idx] = nextEntry;
      else tunerChanges.push(nextEntry);
    };

    const snapGroup = c.targetSelector !== ':root' ? ELEMENT_SNAP_GROUP[c.property] : null;
    let snapEl = null;
    const syncSnap = () => {
      if (!snapEl || !snapGroup) return;
      const candidates = scaleTokens?.[snapGroup] || [];
      renderDialSnap(snapEl, {
        valuePx: Number(inp.value),
        candidates,
        snappedToken,
        onSnap: (nearest) => {
          const roundedPx = Math.round(nearest.px);
          let sliderMax = Number(inp.max);
          if (roundedPx > sliderMax && roundedPx <= 240) {
            sliderMax = roundedPx;
            inp.max = String(sliderMax);
          }
          const snappedPx = Math.min(sliderMax, Math.max(Number(c.min), roundedPx));
          snappedToken = nearest.name;
          inp.value = String(snappedPx);
          const nextText = 'var(' + nearest.name + ')';
          valEl.textContent = nextText;
          inp.setAttribute('aria-valuetext', nextText);
          upsertLocalTunerChange(nextText, nearest.name);
          const targets = c.targetSelector === ':root' ? collectRootTunerTargets() : [activeFrame()];
          for (const f of targets) {
            postToFrame(f, {
              type: 'baseline-review:cmd',
              action: 'apply-tuner',
              edit: {
                targetSelector: c.targetSelector,
                property: c.property,
                unit: c.unit || '',
                initialDisplay: c.initialDisplay || '',
                value: snappedPx,
                token: nearest.name,
                cssValue: 'var(' + nearest.name + ')',
              },
            });
          }
          syncSnap();
          renderSendManifest();
        },
      });
    };

    inp.addEventListener('input', () => {
      snappedToken = null;
      const nextText = inp.value + (c.unit || '');
      valEl.textContent = nextText;
      inp.setAttribute('aria-valuetext', nextText);
      upsertLocalTunerChange(nextText, null);
      const targets = c.targetSelector === ':root' ? collectRootTunerTargets() : [activeFrame()];
      for (const f of targets) {
        postToFrame(f, {
          type: 'baseline-review:cmd',
          action: 'apply-tuner',
          edit: { targetSelector: c.targetSelector, property: c.property, unit: c.unit || '', initialDisplay: c.initialDisplay || '', value: Number(inp.value) },
        });
      }
      syncSnap();
      renderSendManifest();
    });
    wrap.append(top, inp);
    if (snapGroup) {
      snapEl = document.createElement('div');
      snapEl.className = 'dial-snap';
      snapEl.dataset.snapProperty = c.property;
      snapEl.hidden = true;
      wrap.appendChild(snapEl);
      syncSnap();
      elementSnapUpdaters.push(syncSnap);
    }
    return wrap;
  };
  const renderTunerGroup = (container, heading, ctrls) => {
    if (container === tuneElWrap) elementSnapUpdaters = [];
    container.innerHTML = '';
    if (!ctrls || !ctrls.length) return;
    const isRootContainer = container === tuneRootWrap;
    const shaderCtrls = isRootContainer
      ? ctrls.filter((c) => c.group === 'shader' || String(c.property || '').startsWith('--shader-'))
      : [];
    const remainingCtrls = isRootContainer && shaderCtrls.length
      ? ctrls.filter((c) => !shaderCtrls.includes(c))
      : ctrls;

    if (isRootContainer && (shaderCtrls.length || latestShaderMeta?.present)) {
      const shaderSec = document.createElement('div');
      shaderSec.className = 'sec';
      shaderSec.dataset.shaderTunerGroup = 'true';
      const shHead = document.createElement('div');
      shHead.className = 'sec-head';
      const shTitle = document.createElement('h3');
      shTitle.className = 'sec-title';
      shTitle.textContent = 'Shader';
      shHead.appendChild(shTitle);
      shaderSec.appendChild(shHead);
      const presets = Array.isArray(latestShaderMeta?.presets) && latestShaderMeta.presets.length
        ? latestShaderMeta.presets
        : ['caustics', 'wash', 'cloth', 'grain', 'refract', 'glass', 'ripple', 'rig', 'wipe'];
      const presetRow = document.createElement('div');
      presetRow.className = 'dial';
      const presetTop = document.createElement('div');
      presetTop.className = 'dial-top';
      const presetLbl = document.createElement('label');
      presetLbl.htmlFor = 'tune-shader-preset';
      presetLbl.textContent = 'Preset';
      presetLbl.style.fontSize = '11px';
      presetTop.appendChild(presetLbl);
      const presetSel = document.createElement('select');
      presetSel.id = 'tune-shader-preset';
      presetSel.className = 'select';
      presetSel.setAttribute('aria-label', 'Shader preset');
      for (const p of presets) {
        const opt = document.createElement('option');
        opt.value = p;
        opt.textContent = p;
        presetSel.appendChild(opt);
      }
      if (latestShaderMeta?.activePreset && presets.includes(latestShaderMeta.activePreset)) {
        presetSel.value = latestShaderMeta.activePreset;
      }
      presetSel.addEventListener('change', () => {
        const nextPreset = presetSel.value;
        if (!shaderBaselinePreset && latestShaderMeta?.activePreset) {
          shaderBaselinePreset = latestShaderMeta.activePreset;
        }
        shaderPresetOverride = (shaderBaselinePreset && nextPreset === shaderBaselinePreset) ? null : nextPreset;
        if (latestShaderMeta) latestShaderMeta.activePreset = nextPreset;
        for (const f of collectRootTunerTargets()) {
          postToFrame(f, { type: 'baseline-review:cmd', action: 'set-shader-preset', preset: nextPreset });
        }
        renderSendManifest();
      });
      presetRow.append(presetTop, presetSel);
      shaderSec.appendChild(presetRow);
      for (const c of shaderCtrls) shaderSec.appendChild(buildDialEl(c));
      container.appendChild(shaderSec);
    }

    if (!remainingCtrls.length) return;
    const head = document.createElement('div');
    head.className = 'size';
    head.style.margin = '4px 0';
    head.textContent = heading;
    container.appendChild(head);
    const primary = [];
    const advanced = [];
    for (const c of remainingCtrls) {
      if (c.targetSelector === ':root' && c.property === '--radius-card') continue;
      if (c.targetSelector === ':root' && isAdvancedToken(c.property)) advanced.push(c);
      else primary.push(c);
    }
    for (const c of primary) container.appendChild(buildDialEl(c));
    if (advanced.length) {
      const det = document.createElement('details');
      det.className = 'adv-tokens';
      const sum = document.createElement('summary');
      sum.textContent = 'Advanced tokens (' + advanced.length + ')';
      const body = document.createElement('div');
      body.className = 'adv-tokens__body';
      for (const c of advanced) body.appendChild(buildDialEl(c));
      det.append(sum, body);
      container.appendChild(det);
    }
  };

  const TUNE_EL_EMPTY_HTML = '<div class="empty-hint">Click Pick element to adjust font size, line height, padding, gap, or radius on any element.</div>';
  tunePickBtn.addEventListener('click', () => {
    const next = tunePickBtn.getAttribute('aria-pressed') !== 'true';
    if (!next) {
      disarmTunePick();
      return;
    }
    tunePickBtn.setAttribute('aria-pressed', 'true');
    for (const other of ['pick', 'remix', 'copy-edit']) {
      const ob = document.querySelector('[data-cmd="' + other + '"]');
      if (ob) ob.setAttribute('aria-pressed', 'false');
    }
    if (inspectFocalBtn) inspectFocalBtn.setAttribute('aria-pressed', 'false');
    setModeHint('Click any element to tune · Esc exits');
    const targets = dualMode ? [dualDeskFrame, dualPhoneFrame] : [activeFrame()];
    for (const f of targets) postToFrame(f, { type: 'baseline-review:cmd', action: 'tune-pick', enabled: true });
  });
  moodDisplay.addEventListener('input', () => {
    moodState.displayScale = Number(moodDisplay.value);
    moodState.displayToken = null;
    const txt = moodState.displayScale.toFixed(2) + '×';
    moodDisplayVal.textContent = txt;
    moodDisplay.setAttribute('aria-valuetext', txt);
    broadcastMood();
    updateMacroSnapHints();
  });
  moodRhythm.addEventListener('input', () => {
    moodState.rhythmScale = Number(moodRhythm.value);
    moodState.rhythmToken = null;
    const txt = moodState.rhythmScale.toFixed(2) + '×';
    moodRhythmVal.textContent = txt;
    moodRhythm.setAttribute('aria-valuetext', txt);
    broadcastMood();
    updateMacroSnapHints();
  });
  moodRadius.addEventListener('input', () => {
    moodState.radiusPx = Number(moodRadius.value);
    moodState.radiusToken = null;
    const txt = moodState.radiusPx + 'px';
    moodRadiusVal.textContent = txt;
    moodRadius.setAttribute('aria-valuetext', txt);
    broadcastMood();
    updateMacroSnapHints();
  });
  moodFont.addEventListener('change', () => {
    moodState.fontPair = moodFont.value;
    const opts = Array.isArray(reviewContext?.fontOptions) ? reviewContext.fontOptions : [];
    const match = opts.find((o) => o.id === moodFont.value);
    moodState.fontSpec = match && match.id ? { display: match.display, body: match.body } : null;
    broadcastMood();
  });
  moodReset.addEventListener('click', () => {
    moodBaselineFrozen = false;
    if (Object.keys(moodInitialBaseline.colors).length) {
      moodBaseline.colors = { ...moodInitialBaseline.colors };
      moodBaseline.radiusPx = moodInitialBaseline.radiusPx;
      moodBaseline.displayBasePx = moodInitialBaseline.displayBasePx;
      moodBaseline.rhythmBasePx = moodInitialBaseline.rhythmBasePx;
    }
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
    moodRadius.max = '36';
    moodRadius.value = String(moodBaseline.radiusPx ?? 16);
    const radResetTxt = moodBaseline.radiusPx !== null ? moodBaseline.radiusPx + 'px' : 'default';
    moodRadiusVal.textContent = radResetTxt;
    moodRadius.setAttribute('aria-valuetext', radResetTxt);
    moodFont.value = '';
    promotedCompassMood = null;
    renderMoodColors();
    renderMoodContrast();
    disarmTunePick();
    for (const f of allPreviewFrames()) {
      postToFrame(f, { type: 'baseline-review:cmd', action: 'reset-mood' });
      postToFrame(f, { type: 'baseline-review:cmd', action: 'reset-tuner' });
      if (shaderPresetOverride) {
        postToFrame(f, { type: 'baseline-review:cmd', action: 'set-shader-preset', preset: shaderBaselinePreset || '' });
      }
    }
    for (const f of allSiteFrames()) {
      postToFrame(f, { type: 'baseline-review:cmd', action: 'reset-mood' });
      postToFrame(f, { type: 'baseline-review:cmd', action: 'reset-tuner' });
      if (shaderPresetOverride) {
        postToFrame(f, { type: 'baseline-review:cmd', action: 'set-shader-preset', preset: shaderBaselinePreset || '' });
      }
    }
    tunerChanges = [];
    shaderPresetOverride = null;
    if (latestShaderMeta && shaderBaselinePreset) latestShaderMeta.activePreset = shaderBaselinePreset;
    const presetSelEl = document.getElementById('tune-shader-preset');
    if (presetSelEl && shaderBaselinePreset) presetSelEl.value = shaderBaselinePreset;
    updateAllSnapHints();
    renderSendManifest();
  });
  const modeHint = document.getElementById('mode-hint');
  const setModeHint = (txt) => {
    if (!modeHint) return;
    modeHint.textContent = txt || '';
    modeHint.hidden = !txt;
  };
  let moodSending = false;
  moodSend.addEventListener('click', async () => {
    if (moodSending) return;
    const changes = collectPendingDesignChanges();
    if (!changes.length) {
      moodSend.textContent = 'No changes';
      setTimeout(() => { moodSend.textContent = 'Send changes'; }, 1200);
      return;
    }
    moodSending = true;
    moodSend.disabled = true;
    moodSend.textContent = 'Sending…';
    try {
      const res = await fetch('/__review/comments', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          kind: 'tune',
          page: lastPath || '/',
          selector: ':root',
          label: 'Design studio',
          ...(stressPreset !== 'real' ? { stressPreset } : {}),
          tunerChanges: changes,
          text: 'Design update (' + changes.length + ' change' + (changes.length === 1 ? '' : 's') + ')',
        }),
      });
      if (res.ok) {
        const snap = captureFrameSnapshot();
        await fetch('/__review/send', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ note: 'Design studio changes sent', ...snap }),
        });
        moodBaselineFrozen = true;
        for (const [name, after] of Object.entries(moodState.colors)) moodBaseline.colors[name] = after;
        moodState.colors = {};
        moodState.displayScale = 1; moodDisplay.value = '1'; moodDisplayVal.textContent = '1.00×'; moodDisplay.setAttribute('aria-valuetext', '1.00×');
        moodState.rhythmScale = 1; moodRhythm.value = '1'; moodRhythmVal.textContent = '1.00×'; moodRhythm.setAttribute('aria-valuetext', '1.00×');
        if (moodState.radiusPx !== null) moodBaseline.radiusPx = moodState.radiusPx;
        moodState.displayToken = null;
        moodState.rhythmToken = null;
        moodState.radiusToken = null;
        moodState.fontPair = ''; moodState.fontSpec = null; moodFont.value = '';
        tunerChanges = [];
        if (shaderPresetOverride) shaderBaselinePreset = shaderPresetOverride;
        shaderPresetOverride = null;
        elementSnapUpdaters = [];
        tuneElWrap.innerHTML = TUNE_EL_EMPTY_HTML;
        disarmTunePick();
        for (const f of allPreviewFrames()) postToFrame(f, { type: 'baseline-review:cmd', action: 'clear-tuner-changes' });
        updateAllSnapHints();
        moodSend.textContent = 'Sent!';
        await loadNotes();
        setTimeout(() => { moodSend.textContent = 'Send changes'; moodSend.disabled = false; moodSending = false; }, 1400);
      } else {
        moodSend.textContent = 'Failed';
        setTimeout(() => { moodSend.textContent = 'Send changes'; moodSend.disabled = false; moodSending = false; }, 1400);
      }
    } catch {
      moodSend.textContent = 'Failed';
      setTimeout(() => { moodSend.textContent = 'Send changes'; moodSend.disabled = false; moodSending = false; }, 1400);
    }
  });
