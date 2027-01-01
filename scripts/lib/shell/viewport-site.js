  const clampWidth = (n) => Math.min(1600, Math.max(320, Math.round(Number(n) || 390)));
  const normalizeFrameRoute = (rawPath) => {
    const p = String(rawPath || '').trim().split('#')[0].split('?')[0];
    if (!(p && p !== 'blank' && p.startsWith('/'))) return '';
    return /^\/index\.html?$/i.test(p) ? '/' : p;
  };
  const readLoadedFrameRoute = (f) => {
    if (!f) return '';
    const src = f.getAttribute('src') || '';
    if (!src || src === 'about:blank') return '';
    try {
      const p = normalizeFrameRoute(f.contentWindow?.location?.pathname);
      if (p) return p;
    } catch {}
    return '';
  };
  const currentPath = () => {
    if (pendingNavTarget && (Date.now() - pendingNavAt) < 8000) {
      return pendingNavTarget;
    }
    if (peerSync && (Date.now() - peerSync.at) < 8000) {
      return peerSync.route;
    }
    if (fullMode && frame.getAttribute('src') && frame.getAttribute('src') !== 'about:blank') {
      const p = readLoadedFrameRoute(frame);
      if (p) return p;
    }
    const p = readLoadedFrameRoute(activeFrame());
    if (p) return p;
    return lastPath || '/';
  };
  const syncUrl = (pathOverride = null) => {
    const p = pathOverride || currentPath();
    lastPath = p;
    label.textContent = p;
    if (layersScopeLabel) layersScopeLabel.textContent = 'Route: ' + p;
    const next = new URL(window.location.href);
    next.searchParams.set('path', p);
    next.searchParams.set('w', String(curWidth));
    if (dualMode) next.searchParams.set('dual', '1'); else next.searchParams.delete('dual');
    if (fullMode && !dualMode && !compareMode) next.searchParams.set('full', '1'); else next.searchParams.delete('full');
    if (viewMode === 'site') next.searchParams.set('view', 'site'); else next.searchParams.delete('view');
    if (viewMode === 'site' && siteDensity !== '1440') next.searchParams.set('density', siteDensity); else next.searchParams.delete('density');
    if (stressPreset !== 'real') next.searchParams.set('stress', stressPreset); else next.searchParams.delete('stress');
    if (reviewMode === 'explore') next.searchParams.set('mode', 'explore'); else next.searchParams.delete('mode');
    history.replaceState(null, '', next.toString());
  };

  const syncFit = () => {
    if (typeof syncMotionScrubberHeight === 'function') syncMotionScrubberHeight();
    if (viewMode === 'site' || roundCompareMode || remixCompareMode || compassMode) return;
    if (dualMode) {
      if (dualStage.hidden || stage.clientWidth < 100) return;
      stageFit.style.width = '';
      stageFit.style.height = '';
      // Compute Desktop + Phone columns deterministically from stage width so panes never crush or overlap.
      const gap = 16;
      const availTotal = Math.max(280, Math.floor(stage.clientWidth - 28));
      const stacked = availTotal < 576;
      let deskVisW;
      let phoneVisW;
      if (stacked) {
        dualStage.dataset.layout = 'stacked';
        dualStage.style.gridTemplateColumns = 'minmax(0, 1fr)';
        deskVisW = Math.min(1440, availTotal);
        phoneVisW = Math.min(390, availTotal);
      } else {
        delete dualStage.dataset.layout;
        const innerW = availTotal - gap;
        if (innerW >= 1070) {
          phoneVisW = 390;
          deskVisW = Math.min(1440, Math.max(240, stage.clientWidth - 28 - 16 - 390));
        } else {
          const t = Math.max(0, Math.min(1, (innerW - 560) / (1070 - 560)));
          phoneVisW = Math.round(180 + t * 210);
          deskVisW = Math.min(1440, Math.max(240, innerW - phoneVisW));
        }
        dualStage.style.gridTemplateColumns = Math.round(deskVisW) + 'px ' + Math.round(phoneVisW) + 'px';
      }
      const scale = Math.min(1, deskVisW / 1440);
      const phoneScale = Math.min(1, phoneVisW / 390);
      dualDeskFit.style.width = Math.round(deskVisW) + 'px';
      dualDeskInner.style.transform = scale < 0.999 ? 'scale(' + scale.toFixed(4) + ')' : 'none';
      const rawH = Math.max(360, stage.clientHeight - 102);
      dualDeskFrame.style.height = Math.round(rawH / Math.max(0.22, scale)) + 'px';
      dualDeskFit.style.height = Math.round(rawH) + 'px';
      dualDeskScale.textContent = Math.round(scale * 100) + '%';
      if (dualPhoneFit && dualPhoneInner) {
        dualPhoneFit.style.width = Math.round(phoneVisW) + 'px';
        dualPhoneInner.style.transform = phoneScale < 0.999 ? 'scale(' + phoneScale.toFixed(4) + ')' : 'none';
        dualPhoneFrame.style.height = Math.round(rawH / Math.max(0.25, phoneScale)) + 'px';
        dualPhoneFit.style.height = Math.round(rawH) + 'px';
        if (dualPhoneScale) dualPhoneScale.textContent = phoneScale < 0.999 ? Math.round(phoneScale * 100) + '%' : '';
      } else {
        dualPhoneFrame.style.height = Math.round(rawH) + 'px';
      }
      renderStagingStrips();
      return;
    }
    if (fullMode) {
      curScale = 1;
      stageFit.style.width = '100%';
      stageFit.style.height = '100%';
      frameWrap.style.transform = 'none';
      renderStagingStrips();
      return;
    }
    if (compareMode) return;
    const availW = Math.max(320, stage.clientWidth - 28);
    const totalW = curWidth + 18;
    curScale = Math.min(1, availW / totalW);
    const rawH = Math.max(360, stage.clientHeight - 86);
    frame.style.height = Math.round(rawH / Math.max(0.25, curScale)) + 'px';
    frameWrap.style.transform = curScale < 0.999 ? 'scale(' + curScale.toFixed(4) + ')' : 'none';
    stageFit.style.width = Math.round(totalW * curScale) + 'px';
    stageFit.style.height = Math.round(rawH) + 'px';
    renderStagingStrips();
  };

  const syncSize = () => {
    const inSite = viewMode === 'site';
    document.body.dataset.view = viewMode;
    if (viewPageBtn) viewPageBtn.setAttribute('aria-pressed', String(!inSite));
    if (viewSiteBtn) viewSiteBtn.setAttribute('aria-pressed', String(inSite));
    if (pageVpSeg) pageVpSeg.hidden = inSite;
    if (siteDensitySeg) siteDensitySeg.hidden = !inSite;
    if (modePill) modePill.hidden = inSite || roundCompareMode || remixCompareMode || compassMode;
    for (const db of densityBtns) db.setAttribute('aria-pressed', String(db.dataset.density === siteDensity));
    sizeLabel.hidden = !inSite && (dualMode || roundCompareMode || remixCompareMode || compassMode);
    sizeLabel.textContent = inSite
      ? 'Site · ' + (siteDensity === 'both' ? '1440+390' : siteDensity)
      : (compassMode ? 'Compass' : (remixCompareMode ? '3-up' : (roundCompareMode ? 'Rounds' : (dualMode ? '1440+390' : (compareMode ? 'Compare' : (fullMode ? 'Full' : curWidth + 'px'))))));
    dualBtn.setAttribute('aria-pressed', String(dualMode && !roundCompareMode && !remixCompareMode && !compassMode));
    if (compareBtn) compareBtn.setAttribute('aria-pressed', String(compareMode && !roundCompareMode && !remixCompareMode && !compassMode));
    if (roundsBtn) roundsBtn.setAttribute('aria-pressed', String(roundCompareMode));
    if (fullBtn) fullBtn.setAttribute('aria-pressed', String(fullMode && !dualMode && !compareMode && !roundCompareMode && !remixCompareMode && !compassMode));
    for (const b of btns) b.setAttribute('aria-pressed', String(!dualMode && !compareMode && !roundCompareMode && !remixCompareMode && !compassMode && !fullMode && Number(b.dataset.w) === curWidth));
    if (paneChip) paneChip.hidden = true;
    if (paneSep) paneSep.hidden = true;
    if (syncBtn) syncBtn.hidden = !dualMode;
    stage.dataset.full = String(!inSite && fullMode && !dualMode && !compareMode && !roundCompareMode && !remixCompareMode && !compassMode);
    if (typeof syncMotionScrubberVisibility === 'function') syncMotionScrubberVisibility();
  };

  const setActivePane = (name) => {
    const next = name === 'phone' ? 'phone' : 'desktop';
    const prevFrame = activeFrame();
    const changed = next !== activePane;
    activePane = next;
    paneDesktop.dataset.active = String(activePane === 'desktop');
    panePhone.dataset.active = String(activePane === 'phone');
    paneChip.textContent = activePane === 'phone' ? '390' : '1440';
    if (changed) {
      if (prevFrame && prevFrame !== activeFrame()) {
        postToFrame(prevFrame, { type: 'baseline-review:cmd', action: 'clear-highlight' });
      }
      refreshDesignSnapData();
      postToFrame(activeFrame(), { type: 'baseline-review:cmd', action: 'read-sections' });
      postToFrame(activeFrame(), { type: 'baseline-review:cmd', action: 'read-outline' });
      postToFrame(activeFrame(), { type: 'baseline-review:cmd', action: 'read-motion-info' });
    }
  };

  const defaultWidth = clampWidth(__BR_CFG__.width);
  const applyWidth = (next, { deferCommit = false } = {}) => {
    fullMode = false;
    if (dualMode || compareMode || roundCompareMode || remixCompareMode || compassMode) setMode({ dual: false, compare: false });
    curWidth = clampWidth(next);
    frame.style.width = curWidth + 'px';
    handle.setAttribute('aria-valuenow', String(curWidth));
    lastVariantRects.clear();
    if (deferCommit) {
      syncFit();
      syncSize();
      return;
    }
    renderStagingStrips();
    syncFit();
    syncSize();
    window.requestAnimationFrame(() => { syncFit(); pushVariantTargets(); renderStagingStrips(); });
    window.setTimeout(() => {
      syncFit();
      pushVariantTargets();
      renderStagingStrips();
      refreshDesignSnapData();
      postToFrame(activeFrame(), { type: 'baseline-review:cmd', action: 'read-motion-info' });
    }, 180);
    syncUrl();
  };

  const createRafResizeObserver = (onTarget) => {
    if (typeof ResizeObserver === 'undefined') return null;
    const pending = new Set();
    let rafId = 0;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) pending.add(entry.target);
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        const batch = Array.from(pending);
        pending.clear();
        for (const target of batch) {
          if (target && target.isConnected) onTarget(target);
        }
      });
    });
    const origDisconnect = ro.disconnect.bind(ro);
    ro.disconnect = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      pending.clear();
      origDisconnect();
    };
    return ro;
  };

  const teardownSiteGrid = () => {
    if (siteObserver) { siteObserver.disconnect(); siteObserver = null; }
    if (siteResizeObserver) { siteResizeObserver.disconnect(); siteResizeObserver = null; }
    siteFrameToRoute.clear();
    if (siteGrid) neutralizeAndClearIframes(siteGrid);
  };

  const teardownRemixCompareGrid = () => {
    const prevFocus = remixComparePrevFocus;
    remixComparePrevFocus = null;
    remixCompareMode = false;
    remixCompareSignature = '';
    if (remixCompareResizeObserver) { remixCompareResizeObserver.disconnect(); remixCompareResizeObserver = null; }
    remixCompareFrames.clear();
    if (remixCompareGrid) neutralizeAndClearIframes(remixCompareGrid);
    if (remixCompareStage) remixCompareStage.hidden = true;
    restoreStageFocus(prevFocus, variantCompareBtn, remixCompareStage);
  };

  const frameMatchesPath = (f, target) => {
    if (!f) return true;
    const normTarget = normalizeFrameRoute(target) || '/';
    const src = f.getAttribute('src') || '';
    if (!src || src === 'about:blank') return false;
    const cur = readLoadedFrameRoute(f);
    if (cur) return cur === normTarget;
    return (normalizeFrameRoute(src) || '/') === normTarget;
  };

  const setMode = ({ dual: nextDual, compare: nextCompare, full: nextFull = false, pathOverride = null }) => {
    const p = pathOverride ? (normalizeFrameRoute(pathOverride) || '/') : currentPath();
    const routeChanged = Boolean(pathOverride) && normalizeFrameRoute(p) !== normalizeFrameRoute(lastPath);
    const layoutChanged = Boolean(nextDual) !== dualMode || Boolean(nextCompare && compareUrl) !== compareMode || Boolean(nextFull && !nextDual && !(nextCompare && compareUrl)) !== fullMode || roundCompareMode || remixCompareMode || compassMode || Boolean(pathOverride);
    if (layoutChanged) {
      disarmTunePick();
      disarmFocalPick();
    }
    if (routeChanged) {
      if (typeof stopScrubberPlay === 'function') stopScrubberPlay();
      frameMotionDetected = false;
      scrubberMotionInfoLoaded = false;
      scrubberPct = 0;
      scrubberMaxScrollY = 0;
      scrubberSections = [];
      if (typeof renderScrubberMarkers === 'function') renderScrubberMarkers();
    }
    lastPath = p;
    viewMode = 'page';
    if (typeof cancelCompareDrag === 'function') cancelCompareDrag();
    if (typeof teardownRoundCurtain === 'function') teardownRoundCurtain();
    else roundCompareMode = false;
    teardownSiteGrid();
    teardownRemixCompareGrid();
    if (compassMode) teardownCompassGrid();
    dualMode = Boolean(nextDual);
    compareMode = Boolean(nextCompare && compareUrl);
    fullMode = Boolean(nextFull && !dualMode && !compareMode);
    if (siteStage) siteStage.hidden = true;
    if (roundStage) roundStage.hidden = true;
    stageFit.hidden = dualMode || compareMode;
    dualStage.hidden = !dualMode;
    if (compareStage) compareStage.hidden = !compareMode;
    let startedNav = false;
    if (dualMode) {
      diagByFrame.delete('single');
      frameLoadErrorByPane.delete('single');
      if (pathOverride || !frameMatchesPath(dualDeskFrame, p)) {
        frameLoadErrorByPane.delete('desktop');
        dualDeskFrame.src = p;
        startedNav = true;
      }
      if (pathOverride || !frameMatchesPath(dualPhoneFrame, p)) {
        frameLoadErrorByPane.delete('phone');
        dualPhoneFrame.src = p;
        startedNav = true;
      }
    } else if (compareMode && compareLeft && compareRight) {
      diagByFrame.delete('desktop'); diagByFrame.delete('phone');
      frameLoadErrorByPane.delete('desktop'); frameLoadErrorByPane.delete('phone');
      if (pathOverride || !frameMatchesPath(compareLeft, p)) {
        frameLoadErrorByPane.delete('single');
        compareLeft.src = p;
        startedNav = true;
      }
      const cmpTarget = compareUrl.replace(/\/$/, '') + p;
      if (compareRight.getAttribute('src') !== cmpTarget) compareRight.src = cmpTarget;
    } else {
      diagByFrame.delete('desktop'); diagByFrame.delete('phone');
      frameLoadErrorByPane.delete('desktop'); frameLoadErrorByPane.delete('phone');
      if (pathOverride || !frameMatchesPath(frame, p)) {
        frameLoadErrorByPane.delete('single');
        frame.src = p;
        startedNav = true;
      }
      frame.style.width = fullMode ? '100%' : curWidth + 'px';
    }
    if (startedNav) {
      pendingNavTarget = p;
      pendingNavAt = Date.now();
      pendingNavAligned.clear();
      peerSync = null;
    }
    stage.scrollLeft = 0;
    stageFit.scrollLeft = 0;
    dualStage.scrollLeft = 0;
    if (dualMode) {
      dualDeskFit.style.width = '';
      if (dualPhoneFit) dualPhoneFit.style.width = '';
    }
    lastVariantRects.clear();
    syncSize();
    syncFit();
    syncActiveToolsAcrossFrames();
    if (layoutChanged && focalState) {
      focalContrastByPane.clear();
      renderFocalInspector();
      window.setTimeout(() => { if (focalState) broadcastFocalUpdate(focalState.x, focalState.y); }, 80);
    }
    window.requestAnimationFrame(() => {
      syncFit();
      pushVariantTargets();
      renderStagingStrips();
      if (viewMode === 'page' && !compassMode && !remixCompareMode && !roundCompareMode) {
        postToFrame(activeFrame(), { type: 'baseline-review:cmd', action: 'read-motion-info' });
      }
    });
    if (typeof renderDiagnostics === 'function') renderDiagnostics();
    if (modeSettleTimer) {
      window.clearTimeout(modeSettleTimer);
      modeSettleTimer = 0;
    }
    modeSettleTimer = window.setTimeout(() => {
      modeSettleTimer = 0;
      if (viewMode !== 'page' || compassMode || remixCompareMode || roundCompareMode) return;
      syncFit();
      pushVariantTargets();
      renderStagingStrips();
      refreshDesignSnapData();
      postToFrame(activeFrame(), { type: 'baseline-review:cmd', action: 'read-motion-info' });
      const diagFrames = dualMode ? [dualDeskFrame, dualPhoneFrame] : [activeFrame()];
      for (const df of diagFrames) postToFrame(df, { type: 'baseline-review:cmd', action: 'run-diagnostics' });
    }, 180);
    syncUrl(pathOverride);
  };

  const setViewMode = (nextView, pathOverride = null) => {
    const next = nextView === 'site' ? 'site' : 'page';
    viewMode = next;
    closePops();
    if (next === 'site') {
      if (modeSettleTimer) {
        window.clearTimeout(modeSettleTimer);
        modeSettleTimer = 0;
      }
      disarmTunePick();
      disarmFocalPick();
      if (typeof teardownRoundCurtain === 'function') teardownRoundCurtain();
      else roundCompareMode = false;
      teardownRemixCompareGrid();
      if (compassMode) teardownCompassGrid();
      if (typeof stopScrubberPlay === 'function') stopScrubberPlay();
      stageFit.hidden = true;
      dualStage.hidden = true;
      if (compareStage) compareStage.hidden = true;
      if (roundStage) roundStage.hidden = true;
      if (siteStage) siteStage.hidden = false;
      syncSize();
      syncUrl();
      renderStagingStrips();
      loadOverview();
    } else {
      setMode({ dual: dualMode, compare: compareMode, full: fullMode, pathOverride });
    }
  };

  const openRouteFromOverview = (routePath) => {
    const target = routePath || '/';
    lastPath = target;
    label.textContent = target;
    setViewMode('page', target);
    renderVariantBar();
  };

  const setSiteDensity = (nextDensity) => {
    if (!['1440', '390', 'both'].includes(nextDensity)) return;
    siteDensity = nextDensity;
    if (siteGrid) siteGrid.dataset.density = siteDensity;
    syncSize();
    syncUrl();
    if (viewMode === 'site') renderSiteGrid();
  };

  const normDiagRoute = (p) => String(p || '/').replace(/\/+$/, '') || '/';

  const siteCardIssueSummary = (item) => {
    const diag = siteDiagByRoute.get(item.path) || {};
    const errors = [];
    const warns = [];
    if (item.status === 0 || item.status >= 400) errors.push('HTTP ' + (item.status || 'ERR'));
    if ((diag.overflowPx || 0) > 1) errors.push('+' + diag.overflowPx + 'px ovf');
    if ((diag.brokenImages || 0) > 0) errors.push(diag.brokenImages + ' img');
    if ((diag.consoleErrors || 0) > 0) warns.push(diag.consoleErrors + ' err');
    if ((diag.h1Lines || 0) > 4) warns.push('h1 ' + diag.h1Lines + 'L');
    if ((diag.cls || 0) >= 0.1) warns.push('CLS ' + diag.cls);
    if (Array.isArray(diag.issues) && diag.issues.length) {
      for (const iss of diag.issues) {
        if ((iss.code === 'overflow' && (diag.overflowPx || 0) > 1) || iss.code === 'broken-images') continue;
        if (iss.severity === 'error') errors.push(iss.code);
        else warns.push(iss.code);
      }
    }
    if (stressPreset !== 'real' && Array.isArray(diag.stressIssues) && diag.stressIssues.length) {
      const hasOverflowIssue = Array.isArray(diag.issues) && diag.issues.some((iss) => iss.code === 'overflow');
      for (const si of diag.stressIssues) {
        if (si.code === 'overflow' && ((diag.overflowPx || 0) > 1 || hasOverflowIssue)) continue;
        warns.push(si.code);
      }
    }
    const itemNorm = normDiagRoute(item.path);
    const imp = (importedDiagnostics?.findings || []).filter((f) => !f.route || f.route === '*' || normDiagRoute(f.route) === itemNorm);
    for (const f of imp) {
      const tag = f.rule || f.source || 'audit';
      if (f.severity === 'error') errors.push(tag);
      else warns.push(tag);
    }
    const level = errors.length ? 'error' : (warns.length ? 'warn' : 'ok');
    const labelTxt = errors.length ? errors[0] : (warns.length ? warns[0] : (diag.cls > 0 ? 'OK · CLS ' + diag.cls : 'OK'));
    return { level, errorCount: errors.length, warnCount: warns.length, label: labelTxt, detail: [...errors, ...warns].join(' · ') };
  };

  const scaleSitePreview = (previewEl) => {
    const ifr = previewEl.querySelector('iframe');
    if (!ifr) return;
    const targetW = Number(previewEl.dataset.vw) || 1440;
    const availW = previewEl.clientWidth;
    if (availW < 20) return;
    const scale = availW / targetW;
    ifr.style.width = targetW + 'px';
    ifr.style.height = Math.max(240, Math.round(previewEl.clientHeight / Math.max(0.05, scale))) + 'px';
    ifr.style.transform = 'scale(' + scale.toFixed(4) + ')';
  };

  const hydrateSiteLiveFrame = (previewEl, routeItem, vw, forceLive = false) => {
    if (!previewEl || previewEl.querySelector('iframe')) return;
    const urlPath = routeItem.url || routeItem.path || '/';
    const useThumb = siteThumbMode && !forceLive && !hasAnyLiveMood() && !hasAnyLiveRootTune() && !Array.from(selectedByRemix.values()).some(Boolean);
    if (useThumb) {
      if (previewEl.querySelector('img')) return;
      previewEl.dataset.loading = 'true';
      previewEl.textContent = '';
      const ph = document.createElement('div');
      ph.className = 'site-preview__placeholder';
      ph.textContent = 'Rendering…';
      const img = document.createElement('img');
      img.alt = routeItem.path + ' ' + vw + 'px thumbnail';
      img.loading = 'lazy';
      img.style.opacity = '0';
      img.addEventListener('load', () => {
        delete previewEl.dataset.loading;
        ph.remove();
        img.style.opacity = '1';
      }, { once: true });
      img.addEventListener('error', () => {
        delete previewEl.dataset.loading;
        img.remove();
        ph.remove();
        hydrateSiteLiveFrame(previewEl, routeItem, vw, true);
      }, { once: true });
      img.src = '/__review/thumb?path=' + encodeURIComponent(urlPath) + '&w=' + vw + '&stress=' + encodeURIComponent(stressPreset);
      previewEl.append(ph, img);
      return;
    }
    delete previewEl.dataset.loading;
    const ifr = document.createElement('iframe');
    ifr.title = routeItem.path + ' preview ' + vw + 'px';
    ifr.loading = 'lazy';
    ifr.src = urlPath;
    siteFrameToRoute.set(ifr, routeItem.path);
    ifr.addEventListener('load', () => {
      postToFrame(ifr, { type: 'baseline-review:shell-ready', pane: vw === 390 ? 'phone' : 'desktop' });
      if (stressPreset !== 'real') postToFrame(ifr, { type: 'baseline-review:cmd', action: 'set-stress', preset: stressPreset });
      if (hasAnyLiveMood()) postToFrame(ifr, { type: 'baseline-review:cmd', action: 'apply-mood', mood: effectiveMoodPayload() });
      replayRootTunerEditsToFrame(ifr);
      for (const [rid, vkey] of selectedByRemix.entries()) {
        if (vkey && (typeof isMountableVariant !== 'function' || isMountableVariant(rid, vkey))) {
          postToFrame(ifr, { type: 'baseline-review:cmd', action: 'set-variant', remixId: rid, key: vkey });
        }
      }
      scaleSitePreview(previewEl);
    });
    previewEl.textContent = '';
    previewEl.appendChild(ifr);
    scaleSitePreview(previewEl);
  };

  const updateSiteCountsAndSummary = () => {
    const total = siteRoutes.length;
    let withNotes = 0;
    let withIssues = 0;
    for (const item of siteRoutes) {
      if (item.openNotes > 0) withNotes += 1;
      const info = siteCardIssueSummary(item);
      if (info.level !== 'ok') withIssues += 1;
    }
    if (siteCountAll) siteCountAll.textContent = String(total);
    if (siteCountNotes) siteCountNotes.textContent = String(withNotes);
    if (siteCountIssues) siteCountIssues.textContent = String(withIssues);
    if (siteSharedPill) siteSharedPill.hidden = !(siteMeta.sharedNotes > 0);
    if (siteCountShared) siteCountShared.textContent = String(siteMeta.sharedNotes || 0);
    if (siteSharedBanner && siteSharedText) {
      siteSharedBanner.hidden = !(siteMeta.sharedNotes > 0);
      siteSharedText.textContent = siteMeta.sharedNotes + ' shared cross-site note' + (siteMeta.sharedNotes === 1 ? ' applies' : 's apply') + ' across all routes.';
    }
    if (siteSummary) {
      const parts = [total + ' route' + (total === 1 ? '' : 's')];
      if (withIssues > 0) parts.push(withIssues + ' with issues');
      if (withNotes > 0) parts.push(withNotes + ' with notes');
      if (siteMeta.sharedNotes > 0) parts.push(siteMeta.sharedNotes + ' shared');
      if (siteMeta.truncated) parts.push('capped at ' + total + '/' + siteMeta.totalRoutes);
      if (stressPreset !== 'real') parts.push('Stress: ' + (STRESS_LABELS[stressPreset] || stressPreset));
      siteSummary.textContent = parts.join(' · ');
    }
  };

  const renderSiteGrid = () => {
    if (!siteGrid) return;
    if (siteObserver) { siteObserver.disconnect(); siteObserver = null; }
    if (siteResizeObserver) { siteResizeObserver.disconnect(); siteResizeObserver = null; }
    siteFrameToRoute.clear();
    siteGrid.dataset.density = siteDensity;
    neutralizeAndClearIframes(siteGrid);
    updateSiteCountsAndSummary();
    for (const fb of siteFilterBtns) fb.setAttribute('aria-pressed', String(fb.dataset.siteFilter === siteFilter));
    if (siteModeLiveBtn) siteModeLiveBtn.setAttribute('aria-pressed', String(!siteThumbMode));
    if (siteModeThumbsBtn) siteModeThumbsBtn.setAttribute('aria-pressed', String(siteThumbMode));

    const shown = siteRoutes.filter((item) => {
      if (siteFilter === 'notes') return item.openNotes > 0;
      if (siteFilter === 'issues') return siteCardIssueSummary(item).level !== 'ok';
      return true;
    });
    if (!shown.length) {
      const empty = document.createElement('div');
      empty.className = 'empty-hint';
      empty.textContent = siteRoutes.length ? 'No routes match this filter.' : 'No routes discovered yet.';
      siteGrid.appendChild(empty);
      return;
    }

    const pendingPreviews = [];
    const forceLiveCount = siteThumbMode ? 0 : MAX_CONCURRENT_SITE_FRAMES;
    let mountedCount = 0;

    if (typeof IntersectionObserver !== 'undefined') {
      siteObserver = new IntersectionObserver((entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const pEl = entry.target;
          const rPath = pEl.dataset.route;
          const vw = Number(pEl.dataset.vw) || 1440;
          const routeItem = siteRoutes.find((r) => r.path === rPath);
          if (routeItem) hydrateSiteLiveFrame(pEl, routeItem, vw, false);
          siteObserver?.unobserve(pEl);
        }
      }, { root: stage, rootMargin: '180px' });
    }

    siteResizeObserver = createRafResizeObserver((target) => scaleSitePreview(target));

    const widths = siteDensity === 'both' ? [1440, 390] : [Number(siteDensity) === 390 ? 390 : 1440];
    for (const item of shown) {
      const info = siteCardIssueSummary(item);
      const card = document.createElement('article');
      card.className = 'site-card';
      card.dataset.route = item.path;
      card.dataset.level = info.level;

      const head = document.createElement('div');
      head.className = 'site-card__head';
      const openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.className = 'site-card__open';
      openBtn.title = 'Open ' + item.path + ' in Page view';
      const pathSpan = document.createElement('span');
      pathSpan.className = 'site-card__path';
      pathSpan.textContent = item.path;
      openBtn.appendChild(pathSpan);
      openBtn.addEventListener('click', () => openRouteFromOverview(item.path));

      const badges = document.createElement('div');
      badges.className = 'site-card__badges';
      const stBadge = document.createElement('span');
      const statusCls = item.status >= 200 && item.status < 300 ? 'sbadge--ok' : (item.status >= 300 && item.status < 400 ? 'sbadge--warn' : 'sbadge--error');
      stBadge.className = 'sbadge ' + statusCls;
      stBadge.textContent = item.status ? String(item.status) : 'ERR';
      badges.appendChild(stBadge);

      const chkBadge = document.createElement('span');
      chkBadge.className = 'sbadge ' + (info.level === 'error' ? 'sbadge--error' : (info.level === 'warn' ? 'sbadge--warn' : 'sbadge--ok'));
      chkBadge.textContent = info.label;
      if (info.detail) chkBadge.title = info.detail;
      badges.appendChild(chkBadge);

      if (item.openNotes > 0) {
        const ntBadge = document.createElement('span');
        ntBadge.className = 'sbadge sbadge--note';
        ntBadge.textContent = item.openNotes + ' note' + (item.openNotes === 1 ? '' : 's');
        badges.appendChild(ntBadge);
      }

      head.append(openBtn, badges);

      const body = document.createElement('div');
      body.className = 'site-card__body';
      body.addEventListener('click', () => openRouteFromOverview(item.path));

      const cardPreviews = [];
      for (const vw of widths) {
        const preview = document.createElement('div');
        preview.className = 'site-preview ' + (vw === 390 ? 'site-preview--phone' : 'site-preview--desktop');
        preview.dataset.route = item.path;
        preview.dataset.vw = String(vw);
        const ph = document.createElement('div');
        ph.className = 'site-preview__placeholder';
        ph.textContent = vw + 'px';
        preview.appendChild(ph);
        body.appendChild(preview);
        cardPreviews.push({ preview, vw });
        if (siteResizeObserver) siteResizeObserver.observe(preview);
        if (!siteThumbMode && mountedCount < forceLiveCount) {
          hydrateSiteLiveFrame(preview, item, vw, true);
          mountedCount += 1;
        } else if (siteObserver) {
          siteObserver.observe(preview);
        } else {
          pendingPreviews.push({ preview, item, vw });
        }
      }

      const upgradeCardToLive = () => {
        if (!siteThumbMode) return;
        for (const cp of cardPreviews) {
          if (!cp.preview.querySelector('iframe')) hydrateSiteLiveFrame(cp.preview, item, cp.vw, true);
        }
      };
      card.addEventListener('pointerenter', upgradeCardToLive, { once: true });
      card.addEventListener('focusin', upgradeCardToLive, { once: true });

      const foot = document.createElement('div');
      foot.className = 'site-card__foot';
      const titleSpan = document.createElement('span');
      titleSpan.className = 'site-card__title';
      titleSpan.textContent = item.title || item.url || item.path;
      const stressSpan = document.createElement('span');
      stressSpan.className = 'site-card__stress';
      stressSpan.textContent = stressPreset !== 'real' ? (STRESS_LABELS[stressPreset] || stressPreset) : '';
      foot.append(titleSpan, stressSpan);
      const activeSettled = activeSettledSection();
      if (activeSettled && normalizeRoutePath(activeSettled.route) !== normalizeRoutePath(item.path)) {
        foot.appendChild(buildSiteCarryButton(item.path, activeSettled));
      }

      card.append(head, body, foot);
      siteGrid.appendChild(card);
    }

    if (pendingPreviews.length) {
      for (const p of pendingPreviews.slice(0, MAX_CONCURRENT_SITE_FRAMES)) {
        hydrateSiteLiveFrame(p.preview, p.item, p.vw, false);
      }
    }
  };

  const buildSiteCarryButton = (routePath, settled) => {
    const carryBtn = document.createElement('button');
    carryBtn.type = 'button';
    carryBtn.className = 'site-card__carry';
    carryBtn.dataset.carryRoute = routePath;
    carryBtn.dataset.settledId = settled.id;
    carryBtn.textContent = 'Carry from ' + settled.label;
    carryBtn.title = 'Queue request to carry ' + settled.label + ' treatment onto ' + routePath + ' while diverging layout geometry';
    carryBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      queueCarryTreatment({
        fromSettled: settled,
        targetRoute: routePath,
        targetSelector: 'main',
        targetLabel: routePath,
        btnEl: carryBtn,
      });
    });
    return carryBtn;
  };

  const updateSiteCarryButtons = () => {
    if (!siteGrid) return;
    const activeSettled = activeSettledSection();
    const activeRoute = activeSettled ? normalizeRoutePath(activeSettled.route) : '';
    for (const card of Array.from(siteGrid.querySelectorAll('.site-card'))) {
      const foot = card.querySelector('.site-card__foot');
      if (!foot) continue;
      const routePath = card.dataset.route || '/';
      const existing = foot.querySelector('.site-card__carry');
      const shouldShow = Boolean(activeSettled && activeRoute !== normalizeRoutePath(routePath));
      if (!shouldShow) {
        if (existing) existing.remove();
        continue;
      }
      if (existing && existing.dataset.settledId === activeSettled.id) {
        if (!existing.disabled) {
          existing.textContent = 'Carry from ' + activeSettled.label;
          existing.title = 'Queue request to carry ' + activeSettled.label + ' treatment onto ' + routePath + ' while diverging layout geometry';
        }
        continue;
      }
      if (existing) existing.remove();
      foot.appendChild(buildSiteCarryButton(routePath, activeSettled));
    }
  };

  const updateSiteCardBadges = (routePath) => {
    if (!siteGrid) return;
    const item = siteRoutes.find((r) => r.path === routePath);
    if (!item) return;
    const card = Array.from(siteGrid.querySelectorAll('.site-card')).find((el) => el.dataset.route === routePath);
    if (!card) return;
    const info = siteCardIssueSummary(item);
    card.dataset.level = info.level;
    const badges = card.querySelector('.site-card__badges');
    if (!badges) return;
    const kids = badges.querySelectorAll('.sbadge');
    if (kids[1]) {
      kids[1].className = 'sbadge ' + (info.level === 'error' ? 'sbadge--error' : (info.level === 'warn' ? 'sbadge--warn' : 'sbadge--ok'));
      kids[1].textContent = info.label;
      kids[1].title = info.detail || '';
    }
    const existingNote = badges.querySelector('.sbadge--note');
    if (item.openNotes > 0) {
      const txt = item.openNotes + ' note' + (item.openNotes === 1 ? '' : 's');
      if (existingNote) existingNote.textContent = txt;
      else {
        const ntBadge = document.createElement('span');
        ntBadge.className = 'sbadge sbadge--note';
        ntBadge.textContent = txt;
        badges.appendChild(ntBadge);
      }
    } else if (existingNote) {
      existingNote.remove();
    }
    updateSiteCountsAndSummary();
  };

  const loadOverview = async () => {
    try {
      const res = await fetch('/__review/overview', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      siteRoutes = Array.isArray(data.routes) ? data.routes : [];
      siteMeta = { totalRoutes: data.totalRoutes || siteRoutes.length, truncated: Boolean(data.truncated), sharedNotes: data.sharedNotes || 0 };
      renderSiteGrid();
    } catch {
      if (siteSummary) siteSummary.textContent = 'Failed to load routes';
    }
  };

  // Route switcher
  let allRoutes = [];
  const renderRouteList = (q = '') => {
    const needle = q.trim().toLowerCase();
    const shown = needle ? allRoutes.filter((r) => r.toLowerCase().includes(needle)) : allRoutes;
    routeList.innerHTML = '';
    if (!shown.length) {
      routeList.innerHTML = '<li><span class="size">No matching routes</span></li>';
      return;
    }
    for (const r of shown) {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'pop-item';
      b.textContent = r;
      if (r === lastPath) b.setAttribute('aria-current', 'true');
      b.addEventListener('click', () => navigateRoute(r));
      li.appendChild(b);
      routeList.appendChild(li);
    }
  };
  const loadRoutes = async () => {
    try {
      const res = await fetch('/__review/pages', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      allRoutes = Array.isArray(data.pages) ? data.pages : ['/'];
      routeSearch.hidden = allRoutes.length < 6;
      renderRouteList(routeSearch.value);
    } catch {}
  };
  const navigateRoute = (raw) => {
    let p = String(raw || '/').trim();
    if (!p.startsWith('/')) p = '/' + p;
    p = normalizeFrameRoute(p) || '/';
    disarmTunePick();
    if (focalState) closeFocalInspector({ resetStyles: false });
    if (remixCompareMode) setRemixCompareMode(false);
    if (compassMode) setCompassMode(false);
    if (typeof stopScrubberPlay === 'function') stopScrubberPlay();
    frameMotionDetected = false;
    scrubberMotionInfoLoaded = false;
    scrubberPct = 0;
    if (typeof syncScrubberDisplay === 'function') syncScrubberDisplay();
    if (typeof syncMotionScrubberVisibility === 'function') syncMotionScrubberVisibility();
    lastPath = p;
    pendingNavTarget = p;
    pendingNavAt = Date.now();
    pendingNavAligned.clear();
    peerSync = null;
    pendingScrubFrames.clear();
    if (pendingScrubPct !== null) {
      for (const tf of (dualMode ? [dualDeskFrame, dualPhoneFrame] : [activeFrame()])) {
        if (tf) pendingScrubFrames.add(tf);
      }
    }
    label.textContent = p;
    closePops();
    diagByFrame.clear();
    frameLoadErrorByPane.clear();
    if (typeof renderDiagnostics === 'function') renderDiagnostics();
    if (dualMode) {
      dualDeskFrame.src = p;
      dualPhoneFrame.src = p;
    } else if (compareMode && compareLeft && compareRight) {
      compareLeft.src = p;
      compareRight.src = compareUrl.replace(/\/$/, '') + p;
    } else {
      frame.src = p;
    }
    syncUrl(p);
    renderVariantBar();
  };

  const setReviewMode = (nextMode, { syncUrlNow = true } = {}) => {
    reviewMode = nextMode === 'explore' ? 'explore' : 'harden';
    document.body.dataset.reviewMode = reviewMode;
    if (modeBadge) {
      modeBadge.dataset.mode = reviewMode;
      modeBadge.textContent = reviewMode === 'explore' ? 'Explore' : 'Harden';
    }
    renderDiagnostics();
    updateAllSnapHints();
    if (syncUrlNow) syncUrl();
  };
  if (modeBadge) modeBadge.addEventListener('click', () => setReviewMode(reviewMode === 'explore' ? 'harden' : 'explore'));

  const loadImportedDiagnostics = async () => {
    try {
      const res = await fetch('/__review/diagnostics');
      if (!res.ok) return;
      importedDiagnostics = await res.json();
      renderDiagnostics();
      if (typeof viewMode !== 'undefined' && viewMode === 'site') renderSiteGrid();
      if (typeof renderHarnessContext === 'function' && typeof reviewContext !== 'undefined') {
        renderHarnessContext(reviewContext);
      }
    } catch {}
  };

  // Diagnostics
  const frameForDiagPane = (pane) => {
    if (dualMode) {
      if (pane === 'phone') return dualPhoneFrame;
      if (pane === 'desktop') return dualDeskFrame;
    }
    return activeFrame();
  };

  const paneNameForFrame = (targetFrame) => {
    if (targetFrame === dualPhoneFrame) return 'phone';
    if (targetFrame === dualDeskFrame) return 'desktop';
    return 'single';
  };

  const reloadActivePreviewFrames = () => {
    const targetRoute = currentPath() || '/';
    frameLoadErrorByPane.clear();
    diagByFrame.clear();
    if (upstreamHealth.reachable === false) upstreamHealth.reachable = null;
    renderDiagnostics();
    const targets = dualMode ? [dualDeskFrame, dualPhoneFrame] : [activeFrame()];
    for (const f of targets) {
      if (!f) continue;
      try {
        const curSrc = f.getAttribute('src') || '';
        if (!curSrc || curSrc === 'about:blank') f.src = targetRoute;
        else f.contentWindow.location.reload();
      } catch {
        f.src = targetRoute;
      }
    }
  };
  if (stageRecoveryRetry) {
    stageRecoveryRetry.addEventListener('click', () => reloadActivePreviewFrames());
  }

  const formatFrameRecoveryCopy = (err) => {
    const route = err.route || lastPath || '/';
    const upstreamUrl = err.upstream || upstreamHealth.configuredOrigin || upstreamHealth.activeOrigin || '';
    if (err.kind === 'proxy-error') {
      const shownTarget = upstreamUrl || 'configured loopback proxy';
      return {
        badge: 'Proxy error',
        title: 'Proxy error · cannot reach ' + shownTarget,
        detail: 'Start your dev server for ' + shownTarget + ' (for example "npm run dev"). Studio reconnects automatically across IPv4 and IPv6 loopback, or select Retry now.',
      };
    }
    const statusLabel = err.status && Number(err.status) >= 400 ? ('HTTP ' + err.status) : 'unavailable response';
    const targetNote = upstreamUrl ? (' on ' + upstreamUrl) : '';
    return {
      badge: 'Unavailable',
      title: 'Unavailable · ' + route + ' returned ' + statusLabel,
      detail: 'Verify that "' + route + '" exists' + targetNote + ' and returns an HTML 200 page, or switch routes from the top bar.',
    };
  };

  const inspectPreviewFrameHealth = async (targetFrame) => {
    if (!targetFrame) return;
    const expectedFrames = dualMode ? [dualDeskFrame, dualPhoneFrame] : [activeFrame()];
    if (!expectedFrames.includes(targetFrame)) return;
    const srcAttr = targetFrame.getAttribute('src') || '';
    if (!srcAttr || srcAttr === 'about:blank') return;
    const pane = paneNameForFrame(targetFrame);
    const loadedRoute = readLoadedFrameRoute(targetFrame) || normalizeFrameRoute(srcAttr) || lastPath || '/';

    let inlineStatus = 0;
    let hasOverlayTag = false;
    let bodySnippet = '';
    try {
      inlineStatus = Number(targetFrame.contentWindow?.__BR_HTTP_STATUS__) || 0;
      const overlayGlobal = Boolean(targetFrame.contentWindow?.__baselineReviewLoaded);
      const doc = targetFrame.contentDocument;
      if (doc) {
        if (!inlineStatus) {
          inlineStatus = Number(doc.querySelector('script[data-br-http-status]')?.getAttribute('data-br-http-status')) || 0;
        }
        hasOverlayTag = overlayGlobal || Array.from(doc.scripts || []).some((s) => (s.getAttribute('src') || '').endsWith('/overlay.js'));
        bodySnippet = String(doc.body?.textContent || '').trim().slice(0, 160);
      } else {
        hasOverlayTag = overlayGlobal;
      }
    } catch {}

    if (inlineStatus >= 400) {
      const kind = inlineStatus === 502 || inlineStatus === 504 ? 'proxy-error' : 'unavailable';
      frameLoadErrorByPane.set(pane, {
        kind,
        status: inlineStatus,
        route: loadedRoute,
        upstream: upstreamHealth.configuredOrigin || upstreamHealth.activeOrigin || '',
        message: 'HTTP ' + inlineStatus,
      });
      diagByFrame.delete(pane);
      renderDiagnostics();
      return;
    }

    if (diagByFrame.has(pane) && hasOverlayTag) {
      frameLoadErrorByPane.delete(pane);
      return;
    }

    if (/^Upstream proxy error\b/i.test(bodySnippet)) {
      const matchOrigin = /\((http:\/\/[^)]+)\)/.exec(bodySnippet);
      frameLoadErrorByPane.set(pane, {
        kind: 'proxy-error',
        status: 502,
        route: loadedRoute,
        upstream: (matchOrigin && matchOrigin[1]) || upstreamHealth.configuredOrigin || '',
        message: bodySnippet,
      });
      diagByFrame.delete(pane);
      renderDiagnostics();
      return;
    }

    try {
      const res = await fetch('/__review/status?path=' + encodeURIComponent(loadedRoute));
      if (res.ok) {
        const statusData = await res.json();
        if (statusData.proxy) {
          upstreamHealth = {
            configuredOrigin: statusData.proxy.configuredOrigin || upstreamHealth.configuredOrigin,
            activeOrigin: statusData.proxy.activeOrigin || upstreamHealth.activeOrigin,
            reachable: statusData.proxy.reachable,
            error: statusData.proxy.lastError || '',
          };
        }
        const rs = statusData.routeStatus;
        if (rs && rs.kind === 'proxy-error') {
          frameLoadErrorByPane.set(pane, {
            kind: 'proxy-error',
            status: rs.status || 502,
            route: loadedRoute,
            upstream: statusData.proxy?.configuredOrigin || rs.upstream || '',
            message: rs.message || '',
          });
          diagByFrame.delete(pane);
          renderDiagnostics();
          return;
        }
        if (statusData.proxy && statusData.proxy.reachable === false && !hasOverlayTag) {
          frameLoadErrorByPane.set(pane, {
            kind: 'proxy-error',
            status: 502,
            route: loadedRoute,
            upstream: statusData.proxy.configuredOrigin || statusData.proxy.activeOrigin || '',
            message: statusData.proxy.lastError || 'ECONNREFUSED',
          });
          diagByFrame.delete(pane);
          renderDiagnostics();
          return;
        }
        if (rs && Number(rs.status) >= 400) {
          frameLoadErrorByPane.set(pane, {
            kind: 'unavailable',
            status: Number(rs.status),
            route: loadedRoute,
            upstream: statusData.proxy?.activeOrigin || statusData.proxy?.configuredOrigin || '',
            message: rs.message || ('HTTP ' + rs.status),
          });
          diagByFrame.delete(pane);
          renderDiagnostics();
          return;
        }
      }
    } catch {}

    if (!hasOverlayTag && !diagByFrame.has(pane)) {
      frameLoadErrorByPane.set(pane, {
        kind: 'unavailable',
        status: 0,
        route: loadedRoute,
        upstream: upstreamHealth.activeOrigin || upstreamHealth.configuredOrigin || '',
        message: 'Preview overlay did not mount on this response.',
      });
      renderDiagnostics();
    }
  };

  const schedulePreviewFrameHealthCheck = (targetFrame) => {
    window.setTimeout(() => { void inspectPreviewFrameHealth(targetFrame); }, 90);
  };

  const renderDiagnostics = () => {
    const expectedPanes = dualMode ? ['desktop', 'phone'] : ['single'];
    const stageShowsPreview = viewMode !== 'site' && !roundCompareMode && !remixCompareMode && !compassMode;

    let activeFailure = null;
    if (upstreamHealth.reachable === false) {
      activeFailure = {
        kind: 'proxy-error',
        status: 502,
        route: lastPath || '/',
        upstream: upstreamHealth.configuredOrigin || upstreamHealth.activeOrigin || '',
        message: upstreamHealth.error || 'ECONNREFUSED',
      };
    }
    for (const pName of expectedPanes) {
      const candidateErr = frameLoadErrorByPane.get(pName);
      if (!candidateErr) continue;
      if (!activeFailure || (candidateErr.kind === 'proxy-error' && activeFailure.kind !== 'proxy-error')) {
        activeFailure = candidateErr;
      }
    }

    if (activeFailure) {
      const copy = formatFrameRecoveryCopy(activeFailure);
      diagBtn.dataset.level = 'error';
      diagBtn.dataset.diagState = activeFailure.kind;
      diagBtn.textContent = copy.badge;
      if (stageRecovery) {
        stageRecovery.hidden = !stageShowsPreview;
        if (stageRecoveryTitle) stageRecoveryTitle.textContent = copy.title;
        if (stageRecoveryDetail) stageRecoveryDetail.textContent = copy.detail;
      }
      diagList.innerHTML = '';
      const li = document.createElement('li');
      li.className = 'diag-item';
      li.dataset.code = activeFailure.kind;
      const head = document.createElement('div');
      head.className = 'diag-item__head';
      const titleWrap = document.createElement('div');
      titleWrap.className = 'diag-item__title';
      const lbl = document.createElement('span');
      lbl.className = 'diag-item__label';
      lbl.textContent = copy.title + '. ' + copy.detail;
      titleWrap.appendChild(lbl);
      head.appendChild(titleWrap);
      li.appendChild(head);
      diagList.appendChild(li);
      diagMeta.textContent = copy.title;
      return;
    }

    if (stageRecovery) stageRecovery.hidden = true;

    const reportedCount = expectedPanes.filter((pName) => diagByFrame.has(pName)).length;
    const allPanesReported = reportedCount === expectedPanes.length;
    if (reportedCount === 0) {
      diagBtn.dataset.level = 'connecting';
      diagBtn.dataset.diagState = 'connecting';
      diagBtn.textContent = 'Connecting';
      diagList.innerHTML = '<li><span class="size">Waiting for preview overlay to report checks...</span></li>';
      diagMeta.textContent = 'Connecting to ' + (lastPath || '/') + '...';
      return;
    }

    const rows = [];
    let worst = 'ok';
    const bump = (lvl) => {
      if (lvl === 'error') worst = 'error';
      else if (lvl === 'warn' && worst === 'ok') worst = 'warn';
    };
    for (const pName of expectedPanes) {
      const d = diagByFrame.get(pName);
      if (!d) continue;
      const pane = d.pane || d.frameName || pName;
      const paneIssues = Array.isArray(d.issues) ? d.issues : [];
      if ((d.overflowPx || 0) > 1) {
        const ovfIssue = paneIssues.find((iss) => iss.code === 'overflow');
        bump('error');
        rows.push({
          code: 'overflow',
          pane,
          selector: ovfIssue?.selector || '',
          label: ovfIssue?.label || ('Horizontal overflow +' + d.overflowPx + 'px'),
          val: '+' + d.overflowPx + 'px',
          lvl: 'error',
          pinText: '[' + pane + ' · overflow] Horizontal overflow +' + d.overflowPx + 'px at ' + (d.width || '') + 'px viewport',
        });
      }
      const brokenItems = paneIssues.filter((iss) => iss.code === 'broken-images' && iss.selector);
      if (brokenItems.length) {
        for (const bi of brokenItems) {
          bump('error');
          rows.push({
            code: 'broken-images',
            pane: bi.pane || pane,
            selector: bi.selector,
            label: bi.label,
            val: bi.detail || '0px',
            lvl: 'error',
            pinText: '[' + (bi.pane || pane) + ' · broken-images] ' + bi.label,
          });
        }
      } else if ((d.brokenImages || 0) > 0) {
        bump('error');
        rows.push({ code: 'broken-images', pane, selector: '', label: 'Broken images', val: String(d.brokenImages), lvl: 'error' });
      }
      if ((d.consoleErrors || 0) > 0) {
        bump('warn');
        rows.push({ code: 'console-errors', pane, selector: '', label: 'Console errors', val: String(d.consoleErrors), lvl: 'warn' });
      }
      if ((d.h1Lines || 0) > 4) {
        bump('warn');
        rows.push({
          code: 'h1-wrap',
          pane,
          selector: d.h1Selector || '',
          label: 'Heading wraps across ' + d.h1Lines + ' lines',
          val: d.h1Lines + ' lines',
          lvl: 'warn',
          pinText: '[' + pane + ' · h1-wrap] Primary heading wraps across ' + d.h1Lines + ' lines',
        });
      }
      if ((d.cls || 0) >= 0.1) {
        bump('warn');
        rows.push({ code: 'cls', pane, selector: '', label: 'Layout shift', val: 'CLS ' + d.cls, lvl: 'warn' });
      }
      const hasDocOverflow = (d.overflowPx || 0) > 1;
      for (const iss of paneIssues) {
        if ((iss.code === 'overflow' && hasDocOverflow) || iss.code === 'broken-images') continue;
        const lvl = iss.severity === 'error' ? 'error' : 'warn';
        const itemPane = iss.pane || pane;
        bump(lvl);
        rows.push({
          code: iss.code || 'check',
          pane: itemPane,
          selector: iss.selector || '',
          label: iss.label,
          val: iss.detail || iss.code || lvl,
          lvl,
          pinText: '[' + itemPane + ' · ' + (iss.code || 'check') + '] ' + iss.label,
        });
      }
      if (stressPreset !== 'real' && Array.isArray(d.stressIssues)) {
        const hasOverflowIssue = hasDocOverflow || paneIssues.some((iss) => iss.code === 'overflow');
        for (const si of d.stressIssues.slice(0, 4)) {
          if (si.code === 'overflow' && hasOverflowIssue) continue;
          const itemPane = si.pane || pane;
          bump('warn');
          rows.push({
            code: si.code || 'stress',
            pane: itemPane,
            selector: si.selector || '',
            label: si.label,
            val: d.stressPreset || stressPreset,
            lvl: 'warn',
            pinText: '[' + itemPane + ' · ' + (si.code || 'stress') + '] ' + si.label,
          });
        }
      }
    }
    const routeFindings = (importedDiagnostics?.findings || []).filter((f) => !f.route || f.route === '*' || normDiagRoute(f.route) === normDiagRoute(lastPath));
    for (const f of routeFindings.slice(0, 12)) {
      const lvl = f.severity === 'error' ? 'error' : 'warn';
      if (reviewMode === 'harden' || lvl === 'error') bump(lvl);
      rows.push({
        code: f.rule || 'audit',
        pane: f.viewport && Number(f.viewport) <= 480 ? 'phone' : 'desktop',
        route: f.route || lastPath || '/',
        selector: f.selector || '',
        label: '[' + (f.source || 'audit') + '] ' + (f.message || f.rule),
        val: f.rule || lvl,
        lvl,
        pinText: '[' + (f.source || 'audit') + ' · ' + (f.rule || 'check') + '] ' + (f.message || f.rule),
      });
    }
    if (!allPanesReported && worst === 'ok') {
      diagBtn.dataset.level = 'connecting';
      diagBtn.dataset.diagState = 'connecting';
      diagBtn.textContent = 'Connecting';
      diagList.innerHTML = '<li><span class="size">Waiting for all panes to report checks...</span></li>';
      diagMeta.textContent = 'Connecting to ' + (lastPath || '/') + '...';
      return;
    }
    diagBtn.dataset.diagState = 'ready';
    diagBtn.dataset.level = worst;
    diagBtn.textContent = worst === 'ok'
      ? (reviewMode === 'explore' ? 'Explore' : 'Checks OK')
      : (worst === 'error' ? rows.length + ' issue' + (rows.length === 1 ? '' : 's') : rows.length + ' warning' + (rows.length === 1 ? '' : 's'));
    diagList.innerHTML = '';
    if (!rows.length) {
      diagList.innerHTML = '<li><span class="ok">No overflow, clipped text, broken images, or console errors.</span></li>';
    } else {
      for (const r of rows) {
        const li = document.createElement('li');
        li.className = 'diag-item';
        if (r.code) li.dataset.code = r.code;
        if (r.pane) li.dataset.pane = r.pane;
        if (r.selector) li.dataset.selector = r.selector;

        const top = document.createElement('div');
        top.className = 'diag-item__head';

        const left = document.createElement('div');
        left.className = 'diag-item__title';
        if (r.pane) {
          const pb = document.createElement('span');
          pb.className = 'diag-pane';
          pb.textContent = r.pane;
          left.appendChild(pb);
        }
        const lbl = document.createElement('span');
        lbl.className = 'diag-item__label';
        lbl.textContent = r.label;
        left.appendChild(lbl);

        const val = document.createElement('span');
        val.className = 'size diag-item__val';
        val.style.color = r.lvl === 'error' ? '#fca5a5' : '#fcd34d';
        val.textContent = r.val;

        top.append(left, val);
        li.appendChild(top);

        if (r.selector) {
          const foot = document.createElement('div');
          foot.className = 'diag-item__foot';

          const selEl = document.createElement('code');
          selEl.className = 'diag-item__sel';
          selEl.textContent = r.selector;
          selEl.title = r.selector;

          const acts = document.createElement('div');
          acts.className = 'diag-item__actions';

          const jumpBtn = document.createElement('button');
          jumpBtn.type = 'button';
          jumpBtn.className = 'btn btn--sm btn--ghost';
          jumpBtn.dataset.diagAct = 'jump';
          jumpBtn.textContent = 'Jump';
          jumpBtn.addEventListener('click', () => {
            if (dualMode && (r.pane === 'desktop' || r.pane === 'phone')) setActivePane(r.pane);
            const target = frameForDiagPane(r.pane);
            postToFrame(target, { type: 'baseline-review:cmd', action: 'jump-section', selector: r.selector, label: r.label });
          });

          const pinBtn = document.createElement('button');
          pinBtn.type = 'button';
          pinBtn.className = 'btn btn--sm btn--primary';
          pinBtn.dataset.diagAct = 'pin';
          pinBtn.textContent = 'Pin';
          pinBtn.addEventListener('click', () => {
            if (dualMode && (r.pane === 'desktop' || r.pane === 'phone')) setActivePane(r.pane);
            const target = frameForDiagPane(r.pane);
            closePops();
            postToFrame(target, {
              type: 'baseline-review:cmd',
              action: 'pin-diagnostic',
              selector: r.selector,
              text: r.pinText || r.label,
              code: r.code || '',
            });
          });

          acts.append(jumpBtn, pinBtn);
          foot.append(selEl, acts);
          li.appendChild(foot);
        } else {
          const foot = document.createElement('div');
          foot.className = 'diag-item__foot';

          const routeEl = document.createElement('code');
          routeEl.className = 'diag-item__sel';
          routeEl.textContent = r.route || lastPath || '/';

          const acts = document.createElement('div');
          acts.className = 'diag-item__actions';

          const pinRouteBtn = document.createElement('button');
          pinRouteBtn.type = 'button';
          pinRouteBtn.className = 'btn btn--sm btn--primary';
          pinRouteBtn.dataset.diagAct = 'pin-route';
          pinRouteBtn.textContent = 'Pin route note';
          pinRouteBtn.addEventListener('click', () => {
            if (dualMode && (r.pane === 'desktop' || r.pane === 'phone')) setActivePane(r.pane);
            const target = frameForDiagPane(r.pane);
            closePops();
            postToFrame(target, {
              type: 'baseline-review:cmd',
              action: 'pin-diagnostic',
              selector: 'main',
              text: r.pinText || r.label,
              code: r.code || '',
            });
          });

          acts.appendChild(pinRouteBtn);
          foot.append(routeEl, acts);
          li.appendChild(foot);
        }
        diagList.appendChild(li);
      }
    }
    const stressTag = stressPreset !== 'real' ? ' · Stress: ' + (STRESS_LABELS[stressPreset] || stressPreset) : '';
    const auditTag = routeFindings.length ? ' · ' + routeFindings.length + ' imported' : '';
    diagMeta.textContent = 'Checked ' + diagByFrame.size + ' pane(s) at ' + lastPath + stressTag + auditTag;
  };
  loadImportedDiagnostics();
