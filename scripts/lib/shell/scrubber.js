  // Feature #4: Motion & Scroll-Choreography Scrubber (Mini Video Timeline + 0.25x/0.5x slow-mo + 5-frame filmstrip)
  const parseMotionTierKeyword = (raw) => {
    const m = /^\s*[*_`]{0,2}(task|editorial|impression|custom)\b/i.exec(String(raw || ''));
    return m ? m[1].toLowerCase() : '';
  };
  const isMotionTierAutoEligible = () => {
    const tier = parseMotionTierKeyword(reviewContext?.record?.motionTier);
    return tier === 'impression' || tier === 'custom';
  };
  const isMotionAutoEligible = () => isMotionTierAutoEligible() || frameMotionDetected;
  const syncMotionScrubberHeight = () => {
    if (!stageCol) return;
    const visible = Boolean(motionScrubber && !motionScrubber.hidden);
    if (!visible) {
      stageCol.style.setProperty('--br-scrubber-h', '0px');
      return;
    }
    const h = Math.ceil(motionScrubber.getBoundingClientRect().height || motionScrubber.offsetHeight || 0);
    if (h > 0) stageCol.style.setProperty('--br-scrubber-h', h + 'px');
  };
  const motionScrubberResizeObserver = motionScrubber
    ? createRafResizeObserver(() => {
      syncMotionScrubberHeight();
      syncFit();
    })
    : null;
  if (motionScrubberResizeObserver && motionScrubber) {
    motionScrubberResizeObserver.observe(motionScrubber);
  }
  const syncMotionScrubberVisibility = () => {
    const blockedByOverlay = viewMode === 'site' || roundCompareMode || remixCompareMode || compassMode;
    const desired = motionScrubberOverride !== null ? motionScrubberOverride : isMotionAutoEligible();
    const visible = Boolean(desired && !blockedByOverlay);
    if (motionScrubber) motionScrubber.hidden = !visible;
    if (stageCol) stageCol.dataset.scrubber = visible ? 'open' : 'closed';
    syncMotionScrubberHeight();
    if (visible) window.requestAnimationFrame(syncMotionScrubberHeight);
    if (inspectScrubberBtn) {
      inspectScrubberBtn.setAttribute('aria-pressed', String(visible));
      const hint = inspectScrubberBtn.querySelector('.size');
      if (hint) hint.textContent = visible ? 'ON' : (isMotionAutoEligible() ? 'Auto' : 'Timeline');
    }
    if (!visible) stopScrubberPlay();
  };
  const activeSectionForPct = (pct) => {
    if (!scrubberSections.length) return null;
    const ratio = Math.max(0, Math.min(1, pct / 100));
    let current = scrubberSections[0];
    for (const sec of scrubberSections) {
      if ((sec.ratio ?? 0) <= ratio + 0.015) current = sec;
      else break;
    }
    return current;
  };
  const syncScrubberDisplay = () => {
    const rounded = Math.round(scrubberPct * 10) / 10;
    const text = (Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1)) + '%';
    if (scrubberRange && !scrubberDragging) scrubberRange.value = String(rounded);
    if (scrubberRange) scrubberRange.setAttribute('aria-valuetext', text);
    if (scrubberPctEl) scrubberPctEl.textContent = text;
    if (scrubberSecLabel) {
      const sec = activeSectionForPct(rounded);
      if (scrubberMotionInfoLoaded && scrubberMaxScrollY <= 2) {
        scrubberSecLabel.textContent = 'static';
      } else {
        scrubberSecLabel.textContent = rounded <= 1 ? 'load' : (sec?.label || (rounded >= 95 ? 'end' : 'scroll'));
      }
    }
    if (scrubberMarkersEl) {
      for (const btn of scrubberMarkersEl.querySelectorAll('.scrubber-mark')) {
        const mp = Number(btn.dataset.markPct);
        btn.dataset.active = String(Math.abs(mp - rounded) <= 2.5);
      }
    }
  };
  const renderScrubberMarkers = () => {
    if (!scrubberMarkersEl) return;
    scrubberMarkersEl.innerHTML = '';
    const marks = [
      { label: 'load', pct: 0, kind: 'fixed', selector: '' },
      { label: '25%', pct: 25, kind: 'fixed', selector: '' },
      { label: '50%', pct: 50, kind: 'fixed', selector: '' },
      { label: '95%', pct: 95, kind: 'fixed', selector: '' },
    ];
    for (const sec of scrubberSections.slice(0, 8)) {
      const pct = Math.max(0, Math.min(100, Math.round((sec.ratio || 0) * 100)));
      const shortLbl = String(sec.label || sec.selector || 'Section').slice(0, 18);
      if (marks.some((m) => m.kind === 'seam' && Math.abs(m.pct - pct) < 3)) continue;
      marks.push({ label: shortLbl + ' · ' + pct + '%', pct, kind: 'seam', selector: sec.selector || '' });
    }
    marks.sort((a, b) => a.pct - b.pct || (a.kind === 'fixed' ? -1 : 1));
    for (const m of marks) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'scrubber-mark';
      btn.dataset.markPct = String(m.pct);
      btn.dataset.kind = m.kind;
      if (m.selector) btn.dataset.selector = m.selector;
      btn.textContent = m.label;
      btn.title = 'Scrub Desktop + Phone to ' + m.pct + '%' + (m.selector ? ' (' + m.selector + ')' : '');
      btn.addEventListener('click', () => {
        stopScrubberPlay();
        scrubToPercent(m.pct, { broadcast: true });
      });
      scrubberMarkersEl.appendChild(btn);
    }
    syncScrubberDisplay();
    syncMotionScrubberHeight();
    window.requestAnimationFrame(syncMotionScrubberHeight);
  };
  const scrubToPercent = (rawPct, { broadcast = true } = {}) => {
    const parsed = Number(rawPct);
    if (!Number.isFinite(parsed)) return;
    if (broadcast && scrubberMotionInfoLoaded && scrubberMaxScrollY <= 2) {
      if (scrubberRange) scrubberRange.value = String(Math.round(scrubberPct * 10) / 10);
      syncScrubberDisplay();
      return;
    }
    scrubberPct = Math.max(0, Math.min(100, Math.round(parsed * 10) / 10));
    syncScrubberDisplay();
    if (broadcast) {
      const ratio = scrubberPct / 100;
      const time = Math.round(scrubberPct * 0.06 * 1000) / 1000;
      const targets = dualMode ? [dualDeskFrame, dualPhoneFrame] : [activeFrame()];
      for (const f of targets) {
        postToFrame(f, { type: 'baseline-review:cmd', action: 'scroll-ratio', ratio, time });
      }
    }
  };
  const stopScrubberPlay = () => {
    if (scrubberPlayRaf) {
      window.cancelAnimationFrame(scrubberPlayRaf);
      scrubberPlayRaf = 0;
    }
    scrubberPlayLastTs = 0;
    if (scrubberPlayBtn) {
      scrubberPlayBtn.setAttribute('aria-pressed', 'false');
      scrubberPlayBtn.textContent = 'Play';
    }
  };
  const startScrubberPlay = () => {
    if (scrubberPlayRaf) return;
    if (scrubberMotionInfoLoaded && scrubberMaxScrollY <= 2) return;
    if (scrubberPct >= 99.5) scrubToPercent(0, { broadcast: true });
    if (scrubberPlayBtn) {
      scrubberPlayBtn.setAttribute('aria-pressed', 'true');
      scrubberPlayBtn.textContent = 'Stop';
    }
    scrubberPlayLastTs = 0;
    const step = (ts) => {
      if (!scrubberPlayLastTs) scrubberPlayLastTs = ts;
      const dtSec = Math.min(0.1, Math.max(0, (ts - scrubberPlayLastTs) / 1000));
      scrubberPlayLastTs = ts;
      // Full 0->100% sweep takes ~8s at 1x, 16s at 0.5x, 32s at 0.25x
      const next = scrubberPct + dtSec * 12.5 * scrubberMotionSpeed;
      if (next >= 100) {
        scrubToPercent(100, { broadcast: true });
        stopScrubberPlay();
        return;
      }
      scrubToPercent(next, { broadcast: true });
      scrubberPlayRaf = window.requestAnimationFrame(step);
    };
    scrubberPlayRaf = window.requestAnimationFrame(step);
  };
  const setScrubberMotionSpeed = (rawSpeed) => {
    const num = Number(rawSpeed);
    const next = [0.25, 0.5, 1].includes(num) ? num : 1;
    scrubberMotionSpeed = next;
    for (const b of scrubberSpeedBtns) {
      b.setAttribute('aria-pressed', String(Number(b.dataset.motionSpeed) === next));
    }
    for (const f of allPreviewFrames()) {
      postToFrame(f, { type: 'baseline-review:cmd', action: 'motion-speed', speed: next });
    }
  };
  const toggleMotionScrubber = () => {
    const currentlyVisible = Boolean(motionScrubber && !motionScrubber.hidden);
    motionScrubberOverride = !currentlyVisible;
    syncMotionScrubberVisibility();
    if (!currentlyVisible) {
      postToFrame(activeFrame(), { type: 'baseline-review:cmd', action: 'read-motion-info' });
      renderScrubberMarkers();
    }
  };
  const computeFilmstripStopsClient = (pct) => {
    const clamped = Math.max(0, Math.min(100, Math.round((Number(pct) || 0) * 10) / 10));
    const step = 3;
    let start = clamped - 2 * step;
    if (start < 0) start = 0;
    if (start + 4 * step > 100) start = Math.max(0, 100 - 4 * step);
    const arr = [0, 1, 2, 3, 4].map((i) => Math.round(Math.max(0, Math.min(100, start + i * step)) * 10) / 10);
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < arr.length; i++) {
      const d = Math.abs(arr[i] - clamped);
      if (d < bestDist) { bestDist = d; bestIdx = i; }
    }
    arr[bestIdx] = clamped;
    return arr.map((p, idx) => ({ index: idx, progressPct: p, label: p + '%', pinned: idx === bestIdx }));
  };
  if (scrubberRange) {
    scrubberRange.addEventListener('pointerdown', () => { scrubberDragging = true; });
    const endScrubDrag = () => { scrubberDragging = false; };
    scrubberRange.addEventListener('pointerup', endScrubDrag);
    scrubberRange.addEventListener('pointercancel', endScrubDrag);
    scrubberRange.addEventListener('change', endScrubDrag);
    scrubberRange.addEventListener('blur', endScrubDrag);
    scrubberRange.addEventListener('input', () => {
      stopScrubberPlay();
      scrubToPercent(Number(scrubberRange.value), { broadcast: true });
    });
  }
  if (scrubberPlayBtn) {
    scrubberPlayBtn.addEventListener('click', () => {
      if (scrubberPlayRaf) stopScrubberPlay();
      else startScrubberPlay();
    });
  }
  for (const sb of scrubberSpeedBtns) {
    sb.addEventListener('click', () => setScrubberMotionSpeed(Number(sb.dataset.motionSpeed)));
  }
  if (inspectScrubberBtn) {
    inspectScrubberBtn.addEventListener('click', () => {
      toggleMotionScrubber();
      closePops();
    });
  }
  if (scrubberPinBtn) {
    scrubberPinBtn.addEventListener('click', () => {
      closePops();
      stopScrubberPlay();
      const pct = Math.round(scrubberPct * 10) / 10;
      const sec = activeSectionForPct(pct);
      const stops = computeFilmstripStopsClient(pct);
      const approxScrollY = Math.round((pct / 100) * Math.max(0, scrubberMaxScrollY || 0));
      const paneName = dualMode ? activePane : 'single';
      const tier = parseMotionTierKeyword(reviewContext?.record?.motionTier);
      currentDraft = {
        kind: 'motion',
        page: lastPath || '/',
        selector: sec?.selector || 'main',
        label: sec?.label || ('Motion @ ' + pct + '%'),
        sectionSelector: sec?.selector || undefined,
        sectionLabel: sec?.label || undefined,
        pane: paneName,
        viewport: { width: scrubberViewport.width || (dualMode ? (activePane === 'phone' ? 390 : 1440) : curWidth), height: scrubberViewport.height || 900 },
        scrollY: approxScrollY,
        motionSpec: {
          progressPct: pct,
          speed: scrubberMotionSpeed,
          paused: scrubberMotionPaused,
          ...(stops.length ? { pathSpec: stops.map((s) => s.progressPct).join(',') } : {}),
          ...(tier ? { motionTier: tier } : {}),
          ...(sec?.selector ? { sectionSelector: sec.selector } : {}),
          ...(sec?.label ? { sectionLabel: sec.label } : {}),
          frames: stops,
        },
        ...(stressPreset !== 'real' ? { stressPreset } : {}),
      };
      draftSourceFrame = activeFrame();
      clearAllCanvasTools();
      commentTarget.textContent = 'Motion frame · ' + pct + '%' + (scrubberMotionSpeed !== 1 ? (' · ' + scrubberMotionSpeed + '×') : '') + ' · 5-frame filmstrip' + (sec?.label ? (' (' + sec.label + ')') : '');
      commentText.placeholder = 'What felt wrong at ' + pct + '%? (optional — Save note attaches 5-frame filmstrip)';
      syncCmsToggles();
      commentComposer.hidden = false;
      selectTab('notes');
      window.setTimeout(() => commentText.focus(), 40);
    });
  }
  renderScrubberMarkers();
  syncMotionScrubberVisibility();
