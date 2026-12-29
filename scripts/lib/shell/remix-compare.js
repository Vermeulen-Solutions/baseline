  // Remix tab: active variants + composer
  const variantBar = document.getElementById('variant-bar');
  const variantTitle = document.getElementById('variant-title');
  const variantSelect = document.getElementById('variant-select');
  const variantTools = document.getElementById('variant-tools');
  const variantBlindToggle = document.getElementById('variant-blind-toggle');
  const variantCompareBtn = document.getElementById('variant-compare-btn');
  const variantPills = document.getElementById('variant-pills');
  const variantSummary = document.getElementById('variant-summary');
  const variantWarn = document.getElementById('variant-warn');
  const variantCmsToggle = document.getElementById('variant-cms-toggle');
  const variantPromoteBlock = document.getElementById('variant-promote-block');
  const variantKeep = document.getElementById('variant-keep');
  const variantIterate = document.getElementById('variant-iterate');
  const variantDiscard = document.getElementById('variant-discard');
  const remixTabDot = document.getElementById('remix-tab-dot');
  const remixEmpty = document.getElementById('remix-empty');
  const remixComposer = document.getElementById('remix-composer');
  const remixTitle = document.getElementById('remix-title');
  const remixClose = document.getElementById('remix-close');
  const remixScopeSec = document.getElementById('remix-scope-sec');
  const remixScopeBlk = document.getElementById('remix-scope-blk');
  const remixParent = document.getElementById('remix-parent');
  const remixInner = document.getElementById('remix-inner');
  const remixChipsEl = document.getElementById('remix-chips');
  const remixNote = document.getElementById('remix-note');
  const remixN2 = document.getElementById('remix-n2');
  const remixN3 = document.getElementById('remix-n3');
  const remixQueue = document.getElementById('remix-queue');
  const remixSubmit = document.getElementById('remix-submit');
  const remixPendingEl = document.getElementById('remix-pending');
  const remixPendingText = document.getElementById('remix-pending-text');

  let allVariants = [];
  let activeRemixId = null;
  let activeVariantKey = null;
  const selectedByRemix = new Map();
  const promoteByRemix = new Map();
  const blindByRemix = new Map();
  const knownRemixIds = new Set();

  const findLinkedRequestComment = (m) => {
    if (!m) return null;
    const list = Array.isArray(cachedComments) ? cachedComments : [];
    const wantKind = m.mode === 'insert' ? 'insert' : 'remix';
    const direct = list.find((c) => c.id === m.id && Array.isArray(c.layoutGrammars) && c.layoutGrammars.length);
    if (direct) return direct;
    const mRoute = normalizeRoutePath(m.route || '/');
    const mSel = m.sectionSelector || '';
    for (let i = list.length - 1; i >= 0; i--) {
      const c = list[i];
      if (c.kind === wantKind && !c.variantDecision && Array.isArray(c.layoutGrammars) && c.layoutGrammars.length) {
        const cSel = c.sectionSelector || c.insertSpec?.anchorSelector || c.selector || '';
        if (normalizeRoutePath(c.page || '/') === mRoute && (!mSel || cSel === mSel || c.selector === mSel)) {
          return c;
        }
      }
    }
    return null;
  };
  const isBlindForRemix = (m) => {
    if (!m || !Array.isArray(m.variants) || !m.variants.length) return false;
    if (blindByRemix.has(m.id)) return Boolean(blindByRemix.get(m.id));
    if (m.blind === true) return true;
    if (m.variants.length < 2) return false;
    if (m.variants.length >= 3) return true;
    return Boolean(findLinkedRequestComment(m));
  };
  const grammarForVariant = (m, v) => {
    if (!v) return null;
    if (v.grammar) return { id: v.grammar, part: '', note: '' };
    const req = findLinkedRequestComment(m);
    const hit = req?.layoutGrammars?.find((g) => g.key === v.key);
    return hit || null;
  };
  if (variantPromoteBlock) {
    variantPromoteBlock.addEventListener('change', () => {
      if (activeRemixId) promoteByRemix.set(activeRemixId, Boolean(variantPromoteBlock.checked));
    });
  }
  let variantsInitialized = false;
  let pendingTimer = 0;
  let remixTarget = null;
  let remixSourceFrame = null;
  let remixCount = 3;
  const remixChosen = new Set();
  const REMIX_INTENTS = ['Bolder', 'Calmer', 'Asymmetric', 'Editorial', 'Tighter', 'More spacious', 'High contrast', 'Cardless'];
  for (const name of REMIX_INTENTS) {
    const chip = document.createElement('button');
    chip.type = 'button'; chip.className = 'chip'; chip.textContent = name;
    chip.setAttribute('aria-pressed', 'false');
    chip.addEventListener('click', () => {
      const on = !remixChosen.has(name);
      if (on) remixChosen.add(name); else remixChosen.delete(name);
      chip.setAttribute('aria-pressed', String(on));
    });
    remixChipsEl.appendChild(chip);
  }
  const syncRemixEmpty = () => {
    remixEmpty.hidden = !variantBar.hidden || !remixComposer.hidden;
    const rb = document.querySelector('[data-cmd="remix"]');
    const armed = rb && rb.getAttribute('aria-pressed') === 'true';
    remixEmpty.innerHTML = armed
      ? 'Click any section or block on the page to request A/B/C alternatives. Press <strong>Esc</strong> to exit.'
      : 'Pick <strong>Remix</strong> in the bottom toolbar (or press <strong>R</strong>) and click any section or block to request A/B/C alternatives.';
  };
  const syncRemixCount = () => {
    remixN2.setAttribute('aria-pressed', String(remixCount === 2));
    remixN3.setAttribute('aria-pressed', String(remixCount === 3));
    const hint = document.getElementById('remix-grammar-hint');
    if (hint) hint.textContent = 'Auto-deals ' + remixCount + ' divergent design:layout grammars';
  };
  remixN2.addEventListener('click', () => { remixCount = 2; syncRemixCount(); });
  remixN3.addEventListener('click', () => { remixCount = 3; syncRemixCount(); });
  const closeRemixShell = (clearOverlay = true) => {
    remixComposer.hidden = true;
    if (clearOverlay && remixSourceFrame) postToFrame(remixSourceFrame, { type: 'baseline-review:cmd', action: 'remix-clear' });
    remixTarget = null;
    syncRemixEmpty();
  };
  remixClose.addEventListener('click', () => closeRemixShell(true));
  for (const [el, op] of [[remixScopeSec, 'section'], [remixScopeBlk, 'block'], [remixParent, 'parent'], [remixInner, 'inner']]) {
    el.addEventListener('click', () => {
      if (remixSourceFrame) postToFrame(remixSourceFrame, { type: 'baseline-review:cmd', action: 'remix-step', op });
    });
  }
  const submitRemixRequest = async (sendNow) => {
    if (!remixTarget) return;
    const text = remixNote.value.trim();
    const intentTags = Array.from(remixChosen);
    if (!text && !intentTags.length) intentTags.push('Bolder');
    const activeBtn = sendNow ? remixSubmit : remixQueue;
    if (remixSubmit) remixSubmit.disabled = true;
    if (remixQueue) remixQueue.disabled = true;
    if (activeBtn) activeBtn.textContent = sendNow ? 'Sending…' : 'Queuing…';
    try {
      const res = await fetch('/__review/comments', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          kind: 'remix',
          sendNow: Boolean(sendNow),
          page: remixTarget.route || lastPath || '/',
          selector: remixTarget.selector,
          label: remixTarget.label,
          sectionSelector: remixTarget.selector,
          sectionLabel: remixTarget.label,
          ...(stressPreset !== 'real' ? { stressPreset } : {}),
          intentTags,
          variantCount: remixCount,
          mediaAssets: remixTarget.mediaAssets || [],
          viewport: remixTarget.viewport,
          pane: remixTarget.pane,
          scrollY: remixTarget.scrollY,
          box: remixTarget.box,
          text: text || ('Remix ' + (remixTarget.scopeMode || 'section') + ' ' + remixTarget.label + ' (' + intentTags.join(', ') + ')'),
        }),
      });
      if (res.ok) {
        remixNote.value = '';
        remixChosen.clear();
        for (const c of remixChipsEl.querySelectorAll('.chip')) c.setAttribute('aria-pressed', 'false');
        for (const f of allPreviewFrames()) postToFrame(f, { type: 'baseline-review:cmd', action: 'remix', enabled: false });
        const rb = document.querySelector('[data-cmd="remix"]');
        if (rb) rb.setAttribute('aria-pressed', 'false');
        setModeHint('');
        closeRemixShell(true);
        loadVariants();
        await loadNotes();
      }
    } finally {
      if (remixSubmit) { remixSubmit.disabled = false; remixSubmit.textContent = 'Generate now'; }
      if (remixQueue) { remixQueue.disabled = false; remixQueue.textContent = 'Queue with review'; }
    }
  };
  if (remixSubmit) remixSubmit.addEventListener('click', () => submitRemixRequest(true));
  if (remixQueue) remixQueue.addEventListener('click', () => submitRemixRequest(false));

  const isMountableVariant = (remixId, key) => {
    if (!remixId || !key) return false;
    if (!variantsInitialized) return true;
    const m = allVariants.find((item) => item && item.id === remixId);
    if (!m || (m.status !== 'ready' && m.status !== 'accepted')) return false;
    return Array.isArray(m.variants) && m.variants.some((v) => v && v.key === key);
  };
  const broadcastVariant = (remixId, key, { evictCache = false } = {}) => {
    if (key && !isMountableVariant(remixId, key)) return;
    const payload = {
      type: 'baseline-review:cmd',
      action: 'set-variant',
      remixId,
      key: key ?? null,
      ...(evictCache ? { evictCache: true } : {}),
    };
    for (const f of allPreviewFrames()) postToFrame(f, payload);
    for (const f of allSiteFrames()) postToFrame(f, payload);
  };
  let lastVariantRects = new Map();
  const primaryStripFrame = () => {
    if (compareMode && compareLeft) return compareLeft;
    if (dualMode) return dualDeskFrame;
    return frame;
  };
  const formatVariantDisplayLabel = (m) => {
    if (!m) return '';
    if (m.mode === 'insert') {
      const pos = m.insertPosition === 'before' ? 'before' : 'after';
      const anchor = m.sectionLabel || m.sectionSelector || m.id;
      const orig = (cachedComments || []).find((c) => c.id === m.id);
      const typeTitle = orig?.insertSpec?.sectionType || '';
      if (typeTitle && typeTitle.toLowerCase() !== String(anchor).toLowerCase()) {
        return 'Add ' + pos + ' ' + anchor + ': ' + typeTitle;
      }
      return 'Add ' + pos + ' ' + anchor;
    }
    return m.sectionLabel || m.id;
  };
  const pushVariantTargets = () => {
    const ready = readyRemixesForRoute();
    const targets = ready.map((m) => ({
      id: m.id,
      selector: m.sectionSelector || '',
      mode: m.mode || 'replace',
      insertPosition: m.insertPosition === 'before' ? 'before' : 'after',
    }));
    const f = primaryStripFrame();
    if (f) postToFrame(f, { type: 'baseline-review:cmd', action: 'set-variant-targets', targets });
  };
  const renderStagingStrips = () => {
    if (!remixStripLayer) return;
    const remixToolActive = Boolean(document.querySelector('[data-cmd="remix"]')?.getAttribute('aria-pressed') === 'true');
    const remixSurfaceActive = activeTab === 'remix' || remixToolActive || Boolean(remixComposer && !remixComposer.hidden);
    const ready = (viewMode === 'site' || roundCompareMode || remixCompareMode || !remixSurfaceActive) ? [] : readyRemixesForRoute();
    if (!ready.length || !lastVariantRects.size) {
      remixStripLayer.hidden = true;
      remixStripLayer.innerHTML = '';
      return;
    }
    const stageCol = remixStripLayer.parentElement;
    const colRect = stageCol ? stageCol.getBoundingClientRect() : null;
    const f = primaryStripFrame();
    const ifrRect = f ? f.getBoundingClientRect() : null;
    if (!colRect || !ifrRect || ifrRect.width < 60 || ifrRect.height < 60) {
      remixStripLayer.hidden = true;
      return;
    }
    remixStripLayer.innerHTML = '';
    remixStripLayer.hidden = false;
    const ifrLeft = Math.round(ifrRect.left - colRect.left);
    const ifrTop = Math.round(ifrRect.top - colRect.top);
    const ifrRight = Math.round(ifrRect.right - colRect.left);
    const ifrBottom = Math.round(ifrRect.bottom - colRect.top);
    const ordered = ready.slice().sort((a, b) => (a.id === activeRemixId ? -1 : (b.id === activeRemixId ? 1 : 0)));
    const placedStrips = [];
    const sectionHeadings = [];
    const headingByRemix = new Map();
    for (const m of ordered) {
      const info = lastVariantRects.get(m.id);
      if (!info || info.missing || !info.visible || !info.rect || !info.headingRect) continue;
      const r = info.rect;
      const hr = info.headingRect;
      const sx = ifrRect.width / Math.max(1, r.vw || ifrRect.width);
      const sy = ifrRect.height / Math.max(1, r.vh || ifrRect.height);
      const hBox = {
        left: Math.round(ifrLeft + hr.left * sx) - 4,
        top: Math.round(ifrTop + hr.top * sy) - 4,
        right: Math.round(ifrLeft + (hr.left + hr.width) * sx) + 4,
        bottom: Math.round(ifrTop + (hr.top + hr.height) * sy) + 4,
      };
      sectionHeadings.push(hBox);
      headingByRemix.set(m.id, hBox);
    }
    const overlapsAny = (cand) => placedStrips.some((p) => (
      cand.left < p.right + 6 && cand.right + 6 > p.left && cand.top < p.bottom + 6 && cand.bottom + 6 > p.top
    ));
    const overlapsHeadings = (cand) => sectionHeadings.some((h) => (
      cand.left < h.right && cand.right > h.left && cand.top < h.bottom && cand.bottom > h.top
    ));
    let rendered = 0;
    for (const m of ordered) {
      const info = lastVariantRects.get(m.id);
      if (!info || info.missing || !info.visible || !info.rect) continue;
      const r = info.rect;
      const sx = ifrRect.width / Math.max(1, r.vw || ifrRect.width);
      const sy = ifrRect.height / Math.max(1, r.vh || ifrRect.height);
      const boxLeft = Math.round(ifrLeft + r.left * sx);
      const boxTop = Math.round(ifrTop + r.top * sy);
      const boxW = Math.round(r.width * sx);
      const boxH = Math.round(r.height * sy);

      // Clamp outline neatly to visible iframe bounds.
      const visLeft = Math.max(ifrLeft, boxLeft);
      const visTop = Math.max(ifrTop, boxTop);
      const visRight = Math.min(ifrRight, boxLeft + boxW);
      const visBottom = Math.min(ifrBottom, boxTop + boxH);
      if (visRight - visLeft < 60 || visBottom - visTop < 24) continue;

      const headerOff = Number(info.stickyHeaderBottom) > 0 ? Math.round(info.stickyHeaderBottom * sy) : 0;
      const minStripTop = ifrTop + headerOff + 6;
      const maxStripTop = Math.max(minStripTop, ifrBottom - 36 - 54);
      // Hide strip when section has already scrolled mostly under a sticky header.
      if (boxTop < ifrTop + headerOff - 12 && visBottom < minStripTop + 44) continue;

      const activeKey = selectedByRemix.get(m.id) ?? null;
      const isInsertHidden = m.mode === 'insert' && activeKey === null && !info.insertActive;
      const displayLabel = formatVariantDisplayLabel(m);

      let markerEl = null;
      if (isInsertHidden) {
        const lineY = Math.max(minStripTop, Math.min(ifrBottom - 8, m.insertPosition === 'before' ? visTop : visBottom));
        markerEl = document.createElement('div');
        markerEl.className = 'remix-strip-line';
        markerEl.style.left = visLeft + 'px';
        markerEl.style.top = lineY + 'px';
        markerEl.style.width = (visRight - visLeft) + 'px';
        remixStripLayer.appendChild(markerEl);
      } else {
        markerEl = document.createElement('div');
        markerEl.className = 'remix-strip-box';
        markerEl.style.left = visLeft + 'px';
        markerEl.style.top = visTop + 'px';
        markerEl.style.width = (visRight - visLeft) + 'px';
        markerEl.style.height = (visBottom - visTop) + 'px';
        remixStripLayer.appendChild(markerEl);
      }

      const strip = document.createElement('div');
      strip.className = 'remix-strip' + (m.id === activeRemixId ? ' is-active' : '') + (m.mode === 'insert' ? ' remix-strip--insert' : '');
      strip.setAttribute('role', 'toolbar');
      strip.setAttribute('aria-label', 'Staging strip for ' + displayLabel);
      strip.dataset.remixId = m.id;

      // Keep the strip neatly inside the active iframe's horizontal bounds (never overlapping Phone).
      const availStripW = Math.max(120, visRight - visLeft - 4);
      strip.style.maxWidth = availStripW + 'px';
      if (availStripW >= 290) {
        const lbl = document.createElement('span');
        lbl.className = 'remix-strip__label';
        lbl.textContent = displayLabel;
        lbl.title = displayLabel;
        strip.appendChild(lbl);
      }

      const makeStripBtn = (txt, keyVal, titleTxt = '') => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'remix-strip__btn';
        b.textContent = txt;
        if (titleTxt) b.title = titleTxt;
        b.setAttribute('aria-pressed', String(activeKey === keyVal));
        b.addEventListener('click', (e) => {
          e.stopPropagation();
          activeRemixId = m.id;
          activeVariantKey = keyVal;
          selectedByRemix.set(m.id, keyVal);
          broadcastVariant(m.id, keyVal);
          renderVariantBar();
          renderStagingStrips();
        });
        return b;
      };
      const blind = isBlindForRemix(m);
      strip.appendChild(makeStripBtn(m.mode === 'insert' ? 'None' : 'Current', null, m.mode === 'insert' ? 'Hide inserted section' : 'Restore original section'));
      for (const v of m.variants) {
        const keyUpper = v.key.toUpperCase();
        strip.appendChild(makeStripBtn(keyUpper, v.key, blind ? ('Candidate ' + keyUpper) : (v.label || keyUpper)));
      }
      if (m.variants.length >= 2) {
        const cmpBtn = document.createElement('button');
        cmpBtn.type = 'button';
        cmpBtn.className = 'remix-strip__btn';
        cmpBtn.textContent = m.variants.length >= 3 ? '3-up' : 'Compare';
        cmpBtn.title = 'Compare all candidates side by side';
        cmpBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          activeRemixId = m.id;
          setRemixCompareMode(true);
        });
        strip.appendChild(cmpBtn);
      }
      const sep = document.createElement('span'); sep.className = 'remix-strip__sep';
      strip.appendChild(sep);
      const keepBtn = document.createElement('button');
      keepBtn.type = 'button';
      keepBtn.className = 'remix-strip__btn remix-strip__btn--keep';
      keepBtn.textContent = 'Keep';
      keepBtn.disabled = !activeKey;
      keepBtn.title = activeKey ? 'Keep variant ' + activeKey.toUpperCase() + ' and notify agent' : 'Select a variant first';
      keepBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        activeRemixId = m.id;
        activeVariantKey = activeKey;
        sendDecision('keep');
      });
      strip.appendChild(keepBtn);

      remixStripLayer.appendChild(strip);
      const stripW = Math.min(availStripW, Math.max(120, Math.ceil(strip.offsetWidth || 200)));
      const stripH = Math.max(30, Math.ceil(strip.offsetHeight || 33));
      const maxTop = Math.max(minStripTop, ifrBottom - stripH - 54);
      const clampTop = (t) => Math.max(minStripTop, Math.min(maxTop, Math.round(t)));
      // Align right inside section bounds to stay clear of left-aligned section headings.
      const stripLeft = Math.max(ifrLeft + 4, Math.min(ifrRight - stripW - 4, visRight - stripW - 6));
      const ownHeading = headingByRemix.get(m.id) || null;
      const step = stripH + 8;
      const rawCandidates = [];
      let preferredTop;
      if (isInsertHidden) {
        const edgeY = m.insertPosition === 'before' ? visTop : visBottom;
        preferredTop = clampTop(m.insertPosition === 'before' ? edgeY - stripH - 4 : edgeY - Math.round(stripH / 2));
        rawCandidates.push(preferredTop, preferredTop + step, preferredTop - step, preferredTop + step * 2, preferredTop - step * 2);
      } else {
        const aboveRaw = visTop - stripH - 4;
        if (aboveRaw >= minStripTop) rawCandidates.push(aboveRaw);
        const topInside = visTop + 6;
        const bottomInside = visBottom - stripH - 6;
        preferredTop = aboveRaw >= minStripTop ? clampTop(aboveRaw) : clampTop(topInside);
        rawCandidates.push(topInside);
        if (bottomInside >= minStripTop) rawCandidates.push(bottomInside);
        if (ownHeading && ownHeading.bottom + 4 <= visBottom - stripH) rawCandidates.push(ownHeading.bottom + 4);
        rawCandidates.push(topInside + step, bottomInside - step, topInside + step * 2, bottomInside + step, topInside - step);
      }
      const maxDrift = Math.max(100, (visBottom - visTop) + stripH + 20);
      const seenTops = new Set();
      const candRects = [];
      for (const rawT of rawCandidates) {
        const t = clampTop(rawT);
        if (seenTops.has(t)) continue;
        seenTops.add(t);
        if (Math.abs(t - preferredTop) > maxDrift) continue;
        candRects.push({ left: stripLeft, top: t, right: stripLeft + stripW, bottom: t + stripH });
      }
      let placed = candRects.find((c) => !overlapsAny(c) && !overlapsHeadings(c))
        || candRects.find((c) => !overlapsAny(c))
        || null;
      if (!placed) {
        if (rendered > 0) {
          strip.remove();
          continue;
        }
        placed = { left: stripLeft, top: preferredTop, right: stripLeft + stripW, bottom: preferredTop + stripH };
      }
      strip.style.top = placed.top + 'px';
      strip.style.left = placed.left + 'px';
      placedStrips.push(placed);
      rendered += 1;
    }
    remixStripLayer.hidden = rendered === 0;
  };
  const readyRemixesForRoute = () => {
    const cur = lastPath || '/';
    return allVariants.filter((m) => m.status === 'ready' && (!m.route || m.route === cur) && Array.isArray(m.variants) && m.variants.length);
  };
  const activeManifest = () => {
    const matches = readyRemixesForRoute();
    if (!matches.length) return null;
    return matches.find((m) => m.id === activeRemixId) || matches[0];
  };
  const remixCompareSigFor = (m) => {
    if (!m || !Array.isArray(m.variants)) return '';
    return [
      m.id,
      m.mode || 'replace',
      m.route || '/',
      m.sectionSelector || '',
      remixCompareIncludeCurrent ? 'cur1' : 'cur0',
      m.variants.map((v) => v.key + ':' + (v.updatedAt || '')).join(','),
    ].join('|');
  };
  variantSelect.addEventListener('change', () => {
    activeRemixId = variantSelect.value || null;
    activeVariantKey = activeRemixId ? (selectedByRemix.get(activeRemixId) ?? null) : null;
    renderVariantBar();
  });
  const renderVariantBar = () => {
    const routeMatches = readyRemixesForRoute();
    const m = activeManifest();
    remixTabDot.hidden = routeMatches.length === 0;
    if (!m || !Array.isArray(m.variants) || !m.variants.length) {
      variantBar.hidden = true;
      variantSelect.hidden = true;
      activeRemixId = null;
      activeVariantKey = null;
      if (remixCompareMode) setRemixCompareMode(false);
      syncRemixEmpty();
      return;
    }
    activeRemixId = m.id;
    activeVariantKey = selectedByRemix.get(m.id) ?? null;
    variantBar.hidden = false;
    variantWarn.hidden = true;
    if (routeMatches.length > 1) {
      variantTitle.textContent = 'Active preview';
      variantSelect.hidden = false;
      variantSelect.innerHTML = '';
      for (const rm of routeMatches) {
        const opt = document.createElement('option');
        opt.value = rm.id;
        opt.textContent = formatVariantDisplayLabel(rm) + ' (' + rm.variants.length + ')';
        opt.selected = rm.id === m.id;
        variantSelect.appendChild(opt);
      }
    } else {
      variantSelect.hidden = true;
      variantTitle.textContent = m.mode === 'insert' ? formatVariantDisplayLabel(m) : ('Remix · ' + (m.sectionLabel || m.id));
    }
    const blind = isBlindForRemix(m);
    const multi = m.variants.length >= 2;
    if (variantTools) variantTools.hidden = !multi;
    if (variantBlindToggle) {
      variantBlindToggle.setAttribute('aria-pressed', String(blind));
      variantBlindToggle.textContent = blind ? 'Blind: ON · Reveal' : 'Blind';
      variantBlindToggle.title = blind ? 'Click to reveal variant labels, notes, and layout grammars' : 'Hide labels and notes to pick purely by eye';
    }
    if (variantCompareBtn) {
      variantCompareBtn.textContent = m.variants.length >= 3 ? 'Compare 3-up' : 'Compare A/B';
      variantCompareBtn.setAttribute('aria-pressed', String(remixCompareMode));
    }
    variantPills.innerHTML = '';
    const makePill = (txt, keyVal, titleTxt = '') => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'vbtn'; b.textContent = txt;
      if (keyVal) b.dataset.variantKey = keyVal;
      if (titleTxt) b.title = titleTxt;
      b.setAttribute('aria-pressed', String(activeVariantKey === keyVal));
      b.addEventListener('click', () => {
        activeVariantKey = keyVal;
        selectedByRemix.set(m.id, keyVal);
        broadcastVariant(m.id, keyVal);
        renderVariantBar();
        if (remixCompareMode) syncRemixCompareSelection();
      });
      variantPills.appendChild(b);
      return b;
    };
    makePill(m.mode === 'insert' ? 'None' : 'Current', null);
    for (const v of m.variants) {
      const keyUpper = v.key.toUpperCase();
      const baseLbl = blind ? keyUpper : (v.label || keyUpper);
      const pillBtn = makePill(baseLbl, v.key, blind ? ('Candidate ' + keyUpper) : (v.label || keyUpper));
      if (!blind && pillBtn && Array.isArray(v.warnings) && v.warnings.length > 0) {
        const wBadge = document.createElement('span');
        wBadge.className = 'badge badge--warn';
        wBadge.textContent = String(v.warnings.length) + ' warn';
        wBadge.title = blind ? (String(v.warnings.length) + ' warning(s)') : v.warnings.join(' · ');
        pillBtn.appendChild(document.createTextNode(' '));
        pillBtn.appendChild(wBadge);
      }
    }
    const sel = m.variants.find((v) => v.key === activeVariantKey);
    if (blind) {
      variantSummary.textContent = sel
        ? ('Candidate ' + sel.key.toUpperCase() + ' · Blind mode — pick by eye before revealing labels')
        : (m.mode === 'insert' ? 'Blind mode — click A/B/C or Compare 3-up' : 'Blind mode — comparing original; click A/B/C or Compare 3-up');
    } else {
      const gInfo = grammarForVariant(m, sel);
      const gPrefix = gInfo ? ('[' + (gInfo.part ? gInfo.part + ': ' : '') + gInfo.id + '] ') : '';
      variantSummary.textContent = sel
        ? (gPrefix + (sel.summary || sel.label || ('Variant ' + sel.key.toUpperCase())))
        : (m.mode === 'insert' ? 'Hidden (comparing without new section)' : 'Comparing original section');
    }
    variantKeep.disabled = !activeVariantKey;
    if (variantPromoteBlock) variantPromoteBlock.checked = Boolean(promoteByRemix.get(m.id));
    syncRemixEmpty();
    renderStagingStrips();
    if (remixCompareMode) {
      if (m.variants.length < 2) {
        setRemixCompareMode(false);
      } else {
        const nextSig = remixCompareSigFor(m);
        if (nextSig !== remixCompareSignature) renderRemixCompareGrid();
        else syncRemixCompareLabels();
      }
    }
  };

  const scaleRemixComparePreview = (wrapEl) => {
    const ifr = wrapEl?.querySelector('iframe');
    if (!ifr) return;
    const targetW = remixCompareWidth === 390 ? 390 : 1440;
    const availW = wrapEl.clientWidth;
    const availH = wrapEl.clientHeight;
    if (availW < 20 || availH < 20) return;
    const scale = Math.min(1, availW / targetW);
    ifr.style.width = targetW + 'px';
    ifr.style.height = Math.max(320, Math.round(availH / Math.max(0.12, scale))) + 'px';
    ifr.style.transform = scale < 0.999 ? ('scale(' + scale.toFixed(4) + ')') : 'none';
  };

  const syncRemixCompareSelection = () => {
    if (!remixCompareGrid) return;
    for (const col of remixCompareGrid.querySelectorAll('.remix-compare-col')) {
      const k = col.dataset.variantKey || '';
      col.dataset.active = String(Boolean(activeVariantKey && k === activeVariantKey));
    }
  };

  const syncRemixCompareLabels = () => {
    const m = activeManifest();
    if (!m || !remixCompareGrid) return;
    const blind = isBlindForRemix(m);
    if (remixCompareBlindBtn) {
      remixCompareBlindBtn.setAttribute('aria-pressed', String(blind));
      remixCompareBlindBtn.textContent = blind ? 'Blind: ON · Reveal' : 'Labels visible · Hide';
    }
    if (remixCompareCurrentBtn) {
      remixCompareCurrentBtn.setAttribute('aria-pressed', String(remixCompareIncludeCurrent));
      remixCompareCurrentBtn.hidden = m.mode === 'insert';
    }
    for (const b of remixCompareWidthBtns) {
      b.setAttribute('aria-pressed', String(Number(b.dataset.compareW) === remixCompareWidth));
    }
    for (const col of remixCompareGrid.querySelectorAll('.remix-compare-col')) {
      const k = col.dataset.variantKey || '';
      if (k === 'current') continue;
      const v = m.variants.find((item) => item.key === k);
      if (!v) continue;
      const keyUpper = v.key.toUpperCase();
      const lblEl = col.querySelector('.remix-compare-label');
      const gramEl = col.querySelector('.remix-compare-grammar');
      const warnEl = col.querySelector('.remix-compare-warn');
      const footEl = col.querySelector('.remix-compare-col__foot');
      const keepBtn = col.querySelector('[data-compare-keep]');
      const prevBtn = col.querySelector('[data-compare-preview]');
      const gInfo = grammarForVariant(m, v);
      if (warnEl) {
        const warnings = Array.isArray(v?.warnings) ? v.warnings : [];
        if (warnings.length > 0) {
          warnEl.textContent = String(warnings.length) + ' warn';
          warnEl.title = blind ? (String(warnings.length) + ' warning(s)') : warnings.join(' · ');
          warnEl.hidden = false;
        } else {
          warnEl.hidden = true;
        }
      }
      if (lblEl) {
        lblEl.textContent = blind ? '' : (v.label || ('Variant ' + keyUpper));
        lblEl.hidden = blind;
      }
      if (gramEl) {
        if (!blind && gInfo?.id) {
          gramEl.textContent = (gInfo.part ? gInfo.part + ' · ' : '') + gInfo.id;
          gramEl.hidden = false;
        } else {
          gramEl.textContent = '';
          gramEl.hidden = true;
        }
      }
      if (footEl) {
        const footBits = [];
        if (v.summary) footBits.push(v.summary);
        else if (gInfo?.note) footBits.push(gInfo.note);
        footEl.textContent = footBits.join(' · ');
        footEl.hidden = blind || !footBits.length;
      }
      if (keepBtn) keepBtn.title = blind ? ('Keep candidate ' + keyUpper) : ('Keep ' + (v.label || keyUpper));
      if (prevBtn) prevBtn.title = blind ? ('Preview candidate ' + keyUpper + ' on full page') : ('Preview ' + (v.label || keyUpper) + ' on full page');
    }
  };

  const renderRemixCompareGrid = () => {
    const m = activeManifest();
    if (!m || !remixCompareGrid) return;
    if (remixCompareResizeObserver) { remixCompareResizeObserver.disconnect(); remixCompareResizeObserver = null; }
    remixCompareFrames.clear();
    neutralizeAndClearIframes(remixCompareGrid);
    remixCompareSignature = remixCompareSigFor(m);

    const keysUpper = m.variants.map((v) => v.key.toUpperCase()).join('/');
    if (remixComparePill) remixComparePill.textContent = 'Compare ' + keysUpper;
    if (remixCompareTitle) remixCompareTitle.textContent = formatVariantDisplayLabel(m);

    const cols = [];
    if (remixCompareIncludeCurrent && m.mode !== 'insert') {
      cols.push({ key: 'current', variant: null });
    }
    for (const v of m.variants) cols.push({ key: v.key, variant: v });

    remixCompareResizeObserver = createRafResizeObserver((target) => scaleRemixComparePreview(target));

    const baseRoute = m.route || lastPath || '/';
    const frameSrc = baseRoute;

    const initCompareFrame = (ifr, meta) => {
      if (!ifr || !meta || meta.initialized) return;
      meta.initialized = true;
      postToFrame(ifr, { type: 'baseline-review:shell-ready', pane: remixCompareWidth === 390 ? 'phone' : 'desktop', hidePins: true });
      if (stressPreset !== 'real') postToFrame(ifr, { type: 'baseline-review:cmd', action: 'set-stress', preset: stressPreset });
      if (hasAnyLiveMood()) postToFrame(ifr, { type: 'baseline-review:cmd', action: 'apply-mood', mood: effectiveMoodPayload() });
      replayRootTunerEditsToFrame(ifr);
      if (meta.key) {
        postToFrame(ifr, { type: 'baseline-review:cmd', action: 'set-variant', remixId: meta.remixId, key: meta.key, focusSection: true });
      } else if (meta.sectionSelector) {
        postToFrame(ifr, { type: 'baseline-review:cmd', action: 'focus-section', selector: meta.sectionSelector });
      }
    };

    for (const item of cols) {
      const isCur = item.key === 'current';
      const keyUpper = isCur ? 'Current' : item.key.toUpperCase();
      const col = document.createElement('article');
      col.className = 'remix-compare-col';
      col.dataset.variantKey = item.key;
      col.dataset.active = String(!isCur && activeVariantKey === item.key);

      const head = document.createElement('div');
      head.className = 'remix-compare-col__head';
      const idWrap = document.createElement('div');
      idWrap.className = 'remix-compare-col__id';
      const badge = document.createElement('span');
      badge.className = 'remix-compare-key';
      badge.textContent = keyUpper;
      idWrap.appendChild(badge);
      if (!isCur) {
        const lblEl = document.createElement('span');
        lblEl.className = 'remix-compare-label';
        lblEl.hidden = true;
        const gramEl = document.createElement('span');
        gramEl.className = 'remix-compare-grammar';
        gramEl.hidden = true;
        const warnEl = document.createElement('span');
        warnEl.className = 'badge badge--warn remix-compare-warn';
        warnEl.hidden = true;
        idWrap.append(lblEl, gramEl, warnEl);
      }

      const wrap = document.createElement('div');
      wrap.className = 'remix-compare-frame-wrap';
      const ifr = document.createElement('iframe');
      ifr.title = isCur ? 'Current original section' : ('Candidate ' + keyUpper + ' preview');
      ifr.src = frameSrc;
      const frameMeta = { remixId: m.id, key: isCur ? null : item.key, sectionSelector: m.sectionSelector || '', initialized: false, init: null };
      frameMeta.init = () => initCompareFrame(ifr, frameMeta);
      remixCompareFrames.set(ifr, frameMeta);
      ifr.addEventListener('load', () => {
        frameMeta.init();
        scaleRemixComparePreview(wrap);
      });
      wrap.appendChild(ifr);
      if (remixCompareResizeObserver) remixCompareResizeObserver.observe(wrap);

      const acts = document.createElement('div');
      acts.className = 'remix-compare-col__acts';
      if (!isCur) {
        const prevBtn = document.createElement('button');
        prevBtn.type = 'button';
        prevBtn.className = 'btn btn--sm btn--ghost';
        prevBtn.dataset.comparePreview = item.key;
        prevBtn.textContent = 'On page';
        prevBtn.addEventListener('click', () => {
          activeRemixId = m.id;
          activeVariantKey = item.key;
          selectedByRemix.set(m.id, item.key);
          broadcastVariant(m.id, item.key);
          setRemixCompareMode(false);
          renderVariantBar();
        });
        const keepBtn = document.createElement('button');
        keepBtn.type = 'button';
        keepBtn.className = 'btn btn--sm btn--keep';
        keepBtn.dataset.compareKeep = item.key;
        keepBtn.textContent = 'Keep ' + keyUpper;
        keepBtn.addEventListener('click', () => {
          sendDecision('keep', { remixIdOverride: m.id, keyOverride: item.key, targetFrame: ifr });
        });
        acts.append(prevBtn, keepBtn);
      }
      head.append(idWrap, acts);

      col.append(head, wrap);
      if (!isCur) {
        const foot = document.createElement('div');
        foot.className = 'remix-compare-col__foot';
        foot.hidden = true;
        col.appendChild(foot);
      }
      remixCompareGrid.appendChild(col);
      window.requestAnimationFrame(() => scaleRemixComparePreview(wrap));
    }

    syncRemixCompareLabels();
  };

  const setRemixCompareMode = (on) => {
    const m = activeManifest();
    const enable = Boolean(on) && Boolean(m && Array.isArray(m.variants) && m.variants.length >= 2);
    if (!enable) {
      if (!remixCompareMode) return;
      teardownRemixCompareGrid();
      setMode({ dual: dualMode, compare: compareMode, full: fullMode });
      renderVariantBar();
      return;
    }
    if (!remixCompareMode) remixComparePrevFocus = document.activeElement;
    disarmTunePick();
    disarmFocalPick();
    closePops();
    viewMode = 'page';
    if (typeof teardownRoundCurtain === 'function') teardownRoundCurtain();
    else roundCompareMode = false;
    teardownSiteGrid();
    if (compassMode) teardownCompassGrid();
    if (typeof stopScrubberPlay === 'function') stopScrubberPlay();
    remixCompareMode = true;
    stageFit.hidden = true;
    dualStage.hidden = true;
    if (compareStage) compareStage.hidden = true;
    if (siteStage) siteStage.hidden = true;
    if (roundStage) roundStage.hidden = true;
    if (remixCompareStage) remixCompareStage.hidden = false;
    syncSize();
    renderRemixCompareGrid();
    renderVariantBar();
    renderStagingStrips();
  };

  const toggleBlindMode = () => {
    const m = activeManifest();
    if (!m) return;
    blindByRemix.set(m.id, !isBlindForRemix(m));
    renderVariantBar();
    if (remixCompareMode) syncRemixCompareLabels();
  };
  if (variantBlindToggle) variantBlindToggle.addEventListener('click', toggleBlindMode);
  if (remixCompareBlindBtn) remixCompareBlindBtn.addEventListener('click', toggleBlindMode);
  if (variantCompareBtn) variantCompareBtn.addEventListener('click', () => setRemixCompareMode(!remixCompareMode));
  if (remixCompareExitBtn) remixCompareExitBtn.addEventListener('click', () => setRemixCompareMode(false));
  if (remixCompareCurrentBtn) {
    remixCompareCurrentBtn.addEventListener('click', () => {
      remixCompareIncludeCurrent = !remixCompareIncludeCurrent;
      if (remixCompareMode) renderRemixCompareGrid();
    });
  }
  for (const wb of remixCompareWidthBtns) {
    wb.addEventListener('click', () => {
      const nextW = Number(wb.dataset.compareW) === 390 ? 390 : 1440;
      if (nextW === remixCompareWidth) return;
      remixCompareWidth = nextW;
      for (const b of remixCompareWidthBtns) b.setAttribute('aria-pressed', String(Number(b.dataset.compareW) === remixCompareWidth));
      if (remixCompareMode && remixCompareGrid) {
        for (const wrap of remixCompareGrid.querySelectorAll('.remix-compare-frame-wrap')) {
          scaleRemixComparePreview(wrap);
        }
        window.requestAnimationFrame(() => {
          const paneName = remixCompareWidth === 390 ? 'phone' : 'desktop';
          for (const [cmpFrame, meta] of remixCompareFrames.entries()) {
            postToFrame(cmpFrame, { type: 'baseline-review:shell-ready', pane: paneName, hidePins: true });
            postToFrame(cmpFrame, { type: 'baseline-review:cmd', action: 'focus-section', remixId: meta.key ? meta.remixId : '', selector: meta.sectionSelector || '' });
          }
        });
      }
    });
  }

  const sendDecision = async (action, { remixIdOverride = null, keyOverride = null, targetFrame = null } = {}) => {
    const targetRemixId = remixIdOverride || activeRemixId;
    const targetKey = keyOverride !== null ? keyOverride : activeVariantKey;
    if (!targetRemixId) return;
    const body = { action, key: targetKey || undefined };
    const shouldPromote = Boolean(promoteByRemix.get(targetRemixId));
    if (action === 'keep') {
      const snap = captureFrameSnapshot(targetFrame || undefined);
      Object.assign(body, snap);
    }
    if (action === 'keep' && isEmdashProfile() && shouldPromote) {
      body.promoteToBlock = true;
    }
    if (action === 'iterate') {
      const note = window.prompt('What should change in the next round?', '') ?? '';
      if (!note.trim()) return;
      body.note = note.trim();
    }
    try {
      const res = await fetch('/__review/variants/' + encodeURIComponent(targetRemixId) + '/decision', {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
      });
      if (res.ok) {
        promoteByRemix.delete(targetRemixId);
        blindByRemix.delete(targetRemixId);
        if (variantPromoteBlock) variantPromoteBlock.checked = false;
        if (action === 'keep' && targetKey) {
          activeRemixId = targetRemixId;
          activeVariantKey = targetKey;
          selectedByRemix.set(targetRemixId, targetKey);
          broadcastVariant(targetRemixId, targetKey);
        } else if (action === 'discard') {
          selectedByRemix.delete(targetRemixId);
          broadcastVariant(targetRemixId, null, { evictCache: true });
        }
        if (remixCompareMode) setRemixCompareMode(false);
        await loadVariants();
        await loadNotes();
      }
    } catch {}
  };
  variantKeep.addEventListener('click', () => sendDecision('keep'));
  variantIterate.addEventListener('click', () => sendDecision('iterate'));
  variantDiscard.addEventListener('click', () => sendDecision('discard'));

  const syncVariantSelectionToFrames = (f) => {
    for (const [rid, vkey] of selectedByRemix.entries()) {
      if (vkey && isMountableVariant(rid, vkey)) {
        postToFrame(f, { type: 'baseline-review:cmd', action: 'set-variant', remixId: rid, key: vkey });
      }
    }
  };
  const loadVariants = async () => {
    try {
      const res = await fetch('/__review/variants', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      const incoming = Array.isArray(data.variants) ? data.variants : [];
      const mountableById = new Map(
        incoming
          .filter((v) => v && (v.status === 'ready' || v.status === 'accepted') && Array.isArray(v.variants) && v.variants.length)
          .map((v) => [v.id, new Set(v.variants.map((item) => item.key))]),
      );
      for (const [rid, selKey] of Array.from(selectedByRemix.entries())) {
        const validKeys = mountableById.get(rid);
        if (!validKeys || (selKey && !validKeys.has(selKey))) {
          selectedByRemix.delete(rid);
          knownRemixIds.delete(rid);
          lastVariantRects.delete(rid);
          broadcastVariant(rid, null, { evictCache: true });
          if (activeRemixId === rid) {
            activeRemixId = null;
            activeVariantKey = null;
          }
        }
      }
      let newlyAdded = null;
      for (const v of incoming) {
        if (v.status === 'ready' && Array.isArray(v.variants) && v.variants.length && !knownRemixIds.has(v.id)) {
          if (variantsInitialized) newlyAdded = v;
          knownRemixIds.add(v.id);
        }
      }
      variantsInitialized = true;
      allVariants = incoming;
      if (newlyAdded) {
        activeRemixId = newlyAdded.id;
        activeVariantKey = null;
        selectedByRemix.set(newlyAdded.id, null);
      }
      renderVariantBar();
      pushVariantTargets();
      renderStagingStrips();
    } catch {}
  };
