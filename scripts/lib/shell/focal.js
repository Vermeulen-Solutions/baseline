  // Feature #7: Live Photography Focal-Point & Real-Pixel Contrast Inspector (contextual)
  const focalCard = document.getElementById('focal-card');
  const focalCardTitle = document.getElementById('focal-card-title');
  const focalCompBadge = document.getElementById('focal-comp-badge');
  const focalCloseBtn = document.getElementById('focal-close');
  const focalPad = document.getElementById('focal-pad');
  const focalPadImg = document.getElementById('focal-pad-img');
  const focalPadDot = document.getElementById('focal-pad-dot');
  const focalCoord = document.getElementById('focal-coord');
  const focalFitNote = document.getElementById('focal-fit-note');
  const focalX = document.getElementById('focal-x');
  const focalXVal = document.getElementById('focal-x-val');
  const focalY = document.getElementById('focal-y');
  const focalYVal = document.getElementById('focal-y-val');
  const focalPresetBtns = Array.from(document.querySelectorAll('[data-focal-preset]'));
  const focalContrastStatus = document.getElementById('focal-contrast-status');
  const focalScrimWarn = document.getElementById('focal-scrim-warn');
  const focalContrastList = document.getElementById('focal-contrast-list');
  const focalResetBtn = document.getElementById('focal-reset');
  const focalSaveBtn = document.getElementById('focal-save');

  let focalState = null;
  const focalContrastByPane = new Map();

  const disarmFocalPick = ({ clearHint = true } = {}) => {
    if (inspectFocalBtn) inspectFocalBtn.setAttribute('aria-pressed', 'false');
    for (const f of allPreviewFrames()) {
      postToFrame(f, { type: 'baseline-review:cmd', action: 'focal-pick', enabled: false });
    }
    if (clearHint && modeHint && /photo|focal/i.test(modeHint.textContent || '')) {
      setModeHint('');
    }
  };

  const clearAllSelections = () => {
    clearWindowSelection(window);
    for (const f of allPreviewFrames()) clearWindowSelection(f.contentWindow);
  };

  const closeFocalInspector = ({ resetStyles = false } = {}) => {
    disarmFocalPick();
    clearAllSelections();
    focalState = null;
    focalContrastByPane.clear();
    if (focalCard) focalCard.hidden = true;
    for (const f of allPreviewFrames()) {
      postToFrame(f, { type: 'baseline-review:cmd', action: 'clear-focal', reset: Boolean(resetStyles) });
    }
  };

  const renderFocalContrast = () => {
    if (!focalContrastStatus || !focalScrimWarn || !focalContrastList) return;
    const entries = Array.from(focalContrastByPane.entries());
    focalContrastList.innerHTML = '';
    if (!entries.length) {
      focalContrastStatus.textContent = 'Checking…';
      delete focalContrastStatus.dataset.level;
      focalScrimWarn.hidden = true;
      return;
    }
    const allItems = [];
    let anyTainted = false;
    let anyLoading = false;
    let taintedReason = '';
    for (const [paneName, info] of entries) {
      const c = info?.contrast;
      if (!c) continue;
      if (c.loading) {
        anyLoading = true;
        continue;
      }
      if (c.tainted || c.status === 'tainted') {
        anyTainted = true;
        if (!taintedReason && c.reason) taintedReason = c.reason;
        continue;
      }
      if (Array.isArray(c.items)) {
        for (const it of c.items) {
          allItems.push({ ...it, pane: it.pane || paneName, vpWidth: info?.viewport?.width || null });
        }
      }
    }
    if (anyLoading && !allItems.length && !anyTainted) {
      focalContrastStatus.textContent = 'Loading…';
      delete focalContrastStatus.dataset.level;
      focalScrimWarn.hidden = true;
      const msg = document.createElement('div');
      msg.className = 'size';
      msg.textContent = 'Waiting for image to finish loading…';
      focalContrastList.appendChild(msg);
      return;
    }
    if (anyTainted && !allItems.length) {
      focalContrastStatus.textContent = 'CORS blocked';
      focalContrastStatus.dataset.level = 'tainted';
      focalScrimWarn.hidden = true;
      const msg = document.createElement('div');
      msg.className = 'size';
      msg.style.color = '#fcd34d';
      msg.textContent = taintedReason || 'Cross-origin image blocked pixel sampling (CORS). Focal-point positioning still updates live.';
      focalContrastList.appendChild(msg);
      return;
    }
    if (!allItems.length) {
      focalContrastStatus.textContent = 'No overlay text';
      focalContrastStatus.dataset.level = 'ok';
      focalScrimWarn.hidden = true;
      const msg = document.createElement('div');
      msg.className = 'size';
      msg.textContent = 'No text overlaps this photograph at the current viewport(s).';
      focalContrastList.appendChild(msg);
      return;
    }
    const failing = allItems.filter((it) => it.needsScrim || it.level === 'FAIL');
    const worst = Math.min(...allItems.map((it) => Number(it.minRatio) || 0));
    if (failing.length) {
      focalContrastStatus.textContent = 'Scrim needed · ' + worst.toFixed(2) + ':1';
      focalContrastStatus.dataset.level = 'warn';
      const first = failing[0];
      const paneTag = first.pane === 'desktop' ? '1440px' : (first.pane === 'phone' ? '390px' : '');
      focalScrimWarn.textContent = 'Scrim needed: <' + first.label + '>' + (paneTag ? ' @ ' + paneTag : '') + ' hits ' + first.minRatio.toFixed(2) + ':1 (< ' + first.threshold.toFixed(1) + ':1 WCAG AA). Add or darken scrim behind overlay text.';
      focalScrimWarn.hidden = false;
    } else {
      focalContrastStatus.textContent = 'Pass · ' + worst.toFixed(2) + ':1';
      focalContrastStatus.dataset.level = 'ok';
      focalScrimWarn.hidden = true;
    }
    for (const it of allItems.slice(0, 6)) {
      const row = document.createElement('div');
      row.className = 'focal-contrast-row';
      row.dataset.level = it.level;
      const left = document.createElement('div');
      left.className = 'focal-contrast-row__left';
      const sw = document.createElement('span');
      sw.className = 'focal-swatch-pair';
      sw.style.background = it.sampleHex || '#18181b';
      sw.style.color = it.textHex || '#ffffff';
      sw.textContent = 'Aa';
      sw.title = (it.textHex || '') + ' on ' + (it.sampleHex || '');
      const txt = document.createElement('span');
      txt.className = 'focal-contrast-row__txt';
      const paneSuffix = dualMode ? (' [' + (it.pane === 'phone' ? '390' : '1440') + ']') : '';
      txt.textContent = it.label + paneSuffix + (it.text ? ' · ' + it.text : '');
      txt.title = txt.textContent;
      left.append(sw, txt);
      const right = document.createElement('div');
      right.className = 'focal-contrast-row__right';
      const ratioEl = document.createElement('span');
      ratioEl.className = 'size';
      ratioEl.textContent = Number(it.minRatio).toFixed(2) + ':1';
      const badge = document.createElement('span');
      const bCls = it.level === 'AAA' ? 'wcag-aaa' : (it.level === 'AA' ? 'wcag-aa' : (it.level === 'AA Lg' ? 'wcag-large' : 'wcag-fail'));
      badge.className = 'wcag-badge ' + bCls;
      badge.textContent = it.level;
      right.append(ratioEl, badge);
      row.append(left, right);
      focalContrastList.appendChild(row);
    }
  };

  const renderFocalInspector = () => {
    if (!focalCard || !focalState) return;
    focalCard.hidden = false;
    if (focalCardTitle) {
      focalCardTitle.textContent = focalState.label || focalState.selector || 'Photo';
      focalCardTitle.title = focalState.selector || '';
    }
    if (focalCompBadge) focalCompBadge.textContent = focalState.component || 'img';
    if (focalPad) {
      if (focalState.naturalWidth > 0 && focalState.naturalHeight > 0) {
        const natRatio = Math.max(0.75, Math.min(2.2, focalState.naturalWidth / focalState.naturalHeight));
        focalPad.style.aspectRatio = natRatio.toFixed(3);
      } else {
        focalPad.style.aspectRatio = '';
      }
    }
    if (focalPadImg) {
      const padSrc = focalState.resolvedSrc || focalState.src || '';
      if (padSrc && focalPadImg.getAttribute('src') !== padSrc) {
        focalPadImg.src = padSrc;
      }
    }
    if (focalPadDot) {
      focalPadDot.style.left = focalState.x + '%';
      focalPadDot.style.top = focalState.y + '%';
    }
    if (focalCoord) focalCoord.textContent = 'focus="' + focalState.x + '% ' + focalState.y + '%"';
    if (focalFitNote) {
      focalFitNote.textContent = focalState.objectFit && focalState.objectFit !== 'cover'
        ? ('fit: ' + focalState.objectFit)
        : (dualMode ? 'Synced 1440 + 390' : 'Live');
    }
    if (focalX) focalX.value = String(focalState.x);
    if (focalXVal) focalXVal.textContent = focalState.x + '%';
    if (focalY) focalY.value = String(focalState.y);
    if (focalYVal) focalYVal.textContent = focalState.y + '%';
    for (const pb of focalPresetBtns) {
      const parts = String(pb.dataset.focalPreset || '').split(',').map(Number);
      const isMatch = parts.length === 2 && parts[0] === focalState.x && parts[1] === focalState.y;
      pb.setAttribute('aria-pressed', String(isMatch));
    }
    renderFocalContrast();
  };

  const broadcastFocalUpdate = (x, y, { excludeFrame = null } = {}) => {
    if (!focalState) return;
    const cx = Math.max(0, Math.min(100, Math.round(Number(x))));
    const cy = Math.max(0, Math.min(100, Math.round(Number(y))));
    focalState.x = cx;
    focalState.y = cy;
    renderFocalInspector();
    const targets = dualMode ? [dualDeskFrame, dualPhoneFrame] : [activeFrame()];
    for (const f of targets) {
      if (!f || f === excludeFrame) continue;
      postToFrame(f, {
        type: 'baseline-review:cmd',
        action: 'apply-focal',
        selector: focalState.selector,
        hostSelector: focalState.hostSelector || '',
        src: focalState.src || '',
        resolvedSrc: focalState.resolvedSrc || '',
        imgIndex: focalState.imgIndex,
        x: cx,
        y: cy,
        focus: cx + '% ' + cy + '%',
      });
    }
  };

  const armFocalPick = () => {
    closePops();
    const next = inspectFocalBtn?.getAttribute('aria-pressed') !== 'true';
    if (!next) {
      disarmFocalPick();
      return;
    }
    if (viewMode === 'site' || roundCompareMode || remixCompareMode) {
      setMode({ dual: dualMode, compare: compareMode, full: fullMode });
    }
    for (const other of ['pick', 'remix', 'copy-edit']) {
      const ob = document.querySelector('[data-cmd="' + other + '"]');
      if (ob) ob.setAttribute('aria-pressed', 'false');
    }
    if (tunePickBtn) tunePickBtn.setAttribute('aria-pressed', 'false');
    if (inspectFocalBtn) inspectFocalBtn.setAttribute('aria-pressed', 'true');
    setModeHint('Click any photo for focal point & contrast · Esc exits');
    const targets = dualMode ? [dualDeskFrame, dualPhoneFrame] : [activeFrame()];
    for (const f of targets) postToFrame(f, { type: 'baseline-review:cmd', action: 'focal-pick', enabled: true });
  };

  if (inspectFocalBtn) inspectFocalBtn.addEventListener('click', armFocalPick);
  if (focalCloseBtn) focalCloseBtn.addEventListener('click', () => closeFocalInspector({ resetStyles: false }));
  if (focalX) focalX.addEventListener('input', () => broadcastFocalUpdate(Number(focalX.value), focalState ? focalState.y : 50));
  if (focalY) focalY.addEventListener('input', () => broadcastFocalUpdate(focalState ? focalState.x : 50, Number(focalY.value)));
  for (const pb of focalPresetBtns) {
    pb.addEventListener('click', () => {
      clearAllSelections();
      const parts = String(pb.dataset.focalPreset || '50,50').split(',').map(Number);
      if (parts.length === 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
        broadcastFocalUpdate(parts[0], parts[1]);
      }
    });
  }
  if (focalPad) {
    let padDragging = false;
    const updatePad = (e) => {
      if (!focalState) return;
      const r = focalPad.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return;
      const nx = Math.max(0, Math.min(100, Math.round(((e.clientX - r.left) / r.width) * 100)));
      const ny = Math.max(0, Math.min(100, Math.round(((e.clientY - r.top) / r.height) * 100)));
      broadcastFocalUpdate(nx, ny);
    };
    focalPad.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      clearAllSelections();
      padDragging = true;
      try { focalPad.setPointerCapture(e.pointerId); } catch {}
      updatePad(e);
    });
    focalPad.addEventListener('pointermove', (e) => {
      if (!padDragging) return;
      e.preventDefault();
      updatePad(e);
    });
    const stopPad = (e) => {
      if (!padDragging) return;
      padDragging = false;
      try { focalPad.releasePointerCapture(e.pointerId); } catch {}
    };
    focalPad.addEventListener('pointerup', stopPad);
    focalPad.addEventListener('pointercancel', stopPad);
    focalPad.addEventListener('keydown', (e) => {
      if (!focalState) return;
      const step = e.shiftKey ? 10 : 2;
      if (e.key === 'ArrowLeft') { e.preventDefault(); broadcastFocalUpdate(focalState.x - step, focalState.y); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); broadcastFocalUpdate(focalState.x + step, focalState.y); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); broadcastFocalUpdate(focalState.x, focalState.y - step); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); broadcastFocalUpdate(focalState.x, focalState.y + step); }
    });
  }
  if (focalResetBtn) {
    focalResetBtn.addEventListener('click', () => {
      if (!focalState) return;
      const m = /^(\d+)%\s+(\d+)%$/.exec(String(focalState.beforeFocus || '50% 50%'));
      const bx = m ? Number(m[1]) : 50;
      const by = m ? Number(m[2]) : 50;
      broadcastFocalUpdate(bx, by);
    });
  }
  if (focalSaveBtn) {
    focalSaveBtn.addEventListener('click', async () => {
      if (!focalState) return;
      clearAllSelections();
      focalSaveBtn.disabled = true;
      focalSaveBtn.textContent = 'Saving…';
      try {
        const items = [];
        let anyTainted = false;
        for (const [paneName, info] of focalContrastByPane.entries()) {
          const c = info?.contrast;
          if (!c) continue;
          if (c.tainted || c.status === 'tainted') { anyTainted = true; continue; }
          if (Array.isArray(c.items)) {
            for (const it of c.items) items.push({ ...it, pane: it.pane || paneName });
          }
        }
        const needsScrim = items.some((it) => it.needsScrim || it.level === 'FAIL');
        const worstRatio = items.length ? Math.round(Math.min(...items.map((it) => Number(it.minRatio) || 0)) * 100) / 100 : undefined;
        const contrastPayload = {
          status: anyTainted && !items.length ? 'tainted' : (!items.length ? 'no-overlay' : (needsScrim ? 'warn' : 'ok')),
          tainted: anyTainted && !items.length,
          needsScrim,
          ...(worstRatio !== undefined ? { worstRatio } : {}),
          items: items.slice(0, 8),
        };
        const focusCoordStr = focalState.x + '% ' + focalState.y + '%';
        const res = await fetch('/__review/comments', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            kind: 'focal',
            page: focalState.route || lastPath || '/',
            selector: focalState.selector,
            label: focalState.label || focalState.component || 'Photo',
            ...(focalState.sectionSelector ? { sectionSelector: focalState.sectionSelector } : {}),
            ...(focalState.sectionLabel ? { sectionLabel: focalState.sectionLabel } : {}),
            ...(focalState.source ? { source: focalState.source } : {}),
            ...(focalState.box ? { box: focalState.box } : {}),
            ...(stressPreset !== 'real' ? { stressPreset } : {}),
            focalSpec: {
              focus: focusCoordStr,
              x: focalState.x,
              y: focalState.y,
              beforeFocus: focalState.beforeFocus || '50% 50%',
              component: focalState.component || 'img',
              src: focalState.src || '',
              hostSelector: focalState.hostSelector || '',
              contrast: contrastPayload,
            },
            text: 'Set focus="' + focusCoordStr + '" on ' + (focalState.component || 'img') + (needsScrim ? ' — scrim needed behind overlay text' : ''),
          }),
        });
        if (res.ok) {
          clearAllSelections();
          focalSaveBtn.textContent = 'Saved ✓';
          await loadNotes();
          clearAllSelections();
          setTimeout(() => { focalSaveBtn.textContent = 'Save focal note'; focalSaveBtn.disabled = false; }, 1200);
        } else {
          focalSaveBtn.textContent = 'Failed';
          setTimeout(() => { focalSaveBtn.textContent = 'Save focal note'; focalSaveBtn.disabled = false; }, 1200);
        }
      } catch {
        focalSaveBtn.textContent = 'Failed';
        setTimeout(() => { focalSaveBtn.textContent = 'Save focal note'; focalSaveBtn.disabled = false; }, 1200);
      }
    });
  }
