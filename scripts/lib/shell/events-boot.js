  const syncDualPeerToRoute = (originFrame, nextRoute) => {
    if (!dualMode) return;
    const norm = normalizeFrameRoute(nextRoute);
    if (!norm) return;
    const peer = originFrame === dualDeskFrame
      ? dualPhoneFrame
      : (originFrame === dualPhoneFrame ? dualDeskFrame : null);
    if (!peer) return;
    const hasInFlightMismatch = Boolean(peerSync && peerSync.frame === peer && peerSync.route !== norm);
    if (!hasInFlightMismatch && frameMatchesPath(peer, norm)) {
      if (peerSync && peerSync.frame === peer && peerSync.route === norm) peerSync = null;
      return;
    }
    peerSync = { frame: peer, route: norm, at: Date.now() };
    peer.src = norm;
  };

  const reconcileFrameRoute = (srcFrame, rawRoute, { fromReady = false } = {}) => {
    const incoming = normalizeFrameRoute(rawRoute);
    if (!incoming) return { accepted: false, targetRoute: '', changed: false };
    if (peerSync && (Date.now() - peerSync.at) < 8000) {
      if (srcFrame === peerSync.frame) {
        if (fromReady && incoming === peerSync.route) peerSync = null;
        else return { accepted: false, targetRoute: peerSync.route, changed: false };
      }
    } else if (peerSync) {
      peerSync = null;
    }
    const navStillPending = Boolean(pendingNavTarget && (Date.now() - pendingNavAt) < 8000);
    if (navStillPending) {
      if (incoming === pendingNavTarget) {
        if (srcFrame) pendingNavAligned.add(srcFrame);
        const allAligned = dualMode
          ? (pendingNavAligned.has(dualDeskFrame) && pendingNavAligned.has(dualPhoneFrame))
          : true;
        const settledTarget = pendingNavTarget;
        if (allAligned) {
          pendingNavTarget = null;
          pendingNavAligned.clear();
        }
        return { accepted: true, targetRoute: settledTarget, changed: false, fromPending: true };
      }
      if (srcFrame && pendingNavAligned.has(srcFrame)) {
        pendingNavTarget = null;
        pendingNavAligned.clear();
      } else {
        return { accepted: false, targetRoute: pendingNavTarget, changed: false };
      }
    } else if (pendingNavTarget) {
      pendingNavTarget = null;
      pendingNavAligned.clear();
    }
    const changed = incoming !== normalizeFrameRoute(lastPath);
    return { accepted: true, targetRoute: incoming, changed, fromPending: false };
  };

  window.addEventListener('message', (event) => {
    if (event.origin !== window.location.origin) return;
    const data = event.data;
    const protoCheck = validateOverlayMessage(data);
    if (!protoCheck.ok) {
      if (!protoCheck.ignored) recordProtocolRejection('shell-recv', data, protoCheck.reason);
      return;
    }
    for (const [cFrame, cMeta] of compassFrames.entries()) {
      if (cFrame.contentWindow === event.source) {
        if (data.type === 'baseline-review:overlay-ready') {
          if (typeof cMeta.init === 'function') cMeta.init();
        }
        return;
      }
    }
    for (const [cmpFrame, meta] of remixCompareFrames.entries()) {
      if (cmpFrame.contentWindow === event.source) {
        if (data.type === 'baseline-review:overlay-ready') {
          meta.initialized = false;
          if (typeof meta.init === 'function') meta.init();
        }
        return;
      }
    }
    const siteFrame = allSiteFrames().find((f) => f.contentWindow === event.source);
    if (siteFrame) {
      const rPath = siteFrameToRoute.get(siteFrame) || data.route || '/';
      if (data.type === 'baseline-review:overlay-ready') {
        postToFrame(siteFrame, { type: 'baseline-review:shell-ready', pane: Number(siteFrame.parentElement?.dataset?.vw) === 390 ? 'phone' : 'desktop' });
        if (stressPreset !== 'real') postToFrame(siteFrame, { type: 'baseline-review:cmd', action: 'set-stress', preset: stressPreset });
        if (hasAnyLiveMood()) postToFrame(siteFrame, { type: 'baseline-review:cmd', action: 'apply-mood', mood: effectiveMoodPayload() });
        replayRootTunerEditsToFrame(siteFrame);
        for (const [rid, vkey] of selectedByRemix.entries()) {
          if (vkey && isMountableVariant(rid, vkey)) {
            postToFrame(siteFrame, { type: 'baseline-review:cmd', action: 'set-variant', remixId: rid, key: vkey });
          }
        }
      } else if (data.type === 'baseline-review:diagnostics') {
        siteDiagByRoute.set(rPath, data);
        updateSiteCardBadges(rPath);
      }
      return;
    }
    if (roundFrameAfter && event.source === roundFrameAfter.contentWindow) {
      if (data.type === 'baseline-review:overlay-ready') {
        syncRoundAfterLiveState();
      } else if (data.type === 'baseline-review:variant-status') {
        if (data.remixId) roundAfterPendingVariants.delete(data.remixId);
        if (roundCompareMode && roundAfterPendingVariants.size === 0) {
          applyRoundAfterPostVariantState();
        }
      }
      return;
    }
    const srcFrame = allPreviewFrames().find((f) => f.contentWindow === event.source);
    const frameName = srcFrame === dualPhoneFrame ? 'phone' : (srcFrame === dualDeskFrame ? 'desktop' : 'single');
    if (data.type === 'baseline-review:overlay-ready') {
      let readyHttpStatus = 200;
      try { readyHttpStatus = Number(srcFrame?.contentWindow?.__BR_HTTP_STATUS__) || 200; } catch {}
      if (readyHttpStatus >= 400) {
        frameLoadErrorByPane.set(frameName, {
          kind: readyHttpStatus === 502 || readyHttpStatus === 504 ? 'proxy-error' : 'unavailable',
          status: readyHttpStatus,
          route: data.route || lastPath || '/',
          upstream: upstreamHealth.configuredOrigin || upstreamHealth.activeOrigin || '',
          message: 'HTTP ' + readyHttpStatus,
        });
        diagByFrame.delete(frameName);
        renderDiagnostics();
      } else {
        frameLoadErrorByPane.delete(frameName);
      }
      postToFrame(srcFrame, { type: 'baseline-review:shell-ready', pane: frameName });
      if (lastStore) postToFrame(srcFrame, { type: 'baseline-review:cmd', action: 'apply-store', store: lastStore });
      if (stressPreset !== 'real') postToFrame(srcFrame, { type: 'baseline-review:cmd', action: 'set-stress', preset: stressPreset });
      if (hasAnyLiveMood()) postToFrame(srcFrame, { type: 'baseline-review:cmd', action: 'apply-mood', mood: effectiveMoodPayload() });
      replayRootTunerEditsToFrame(srcFrame);
      if (scrubberMotionSpeed !== 1) postToFrame(srcFrame, { type: 'baseline-review:cmd', action: 'motion-speed', speed: scrubberMotionSpeed });
      if (focalState && (!focalState.route || focalState.route === (data.route || lastPath || '/'))) {
        postToFrame(srcFrame, {
          type: 'baseline-review:cmd',
          action: 'apply-focal',
          selector: focalState.selector,
          hostSelector: focalState.hostSelector || '',
          src: focalState.src || '',
          resolvedSrc: focalState.resolvedSrc || '',
          imgIndex: focalState.imgIndex,
          x: focalState.x,
          y: focalState.y,
          focus: focalState.x + '% ' + focalState.y + '%',
        });
      }
      const activeSet = new Set(dualMode ? [dualDeskFrame, dualPhoneFrame] : [activeFrame()]);
      syncActiveToolsToFrame(srcFrame, { active: activeSet.has(srcFrame) });
      syncVariantSelectionToFrames(srcFrame);
      if (srcFrame === primaryStripFrame()) pushVariantTargets();
      const readyRoute = normalizeFrameRoute(data.route);
      if (readyRoute) {
        const res = reconcileFrameRoute(srcFrame, readyRoute, { fromReady: true });
        if (res.accepted) {
          lastPath = res.targetRoute;
          label.textContent = lastPath;
          syncUrl(lastPath);
          if (res.changed) {
            stopScrubberPlay();
            diagByFrame.delete(frameName);
            diagByFrame.delete(frameName === 'desktop' ? 'phone' : 'desktop');
            renderDiagnostics();
            syncDualPeerToRoute(srcFrame, res.targetRoute);
          }
          renderVariantBar();
        }
      }
      if (srcFrame === activeFrame()) {
        postToFrame(srcFrame, { type: 'baseline-review:cmd', action: 'read-sections' });
        if (activeTab === 'design') {
          postToFrame(srcFrame, { type: 'baseline-review:cmd', action: 'read-mood' });
          postToFrame(srcFrame, { type: 'baseline-review:cmd', action: 'read-tuner' });
        }
      }
      return;
    }
    if (data.type === 'baseline-review:state') {
      const isVisiblePane = dualMode
        ? (srcFrame === dualDeskFrame || srcFrame === dualPhoneFrame)
        : (srcFrame === activeFrame());
      if (isVisiblePane) {
        if (data.route && data.route.startsWith('/') && data.route !== lastPath) {
          const res = reconcileFrameRoute(srcFrame, data.route, { fromReady: false });
          if (res.accepted && res.changed) {
            stopScrubberPlay();
            lastPath = res.targetRoute;
            label.textContent = res.targetRoute;
            syncUrl(res.targetRoute);
            diagByFrame.delete(frameName);
            diagByFrame.delete(frameName === 'desktop' ? 'phone' : 'desktop');
            renderDiagnostics();
            syncDualPeerToRoute(srcFrame, res.targetRoute);
            syncVariantSelectionToFrames(srcFrame);
            renderVariantBar();
            if (focalState && focalState.route && normalizeFrameRoute(focalState.route) !== res.targetRoute) {
              closeFocalInspector({ resetStyles: false });
            }
            postToFrame(srcFrame, { type: 'baseline-review:cmd', action: 'read-sections' });
            postToFrame(srcFrame, { type: 'baseline-review:cmd', action: 'run-diagnostics' });
            if (srcFrame === activeFrame() && activeTab === 'design') {
              postToFrame(srcFrame, { type: 'baseline-review:cmd', action: 'read-mood' });
              postToFrame(srcFrame, { type: 'baseline-review:cmd', action: 'read-tuner' });
            }
            if (srcFrame === primaryStripFrame()) pushVariantTargets();
          }
        } else if (data.route && data.route.startsWith('/') && pendingNavTarget) {
          reconcileFrameRoute(srcFrame, data.route, { fromReady: false });
        }
        if (srcFrame === activeFrame()) applyDockState(data);
      }
      return;
    }
    if (data.type === 'baseline-review:open-rail' && data.tab) {
      selectTab(data.tab);
      if (data.focusSend) window.setTimeout(() => sendMark.focus(), 50);
      return;
    }
    if (data.type === 'baseline-review:diagnostics') {
      const expectedFrames = dualMode ? [dualDeskFrame, dualPhoneFrame] : [activeFrame()];
      if (srcFrame && !expectedFrames.includes(srcFrame)) return;
      let diagHttpStatus = 200;
      try { diagHttpStatus = Number(srcFrame?.contentWindow?.__BR_HTTP_STATUS__) || 200; } catch {}
      if (diagHttpStatus >= 400) {
        frameLoadErrorByPane.set(frameName, {
          kind: diagHttpStatus === 502 || diagHttpStatus === 504 ? 'proxy-error' : 'unavailable',
          status: diagHttpStatus,
          route: data.route || lastPath || '/',
          upstream: upstreamHealth.configuredOrigin || upstreamHealth.activeOrigin || '',
          message: 'HTTP ' + diagHttpStatus,
        });
        diagByFrame.delete(frameName);
        renderDiagnostics();
        return;
      }
      frameLoadErrorByPane.delete(frameName);
      diagByFrame.set(frameName, { ...data, frameName });
      if (data.route) {
        const matching = Array.from(diagByFrame.values()).filter((entry) => entry.route === data.route);
        if (matching.length > 1) {
          const merged = {
            ...data,
            overflowPx: Math.max(...matching.map((m) => m.overflowPx || 0)),
            brokenImages: matching.reduce((sum, m) => sum + (m.brokenImages || 0), 0),
            consoleErrors: Math.max(...matching.map((m) => m.consoleErrors || 0)),
            h1Lines: Math.max(...matching.map((m) => m.h1Lines || 0)),
            cls: Math.max(...matching.map((m) => m.cls || 0)),
            issues: matching.flatMap((m) => (Array.isArray(m.issues) ? m.issues : [])),
            stressIssues: matching.flatMap((m) => (Array.isArray(m.stressIssues) ? m.stressIssues : [])),
          };
          siteDiagByRoute.set(data.route, merged);
        } else {
          siteDiagByRoute.set(data.route, data);
        }
        if (viewMode === 'site') updateSiteCardBadges(data.route);
      }
      renderDiagnostics();
      return;
    }
    if (data.type === 'baseline-review:mood-data') {
      if (srcFrame && srcFrame !== activeFrame()) return;
      if (data.scaleTokens && typeof data.scaleTokens === 'object') {
        scaleTokens = {
          spacing: Array.isArray(data.scaleTokens.spacing) ? data.scaleTokens.spacing : [],
          text: Array.isArray(data.scaleTokens.text) ? data.scaleTokens.text : [],
          radius: Array.isArray(data.scaleTokens.radius) ? data.scaleTokens.radius : [],
        };
      }
      if (typeof data.displayBasePx === 'number') {
        moodBaseline.displayBasePx = data.displayBasePx;
        if (!moodBaselineFrozen) moodInitialBaseline.displayBasePx = data.displayBasePx;
      }
      if (typeof data.rhythmBasePx === 'number') {
        moodBaseline.rhythmBasePx = data.rhythmBasePx;
        if (!moodBaselineFrozen) moodInitialBaseline.rhythmBasePx = data.rhythmBasePx;
      }
      if (data.colors && typeof data.colors === 'object') {
        if (!hasAnyLiveMood() && !moodBaselineFrozen) {
          moodInitialBaseline.colors = { ...data.colors };
          moodInitialBaseline.radiusPx = typeof data.radiusPx === 'number' ? data.radiusPx : null;
          moodBaseline.colors = { ...data.colors };
          moodBaseline.radiusPx = typeof data.radiusPx === 'number' ? data.radiusPx : null;
        }
        if (moodBaseline.radiusPx !== null && moodState.radiusPx === null) {
          moodRadius.value = String(moodBaseline.radiusPx);
          moodRadiusVal.textContent = moodBaseline.radiusPx + 'px';
        }
        renderMoodColors();
        renderMoodContrast();
      }
      updateAllSnapHints();
      return;
    }
    if (data.type === 'baseline-review:tuner-data') {
      if (data.picked && dualMode && srcFrame) {
        if (srcFrame === dualPhoneFrame && activePane !== 'phone') setActivePane('phone');
        else if (srcFrame === dualDeskFrame && activePane !== 'desktop') setActivePane('desktop');
      }
      if (!srcFrame || srcFrame !== activeFrame()) return;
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
      const incomingChanges = Array.isArray(data.changes) ? data.changes : [];
      if (incomingChanges.length) {
        tunerChanges = incomingChanges;
      } else {
        const preservedRoot = (tunerChanges || []).filter((tc) => tc && tc.target === ':root');
        if (preservedRoot.length) {
          tunerChanges = preservedRoot;
          const targets = dualMode ? [dualDeskFrame, dualPhoneFrame] : [srcFrame];
          for (const tf of targets) replayRootTunerEditsToFrame(tf);
        } else {
          tunerChanges = [];
        }
      }
      if (data.scaleTokens && typeof data.scaleTokens === 'object') {
        scaleTokens = {
          spacing: Array.isArray(data.scaleTokens.spacing) ? data.scaleTokens.spacing : [],
          text: Array.isArray(data.scaleTokens.text) ? data.scaleTokens.text : [],
          radius: Array.isArray(data.scaleTokens.radius) ? data.scaleTokens.radius : [],
        };
      }
      if (data.picked) {
        disarmTunePick({ clearHint: true, excludeFrame: srcFrame });
        if (!data.hasFocalImage && focalState) closeFocalInspector({ resetStyles: false });
      } else if (data.tunePickMode === true) {
        if (activeTab === 'design' && railOpen) {
          tunePickBtn.setAttribute('aria-pressed', 'true');
        } else {
          postToFrame(srcFrame, { type: 'baseline-review:cmd', action: 'tune-pick', enabled: false });
          postToFrame(srcFrame, { type: 'baseline-review:cmd', action: 'clear-highlight' });
        }
      }
      const activeIsRange = document.activeElement?.tagName === 'INPUT' && document.activeElement.type === 'range';
      const keepElementSlider = (document.body.dataset.draggingRange === 'true' || activeIsRange) && tuneElWrap.contains(document.activeElement);
      if (!keepElementSlider) {
        if (data.element && Array.isArray(data.element.controls) && data.element.controls.length) {
          renderTunerGroup(tuneElWrap, data.element.label || data.element.selector, data.element.controls);
        } else {
          elementSnapUpdaters = [];
          tuneElWrap.innerHTML = TUNE_EL_EMPTY_HTML;
        }
      }
      const activeIsRootControl = document.activeElement && tuneRootWrap.contains(document.activeElement)
        && ((document.activeElement.tagName === 'INPUT' && document.activeElement.type === 'range') || document.activeElement.tagName === 'SELECT');
      const keepRootSlider = (document.body.dataset.draggingRange === 'true' && tuneRootWrap.contains(document.activeElement)) || activeIsRootControl;
      if (!keepRootSlider) {
        const combinedRoot = [...(Array.isArray(data.controls) ? data.controls : []), ...(Array.isArray(data.rootTokens) ? data.rootTokens : [])];
        renderTunerGroup(tuneRootWrap, combinedRoot.length ? 'Spacing & layout tokens' : '', combinedRoot);
      }
      updateAllSnapHints();
      renderSendManifest();
      return;
    }
    if (data.type === 'baseline-review:focal-data' && data.selector) {
      if (dualMode && srcFrame) {
        if (srcFrame === dualPhoneFrame && activePane !== 'phone') setActivePane('phone');
        else if (srcFrame === dualDeskFrame && activePane !== 'desktop') setActivePane('desktop');
      }
      disarmFocalPick();
      disarmTunePick();
      focalState = {
        selector: data.selector,
        hostSelector: data.hostSelector || '',
        label: data.label || data.component || data.selector,
        component: data.component || 'img',
        src: data.src || '',
        resolvedSrc: data.resolvedSrc || data.src || '',
        imgIndex: Number.isInteger(data.imgIndex) ? data.imgIndex : -1,
        objectFit: data.objectFit || 'cover',
        naturalWidth: data.naturalWidth || 0,
        naturalHeight: data.naturalHeight || 0,
        x: Number.isFinite(Number(data.x)) ? Number(data.x) : 50,
        y: Number.isFinite(Number(data.y)) ? Number(data.y) : 50,
        beforeFocus: data.beforeFocus || '50% 50%',
        box: data.box,
        source: data.source,
        sectionSelector: data.sectionSelector,
        sectionLabel: data.sectionLabel,
        route: data.route || lastPath || '/',
      };
      focalContrastByPane.clear();
      focalContrastByPane.set(data.pane || frameName, { contrast: data.contrast, viewport: data.viewport });
      selectTab('design');
      renderFocalInspector();
      window.requestAnimationFrame(() => {
        try { focalCard?.scrollIntoView({ block: 'start' }); } catch {}
      });
      // Immediately sync live focal reticle & real-pixel contrast across sibling Dual pane too.
      if (dualMode) {
        broadcastFocalUpdate(focalState.x, focalState.y, { excludeFrame: srcFrame });
      }
      return;
    }
    if (data.type === 'baseline-review:focal-move' && focalState) {
      broadcastFocalUpdate(data.x, data.y, { excludeFrame: srcFrame });
      return;
    }
    if (data.type === 'baseline-review:focal-contrast' && focalState) {
      focalContrastByPane.set(data.pane || frameName, { contrast: data.contrast, viewport: data.viewport });
      renderFocalContrast();
      return;
    }
    if (data.type === 'baseline-review:focal-cancel') {
      if (data.reason === 'escape-active') closeFocalInspector({ resetStyles: false });
      else if (data.reason === 'disconnected') {
        const matchesActive = focalState && (
          !data.selector
          || focalState.selector === data.selector
          || (Number.isInteger(data.imgIndex) && data.imgIndex >= 0 && focalState.imgIndex === data.imgIndex)
          || (data.src && focalState.src === data.src)
        );
        if (matchesActive) {
          closeFocalInspector({ resetStyles: false });
        }
      } else disarmFocalPick();
      return;
    }
    if (data.type === 'baseline-review:sections' && Array.isArray(data.sections)) {
      if (srcFrame === activeFrame()) {
        orderBaseline = data.sections.map((s) => ({ selector: String(s.selector || ''), label: String(s.label || s.selector || '') })).filter((s) => s.selector);
        orderCurrent = orderBaseline.slice();
        renderOrderList();
        scrubberSections = data.sections
          .map((s) => ({
            selector: String(s.selector || ''),
            label: String(s.label || s.selector || ''),
            topPx: Number.isFinite(Number(s.topPx)) ? Number(s.topPx) : 0,
            ratio: Number.isFinite(Number(s.ratio)) ? Number(s.ratio) : 0,
          }))
          .filter((s) => s.selector);
        renderScrubberMarkers();
      }
      return;
    }
    if (data.type === 'baseline-review:motion-info') {
      const infoRoute = normalizeFrameRoute(data.route);
      if (infoRoute && infoRoute !== normalizeFrameRoute(lastPath)) return;
      if (data.hasMotionRuntime || data.hasMotionTokens) {
        frameMotionDetected = true;
      } else if (srcFrame === activeFrame()) {
        frameMotionDetected = false;
      }
      if (srcFrame && pendingScrubPct !== null && pendingScrubFrames.has(srcFrame)) {
        pendingScrubFrames.delete(srcFrame);
        const jumpTo = pendingScrubPct;
        if (pendingScrubFrames.size === 0) pendingScrubPct = null;
        const ratio = Math.max(0, Math.min(1, jumpTo / 100));
        const time = Math.round(jumpTo * 0.06 * 1000) / 1000;
        postToFrame(srcFrame, { type: 'baseline-review:cmd', action: 'scroll-ratio', ratio, time });
        if (srcFrame === activeFrame()) {
          scrubberPct = Math.max(0, Math.min(100, Math.round(Number(jumpTo) * 10) / 10));
          syncScrubberDisplay();
        }
      }
      const hasLiveViewport = Number(data.viewport?.width) > 0 && Number(data.viewport?.height) > 0;
      const pageStageActive = viewMode === 'page' && !compassMode && !remixCompareMode && !roundCompareMode;
      if (srcFrame === activeFrame() && hasLiveViewport && pageStageActive) {
        scrubberMotionInfoLoaded = true;
        if (Number.isFinite(Number(data.maxScrollY))) scrubberMaxScrollY = Number(data.maxScrollY);
        scrubberViewport = data.viewport;
        if (typeof data.motionPaused === 'boolean') scrubberMotionPaused = data.motionPaused;
        if (Array.isArray(data.sections) && data.sections.length) {
          scrubberSections = data.sections
            .map((s) => ({
              selector: String(s.selector || ''),
              label: String(s.label || s.selector || ''),
              topPx: Number.isFinite(Number(s.topPx)) ? Number(s.topPx) : 0,
              ratio: Number.isFinite(Number(s.ratio)) ? Number(s.ratio) : 0,
            }))
            .filter((s) => s.selector);
          renderScrubberMarkers();
        }
        if (pendingScrubPct !== null && pendingScrubFrames.size === 0) {
          const jumpTo = pendingScrubPct;
          pendingScrubPct = null;
          scrubToPercent(jumpTo, { broadcast: true });
        } else if (pendingScrubPct === null && Number.isFinite(Number(data.ratio)) && !scrubberPlayRaf) {
          scrubberPct = Math.max(0, Math.min(100, Math.round(Number(data.ratio) * 1000) / 10));
          syncScrubberDisplay();
        }
      }
      syncMotionScrubberVisibility();
      return;
    }
    if (data.type === 'baseline-review:section-dna' && data.payload && data.payload.selector) {
      fetch('/__review/settled', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          ...data.payload,
          ...(hasAnyLiveMood() ? { captureMood: effectiveMoodPayload() } : {}),
        }),
      }).then(async (res) => {
        if (!res.ok) return;
        const result = await res.json();
        if (result.settled?.id) activeSettledId = result.settled.id;
        if (result.store) renderNotes(result.store);
      }).catch(() => {});
      return;
    }
    if (data.type === 'baseline-review:remix-target' && data.selector) {
      if (dualMode && srcFrame) {
        if (srcFrame === dualPhoneFrame && activePane !== 'phone') setActivePane('phone');
        else if (srcFrame === dualDeskFrame && activePane !== 'desktop') setActivePane('desktop');
      }
      remixTarget = data;
      remixSourceFrame = srcFrame || activeFrame();
      remixTitle.textContent = 'Remix ' + (data.scopeMode || 'section') + ': ' + (data.label || data.selector);
      remixScopeSec.setAttribute('aria-pressed', String(data.scopeMode === 'section'));
      remixScopeBlk.setAttribute('aria-pressed', String(data.scopeMode === 'block'));
      remixParent.disabled = !data.canParent;
      remixInner.disabled = !data.canInner;
      remixComposer.hidden = false;
      selectTab('remix');
      syncRemixEmpty();
      return;
    }
    if (data.type === 'baseline-review:copy-applied' && data.selector && typeof data.after === 'string') {
      for (const f of allPreviewFrames()) {
        if (f !== srcFrame) postToFrame(f, { type: 'baseline-review:cmd', action: 'apply-copy-preview', selector: data.selector, text: data.after });
      }
      return;
    }
    if (data.type === 'baseline-review:copy-editing') {
      iframeCopyEditing = Boolean(data.active);
      return;
    }
    if (data.type === 'baseline-review:shortcut' && data.key) {
      if (iframeCopyEditing && data.key !== 'Escape') return;
      runShellShortcut(data.key);
      return;
    }
    if (data.type === 'baseline-review:comment-draft' && data.draft) {
      if (dualMode && srcFrame) {
        if (srcFrame === dualPhoneFrame && activePane !== 'phone') setActivePane('phone');
        else if (srcFrame === dualDeskFrame && activePane !== 'desktop') setActivePane('desktop');
      }
      currentDraft = data.draft;
      draftSourceFrame = srcFrame || activeFrame();
      for (const cmd of ['pick', 'remix', 'copy-edit']) {
        for (const f of allPreviewFrames()) postToFrame(f, { type: 'baseline-review:cmd', action: cmd, enabled: false });
        const ob = document.querySelector('[data-cmd="' + cmd + '"]');
        if (ob) ob.setAttribute('aria-pressed', 'false');
      }
      syncRemixEmpty();
      setModeHint('');
      commentTarget.textContent = data.title || data.draft.selector || '';
      commentText.value = typeof data.prefillText === 'string' ? data.prefillText : '';
      syncCmsToggles();
      commentComposer.hidden = false;
      selectTab('notes');
      window.setTimeout(() => commentText.focus(), 40);
      return;
    }
    if (data.type === 'baseline-review:variant-status') {
      if (data.notFound && data.remixId) {
        selectedByRemix.delete(data.remixId);
        if (data.remixId === activeRemixId) {
          activeVariantKey = null;
          variantWarn.hidden = true;
        }
        loadVariants();
        return;
      }
      if (data.remixId === activeRemixId) variantWarn.hidden = !data.missing;
      return;
    }
    if (data.type === 'baseline-review:variant-rects' && srcFrame === primaryStripFrame() && Array.isArray(data.rects)) {
      lastVariantRects = new Map(data.rects.map((it) => [it.remixId, it]));
      renderStagingStrips();
      return;
    }
    if (data.type === 'baseline-review:outline') {
      if (!srcFrame || srcFrame !== activeFrame()) return;
      latestRouteOutline = {
        route: data.route || '',
        headings: Array.isArray(data.headings) ? data.headings : [],
        controls: Array.isArray(data.controls) ? data.controls : [],
      };
      if (harnessContent) renderHarnessContext(reviewContext);
      return;
    }
    if (data.type === 'baseline-review:scroll' && typeof data.ratio === 'number') {
      if (srcFrame === activeFrame() && !scrubberPlayRaf) {
        scrubberPct = Math.max(0, Math.min(100, Math.round(Math.max(0, Math.min(1, data.ratio)) * 1000) / 10));
        syncScrubberDisplay();
      }
      if (dualMode && syncScroll) {
        const peer = srcFrame === dualDeskFrame ? dualPhoneFrame : (srcFrame === dualPhoneFrame ? dualDeskFrame : null);
        if (peer) postToFrame(peer, { type: 'baseline-review:cmd', action: 'scroll-ratio', ratio: data.ratio });
      }
    }
  });

  for (const f of allPreviewFrames()) {
    f.addEventListener('load', () => {
      const paneName = f === dualPhoneFrame ? 'phone' : (f === dualDeskFrame ? 'desktop' : 'single');
      postToFrame(f, { type: 'baseline-review:shell-ready', pane: paneName });
      const loadedRoute = readLoadedFrameRoute(f);
      if (loadedRoute) {
        const res = reconcileFrameRoute(f, loadedRoute);
        if (res.accepted) {
          lastPath = res.targetRoute;
          syncUrl(res.targetRoute);
          if (res.changed) {
            syncDualPeerToRoute(f, res.targetRoute);
            renderVariantBar();
          }
        } else if (res.targetRoute) {
          syncUrl(res.targetRoute);
        }
      } else {
        syncUrl(lastPath);
      }
      syncFit();
    });
  }

  label.addEventListener('click', () => {
    const open = routePop.hidden;
    closePops();
    routePop.hidden = !open;
    label.setAttribute('aria-expanded', String(open));
    if (open) { routeInput.value = lastPath; loadRoutes(); }
  });
  routeSearch.addEventListener('input', () => renderRouteList(routeSearch.value));
  routeForm.addEventListener('submit', (e) => { e.preventDefault(); navigateRoute(routeInput.value || '/'); });
  diagBtn.addEventListener('click', () => {
    const open = diagPop.hidden;
    closePops();
    diagPop.hidden = !open;
    diagBtn.setAttribute('aria-expanded', String(open));
    if (open) {
      const targets = dualMode ? [dualDeskFrame, dualPhoneFrame] : [activeFrame()];
      for (const t of targets) postToFrame(t, { type: 'baseline-review:cmd', action: 'run-diagnostics' });
    }
  });
  inspectBtn.addEventListener('click', () => {
    const open = inspectPop.hidden;
    closePops();
    inspectPop.hidden = !open;
    inspectBtn.setAttribute('aria-expanded', String(open));
  });
  dockSend.addEventListener('click', () => {
    selectTab('notes');
    renderSendManifest();
    window.setTimeout(() => {
      const sc = document.getElementById('send-card');
      if (sc) sc.scrollIntoView({ behavior: 'smooth', block: 'end' });
      sendMark.focus();
    }, 40);
  });

  const clearAllCanvasTools = () => {
    for (const cmd of ['pick', 'remix', 'copy-edit']) {
      const ob = document.querySelector('[data-cmd="' + cmd + '"]');
      if (ob) ob.setAttribute('aria-pressed', 'false');
      for (const f of allPreviewFrames()) postToFrame(f, { type: 'baseline-review:cmd', action: cmd, enabled: false });
    }
    disarmTunePick();
    disarmFocalPick();
    setModeHint('');
    syncRemixEmpty();
  };
  const triggerCanvasCmd = (cmd) => {
    const btn = document.querySelector('[data-cmd="' + cmd + '"]');
    if (btn && !btn.disabled) btn.click();
  };
  const buildPaletteItems = () => {
    const items = [
      { label: 'Comment mode', kbd: 'C', run: () => triggerCanvasCmd('pick') },
      { label: 'Remix mode', kbd: 'R', run: () => triggerCanvasCmd('remix') },
      { label: 'Edit text mode', kbd: 'E', run: () => triggerCanvasCmd('copy-edit') },
      { label: 'Toggle layout guides', kbd: 'G', run: () => triggerCanvasCmd('guides') },
      { label: 'Toggle pause motion', kbd: 'P', run: () => triggerCanvasCmd('pause-motion') },
      { label: 'Viewport: Dual (1440 + 390)', kbd: '1', run: () => setMode({ dual: true, compare: false }) },
      { label: 'Viewport: Full', kbd: '2', run: () => setMode({ dual: false, compare: false, full: true }) },
      { label: 'Viewport: 1440px', kbd: '3', run: () => applyWidth(1440) },
      { label: 'Viewport: 768px', kbd: '4', run: () => applyWidth(768) },
      { label: 'Viewport: 390px', kbd: '5', run: () => applyWidth(390) },
      { label: 'View: Page', kbd: '', run: () => setViewMode('page') },
      { label: 'View: Site overview', kbd: '', run: () => setViewMode('site') },
      { label: compassMode ? 'Exit Taste Compass (4-up)' : 'Open Taste Compass (4-up)', kbd: '', run: () => setCompassMode(!compassMode) },
      { label: 'Inspect: Focal point & contrast (Photo)', kbd: '', run: () => armFocalPick() },
      { label: 'Inspect: Toggle Motion scrubber timeline', kbd: '', run: () => toggleMotionScrubber() },
      ...((activeManifest()?.variants?.length || 0) >= 2 ? [{ label: remixCompareMode ? 'Exit 3-up variant comparison' : 'Compare remix variants 3-up', kbd: '', run: () => setRemixCompareMode(!remixCompareMode) }] : []),
      ...(storedRounds.length ? [{ label: roundCompareMode ? 'Exit Round Time Machine curtain' : 'Compare Rounds (Time Machine curtain)', kbd: '', run: () => setRoundCompareMode(!roundCompareMode) }] : []),
      { label: 'Mode: Explore (loose concepts)', kbd: '', run: () => setReviewMode('explore') },
      { label: 'Mode: Harden (full floor checks)', kbd: '', run: () => setReviewMode('harden') },
      { label: 'Tab: Notes & Send', kbd: '', run: () => selectTab('notes') },
      { label: 'Tab: Harness (Brief & Rules)', kbd: '', run: () => selectTab('harness') },
      { label: 'Tab: Remix', kbd: '', run: () => selectTab('remix') },
      { label: 'Tab: Layers', kbd: '', run: () => selectTab('layers') },
      { label: 'Toggle Tune sliders', kbd: 'T', run: () => (activeTab === 'design' && railOpen ? selectTab(lastMainTab || 'notes') : selectTab('design')) },
      { label: 'Exit active tool', kbd: 'Esc', run: () => clearAllCanvasTools() },
    ];
    for (const key of Object.keys(STRESS_LABELS)) {
      items.push({ label: 'Stress: ' + STRESS_LABELS[key], kbd: '', run: () => setStressPreset(key) });
    }
    for (const r of allRoutes) {
      items.push({ label: 'Route: ' + r, kbd: '', run: () => navigateRoute(r) });
    }
    return items;
  };
  const renderPalette = (q = '') => {
    if (!cmdList) return;
    const needle = q.trim().toLowerCase();
    const items = buildPaletteItems().filter((it) => !needle || it.label.toLowerCase().includes(needle));
    cmdList.innerHTML = '';
    if (!items.length) {
      cmdList.innerHTML = '<li><span class="size" style="padding:6px;">No matching commands</span></li>';
      return;
    }
    items.forEach((it, idx) => {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'cmd-item';
      if (idx === 0) b.dataset.active = 'true';
      const lbl = document.createElement('span'); lbl.textContent = it.label;
      b.appendChild(lbl);
      if (it.kbd) {
        const k = document.createElement('span'); k.className = 'kbd'; k.textContent = it.kbd;
        b.appendChild(k);
      }
      b.addEventListener('click', () => { closePalette(); it.run(); });
      li.appendChild(b);
      cmdList.appendChild(li);
    });
  };
  const openPalette = () => {
    if (!cmdBackdrop || !cmdInput) return;
    if (cmdBackdrop.hidden) palettePrevFocus = document.activeElement;
    closePops();
    cmdBackdrop.hidden = false;
    if (shortcutBtn) shortcutBtn.setAttribute('aria-expanded', 'true');
    cmdInput.value = '';
    renderPalette('');
    if (!allRoutes.length) loadRoutes().then(() => renderPalette(cmdInput.value));
    window.setTimeout(() => cmdInput.focus(), 20);
  };
  const closePalette = () => {
    if (!cmdBackdrop) return;
    const prevFocus = palettePrevFocus;
    palettePrevFocus = null;
    const hadFocusInside = cmdBackdrop.contains(document.activeElement);
    cmdBackdrop.hidden = true;
    if (shortcutBtn) shortcutBtn.setAttribute('aria-expanded', 'false');
    if (hadFocusInside) {
      const next = (prevFocus && prevFocus.isConnected && !prevFocus.hidden) ? prevFocus : shortcutBtn;
      if (next && typeof next.focus === 'function') {
        try { next.focus(); } catch {}
      }
    }
  };
  if (shortcutBtn) shortcutBtn.addEventListener('click', () => { if (cmdBackdrop && !cmdBackdrop.hidden) closePalette(); else openPalette(); });
  if (cmdClose) cmdClose.addEventListener('click', closePalette);
  if (cmdBackdrop) cmdBackdrop.addEventListener('click', (e) => { if (e.target === cmdBackdrop) closePalette(); });
  if (cmdInput) {
    cmdInput.addEventListener('input', () => renderPalette(cmdInput.value));
    cmdInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        const first = cmdList?.querySelector('.cmd-item');
        if (first) { e.preventDefault(); first.click(); }
      }
    });
  }
  const stepRoute = (delta) => {
    if (!allRoutes.length) return;
    const idx = Math.max(0, allRoutes.indexOf(lastPath));
    const next = allRoutes[(idx + delta + allRoutes.length) % allRoutes.length];
    if (next) navigateRoute(next);
  };
  const runShellShortcut = (rawKey) => {
    const k = String(rawKey || '');
    if (k === 'Escape') {
      closePops();
      closePalette();
      if (compassMode) setCompassMode(false);
      if (remixCompareMode) setRemixCompareMode(false);
      if (roundCompareMode) setRoundCompareMode(false);
      if (focalState) closeFocalInspector({ resetStyles: false });
      if (!remixComposer.hidden) closeRemixShell(true);
      if (!insertComposer.hidden) insertComposer.hidden = true;
      if (currentDraft) clearCommentDraft();
      clearAllCanvasTools();
      return;
    }
    if (k === 'palette' || k === '?') {
      if (cmdBackdrop && !cmdBackdrop.hidden) closePalette(); else openPalette();
      return;
    }
    const lower = k.toLowerCase();
    if (lower === 'c') triggerCanvasCmd('pick');
    else if (lower === 'r') triggerCanvasCmd('remix');
    else if (lower === 'e') triggerCanvasCmd('copy-edit');
    else if (lower === 'g') triggerCanvasCmd('guides');
    else if (lower === 'p') triggerCanvasCmd('pause-motion');
    else if (lower === 't') {
      if (activeTab === 'design' && railOpen) selectTab(lastMainTab || 'notes');
      else selectTab('design');
    }
    else if (lower === '1') setMode({ dual: true, compare: false });
    else if (lower === '2') setMode({ dual: false, compare: false, full: true });
    else if (lower === '3') applyWidth(1440);
    else if (lower === '4') applyWidth(768);
    else if (lower === '5') applyWidth(390);
    else if (lower === '[') stepRoute(-1);
    else if (lower === ']') stepRoute(1);
  };
  document.addEventListener('keydown', (e) => {
    if (e.isComposing) return;
    const t = e.target;
    const typing = Boolean(t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/i.test(t.tagName || '')));
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      runShellShortcut('palette');
      return;
    }
    if (e.key === 'Escape') {
      if (cancelActiveDrag()) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      runShellShortcut('Escape');
      return;
    }
    if (typing || iframeCopyEditing || e.ctrlKey || e.metaKey || e.altKey) return;
    const lower = e.key.toLowerCase();
    if (['c', 'r', 'e', 'g', 'p', 't', '1', '2', '3', '4', '5', '[', ']'].includes(lower) || e.key === '?') {
      e.preventDefault();
      runShellShortcut(e.key === '?' ? '?' : lower);
    }
  });
  stage.addEventListener('pointerdown', (e) => {
    if (e.target === stage || e.target === dualStage) {
      const ae = document.activeElement;
      if (ae && /^(INPUT|TEXTAREA|SELECT)$/i.test(ae.tagName || '')) ae.blur();
    }
  });
  if (exitStressBtn) exitStressBtn.addEventListener('click', () => setStressPreset('real'));
  if (siteSharedPill) siteSharedPill.addEventListener('click', () => selectTab('notes'));
  if (siteSharedOpen) siteSharedOpen.addEventListener('click', () => selectTab('notes'));

  paneDesktop.addEventListener('pointerdown', () => setActivePane('desktop'));
  panePhone.addEventListener('pointerdown', () => setActivePane('phone'));
  syncBtn.addEventListener('click', () => {
    syncScroll = !syncScroll;
    syncBtn.setAttribute('aria-pressed', String(syncScroll));
    const st = syncBtn.querySelector('.size');
    if (st) st.textContent = syncScroll ? 'ON' : 'OFF';
  });
  dualBtn.addEventListener('click', () => setMode({ dual: !dualMode, compare: false }));
  if (viewPageBtn) viewPageBtn.addEventListener('click', () => setViewMode('page'));
  if (viewSiteBtn) viewSiteBtn.addEventListener('click', () => setViewMode('site'));
  for (const db of densityBtns) db.addEventListener('click', () => setSiteDensity(db.dataset.density));
  for (const fb of siteFilterBtns) fb.addEventListener('click', () => { siteFilter = fb.dataset.siteFilter || 'all'; renderSiteGrid(); });
  if (siteModeLiveBtn) siteModeLiveBtn.addEventListener('click', () => { if (!siteThumbMode) return; siteThumbMode = false; renderSiteGrid(); });
  if (siteModeThumbsBtn) siteModeThumbsBtn.addEventListener('click', () => { if (siteThumbMode) return; siteThumbMode = true; renderSiteGrid(); });
  if (siteRefreshBtn) siteRefreshBtn.addEventListener('click', () => loadOverview());
  if (siteNoteBtn) siteNoteBtn.addEventListener('click', () => {
    currentDraft = {
      kind: 'site',
      scope: 'shared',
      page: '*',
      selector: 'site',
      label: 'Shared across site',
      ...(stressPreset !== 'real' ? { stressPreset } : {}),
    };
    draftSourceFrame = null;
    commentTarget.textContent = 'Shared site note (applies across routes)';
    syncCmsToggles();
    commentComposer.hidden = false;
    selectTab('notes');
    window.setTimeout(() => commentText.focus(), 40);
  });
  for (const sb of stressBtns) sb.addEventListener('click', () => setStressPreset(sb.dataset.stress));
  if (compareBtn) compareBtn.addEventListener('click', () => setMode({ dual: false, compare: !compareMode }));
  for (const btn of document.querySelectorAll('[data-cmd]')) {
    btn.addEventListener('click', () => {
      const cmd = btn.dataset.cmd;
      if (cmd === 'copy-edit' && stressPreset !== 'real') {
        btn.setAttribute('aria-pressed', 'false');
        setModeHint('Exit stress mode before editing copy');
        return;
      }
      const isCanvasTool = cmd === 'pick' || cmd === 'remix' || cmd === 'copy-edit';
      const isGlobalToggle = cmd === 'guides' || cmd === 'reduced-motion' || cmd === 'pause-motion';
      if (isCanvasTool || isGlobalToggle) {
        const nextOn = btn.getAttribute('aria-pressed') !== 'true';
        btn.setAttribute('aria-pressed', String(nextOn));
        if (isCanvasTool && nextOn) {
          for (const other of ['pick', 'remix', 'copy-edit']) {
            if (other !== cmd) {
              const ob = document.querySelector('[data-cmd="' + other + '"]');
              if (ob) ob.setAttribute('aria-pressed', 'false');
            }
          }
          disarmTunePick({ clearHint: false });
          disarmFocalPick({ clearHint: false });
          if (focalState) closeFocalInspector({ resetStyles: false });
          if (cmd === 'remix') { selectTab('remix'); setModeHint('Click a section or block · Esc exits'); }
          else if (cmd === 'pick') { selectTab('notes'); setModeHint('Click any element or drag · Esc exits'); }
          else if (cmd === 'copy-edit') { setModeHint('Click heading/text · Enter saves · Esc cancels'); }
        } else if (isCanvasTool && !nextOn) {
          setModeHint('');
        }
        if (isCanvasTool) syncRemixEmpty();
        const targets = dualMode ? [dualDeskFrame, dualPhoneFrame] : [activeFrame()];
        for (const f of targets) postToFrame(f, { type: 'baseline-review:cmd', action: cmd, enabled: nextOn });
        return;
      }
      postToFrame(activeFrame(), { type: 'baseline-review:cmd', action: cmd });
    });
  }

  if (typeof ResizeObserver !== 'undefined') {
    const fitRo = new ResizeObserver(() => window.requestAnimationFrame(() => syncFit()));
    fitRo.observe(stage);
  }
  window.addEventListener('resize', () => { syncFit(); syncSize(); renderStagingStrips(); });
  document.getElementById('replay-btn').addEventListener('click', () => {
    stateFocusOn = false;
    stateFocus.setAttribute('aria-pressed', 'false');
    for (const cmd of ['guides', 'pause-motion', 'reduced-motion', 'pick', 'remix', 'copy-edit']) {
      const b = document.querySelector('[data-cmd="' + cmd + '"]');
      if (b) b.setAttribute('aria-pressed', 'false');
    }
    disarmTunePick();
    setModeHint('');
    const targets = dualMode ? [dualDeskFrame, dualPhoneFrame] : [activeFrame()];
    for (const f of targets) {
      try { f.contentWindow.location.reload(); } catch { f.src = f.src; }
    }
  });
  if (fullBtn) fullBtn.addEventListener('click', () => setMode({ dual: false, compare: false, full: true }));
  for (const btn of btns) btn.addEventListener('click', () => applyWidth(Number(btn.dataset.w)));

  let cancelCompareDrag = () => false;
  if (compareDivider && compareStage) {
    let cmpPct = 50;
    let cmpDrag = null;
    let cmpRaf = 0;
    let cmpPendingPct = null;
    const setSplit = (pct) => {
      const clamped = Math.max(0, Math.min(100, pct));
      cmpPct = clamped;
      compareTop.style.clipPath = 'inset(0 ' + (100 - clamped).toFixed(2) + '% 0 0)';
      compareDivider.style.left = clamped.toFixed(2) + '%';
      compareDivider.setAttribute('aria-valuenow', String(Math.round(clamped)));
    };
    const scheduleSplit = (pct) => {
      cmpPendingPct = pct;
      if (cmpRaf) return;
      cmpRaf = window.requestAnimationFrame(() => {
        cmpRaf = 0;
        const next = cmpPendingPct;
        cmpPendingPct = null;
        if (next !== null) setSplit(next);
      });
    };
    const endCmpDrag = (e, { restore = false } = {}) => {
      if (!cmpDrag) return false;
      const drag = cmpDrag;
      cmpDrag = null;
      const pending = cmpPendingPct;
      cmpPendingPct = null;
      if (cmpRaf) {
        window.cancelAnimationFrame(cmpRaf);
        cmpRaf = 0;
      }
      if (compareLeft) compareLeft.style.pointerEvents = drag.prevLeftPe;
      if (compareRight) compareRight.style.pointerEvents = drag.prevRightPe;
      document.documentElement.style.userSelect = drag.prevUserSelect;
      delete compareDivider.dataset.dragging;
      if (e && typeof e.pointerId === 'number') {
        try { compareDivider.releasePointerCapture(e.pointerId); } catch {}
      } else {
        try { compareDivider.releasePointerCapture(drag.pointerId); } catch {}
      }
      if (restore) setSplit(drag.startPct);
      else if (pending !== null) setSplit(pending);
      return true;
    };
    cancelCompareDrag = () => endCmpDrag(null, { restore: true });
    setSplit(50);
    compareDivider.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const r = compareStage.getBoundingClientRect();
      cmpDrag = {
        pointerId: e.pointerId,
        left: r.left,
        width: Math.max(1, r.width),
        startPct: cmpPct,
        prevUserSelect: document.documentElement.style.userSelect,
        prevLeftPe: compareLeft ? compareLeft.style.pointerEvents : '',
        prevRightPe: compareRight ? compareRight.style.pointerEvents : '',
      };
      if (compareLeft) compareLeft.style.pointerEvents = 'none';
      if (compareRight) compareRight.style.pointerEvents = 'none';
      document.documentElement.style.userSelect = 'none';
      compareDivider.dataset.dragging = 'true';
      try { compareDivider.setPointerCapture(e.pointerId); } catch {}
    });
    compareDivider.addEventListener('pointermove', (e) => {
      if (!cmpDrag) return;
      scheduleSplit(((e.clientX - cmpDrag.left) / cmpDrag.width) * 100);
    });
    compareDivider.addEventListener('pointerup', (e) => endCmpDrag(e));
    compareDivider.addEventListener('pointercancel', (e) => endCmpDrag(e));
    compareDivider.addEventListener('lostpointercapture', (e) => endCmpDrag(e));
    compareDivider.addEventListener('dblclick', () => setSplit(50));
    compareDivider.addEventListener('keydown', (e) => {
      const step = e.shiftKey ? 10 : 2;
      if (e.key === 'ArrowLeft') { e.preventDefault(); setSplit(cmpPct - step); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); setSplit(cmpPct + step); }
      else if (e.key === 'Home') { e.preventDefault(); setSplit(0); }
      else if (e.key === 'End') { e.preventDefault(); setSplit(100); }
      else if (e.key === 'Escape' && cmpDrag) { e.preventDefault(); e.stopPropagation(); endCmpDrag(null, { restore: true }); }
    });
  }

  let dragState = null;
  let resizeRaf = 0;
  let pendingWidth = null;
  const endDrag = (e, { commit = false, restore = false } = {}) => {
    if (!dragState) return false;
    const drag = dragState;
    dragState = null;
    const queued = pendingWidth;
    pendingWidth = null;
    if (resizeRaf) {
      window.cancelAnimationFrame(resizeRaf);
      resizeRaf = 0;
    }
    frame.style.pointerEvents = drag.prevPointerEvents;
    document.documentElement.style.userSelect = drag.prevUserSelect;
    delete handle.dataset.dragging;
    if (e && typeof e.pointerId === 'number') {
      try { handle.releasePointerCapture(e.pointerId); } catch {}
    } else {
      try { handle.releasePointerCapture(drag.pointerId); } catch {}
    }
    if (restore) {
      applyWidth(drag.startWidth);
    } else if (commit) {
      const target = queued !== null ? queued : curWidth;
      if (drag.moved || target !== drag.startWidth) applyWidth(target);
    }
    return true;
  };
  const cancelActiveDrag = () => endDrag(null, { restore: true }) || cancelCompareDrag() || cancelRoundDrag() || cancelCompassDrag();
  handle.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    dragState = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startWidth: curWidth,
      startScale: curScale || 1,
      prevPointerEvents: frame.style.pointerEvents,
      prevUserSelect: document.documentElement.style.userSelect,
      moved: false,
    };
    frame.style.pointerEvents = 'none';
    document.documentElement.style.userSelect = 'none';
    handle.dataset.dragging = 'true';
    try { handle.setPointerCapture(e.pointerId); } catch {}
  });
  handle.addEventListener('pointermove', (e) => {
    if (!dragState) return;
    dragState.moved = true;
    pendingWidth = clampWidth(Math.round(dragState.startWidth + ((e.clientX - dragState.startX) * 2) / dragState.startScale));
    if (resizeRaf) return;
    resizeRaf = window.requestAnimationFrame(() => {
      resizeRaf = 0;
      const next = pendingWidth;
      pendingWidth = null;
      if (next !== null) applyWidth(next, { deferCommit: true });
    });
  });
  handle.addEventListener('pointerup', (e) => endDrag(e, { commit: true }));
  handle.addEventListener('pointercancel', (e) => endDrag(e, { commit: false }));
  handle.addEventListener('lostpointercapture', (e) => endDrag(e, { commit: false }));
  handle.addEventListener('dblclick', () => applyWidth(defaultWidth));
  handle.addEventListener('keydown', (e) => {
    const step = e.shiftKey ? 50 : 10;
    if (e.key === 'ArrowLeft') { e.preventDefault(); applyWidth(curWidth - step); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); applyWidth(curWidth + step); }
    else if (e.key === 'Home') { e.preventDefault(); applyWidth(320); }
    else if (e.key === 'End') { e.preventDefault(); applyWidth(1600); }
    else if (e.key === 'Escape' && dragState) { e.preventDefault(); e.stopPropagation(); endDrag(null, { restore: true }); }
  });

  for (const pf of [frame, dualDeskFrame, dualPhoneFrame, compareLeft].filter(Boolean)) {
    pf.addEventListener('load', () => schedulePreviewFrameHealthCheck(pf));
    const initSrc = pf.getAttribute('src') || '';
    if (initSrc && initSrc !== 'about:blank') {
      schedulePreviewFrameHealthCheck(pf);
    }
  }

  syncStressUi();
  if (viewMode === 'site') setViewMode('site');
  else if (fullMode && !dualMode) setMode({ dual: false, compare: false, full: true });
  else { syncFit(); syncSize(); }
  renderDiagnostics();
  loadVariants();
