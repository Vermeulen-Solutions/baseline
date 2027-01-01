  // Feature #2 (Settle & Carry Across) + Feature #3 (Round Time Machine & Section Revert)
  const normalizeRoutePath = (raw) => {
    const clean = String(raw ?? '/').split('?')[0].split('#')[0].trim() || '/';
    if (clean === '*') return '*';
    const withSlash = clean.startsWith('/') ? clean : ('/' + clean);
    return /^\/(?:index\.html?)?$/i.test(withSlash) ? '/' : withSlash;
  };

  const activeSettledSection = () => {
    if (!Array.isArray(settledSections) || !settledSections.length) return null;
    return settledSections.find((s) => s.id === activeSettledId) || settledSections[settledSections.length - 1];
  };

  const captureFrameSnapshot = (targetFrame) => {
    const f = targetFrame || (roundCompareMode && roundFrameAfter ? roundFrameAfter : activeFrame());
    const route = lastPath || '/';
    const fallbackSections = orderCurrent.length ? orderCurrent.slice() : orderBaseline.slice();
    if (!f || !f.contentDocument || !f.contentWindow) {
      return { route, sections: fallbackSections };
    }
    try {
      const doc = f.contentDocument;
      const win = f.contentWindow;
      const href = String(win.location?.href || '');
      if (!href || href === 'about:blank' || !doc.body || !doc.body.children.length) {
        return { route, sections: fallbackSections };
      }
      const vw = Math.round(win.innerWidth || curWidth || 1440);
      const vh = Math.round(win.innerHeight || 900);
      const rewriteCssUrls = (cssText, sheetHref) => {
        if (!sheetHref || !cssText) return cssText;
        return cssText.replace(/url\(\s*(['"]?)([^)'"]+)\1\s*\)/gi, (match, quote, rawUrl) => {
          const u = String(rawUrl || '').trim();
          if (!u || /^(?:data:|blob:|https?:|#|\/)/i.test(u)) return match;
          try {
            const resolved = new URL(u, sheetHref);
            if (resolved.origin === window.location.origin) {
              return 'url("' + resolved.pathname + resolved.search + resolved.hash + '")';
            }
          } catch {}
          return match;
        });
      };
      const hoistedImports = [];
      const inlinedRules = [];
      const inlinedHrefs = new Set();
      const inlinedStyleNodes = new Set();
      const seenSheets = new WeakSet();
      const collectSheetCss = (sheet, fallbackHref, depth = 0) => {
        if (!sheet || sheet.disabled || depth > 6 || seenSheets.has(sheet)) return false;
        seenSheets.add(sheet);
        let rules;
        try { rules = sheet.cssRules; } catch { return false; }
        if (!rules) return false;
        const baseHref = sheet.href || fallbackHref;
        const parts = [];
        for (const rule of Array.from(rules)) {
          if (rule.type === 3 && rule.styleSheet) {
            const mediaText = rule.media && rule.media.mediaText ? rule.media.mediaText.trim() : '';
            const beforeLen = inlinedRules.length;
            const nestedOk = collectSheetCss(rule.styleSheet, baseHref, depth + 1);
            if (nestedOk) {
              if (mediaText && inlinedRules.length > beforeLen) {
                const nested = inlinedRules.splice(beforeLen).join('\n');
                inlinedRules.push('@media ' + mediaText + ' {\n' + nested + '\n}');
              }
              continue;
            }
            hoistedImports.push(rewriteCssUrls(rule.cssText, baseHref));
            continue;
          }
          if (rule.type === 3) {
            hoistedImports.push(rewriteCssUrls(rule.cssText, baseHref));
            continue;
          }
          parts.push(rule.cssText);
        }
        if (parts.length) {
          inlinedRules.push(rewriteCssUrls(parts.join('\n'), baseHref));
        }
        return true;
      };
      for (const sheet of Array.from(doc.styleSheets || [])) {
        if (sheet.disabled) continue;
        const owner = sheet.ownerNode;
        if (owner && owner.closest && (owner.closest('baseline-review-overlay') || owner.closest('svg'))) continue;
        if (owner && owner.id === '__br-focus-preview') continue;
        const ok = collectSheetCss(sheet, win.location.href, 0);
        if (ok) {
          if (sheet.href) inlinedHrefs.add(sheet.href);
          if (owner && owner.tagName === 'STYLE') inlinedStyleNodes.add(owner);
        }
      }

      const clone = doc.documentElement.cloneNode(true);
      for (const node of Array.from(clone.querySelectorAll('script, iframe, object, embed, baseline-review-overlay, [data-baseline-review], #__br-focus-preview'))) {
        node.remove();
      }
      if (inlinedHrefs.size) {
        for (const link of Array.from(clone.querySelectorAll('link[rel~="stylesheet"]'))) {
          const href = link.getAttribute('href');
          if (!href) continue;
          try {
            const abs = new URL(href, win.location.href).href;
            if (inlinedHrefs.has(abs)) link.remove();
          } catch {}
        }
      }
      for (const el of Array.from(clone.querySelectorAll('*'))) {
        for (const attr of Array.from(el.attributes || [])) {
          if (/^on/i.test(attr.name)) el.removeAttribute(attr.name);
        }
      }
      let head = clone.querySelector('head');
      if (!head) {
        head = doc.createElement('head');
        clone.insertBefore(head, clone.firstChild);
      }
      if (inlinedStyleNodes.size) {
        for (const st of Array.from(head.querySelectorAll('style'))) {
          if (!st.closest('svg')) st.remove();
        }
      }
      if (!head.querySelector('base')) {
        const baseEl = doc.createElement('base');
        baseEl.setAttribute('href', route);
        head.insertBefore(baseEl, head.firstChild);
      }
      const combinedCss = [...hoistedImports, ...inlinedRules].filter(Boolean).join('\n');
      if (combinedCss) {
        const styleEl = doc.createElement('style');
        styleEl.setAttribute('data-br-round-css', '1');
        styleEl.textContent = combinedCss;
        head.appendChild(styleEl);
      }
      let sections = fallbackSections;
      if (!sections.length) {
        const secEls = Array.from(doc.querySelectorAll('main > section, section')).filter((s) => !s.closest('baseline-review-overlay'));
        sections = secEls.slice(0, 40).map((s, i) => {
          const h = s.querySelector('h1, h2, h3');
          const lbl = (s.getAttribute('aria-label') || h?.textContent || (s.id ? '#' + s.id : '') || ('Section ' + (i + 1))).replace(/\s+/g, ' ').trim().slice(0, 80);
          const sel = s.id ? ('#' + s.id) : ('section:nth-of-type(' + (i + 1) + ')');
          return { selector: sel, label: lbl };
        });
      }
      const html = '<!doctype html>\n' + clone.outerHTML;
      return {
        route,
        viewport: { width: vw, height: vh },
        sections,
        ...(html.length <= 1_400_000 ? { snapshotHtml: html } : {}),
      };
    } catch {
      return { route, sections: fallbackSections };
    }
  };

  const latestRoundForRoute = (routePath = lastPath || '/') => {
    const list = Array.isArray(storedRounds) ? storedRounds : [];
    const target = normalizeRoutePath(routePath);
    for (let i = list.length - 1; i >= 0; i--) {
      if (normalizeRoutePath(list[i].route) === target) return list[i];
    }
    return list.length ? list[list.length - 1] : null;
  };

  const resolvedNotesSinceRound = (round, store = lastStore) => {
    if (!round) return [];
    const all = Array.isArray(store?.comments) ? store.comments : [];
    const roundMs = round.createdAt ? Date.parse(round.createdAt) : 0;
    const roundRoute = normalizeRoutePath(round.route || '/');
    const sentSet = new Set(Array.isArray(round.sentNoteIds) ? round.sentNoteIds : []);
    return all.filter((c) => {
      if (c.status !== 'resolved' && c.status !== 'dismissed') return false;
      if (c.variantDecision?.action === 'discard') return false;
      const isShared = c.page === '*' || c.scope === 'shared' || c.kind === 'site';
      if (!isShared && normalizeRoutePath(c.page || '/') !== roundRoute) return false;
      if (sentSet.has(c.id)) return true;
      const updMs = Date.parse(c.updatedAt || c.createdAt || '') || 0;
      return roundMs > 0 && updMs >= roundMs;
    });
  };

  const queueCarryTreatment = async ({ fromSettled, targetRoute, targetSelector, targetLabel, btnEl = null }) => {
    if (!fromSettled) return;
    const prevText = btnEl ? btnEl.textContent : '';
    if (btnEl) { btnEl.disabled = true; btnEl.textContent = 'Queuing…'; }
    try {
      const tRoute = targetRoute || lastPath || '/';
      const tSel = targetSelector || 'main';
      const tLabel = targetLabel || tSel;
      const res = await fetch('/__review/comments', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          kind: 'carry',
          page: tRoute,
          selector: tSel,
          label: tLabel,
          ...(tSel !== 'main' ? { sectionSelector: tSel, sectionLabel: tLabel } : {}),
          ...(stressPreset !== 'real' ? { stressPreset } : {}),
          carrySpec: {
            fromSettledId: fromSettled.id,
            fromRoute: fromSettled.route || '/',
            fromSelector: fromSettled.selector,
            fromLabel: fromSettled.label,
            ...(fromSettled.capture ? { fromCapture: fromSettled.capture } : {}),
            ...(fromSettled.dna ? { dna: fromSettled.dna } : {}),
            targetRoute: tRoute,
            targetSelector: tSel,
            targetLabel: tLabel,
            divergeLayout: true,
          },
          text: 'Carry treatment from ' + fromSettled.label + ' (' + (fromSettled.route || '/') + ') to ' + tLabel + ': match surface, type, border/radius, and rhythm physics while diverging layout geometry.',
        }),
      });
      if (res.ok) {
        if (btnEl) btnEl.textContent = 'Queued ✓';
        await loadNotes();
        if (btnEl) setTimeout(() => { btnEl.textContent = prevText; btnEl.disabled = false; }, 1400);
      } else if (btnEl) {
        btnEl.textContent = 'Failed';
        setTimeout(() => { btnEl.textContent = prevText; btnEl.disabled = false; }, 1400);
      }
    } catch {
      if (btnEl) {
        btnEl.textContent = 'Failed';
        setTimeout(() => { btnEl.textContent = prevText; btnEl.disabled = false; }, 1400);
      }
    }
  };

  const queueRevertSection = async ({ round, sectionSelector, sectionLabel, resolvedNoteIds = [], btnEl = null }) => {
    if (!round || !sectionSelector) return;
    const prevText = btnEl ? btnEl.textContent : '';
    if (btnEl) { btnEl.disabled = true; btnEl.textContent = 'Queuing…'; }
    try {
      const labelTxt = sectionLabel || sectionSelector;
      const res = await fetch('/__review/comments', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          kind: 'revert',
          page: round.route || lastPath || '/',
          selector: sectionSelector,
          label: labelTxt,
          sectionSelector,
          sectionLabel: labelTxt,
          ...(stressPreset !== 'real' ? { stressPreset } : {}),
          revertSpec: {
            roundId: round.id,
            roundNumber: round.number,
            roundLabel: round.label,
            ...(round.createdAt ? { roundCreatedAt: round.createdAt } : {}),
            ...(round.snapshotFile ? { snapshotFile: round.snapshotFile } : {}),
            sectionSelector,
            sectionLabel: labelTxt,
            ...(resolvedNoteIds.length ? { resolvedNoteIds } : {}),
          },
          text: 'Revert section ' + labelTxt + ' back to ' + round.label + ' without rolling back other sections.',
        }),
      });
      if (res.ok) {
        if (btnEl) btnEl.textContent = 'Revert queued ✓';
        await loadNotes();
        if (btnEl) setTimeout(() => { btnEl.textContent = prevText; btnEl.disabled = false; }, 1400);
      } else if (btnEl) {
        btnEl.textContent = 'Failed';
        setTimeout(() => { btnEl.textContent = prevText; btnEl.disabled = false; }, 1400);
      }
    } catch {
      if (btnEl) {
        btnEl.textContent = 'Failed';
        setTimeout(() => { btnEl.textContent = prevText; btnEl.disabled = false; }, 1400);
      }
    }
  };

  const unpinSettledSection = async (id) => {
    try {
      const res = await fetch('/__review/settled/' + encodeURIComponent(id), {
        method: 'DELETE',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({}),
      });
      if (res.ok) {
        const data = await res.json();
        if (activeSettledId === id) activeSettledId = null;
        if (data.store) renderNotes(data.store);
      }
    } catch {}
  };

  const renderSettledDna = () => {
    if (!settledDnaSection || !settledDnaList) return;
    const list = Array.isArray(settledSections) ? settledSections : [];
    if (!list.length) {
      settledDnaSection.hidden = true;
      settledDnaList.innerHTML = '';
      return;
    }
    const active = activeSettledSection();
    if (active) activeSettledId = active.id;
    settledDnaSection.hidden = false;
    if (settledDnaTitle) settledDnaTitle.textContent = 'Settled DNA (' + list.length + ')';
    settledDnaList.innerHTML = '';
    for (const s of list.slice().reverse()) {
      const card = document.createElement('div');
      card.className = 'dna-card';
      card.dataset.settledId = s.id;
      card.dataset.active = String(active?.id === s.id);
      card.addEventListener('click', () => {
        activeSettledId = s.id;
        renderSettledDna();
        renderOrderList();
        if (viewMode === 'site') updateSiteCarryButtons();
      });

      const head = document.createElement('div');
      head.className = 'dna-card__head';
      const title = document.createElement('span');
      title.className = 'dna-card__title';
      title.textContent = s.label || s.selector;
      title.title = (s.label || s.selector) + ' (' + (s.route || '/') + ')';
      const rt = document.createElement('span');
      rt.className = 'dna-card__route';
      rt.textContent = s.route || '/';
      const unpin = document.createElement('button');
      unpin.type = 'button';
      unpin.className = 'dna-card__unpin';
      unpin.textContent = '×';
      unpin.title = 'Unpin settled section';
      unpin.setAttribute('aria-label', 'Unpin settled section ' + (s.label || s.selector));
      unpin.addEventListener('click', (e) => {
        e.stopPropagation();
        unpinSettledSection(s.id);
      });
      head.append(title, rt, unpin);
      card.appendChild(head);

      const dna = s.dna || {};
      const makeSwatchBar = () => {
        if (!dna.ground?.bg) return null;
        const bar = document.createElement('div');
        bar.className = 'dna-card__swatch-bar';
        bar.style.background = dna.ground.bg;
        if (dna.ground.text) bar.style.color = dna.ground.text;
        const left = document.createElement('span');
        left.textContent = dna.ground.attr ? ('ground: ' + dna.ground.attr) : dna.ground.bg;
        const right = document.createElement('span');
        right.textContent = dna.typeScale?.displayFamily || dna.surface?.radius || '';
        bar.append(left, right);
        return bar;
      };
      if (s.capture) {
        const wrap = document.createElement('div');
        wrap.className = 'dna-card__thumb-wrap';
        wrap.dataset.loading = 'true';
        const img = document.createElement('img');
        img.className = 'dna-card__thumb';
        const capFile = s.capture.split('/').pop();
        img.src = '/__review/captures/' + encodeURIComponent(capFile) + (s.updatedAt ? ('?v=' + encodeURIComponent(s.updatedAt)) : '');
        img.alt = 'Settled preview of ' + (s.label || s.selector);
        img.loading = 'lazy';
        img.addEventListener('load', () => {
          wrap.dataset.loading = 'false';
        }, { once: true });
        img.addEventListener('error', () => {
          const fallback = makeSwatchBar();
          if (fallback) wrap.replaceWith(fallback);
          else wrap.remove();
        }, { once: true });
        wrap.appendChild(img);
        if (img.complete && img.naturalWidth > 0) wrap.dataset.loading = 'false';
        card.appendChild(wrap);
      } else if (s.captureStatus === 'pending') {
        const wrap = document.createElement('div');
        wrap.className = 'dna-card__thumb-wrap';
        wrap.dataset.loading = 'true';
        const ph = document.createElement('span');
        ph.className = 'dna-card__thumb-placeholder';
        ph.textContent = 'Capturing preview…';
        wrap.appendChild(ph);
        card.appendChild(wrap);
      } else {
        const bar = makeSwatchBar();
        if (bar) card.appendChild(bar);
      }

      const grid = document.createElement('div');
      grid.className = 'dna-grid';
      const addChip = (k, v, { full = false, swatch = '' } = {}) => {
        if (!v) return;
        const chip = document.createElement('div');
        chip.className = 'dna-chip' + (full ? ' dna-chip--full' : '');
        const ke = document.createElement('span'); ke.className = 'dna-chip__k'; ke.textContent = k;
        const ve = document.createElement('span'); ve.className = 'dna-chip__v'; ve.title = v;
        if (swatch) {
          const sw = document.createElement('span');
          sw.className = 'ground-swatch';
          sw.style.background = swatch;
          sw.setAttribute('aria-hidden', 'true');
          ve.appendChild(sw);
        }
        const txt = document.createElement('span');
        txt.style.overflow = 'hidden';
        txt.style.textOverflow = 'ellipsis';
        txt.textContent = v;
        ve.appendChild(txt);
        chip.append(ke, ve);
        grid.appendChild(chip);
      };
      const groundLabel = [dna.ground?.attr, dna.ground?.bg].filter(Boolean).join(' ') || 'default';
      const rhythmLabel = [dna.rhythm?.paddingTop ? ('pad ' + dna.rhythm.paddingTop) : '', dna.rhythm?.gap ? ('gap ' + dna.rhythm.gap) : ''].filter(Boolean).join(' · ') || 'default';
      const typeLabel = [dna.typeScale?.displaySize || '', dna.typeScale?.bodySize ? ('/' + dna.typeScale.bodySize) : '', dna.typeScale?.ratio ? ('· ' + dna.typeScale.ratio) : ''].filter(Boolean).join(' ') || 'inherited';
      const surfLabel = [dna.surface?.border && dna.surface.border !== 'none' ? dna.surface.border.split(' ').slice(0, 2).join(' ') : 'borderless', 'r ' + (dna.surface?.radius || '0px')].join(' · ');
      const mediaLabel = [dna.media?.treatment || 'Typographic', dna.layoutHint ? ('· ' + dna.layoutHint) : ''].filter(Boolean).join(' ');
      addChip('Ground', groundLabel, { swatch: dna.ground?.bg || '' });
      addChip('Rhythm', rhythmLabel);
      addChip('Type', typeLabel);
      addChip('Surface', surfLabel);
      addChip('Media & layout', mediaLabel, { full: true });
      card.appendChild(grid);
      settledDnaList.appendChild(card);
    }
  };

  let cancelRoundDrag = () => false;
  let roundScrollSyncing = false;
  const syncRoundScroll = (fromFrame, toFrame) => {
    if (roundScrollSyncing || !fromFrame?.contentWindow || !toFrame?.contentWindow) return;
    roundScrollSyncing = true;
    try {
      const y = fromFrame.contentWindow.scrollY || 0;
      try { toFrame.contentWindow.smoothScroll?.scrollTo?.(y, { immediate: true, force: true }); } catch {}
      toFrame.contentWindow.scrollTo(0, y);
    } catch {}
    window.requestAnimationFrame(() => { roundScrollSyncing = false; });
  };
  const attachRoundFrameScroll = (srcF, dstF) => {
    if (!srcF) return;
    srcF.addEventListener('load', () => {
      try {
        srcF.contentWindow.addEventListener('scroll', () => syncRoundScroll(srcF, dstF), { passive: true });
      } catch {}
    });
  };
  attachRoundFrameScroll(roundFrameAfter, roundFrameBefore);
  attachRoundFrameScroll(roundFrameBefore, roundFrameAfter);

  const selectedRoundObj = () => {
    if (!Array.isArray(storedRounds) || !storedRounds.length) return null;
    if (selectedRoundId) {
      const hit = storedRounds.find((r) => r.id === selectedRoundId);
      if (hit) return hit;
    }
    const route = lastPath || '/';
    for (let i = storedRounds.length - 1; i >= 0; i--) {
      if (storedRounds[i].route === route) return storedRounds[i];
    }
    return storedRounds[storedRounds.length - 1];
  };

  const renderRoundDiffTray = (round) => {
    if (!roundDiffNotes || !roundRevertSections) return;
    if (!round) {
      roundDiffNotes.innerHTML = '<div class="empty-hint">No saved round selected.</div>';
      roundRevertSections.innerHTML = '';
      if (roundResolvedCount) roundResolvedCount.textContent = '0';
      return;
    }
    const resolved = resolvedNotesSinceRound(round, lastStore);
    if (roundResolvedCount) roundResolvedCount.textContent = String(resolved.length);
    if (roundDiffTitle) roundDiffTitle.textContent = 'Resolved since ' + round.label + ' (' + resolved.length + ')';
    roundDiffNotes.innerHTML = '';
    if (!resolved.length) {
      roundDiffNotes.innerHTML = '<div class="empty-hint">No pinned notes resolved since ' + round.label + ' yet.</div>';
    } else {
      for (const c of resolved) {
        const item = document.createElement('div');
        item.className = 'round-diff-item';
        item.dataset.commentId = c.id || '';
        const body = document.createElement('div');
        body.className = 'round-diff-item__body';
        const sel = document.createElement('span');
        sel.className = 'round-diff-item__sel';
        sel.textContent = (c.sectionLabel || c.label || c.selector || 'element') + (c.status === 'dismissed' ? ' (dismissed)' : '');
        const txt = document.createElement('div');
        txt.className = 'round-diff-item__txt';
        txt.textContent = c.text || buildNoteDetailText(c);
        body.append(sel, txt);
        const reps = Array.isArray(c.replies) ? c.replies.filter((r) => String(r?.text || '').trim()) : [];
        if (reps.length) {
          const rep = document.createElement('div');
          rep.className = 'round-diff-item__rep';
          rep.textContent = 'Agent: ' + reps[reps.length - 1].text;
          body.appendChild(rep);
        }
        item.appendChild(body);
        const secSel = c.sectionSelector || (c.selector && !['body', ':root', 'main', 'region', 'site'].includes(c.selector) ? c.selector : '');
        if (secSel) {
          const rBtn = document.createElement('button');
          rBtn.type = 'button';
          rBtn.className = 'order-act order-act--revert';
          rBtn.textContent = 'Revert';
          rBtn.title = 'Queue revert of ' + (c.sectionLabel || c.label || secSel) + ' back to ' + round.label;
          rBtn.addEventListener('click', () => queueRevertSection({
            round,
            sectionSelector: secSel,
            sectionLabel: c.sectionLabel || c.label || secSel,
            resolvedNoteIds: [c.id],
            btnEl: rBtn,
          }));
          item.appendChild(rBtn);
        }
        roundDiffNotes.appendChild(item);
      }
    }

    roundRevertSections.innerHTML = '';
    const secs = Array.isArray(round.sections) && round.sections.length
      ? round.sections
      : (orderCurrent.length ? orderCurrent : orderBaseline);
    if (!secs.length) {
      roundRevertSections.innerHTML = '<span class="size">No sections recorded for this round.</span>';
      return;
    }
    for (const s of secs) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'order-act order-act--revert';
      btn.dataset.roundRevertSelector = s.selector;
      btn.textContent = 'Revert ' + (s.label || s.selector);
      btn.title = 'Queue single-section revert of ' + (s.label || s.selector) + ' back to ' + round.label;
      btn.addEventListener('click', () => {
        const matchingIds = resolved
          .filter((n) => n.sectionSelector === s.selector || n.selector === s.selector)
          .map((n) => n.id);
        queueRevertSection({
          round,
          sectionSelector: s.selector,
          sectionLabel: s.label || s.selector,
          resolvedNoteIds: matchingIds,
          btnEl: btn,
        });
      });
      roundRevertSections.appendChild(btn);
    }
  };

  let roundAfterLoadSeq = 0;
  let roundAfterSyncedSeq = 0;
  let roundAfterLoadedRoute = '';
  const roundAfterPendingVariants = new Set();
  const applyRoundAfterPostVariantState = () => {
    if (!roundCompareMode || !roundFrameAfter) return;
    const srcAttr = roundFrameAfter.getAttribute('src') || '';
    if (!srcAttr || srcAttr === 'about:blank') return;
    if (orderBaseline.length && orderCurrent.length && orderCurrent.some((s, i) => orderBaseline[i]?.selector !== s.selector)) {
      postToFrame(roundFrameAfter, { type: 'baseline-review:cmd', action: 'apply-order', order: orderCurrent.map((s) => s.selector) });
    }
    for (const tc of tunerChanges || []) {
      const edit = buildTunerEditPayload(tc);
      if (edit) {
        postToFrame(roundFrameAfter, { type: 'baseline-review:cmd', action: 'apply-tuner', edit });
      }
    }
    if (shaderPresetOverride) {
      postToFrame(roundFrameAfter, { type: 'baseline-review:cmd', action: 'set-shader-preset', preset: shaderPresetOverride });
    }
    const curRoundRoute = selectedRoundObj()?.route || lastPath || '/';
    if (focalState && (!focalState.route || focalState.route === curRoundRoute)) {
      postToFrame(roundFrameAfter, {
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
        hideOverlay: true,
      });
    }
    const openCopyNotes = (lastStore?.comments || []).filter((c) => c && c.status !== 'resolved' && c.status !== 'dismissed' && c.kind === 'copy' && (c.page || '/') === curRoundRoute && Array.isArray(c.copyChanges));
    for (const c of openCopyNotes) {
      for (const cc of c.copyChanges) {
        if (cc && cc.selector && typeof cc.after === 'string') {
          postToFrame(roundFrameAfter, { type: 'baseline-review:cmd', action: 'apply-copy-preview', selector: cc.selector, text: cc.after });
        }
      }
    }
  };
  const syncRoundAfterLiveState = () => {
    if (!roundCompareMode || !roundFrameAfter) return;
    const srcAttr = roundFrameAfter.getAttribute('src') || '';
    if (!srcAttr || srcAttr === 'about:blank') return;
    roundAfterSyncedSeq = roundAfterLoadSeq;
    postToFrame(roundFrameAfter, { type: 'baseline-review:shell-ready', pane: 'single', hidePins: true });
    if (stressPreset !== 'real') {
      postToFrame(roundFrameAfter, { type: 'baseline-review:cmd', action: 'set-stress', preset: stressPreset });
    }
    if (hasAnyLiveMood()) {
      postToFrame(roundFrameAfter, { type: 'baseline-review:cmd', action: 'apply-mood', mood: effectiveMoodPayload() });
    }
    roundAfterPendingVariants.clear();
    for (const [rid, vkey] of selectedByRemix.entries()) {
      if (vkey && (typeof isMountableVariant !== 'function' || isMountableVariant(rid, vkey))) {
        roundAfterPendingVariants.add(rid);
        postToFrame(roundFrameAfter, { type: 'baseline-review:cmd', action: 'set-variant', remixId: rid, key: vkey });
      }
    }
    applyRoundAfterPostVariantState();
  };
  if (roundFrameAfter) {
    roundFrameAfter.addEventListener('load', () => {
      if (roundCompareMode && roundAfterSyncedSeq !== roundAfterLoadSeq) {
        syncRoundAfterLiveState();
      }
    });
  }

  const loadRoundCurtainFrames = (round) => {
    if (!round || !roundFrameBefore || !roundFrameAfter) return;
    if (roundBadgeBefore) roundBadgeBefore.textContent = round.label;
    if (roundMeta) {
      const bits = [round.route || '/', round.trigger === 'keep' ? 'Keep' : 'Send', round.summary || ''].filter(Boolean);
      roundMeta.textContent = bits.join(' · ');
    }
    const targetRoute = round.route || lastPath || '/';
    if (round.snapshotFile) {
      if (roundEmptySnap) roundEmptySnap.hidden = true;
      const snapUrl = '/__review/rounds/' + encodeURIComponent(round.id) + '/page?v=' + encodeURIComponent(round.revision || round.number);
      if (roundFrameBefore.getAttribute('src') !== snapUrl) roundFrameBefore.src = snapUrl;
    } else {
      if (roundEmptySnap) roundEmptySnap.hidden = false;
      roundFrameBefore.src = 'about:blank';
    }
    const curAfterSrc = roundFrameAfter.getAttribute('src') || '';
    const needFreshAfter = !curAfterSrc || curAfterSrc === 'about:blank' || roundAfterLoadedRoute !== targetRoute;
    if (needFreshAfter) {
      const seq = ++roundAfterLoadSeq;
      roundAfterSyncedSeq = 0;
      roundAfterLoadedRoute = targetRoute;
      roundAfterPendingVariants.clear();
      const curUrl = targetRoute + (targetRoute.includes('?') ? '&' : '?') + '__br_cur=' + encodeURIComponent(String(Date.now()) + '-' + String(seq));
      roundFrameAfter.src = curUrl;
    } else if (roundAfterSyncedSeq === roundAfterLoadSeq && roundAfterLoadSeq > 0) {
      syncRoundAfterLiveState();
    }
    renderRoundDiffTray(round);
  };

  const syncRoundsUi = () => {
    const count = Array.isArray(storedRounds) ? storedRounds.length : 0;
    if (roundsBtn) roundsBtn.hidden = count === 0;
    if (roundsCount) roundsCount.textContent = String(count);
    if (resolvedCompareBtn) resolvedCompareBtn.hidden = count === 0;
    if (roundSelect && count > 0) {
      const cur = selectedRoundObj();
      if (cur) selectedRoundId = cur.id;
      roundSelect.innerHTML = '';
      for (const r of storedRounds) {
        const opt = document.createElement('option');
        opt.value = r.id;
        opt.textContent = r.label + (r.summary ? (' · ' + r.summary) : '') + (r.route && r.route !== '/' ? (' (' + r.route + ')') : '');
        opt.selected = r.id === selectedRoundId;
        roundSelect.appendChild(opt);
      }
      if (roundCompareMode && cur) {
        renderRoundDiffTray(cur);
      }
    }
    if (roundCompareMode && count === 0) {
      setRoundCompareMode(false);
    }
  };

  const teardownRoundCurtain = () => {
    if (typeof cancelRoundDrag === 'function') cancelRoundDrag();
    const prevFocus = roundPrevFocus;
    roundPrevFocus = null;
    roundCompareMode = false;
    roundAfterLoadedRoute = '';
    roundAfterSyncedSeq = 0;
    roundAfterPendingVariants.clear();
    if (roundFrameBefore) roundFrameBefore.src = 'about:blank';
    if (roundFrameAfter) roundFrameAfter.src = 'about:blank';
    if (roundStage) roundStage.hidden = true;
    restoreStageFocus(prevFocus, roundsBtn, roundStage);
  };

  const setRoundCompareMode = (on, roundIdOverride = null) => {
    const enable = Boolean(on) && Array.isArray(storedRounds) && storedRounds.length > 0;
    if (!enable) {
      if (!roundCompareMode) return;
      teardownRoundCurtain();
      setMode({ dual: dualMode, compare: compareMode, full: fullMode });
      return;
    }
    if (!roundCompareMode) roundPrevFocus = document.activeElement;
    disarmTunePick();
    disarmFocalPick();
    closePops();
    teardownSiteGrid();
    teardownRemixCompareGrid();
    if (compassMode) teardownCompassGrid();
    if (typeof stopScrubberPlay === 'function') stopScrubberPlay();
    if (roundIdOverride) selectedRoundId = roundIdOverride;
    const round = selectedRoundObj();
    if (!round) return;
    selectedRoundId = round.id;
    viewMode = 'page';
    roundCompareMode = true;
    stageFit.hidden = true;
    dualStage.hidden = true;
    if (compareStage) compareStage.hidden = true;
    if (siteStage) siteStage.hidden = true;
    if (roundStage) roundStage.hidden = false;
    syncSize();
    syncRoundsUi();
    loadRoundCurtainFrames(round);
    renderStagingStrips();
  };

  if (roundsBtn) roundsBtn.addEventListener('click', () => setRoundCompareMode(!roundCompareMode));
  if (roundExitBtn) roundExitBtn.addEventListener('click', () => setRoundCompareMode(false));
  if (resolvedCompareBtn) resolvedCompareBtn.addEventListener('click', () => setRoundCompareMode(true));
  if (roundSelect) {
    roundSelect.addEventListener('change', () => {
      selectedRoundId = roundSelect.value || null;
      const round = selectedRoundObj();
      if (round) loadRoundCurtainFrames(round);
    });
  }
  if (roundDiffToggle && roundDiffTray) {
    roundDiffToggle.addEventListener('click', () => {
      const nextHidden = !roundDiffTray.hidden;
      roundDiffTray.hidden = nextHidden;
      roundDiffToggle.setAttribute('aria-expanded', String(!nextHidden));
    });
  }
  if (roundDivider && roundCurtain && roundTop) {
    let rPct = 50;
    let rDrag = null;
    let rRaf = 0;
    let rPendingPct = null;
    const setRoundSplit = (pct) => {
      const clamped = Math.max(0, Math.min(100, pct));
      rPct = clamped;
      roundTop.style.setProperty('--wipe', clamped.toFixed(2) + '%');
      roundDivider.style.left = clamped.toFixed(2) + '%';
      roundDivider.setAttribute('aria-valuenow', String(Math.round(clamped)));
    };
    const scheduleRoundSplit = (pct) => {
      rPendingPct = pct;
      if (rRaf) return;
      rRaf = window.requestAnimationFrame(() => {
        rRaf = 0;
        const next = rPendingPct;
        rPendingPct = null;
        if (next !== null) setRoundSplit(next);
      });
    };
    const endRoundDrag = (e, { restore = false } = {}) => {
      if (!rDrag) return false;
      const drag = rDrag;
      rDrag = null;
      const pending = rPendingPct;
      rPendingPct = null;
      if (rRaf) { window.cancelAnimationFrame(rRaf); rRaf = 0; }
      if (roundFrameBefore) roundFrameBefore.style.pointerEvents = drag.prevBeforePe;
      if (roundFrameAfter) roundFrameAfter.style.pointerEvents = drag.prevAfterPe;
      document.documentElement.style.userSelect = drag.prevUserSelect;
      delete roundDivider.dataset.dragging;
      if (e && typeof e.pointerId === 'number') {
        try { roundDivider.releasePointerCapture(e.pointerId); } catch {}
      } else {
        try { roundDivider.releasePointerCapture(drag.pointerId); } catch {}
      }
      if (restore) setRoundSplit(drag.startPct);
      else if (pending !== null) setRoundSplit(pending);
      return true;
    };
    cancelRoundDrag = () => endRoundDrag(null, { restore: true });
    setRoundSplit(50);
    roundDivider.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      const r = roundCurtain.getBoundingClientRect();
      rDrag = {
        pointerId: e.pointerId,
        left: r.left,
        width: Math.max(1, r.width),
        startPct: rPct,
        prevUserSelect: document.documentElement.style.userSelect,
        prevBeforePe: roundFrameBefore ? roundFrameBefore.style.pointerEvents : '',
        prevAfterPe: roundFrameAfter ? roundFrameAfter.style.pointerEvents : '',
      };
      if (roundFrameBefore) roundFrameBefore.style.pointerEvents = 'none';
      if (roundFrameAfter) roundFrameAfter.style.pointerEvents = 'none';
      document.documentElement.style.userSelect = 'none';
      roundDivider.dataset.dragging = 'true';
      try { roundDivider.setPointerCapture(e.pointerId); } catch {}
    });
    roundDivider.addEventListener('pointermove', (e) => {
      if (!rDrag) return;
      scheduleRoundSplit(((e.clientX - rDrag.left) / rDrag.width) * 100);
    });
    roundDivider.addEventListener('pointerup', (e) => endRoundDrag(e));
    roundDivider.addEventListener('pointercancel', (e) => endRoundDrag(e));
    roundDivider.addEventListener('lostpointercapture', (e) => endRoundDrag(e));
    roundDivider.addEventListener('dblclick', () => setRoundSplit(50));
    roundDivider.addEventListener('keydown', (e) => {
      const step = e.shiftKey ? 10 : 2;
      if (e.key === 'ArrowLeft') { e.preventDefault(); setRoundSplit(rPct - step); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); setRoundSplit(rPct + step); }
      else if (e.key === 'Home') { e.preventDefault(); setRoundSplit(0); }
      else if (e.key === 'End') { e.preventDefault(); setRoundSplit(100); }
      else if (e.key === 'Escape' && rDrag) { e.preventDefault(); e.stopPropagation(); endRoundDrag(null, { restore: true }); }
    });
  }

  const renderOrderList = () => {
    orderList.innerHTML = '';
    if (!orderCurrent.length) {
      orderList.innerHTML = '<li><span class="size">No sections found on this route.</span></li>';
      renderInsertAnchorSelect();
      return;
    }
    const route = lastPath || '/';
    const activeSettled = activeSettledSection();
    const latestRound = latestRoundForRoute(route);
    orderList.appendChild(makeInsertSlot(orderCurrent[0], 'before', 'Insert section before ' + orderCurrent[0].label));
    orderCurrent.forEach((item, idx) => {
      const isSettledHere = (settledSections || []).some((s) => s.route === route && s.selector === item.selector);
      const isActiveSource = Boolean(activeSettled && activeSettled.route === route && activeSettled.selector === item.selector);
      const li = document.createElement('li');
      li.className = 'order-item';
      li.dataset.selector = item.selector;
      li.dataset.settled = String(isSettledHere);
      li.addEventListener('pointerenter', () => postToFrame(activeFrame(), { type: 'baseline-review:cmd', action: 'highlight-section', selector: item.selector }));
      li.addEventListener('pointerleave', () => postToFrame(activeFrame(), { type: 'baseline-review:cmd', action: 'clear-highlight' }));

      const top = document.createElement('div');
      top.className = 'order-item__top';
      const lbl = document.createElement('span');
      lbl.className = 'order-item__label';
      lbl.textContent = (idx + 1) + '. ' + item.label;
      lbl.addEventListener('click', () => postToFrame(activeFrame(), { type: 'baseline-review:cmd', action: 'jump-section', selector: item.selector }));
      const bw = document.createElement('div');
      bw.className = 'order-item__btns';
      const up = document.createElement('button');
      up.type = 'button'; up.className = 'vbtn'; up.textContent = '↑'; up.disabled = idx === 0;
      up.addEventListener('click', () => {
        if (idx === 0) return;
        const copy = orderCurrent.slice();
        const tmp = copy[idx - 1]; copy[idx - 1] = copy[idx]; copy[idx] = tmp;
        orderCurrent = copy; renderOrderList(); broadcastOrder();
      });
      const down = document.createElement('button');
      down.type = 'button'; down.className = 'vbtn'; down.textContent = '↓'; down.disabled = idx === orderCurrent.length - 1;
      down.addEventListener('click', () => {
        if (idx === orderCurrent.length - 1) return;
        const copy = orderCurrent.slice();
        const tmp = copy[idx + 1]; copy[idx + 1] = copy[idx]; copy[idx] = tmp;
        orderCurrent = copy; renderOrderList(); broadcastOrder();
      });
      bw.append(up, down);
      top.append(lbl, bw);

      const acts = document.createElement('div');
      acts.className = 'order-item__actions';
      const settleBtn = document.createElement('button');
      settleBtn.type = 'button';
      settleBtn.className = 'order-act order-act--settle';
      settleBtn.dataset.settleSelector = item.selector;
      settleBtn.setAttribute('aria-pressed', String(isSettledHere));
      settleBtn.textContent = isSettledHere ? 'Settled ✓' : 'Settle section';
      settleBtn.title = isSettledHere ? 'Re-capture visual DNA card for this section' : 'Capture visual DNA card and pin this settled section';
      settleBtn.addEventListener('click', () => {
        postToFrame(activeFrame(), { type: 'baseline-review:cmd', action: 'capture-section-dna', selector: item.selector, label: item.label });
      });
      acts.appendChild(settleBtn);

      if (activeSettled && !isActiveSource) {
        const carryBtn = document.createElement('button');
        carryBtn.type = 'button';
        carryBtn.className = 'order-act order-act--carry';
        carryBtn.dataset.carrySelector = item.selector;
        carryBtn.textContent = 'Carry from ' + activeSettled.label;
        carryBtn.title = 'Queue agent request to match ' + activeSettled.label + ' physics while diverging layout geometry';
        carryBtn.addEventListener('click', () => queueCarryTreatment({
          fromSettled: activeSettled,
          targetRoute: route,
          targetSelector: item.selector,
          targetLabel: item.label,
          btnEl: carryBtn,
        }));
        acts.appendChild(carryBtn);
      }

      if (latestRound && latestRound.route === route) {
        const revBtn = document.createElement('button');
        revBtn.type = 'button';
        revBtn.className = 'order-act order-act--revert';
        revBtn.dataset.revertSelector = item.selector;
        revBtn.textContent = 'Revert';
        revBtn.title = 'Queue request to revert ' + item.label + ' back to ' + latestRound.label;
        revBtn.addEventListener('click', () => {
          const matchingNotes = resolvedNotesSinceRound(latestRound)
            .filter((n) => n.sectionSelector === item.selector || n.selector === item.selector)
            .map((n) => n.id);
          queueRevertSection({
            round: latestRound,
            sectionSelector: item.selector,
            sectionLabel: item.label,
            resolvedNoteIds: matchingNotes,
            btnEl: revBtn,
          });
        });
        acts.appendChild(revBtn);
      }

      li.append(top, acts);
      orderList.appendChild(li);
      orderList.appendChild(makeInsertSlot(item, 'after', 'Insert section after ' + item.label));
    });
    renderInsertAnchorSelect();
  };
  orderReset.addEventListener('click', () => {
    orderCurrent = orderBaseline.slice();
    renderOrderList();
    const targets = dualMode ? [dualDeskFrame, dualPhoneFrame] : [frame];
    for (const f of targets) postToFrame(f, { type: 'baseline-review:cmd', action: 'reset-order' });
    renderSendManifest();
  });
  orderSend.addEventListener('click', async () => {
    if (!orderCurrent.length) return;
    orderSend.disabled = true; orderSend.textContent = 'Sending…';
    try {
      const res = await fetch('/__review/comments', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          kind: 'reorder',
          page: lastPath || '/',
          selector: 'main',
          label: 'Section Order',
          ...(stressPreset !== 'real' ? { stressPreset } : {}),
          sectionOrder: orderCurrent,
          text: 'Reorder sections: ' + orderCurrent.map((s) => s.label).join(' -> '),
        }),
      });
      if (res.ok) {
        const snap = captureFrameSnapshot();
        await fetch('/__review/send', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ note: 'Section order update sent', ...snap }),
        });
        orderSend.textContent = 'Sent!';
        loadNotes();
        setTimeout(() => { orderSend.textContent = 'Send order'; orderSend.disabled = false; }, 1400);
      } else {
        orderSend.textContent = 'Failed';
        setTimeout(() => { orderSend.textContent = 'Send order'; orderSend.disabled = false; }, 1400);
      }
    } catch {
      orderSend.textContent = 'Failed';
      setTimeout(() => { orderSend.textContent = 'Send order'; orderSend.disabled = false; }, 1400);
    }
  });
