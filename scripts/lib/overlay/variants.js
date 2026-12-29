  Object.assign(BaselineReviewOverlay.prototype, {
    _setRemixMode(on) {
      this._remixMode = Boolean(on);
      if (this._remixMode) {
        if (this.state.pickMode) this._setPickMode(false);
        if (this.state.copyMode) this._setCopyMode(false);
        if (this._focalPickMode) this._setFocalPickMode(false);
        if (!this._remixMoveHandler) {
          this._remixMoveHandler = (e) => {
            if (!this._remixMode) return;
            const raw = document.elementFromPoint(e.clientX, e.clientY);
            if (!raw || raw.closest?.('baseline-review-overlay')) {
              this.els.hoverBox.hidden = true;
              this.els.hoverTip.hidden = true;
              return;
            }
            const sec = raw.closest('main > section, section, header, footer');
            if (!sec) return;
            this._remixHoverEl = sec;
            const r = sec.getBoundingClientRect();
            this.els.hoverBox.hidden = false;
            this.els.hoverBox.style.cssText = `left:${Math.round(r.left)}px;top:${Math.round(r.top)}px;width:${Math.round(r.width)}px;height:${Math.round(r.height)}px;outline:2px solid #a78bfa;background:rgba(167,139,250,0.08);`;
            const ctx = sectionContextFor(sec);
            this.els.hoverTip.textContent = `Remix: ${ctx.sectionLabel || ctx.sectionSelector || 'section'}`;
            this._positionHoverTip(r);
          };
          this._remixClickHandler = (e) => {
            if (!this._remixMode) return;
            if (e.composedPath().some((n) => n?.tagName?.toLowerCase?.() === 'baseline-review-overlay')) return;
            e.preventDefault();
            e.stopPropagation();
            const raw = document.elementFromPoint(e.clientX, e.clientY);
            const sec = raw?.closest?.('main > section, section, header, footer');
            if (sec) this._openRemixComposer(sec, raw);
          };
          this._remixKeyHandler = (e) => {
            if (e.key === 'Escape' && this._remixMode) {
              e.preventDefault();
              this._setRemixMode(false);
              if (this._shellHosted) {
                try { window.parent.postMessage({ type: 'baseline-review:shortcut', key: 'Escape' }, window.location.origin); } catch {}
              }
            }
          };
        }
        window.addEventListener('pointermove', this._remixMoveHandler, true);
        window.addEventListener('click', this._remixClickHandler, true);
        window.addEventListener('keydown', this._remixKeyHandler, true);
        this._notify('Click a section to remix');
      } else {
        if (this._remixMoveHandler) window.removeEventListener('pointermove', this._remixMoveHandler, true);
        if (this._remixClickHandler) window.removeEventListener('click', this._remixClickHandler, true);
        if (this._remixKeyHandler) window.removeEventListener('keydown', this._remixKeyHandler, true);
        this.els.hoverBox.hidden = true;
        this.els.hoverBox.style.cssText = '';
        this.els.hoverTip.hidden = true;
        this._closeRemixComposer();
      }
      this._postShellState();
    },

    _closeRemixComposer() {
      if (this._remixComposerEl) {
        this._remixComposerEl.remove();
        this._remixComposerEl = null;
      }
    },

    _clearRemixHover() {
      this._remixTargetState = null;
      this.els.hoverBox.hidden = true;
      this.els.hoverBox.style.cssText = '';
      this.els.hoverTip.hidden = true;
    },

    _describeRemixTarget(el) {
      const sel = selectorFor(el);
      const tag = el.tagName.toLowerCase();
      const isSection = el.matches?.('main > section, section, header, footer');
      if (isSection) {
        const ctx = sectionContextFor(el);
        return { selector: ctx.sectionSelector || sel, label: ctx.sectionLabel || sel, tag };
      }
      const firstCls = el.classList?.[0] ? `.${el.classList[0]}` : '';
      const childCount = el.children?.length || 0;
      const suffix = childCount > 1 ? ` (${childCount} items)` : '';
      return { selector: sel, label: `${tag}${el.id ? '#' + el.id : firstCls}${suffix}`, tag };
    },

    _layoutRemixHighlight() {
      const st = this._remixTargetState;
      if (!st || !st.targetEl?.isConnected) return;
      const r = st.targetEl.getBoundingClientRect();
      if (r.width < 2 || r.height < 2 || r.bottom < 0 || r.top > window.innerHeight) {
        this.els.hoverBox.hidden = true;
        this.els.hoverTip.hidden = true;
        return;
      }
      const info = this._describeRemixTarget(st.targetEl);
      this.els.hoverBox.hidden = false;
      this.els.hoverBox.style.cssText = `left:${Math.round(r.left)}px;top:${Math.round(r.top)}px;width:${Math.round(r.width)}px;height:${Math.round(r.height)}px;outline:2px solid #a78bfa;background:rgba(167,139,250,0.08);`;
      this.els.hoverTip.textContent = `Remix ${st.scopeMode}: ${info.label}`;
      this._positionHoverTip(r);
    },

    _postRemixTargetState() {
      const st = this._remixTargetState;
      if (!st || !st.targetEl?.isConnected) return;
      const info = this._describeRemixTarget(st.targetEl);
      const r = st.targetEl.getBoundingClientRect();
      this._layoutRemixHighlight();
      try {
        window.parent.postMessage({
          type: 'baseline-review:remix-target',
          scopeMode: st.scopeMode,
          selector: info.selector,
          label: info.label,
          canParent: Boolean(st.targetEl.parentElement && st.targetEl.parentElement !== document.body && st.targetEl.parentElement !== document.documentElement),
          canInner: Boolean(st.targetEl !== st.blockEl && st.targetEl.contains(st.blockEl)),
          route: currentRoute(),
          pane: this._paneName || 'single',
          scrollY: Math.round(window.scrollY),
          viewport: { width: window.innerWidth, height: window.innerHeight },
          box: { x: Math.round(r.left), y: Math.round(r.top), width: Math.round(r.width), height: Math.round(r.height) },
          mediaAssets: this._collectPageMedia(),
        }, window.location.origin);
      } catch {}
    },

    _stepRemixTarget(op) {
      const st = this._remixTargetState;
      if (!st || !st.targetEl?.isConnected) return;
      if (op === 'section') {
        st.scopeMode = 'section';
        st.targetEl = st.secEl;
      } else if (op === 'block') {
        st.scopeMode = 'block';
        st.targetEl = st.blockEl;
      } else if (op === 'parent') {
        const p = st.targetEl.parentElement;
        if (p && p !== document.body && p !== document.documentElement) {
          st.targetEl = p;
          st.scopeMode = p.matches?.('main > section, section, header, footer') ? 'section' : 'block';
        }
      } else if (op === 'inner') {
        if (st.targetEl !== st.blockEl) {
          let cur = st.blockEl;
          while (cur && cur.parentElement && cur.parentElement !== st.targetEl) cur = cur.parentElement;
          if (cur && cur.parentElement === st.targetEl) {
            st.targetEl = cur;
            st.scopeMode = 'block';
          }
        }
      }
      this._postRemixTargetState();
    },

    _openRemixComposer(sec, clickedEl = null) {
      this._closeRemixComposer();
      const inlineTags = new Set(['span', 'em', 'strong', 'i', 'b', 'small', 'mark', 'a', 'svg', 'path', 'circle']);
      let blockEl = clickedEl && clickedEl !== sec ? clickedEl : sec;
      while (blockEl && blockEl !== sec && inlineTags.has(blockEl.tagName?.toLowerCase?.())) {
        blockEl = blockEl.parentElement;
      }
      if (!blockEl || !blockEl.isConnected) blockEl = sec;

      if (this._shellHosted) {
        this._remixTargetState = { secEl: sec, blockEl, targetEl: sec, scopeMode: 'section' };
        this._postRemixTargetState();
        return;
      }
      if (!this.shadowRoot) return;

      let targetEl = sec;
      let scopeMode = 'section';
      const intents = ['Bolder', 'Calmer', 'Asymmetric', 'Editorial', 'Tighter', 'More spacious', 'High contrast', 'Cardless'];
      const chosen = new Set();
      let variantCount = 3;

      const describeTarget = (el) => {
        const sel = selectorFor(el);
        const tag = el.tagName.toLowerCase();
        const isSection = el.matches?.('main > section, section, header, footer');
        if (isSection) {
          const ctx = sectionContextFor(el);
          return { selector: ctx.sectionSelector || sel, label: ctx.sectionLabel || sel, tag };
        }
        const firstCls = el.classList?.[0] ? `.${el.classList[0]}` : '';
        const childCount = el.children?.length || 0;
        const suffix = childCount > 1 ? ` (${childCount} items)` : '';
        return { selector: sel, label: `${tag}${el.id ? '#' + el.id : firstCls}${suffix}`, tag };
      };

      const paintTargetBox = () => {
        const r = targetEl.getBoundingClientRect();
        this.els.hoverBox.hidden = false;
        this.els.hoverBox.style.cssText = `left:${Math.round(r.left)}px;top:${Math.round(r.top)}px;width:${Math.round(r.width)}px;height:${Math.round(r.height)}px;outline:2px solid #a78bfa;background:rgba(167,139,250,0.08);`;
        const info = describeTarget(targetEl);
        this.els.hoverTip.textContent = `Remix ${scopeMode}: ${info.label}`;
        this._positionHoverTip(r);
      };

      const card = document.createElement('div');
      card.setAttribute('data-br-remix-composer', 'true');
      card.style.cssText = 'pointer-events:auto;position:fixed;left:50%;bottom:20px;transform:translateX(-50%);z-index:2147483000;width:min(500px,calc(100vw - 24px));background:#18181b;color:#f4f4f5;border:1px solid rgba(167,139,250,0.5);border-radius:14px;padding:14px;box-shadow:0 20px 60px rgba(0,0,0,0.65);font:400 13px/1.4 system-ui,-apple-system,sans-serif;display:grid;gap:10px;';

      const head = document.createElement('div');
      head.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;';
      const title = document.createElement('strong');
      title.style.cssText = 'font-size:13px;color:#ede9fe;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
      const closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.textContent = 'Close';
      closeBtn.style.cssText = 'border:1px solid rgba(255,255,255,0.16);background:transparent;color:#d4d4d8;border-radius:999px;padding:3px 10px;font:inherit;font-size:11px;cursor:pointer;';
      closeBtn.addEventListener('click', () => this._closeRemixComposer());
      head.append(title, closeBtn);

      const scopeRow = document.createElement('div');
      scopeRow.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding:6px 8px;border-radius:9px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.08);font-size:11px;color:#c4b5fd;';
      const scopeBtns = document.createElement('div');
      scopeBtns.style.cssText = 'display:flex;align-items:center;gap:4px;';
      const mkScopeBtn = (txt, mode) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = txt;
        b.dataset.scope = mode;
        b.style.cssText = 'border:1px solid rgba(167,139,250,0.35);border-radius:999px;padding:2px 9px;font:600 11px/1.2 system-ui,sans-serif;cursor:pointer;';
        b.addEventListener('click', () => {
          scopeMode = mode;
          targetEl = mode === 'block' ? blockEl : sec;
          syncScopeUi();
        });
        return b;
      };
      const secBtn = mkScopeBtn('Section', 'section');
      const blkBtn = mkScopeBtn('Block', 'block');
      scopeBtns.append(secBtn, blkBtn);

      const stepBtns = document.createElement('div');
      stepBtns.style.cssText = 'display:flex;align-items:center;gap:4px;';
      const parentBtn = document.createElement('button');
      parentBtn.type = 'button';
      parentBtn.textContent = '↑ Parent';
      parentBtn.style.cssText = 'border:1px solid rgba(255,255,255,0.16);background:transparent;color:#e4e4e7;border-radius:7px;padding:2px 8px;font:inherit;font-size:11px;cursor:pointer;';
      parentBtn.addEventListener('click', () => {
        const p = targetEl.parentElement;
        if (!p || p === document.body || p === document.documentElement) return;
        targetEl = p;
        scopeMode = p.matches?.('main > section, section, header, footer') ? 'section' : 'block';
        syncScopeUi();
      });
      const innerBtn = document.createElement('button');
      innerBtn.type = 'button';
      innerBtn.textContent = '↓ Inner';
      innerBtn.style.cssText = 'border:1px solid rgba(255,255,255,0.16);background:transparent;color:#e4e4e7;border-radius:7px;padding:2px 8px;font:inherit;font-size:11px;cursor:pointer;';
      innerBtn.addEventListener('click', () => {
        if (targetEl === blockEl) return;
        let cur = blockEl;
        while (cur && cur.parentElement && cur.parentElement !== targetEl) cur = cur.parentElement;
        if (cur && cur.parentElement === targetEl) {
          targetEl = cur;
          scopeMode = 'block';
          syncScopeUi();
        }
      });
      stepBtns.append(parentBtn, innerBtn);
      scopeRow.append(scopeBtns, stepBtns);

      const syncScopeUi = () => {
        const info = describeTarget(targetEl);
        title.textContent = `Remix ${scopeMode}: ${info.label}`;
        for (const [btn, active] of [[secBtn, scopeMode === 'section'], [blkBtn, scopeMode === 'block']]) {
          btn.style.background = active ? '#a78bfa' : 'transparent';
          btn.style.color = active ? '#18181b' : '#ddd6fe';
          btn.setAttribute('aria-pressed', String(active));
        }
        parentBtn.disabled = !targetEl.parentElement || targetEl.parentElement === document.body;
        innerBtn.disabled = targetEl === blockEl || !targetEl.contains(blockEl);
        paintTargetBox();
      };
      syncScopeUi();

      const chipRow = document.createElement('div');
      chipRow.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;';
      for (const name of intents) {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.textContent = name;
        chip.setAttribute('aria-pressed', 'false');
        chip.style.cssText = 'border:1px solid rgba(167,139,250,0.3);background:rgba(255,255,255,0.05);color:#ddd6fe;border-radius:999px;padding:4px 10px;font:inherit;font-size:12px;cursor:pointer;';
        chip.addEventListener('click', () => {
          const on = !chosen.has(name);
          if (on) chosen.add(name); else chosen.delete(name);
          chip.setAttribute('aria-pressed', String(on));
          chip.style.background = on ? '#a78bfa' : 'rgba(255,255,255,0.05)';
          chip.style.color = on ? '#18181b' : '#ddd6fe';
        });
        chipRow.appendChild(chip);
      }

      const ta = document.createElement('textarea');
      ta.rows = 2;
      ta.placeholder = 'Optional direction (e.g. split headline left, stacked proof right)…';
      ta.style.cssText = 'width:100%;box-sizing:border-box;border-radius:9px;border:1px solid rgba(255,255,255,0.16);background:#0f0f12;color:#f4f4f5;padding:8px 10px;font:inherit;font-size:12px;resize:vertical;';

      const foot = document.createElement('div');
      foot.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;';
      const countWrap = document.createElement('div');
      countWrap.style.cssText = 'display:flex;align-items:center;gap:6px;font-size:12px;color:#a1a1aa;';
      const countLabel = document.createElement('span');
      countLabel.textContent = 'Variants:';
      countWrap.appendChild(countLabel);
      const countBtns = [2, 3].map((n) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = String(n);
        b.style.cssText = 'border:1px solid rgba(255,255,255,0.16);border-radius:7px;padding:3px 9px;font:inherit;font-size:12px;cursor:pointer;';
        b.addEventListener('click', () => { variantCount = n; syncCount(); });
        countWrap.appendChild(b);
        return { n, b };
      });
      const syncCount = () => {
        for (const item of countBtns) {
          const active = item.n === variantCount;
          item.b.style.background = active ? '#a78bfa' : 'transparent';
          item.b.style.color = active ? '#18181b' : '#d4d4d8';
          item.b.style.fontWeight = active ? '700' : '400';
        }
      };
      syncCount();

      const submitBtn = document.createElement('button');
      submitBtn.type = 'button';
      submitBtn.textContent = 'Request variants';
      submitBtn.style.cssText = 'border:0;border-radius:9px;background:#a78bfa;color:#18181b;padding:7px 14px;font:600 12px/1 system-ui,sans-serif;cursor:pointer;';
      submitBtn.addEventListener('click', async () => {
        const text = ta.value.trim();
        const intentTags = Array.from(chosen);
        if (!text && !intentTags.length) intentTags.push('Bolder');
        const info = describeTarget(targetEl);
        const r = targetEl.getBoundingClientRect();
        submitBtn.disabled = true;
        submitBtn.textContent = 'Sending…';
        try {
          const res = await fetch('/__review/comments', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              kind: 'remix',
              page: currentRoute(),
              selector: info.selector,
              label: info.label,
              sectionSelector: info.selector,
              sectionLabel: info.label,
              intentTags,
              variantCount,
              mediaAssets: this._collectPageMedia(),
              viewport: { width: window.innerWidth, height: window.innerHeight },
              pane: this._paneName || 'single',
              scrollY: Math.round(window.scrollY),
              box: { x: Math.round(r.left), y: Math.round(r.top), width: Math.round(r.width), height: Math.round(r.height) },
              ...(this._stressPreset && this._stressPreset !== 'real' ? { stressPreset: this._stressPreset } : {}),
              text: text || `Remix ${scopeMode} ${info.label} (${intentTags.join(', ')})`,
            }),
          });
          if (res.ok) {
            const data = await res.json();
            await fetch('/__review/send', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ note: `Remix requested for ${info.label}` }),
            });
            if (data.store) this._applyStore(data.store, 'local');
            this._setRemixMode(false);
            this._notify(`Requested ${variantCount} variants`);
          } else {
            submitBtn.disabled = false;
            submitBtn.textContent = 'Request variants';
            this._notify('Remix request failed');
          }
        } catch {
          submitBtn.disabled = false;
          submitBtn.textContent = 'Request variants';
          this._notify('Remix request failed');
        }
      });

      foot.append(countWrap, submitBtn);
      card.append(head, scopeRow, chipRow, ta, foot);
      this.shadowRoot.appendChild(card);
      this._remixComposerEl = card;
    },

    _scrollToY(y, { immediate = true } = {}) {
      const top = Math.max(0, Math.round(Number(y) || 0));
      const lenis = window.smoothScroll;
      if (lenis && typeof lenis.scrollTo === 'function') {
        try { lenis.scrollTo(top, { immediate: Boolean(immediate), force: true }); } catch {}
      }
      if (immediate || !lenis) {
        try { window.scrollTo({ top, behavior: immediate ? 'instant' : 'smooth' }); } catch { window.scrollTo(0, top); }
      }
      try { window.__baselineMotion?.ScrollTrigger?.update?.(); } catch {}
      try { window.ScrollTrigger?.update?.(); } catch {}
    },

    _withMotionAndBehaviourRefresh(mutateDom, { preserveScroll = true, revealScope = null } = {}) {
      const savedScrollY = Math.round(window.scrollY);
      const wasPaused = Boolean(this.state?.motionPaused);
      try { window.__baselineMotion?.teardown?.(); } catch {}

      let result;
      try {
        result = mutateDom();
      } finally {
        try {
          if (document.documentElement.classList.contains('motion-prep')) {
            document.documentElement.classList.remove('motion-prep');
            document.documentElement.dataset.motionReady = 'true';
          }
        } catch {}

        try { document.dispatchEvent(new CustomEvent('baseline:behaviours-refresh')); } catch {}

        if (typeof window.__baselineMotion?.reinit === 'function') {
          try { window.__baselineMotion.reinit(); } catch {}
        } else if (window.__baselineMotion?.ScrollTrigger || window.ScrollTrigger) {
          try {
            window.dispatchEvent(new CustomEvent('baseline:tune', { detail: { reset: true, remix: true } }));
          } catch {}
          try { window.__baselineMotion?.ScrollTrigger?.refresh?.(); } catch {}
          try { window.__baselineMotion?.ScrollTrigger?.update?.(); } catch {}
          try { window.ScrollTrigger?.refresh?.(); } catch {}
          try { window.ScrollTrigger?.update?.(); } catch {}
        }

        const scopeRoot = typeof revealScope === 'function' ? revealScope(result) : (revealScope || document);
        try {
          const nodes = scopeRoot?.querySelectorAll ? scopeRoot.querySelectorAll('[data-motion-opening]') : [];
          for (const node of nodes) {
            if (window.getComputedStyle(node).opacity === '0') {
              node.style.opacity = '1';
              node.style.visibility = 'visible';
            }
          }
        } catch {}

        if (preserveScroll) {
          this._scrollToY(savedScrollY, { immediate: true });
        }

        if (wasPaused) {
          for (const tl of this._gsapTimelines()) {
            try {
              if (typeof tl.paused === 'function') tl.paused(true);
              else if (typeof tl.pause === 'function') tl.pause();
            } catch {}
          }
          try { window.smoothScroll?.stop?.(); } catch {}
          try {
            window.dispatchEvent(new CustomEvent('baseline:motion-pause', { detail: { paused: true } }));
          } catch {}
        } else {
          try { window.dispatchEvent(new CustomEvent('baseline:shader-redraw')); } catch {}
        }
      }
      return result;
    },

    _focusSectionTarget(remixId, selector) {
      let target = null;
      if (remixId) {
        const rec = this._variantOriginals.get(remixId);
        if (rec?.hostNode?.isConnected) target = rec.hostNode;
        else if (rec?.origNode?.isConnected) target = rec.origNode;
      }
      if (!target && selector) {
        try { target = document.querySelector(selector); } catch { target = null; }
      }
      if (!target) return;
      try {
        const hr = target.getBoundingClientRect();
        this._scrollToY(Math.max(0, Math.round(hr.top + window.scrollY)), { immediate: true });
      } catch {}
    },

    async _applyVariant(remixId, key, opts = null) {
      if (!remixId) return;
      const focusSection = Boolean(opts && opts.focusSection);
      const evictCache = Boolean(opts && opts.evictCache);
      const styleId = `__br-variant-${remixId}`;
      const existingStyle = document.getElementById(styleId);
      const record = this._variantOriginals.get(remixId);
      if (key && record?.hostNode?.isConnected && record.hostNode.getAttribute('data-br-variant') === `${remixId}:${key}`) {
        if (focusSection) this._focusSectionTarget(remixId, record.selector || '');
        return;
      }
      const applySeq = (this._variantApplySeq = (this._variantApplySeq || 0) + 1);
      if (!this._variantApplyByRemix) this._variantApplyByRemix = new Map();
      this._variantApplyByRemix.set(remixId, applySeq);

      // Restore original section DOM node (or remove inserted preview) cleanly
      const suppressClsForSwap = () => {
        try { this._clsObserver?.takeRecords?.(); } catch {}
        this._clsValue = 0;
        this._clsIgnoreUntil = (typeof performance !== 'undefined' ? performance.now() : 0) + 800;
        this._lastDiagnosticsKey = '';
      };
      if (!key) {
        suppressClsForSwap();
        this._withMotionAndBehaviourRefresh(() => {
          if (record && record.hostNode?.isConnected) {
            if (record.mode === 'insert') record.hostNode.remove();
            else if (record.origNode) record.hostNode.replaceWith(record.origNode);
            record.hostNode = null;
          }
          if (existingStyle) existingStyle.remove();
        }, { preserveScroll: true, revealScope: () => record?.origNode || document });
        if (evictCache) {
          this._variantOriginals.delete(remixId);
          for (const ck of Array.from(this._variantCache.keys())) {
            if (ck.startsWith(`${remixId}:`)) this._variantCache.delete(ck);
          }
        }
        if (this._guidesOn) this._renderGuides();
        this._reconcileFocalTarget();
        this._scheduleLayout();
        if (this._shellHosted) {
          window.requestAnimationFrame(() => {
            this._runDiagnostics(true);
            this._postVariantRects();
          });
        } else {
          window.requestAnimationFrame(() => this._postVariantRects());
        }
        return;
      }

      const cacheKey = `${remixId}:${key}`;
      let bundle = this._variantCache.get(cacheKey);
      if (!bundle) {
        try {
          const res = await fetch(`/__review/variants/${encodeURIComponent(remixId)}/${encodeURIComponent(key)}`, { cache: 'no-store' });
          if (!res.ok) {
            try { window.parent.postMessage({ type: 'baseline-review:variant-status', remixId, missing: true, notFound: res.status === 404 }, window.location.origin); } catch {}
            return this._notify('Variant load failed');
          }
          bundle = await res.json();
          this._variantCache.set(cacheKey, bundle);
        } catch {
          try { window.parent.postMessage({ type: 'baseline-review:variant-status', remixId, missing: true }, window.location.origin); } catch {}
          return this._notify('Variant load failed');
        }
      }
      if (this._variantApplyByRemix?.get(remixId) !== applySeq) return;

      const isInsert = bundle?.manifest?.mode === 'insert';
      const insertPos = bundle?.manifest?.insertPosition === 'before' ? 'before' : 'after';
      const sel = bundle?.manifest?.sectionSelector || record?.selector || '';

      if (isInsert) {
        let mountedHost = null;
        let missingAnchor = false;
        suppressClsForSwap();
        this._withMotionAndBehaviourRefresh(() => {
          let anchor = record?.origNode?.isConnected ? record.origNode : null;
          if (!anchor && sel) anchor = this._resolveAnchorBySelector(sel);
          if (!anchor || !anchor.parentElement) {
            missingAnchor = true;
            return null;
          }
          if (record?.hostNode?.isConnected) record.hostNode.remove();
          const host = document.createElement('div');
          host.setAttribute('data-br-variant', `${remixId}:${key}`);
          host.style.display = 'block';
          host.innerHTML = bundle.html;
          const insertTarget = isPinSpacer(anchor.parentElement) ? anchor.parentElement : anchor;
          if (insertPos === 'before') insertTarget.parentElement.insertBefore(host, insertTarget);
          else insertTarget.parentElement.insertBefore(host, insertTarget.nextSibling);
          this._variantOriginals.set(remixId, { origNode: anchor, hostNode: host, selector: sel, mode: 'insert' });
          let styleEl = existingStyle;
          if (!styleEl && document.head) {
            styleEl = document.createElement('style');
            styleEl.id = styleId;
            document.head.appendChild(styleEl);
          }
          if (styleEl) styleEl.textContent = bundle.scopedCss || '';
          mountedHost = host;
          return host;
        }, { preserveScroll: false, revealScope: () => mountedHost || document });
        if (missingAnchor || !mountedHost) {
          try { window.parent.postMessage({ type: 'baseline-review:variant-status', remixId, missing: true }, window.location.origin); } catch {}
          return;
        }
        try {
          const hr = mountedHost.getBoundingClientRect();
          const offset = focusSection ? 0 : window.innerHeight / 3;
          this._scrollToY(Math.max(0, Math.round(hr.top + window.scrollY - offset)), { immediate: focusSection });
        } catch {}
        try { window.parent.postMessage({ type: 'baseline-review:variant-status', remixId, missing: false }, window.location.origin); } catch {}
        if (this._guidesOn) window.requestAnimationFrame(() => this._renderGuides());
        this._reconcileFocalTarget();
        this._scheduleLayout();
        window.requestAnimationFrame(() => this._postVariantRects());
        return;
      }

      let missingTarget = false;
      let mountedHost = null;
      suppressClsForSwap();
      this._withMotionAndBehaviourRefresh(() => {
        let currentTarget = record?.hostNode?.isConnected ? record.hostNode : (record?.origNode?.isConnected ? record.origNode : null);
        if (!currentTarget && sel) {
          try { currentTarget = document.querySelector(sel); } catch { currentTarget = null; }
        }
        if (!currentTarget) {
          missingTarget = true;
          return null;
        }

        const saved = record || { origNode: currentTarget, hostNode: null, selector: sel, mode: 'replace' };
        if (!saved.hostNode) saved.origNode = currentTarget;

        const host = document.createElement('div');
        host.setAttribute('data-br-variant', `${remixId}:${key}`);
        host.style.display = 'block';
        host.innerHTML = bundle.html;
        for (const img of host.querySelectorAll('img')) {
          try { img.loading = 'eager'; img.decoding = 'sync'; img.decode?.().catch(() => {}); } catch {}
        }

        const swapTarget = isPinSpacer(currentTarget.parentElement) ? currentTarget.parentElement : currentTarget;
        swapTarget.replaceWith(host);
        saved.hostNode = host;
        this._variantOriginals.set(remixId, saved);

        let styleEl = existingStyle;
        if (!styleEl && document.head) {
          styleEl = document.createElement('style');
          styleEl.id = styleId;
          document.head.appendChild(styleEl);
        }
        if (styleEl) styleEl.textContent = bundle.scopedCss || '';
        mountedHost = host;
        return host;
      }, { preserveScroll: true, revealScope: () => mountedHost || document });

      if (missingTarget) {
        try { window.parent.postMessage({ type: 'baseline-review:variant-status', remixId, missing: true }, window.location.origin); } catch {}
        return;
      }

      if (focusSection && mountedHost) {
        try {
          const hr = mountedHost.getBoundingClientRect();
          this._scrollToY(Math.max(0, Math.round(hr.top + window.scrollY)), { immediate: true });
        } catch {}
      }

      try { window.parent.postMessage({ type: 'baseline-review:variant-status', remixId, missing: false }, window.location.origin); } catch {}
      if (this._guidesOn) window.requestAnimationFrame(() => this._renderGuides());
      this._reconcileFocalTarget();
      this._scheduleLayout();
      if (this._shellHosted) {
        window.requestAnimationFrame(() => {
          this._runDiagnostics(true);
          this._postVariantRects();
        });
      }
    },

    _resolveAnchorBySelector(sel) {
      if (!sel) return null;
      try {
        const direct = document.querySelector(sel);
        if (direct && direct.isConnected) return direct;
      } catch {}
      if (this._variantOriginals) {
        for (const rec of this._variantOriginals.values()) {
          if (rec && rec.mode !== 'insert' && rec.selector === sel && rec.hostNode?.isConnected) {
            return rec.hostNode;
          }
        }
      }
      return null;
    },

    _postVariantRects() {
      if (!this._shellHosted || !Array.isArray(this._variantTargets) || !this._variantTargets.length) return;
      const vh = window.innerHeight || 0;
      const vw = window.innerWidth || 0;
      let stickyHeaderBottom = 0;
      const hdr = document.querySelector('header[data-sticky-header], header, [role="banner"]');
      if (hdr && !hdr.closest('baseline-review-overlay')) {
        const hcs = window.getComputedStyle(hdr);
        if (hcs.position === 'sticky' || hcs.position === 'fixed') {
          const hr = hdr.getBoundingClientRect();
          if (hr.top <= 4 && hr.height > 0 && hr.height < 160) stickyHeaderBottom = Math.round(hr.bottom);
        }
      }
      const rects = [];
      for (const t of this._variantTargets) {
        if (!t || !t.id) continue;
        const record = this._variantOriginals?.get?.(t.id);
        let el = record?.hostNode?.isConnected ? record.hostNode : (record?.origNode?.isConnected ? record.origNode : null);
        if (!el && t.selector) {
          el = this._resolveAnchorBySelector(t.selector);
        }
        if (!el || !el.isConnected) {
          rects.push({ remixId: t.id, missing: true, visible: false, rect: null, stickyHeaderBottom });
          continue;
        }
        const r = el.getBoundingClientRect();
        const visible = r.height > 8 && r.width > 8 && r.bottom > 16 && r.top < vh - 16;
        let headingRect = null;
        try {
          const hEl = el.querySelector?.('h1, h2, h3');
          if (hEl && !hEl.closest('baseline-review-overlay')) {
            const hr = hEl.getBoundingClientRect();
            if (hr.width > 4 && hr.height > 4) {
              headingRect = {
                left: Math.round(hr.left),
                top: Math.round(hr.top),
                width: Math.round(hr.width),
                height: Math.round(hr.height),
              };
            }
          }
        } catch {}
        rects.push({
          remixId: t.id,
          missing: false,
          visible,
          stickyHeaderBottom,
          mode: t.mode === 'insert' ? 'insert' : 'replace',
          insertPosition: t.insertPosition === 'before' ? 'before' : 'after',
          insertActive: Boolean(record?.hostNode?.isConnected),
          ...(headingRect ? { headingRect } : {}),
          rect: {
            left: Math.round(r.left),
            top: Math.round(r.top),
            width: Math.round(r.width),
            height: Math.round(r.height),
            vw,
            vh,
          },
        });
      }
      try {
        window.parent.postMessage({ type: 'baseline-review:variant-rects', rects }, window.location.origin);
      } catch {}
    }
  });
