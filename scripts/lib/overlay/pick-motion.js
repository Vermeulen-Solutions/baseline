  Object.assign(BaselineReviewOverlay.prototype, {
    _setPickMode(on) {
      this.state.pickMode = Boolean(on);
      if (this.state.pickMode && this.state.tunePickMode) this._setTunePickMode(false);
      if (this.state.pickMode && this.state.copyMode) this._setCopyMode(false);
      if (this.state.pickMode && this._remixMode) this._setRemixMode(false);
      if (this.state.pickMode && this._focalPickMode) this._setFocalPickMode(false);
      if (this.state.pickMode && this.state.sendOpen) this._setSendPopover(false);
      if (this.state.pickMode && this.state.collapsed) this._setCollapsed(false);
      this.els.pickBtn.setAttribute('aria-pressed', String(this.state.pickMode));
      this.els.pickHint.hidden = this._shellHosted || !(this.state.pickMode || this.state.tunePickMode || this.state.copyMode);
      if (this.state.pickMode && this.els.pickHintText) {
        this.els.pickHintText.textContent = 'Click element · Drag region · Shift+click multi · Esc exits';
      }
      this._setPickStylesheet(this.state.pickMode || this.state.tunePickMode);
      if (!this.state.pickMode) {
        this._drag = null;
        this.els.regionDragBox.hidden = true;
        if (!this.state.copyMode && !this.state.tunePickMode) {
          this.state.hoverEl = null;
          this.els.hoverBox.hidden = true;
          this.els.hoverTip.hidden = true;
        }
        this._clearSelection();
      } else {
        this.state.activeId = null;
        this._renderThread();
      }
      this._syncSendStyle();
    },

    _pickCopyTargetAt(x, y, fallback) {
      const CONTAINER_TAGS = new Set(['SECTION', 'MAIN', 'ARTICLE', 'HEADER', 'FOOTER', 'NAV', 'ASIDE', 'BODY', 'HTML', 'FORM', 'UL', 'OL', 'TABLE', 'TBODY', 'THEAD', 'TR']);
      const BLOCK_CHILD_SEL = 'section,main,article,header,footer,nav,aside,div,ul,ol,li,table,form,blockquote,h1,h2,h3,h4,h5,h6,p';
      const isEditableCandidate = (node) => {
        if (!node || node.nodeType !== 1 || node.closest?.('baseline-review-overlay')) return false;
        if (isPinSpacer(node) || SKIP_COPY_TAGS.has(node.tagName) || CONTAINER_TAGS.has(node.tagName)) return false;
        if (isSplitTextHost(node)) return Boolean(textFor(node) || rawCopyText(node));
        if (node.querySelector?.(BLOCK_CHILD_SEL)) return false;
        return Boolean(rawCopyText(node));
      };
      let el = null;
      try {
        const stack = typeof document.elementsFromPoint === 'function' ? document.elementsFromPoint(x, y) : [];
        for (let i = 0; i < stack.length; i++) {
          const raw = stack[i];
          if (!raw || raw.nodeType !== 1 || raw.closest?.('baseline-review-overlay')) continue;
          if (isPinSpacer(raw) || this._isTransparentZPlaneShell(raw, stack, i)) continue;
          const node = resolveSemanticTarget(raw) || raw;
          if (isEditableCandidate(node)) { el = node; break; }
          if (node !== raw && isEditableCandidate(raw)) { el = raw; break; }
        }
      } catch {}
      if (!el) {
        const cand = this._pickTargetAt(x, y, fallback);
        if (cand && isEditableCandidate(cand)) el = cand;
      }
      return el;
    },

    _setCopyMode(on) {
      const wantOn = Boolean(on);
      if (wantOn && this._stressPreset && this._stressPreset !== 'real') {
        this.state.copyMode = false;
        if (this.els.copyEditBtn) this.els.copyEditBtn.setAttribute('aria-pressed', 'false');
        this._notify('Switch Stress back to Real before editing copy');
        this._postShellState();
        return;
      }
      this.state.copyMode = wantOn;
      if (this.state.copyMode && this.state.pickMode) this._setPickMode(false);
      if (this.state.copyMode && this.state.tunePickMode) this._setTunePickMode(false);
      if (this.state.copyMode && this._remixMode) this._setRemixMode(false);
      if (this.state.copyMode && this._focalPickMode) this._setFocalPickMode(false);
      if (this.state.copyMode && this.state.sendOpen) this._setSendPopover(false);
      if (this.state.copyMode && this.state.collapsed) this._setCollapsed(false);
      if (!this.state.copyMode) this._cancelActiveCopyEdit(true);
      if (this.els.copyEditBtn) this.els.copyEditBtn.setAttribute('aria-pressed', String(this.state.copyMode));
      this.els.pickHint.hidden = this._shellHosted || !(this.state.pickMode || this.state.tunePickMode || this.state.copyMode);
      if (this.state.copyMode && this.els.pickHintText) {
        this.els.pickHintText.textContent = 'Click text to edit inline · Enter saves diff · Esc cancels';
      }
      if (!this.state.copyMode && !this.state.pickMode && !this.state.tunePickMode) {
        this.state.hoverEl = null;
        this.els.hoverBox.hidden = true;
        this.els.hoverTip.hidden = true;
      }
      if (this.state.copyMode) {
        this.state.activeId = null;
        this._renderThread();
      }
      this._syncSendStyle();
    },

    _startCopyEdit(rawEl) {
      if (this._stressPreset && this._stressPreset !== 'real') {
        this._notify('Switch Stress back to Real before editing copy');
        return;
      }
      const resolved = resolveSemanticTarget(rawEl);
      const isSafeResolved = resolved
        && !/^(SECTION|MAIN|ARTICLE|HEADER|FOOTER|NAV|ASIDE|BODY|HTML|FORM|UL|OL|TABLE)$/.test(resolved.tagName)
        && (isSplitTextHost(resolved) || !resolved.querySelector?.('section,main,article,header,footer,nav,aside,div,ul,ol,li,table,form,blockquote,h1,h2,h3,h4,h5,h6,p'));
      const el = isSafeResolved ? resolved : rawEl;
      if (!el || /^(SECTION|MAIN|ARTICLE|HEADER|FOOTER|NAV|ASIDE|BODY|HTML|FORM|UL|OL|TABLE)$/.test(el.tagName)) return;
      this._cancelActiveCopyEdit(true);
      const isSplit = isSplitTextHost(el);
      const before = (isSplit ? (el.getAttribute('aria-label')?.trim() || rawCopyText(el)) : rawCopyText(el)).replace(/\s+/g, ' ').trim();
      if (!before) return;
      const origInnerHtml = isSplit ? el.innerHTML : null;
      const selector = selectorFor(el);
      const label = labelFor(el);
      const rect = el.getBoundingClientRect();
      const hadAttr = el.hasAttribute('contenteditable');
      const prevAttr = hadAttr ? el.getAttribute('contenteditable') : null;
      const prevOutline = el.style.outline;
      const prevOffset = el.style.outlineOffset;

      this.state.hoverEl = null;
      this.els.hoverBox.hidden = true;
      this.els.hoverTip.hidden = true;

      if (isSplit) el.textContent = before;
      try { el.contentEditable = 'plaintext-only'; } catch { el.contentEditable = 'true'; }
      if (!el.isContentEditable) el.contentEditable = 'true';
      el.style.outline = '2px dashed #f59e0b';
      el.style.outlineOffset = '2px';

      let finished = false;
      const notifyShellEditing = (active) => {
        if (!this._shellHosted) return;
        this._postToShell({ type: 'baseline-review:copy-editing', active: Boolean(active) });
      };
      notifyShellEditing(true);
      const cleanup = () => {
        el.removeEventListener('keydown', onKeyDown, true);
        el.removeEventListener('blur', onBlur);
        if (hadAttr && prevAttr !== null) el.setAttribute('contenteditable', prevAttr);
        else el.removeAttribute('contenteditable');
        el.style.outline = prevOutline;
        el.style.outlineOffset = prevOffset;
        this._activeCopyEdit = null;
        notifyShellEditing(false);
      };

      const finish = async (cancelled) => {
        if (finished) return;
        finished = true;
        const after = rawCopyText(el);
        cleanup();
        if (cancelled || !after || after === before) {
          if (origInnerHtml !== null) el.innerHTML = origInnerHtml;
          else if (after !== before) el.textContent = before;
          return;
        }
        if (isSplit && el.hasAttribute('aria-label')) {
          el.setAttribute('aria-label', after);
        }
        // Suppress synthetic CLS caused by the owner's inline copy edit itself.
        try { this._clsObserver?.takeRecords?.(); } catch {}
        this._clsValue = 0;
        this._clsIgnoreUntil = (typeof performance !== 'undefined' ? performance.now() : 0) + 600;
        this._lastDiagnosticsKey = '';
        if (this._shellHosted) {
          this._postToShell({ type: 'baseline-review:copy-applied', selector, before, after });
        }
        const src = sourceFor(el);
        const rt = this._runtimeContextFor(el);
        let clientName = this._clientAuthorName;
        if (this._clientMode && !clientName) {
          try { clientName = String(window.localStorage.getItem('br_client_author_name') || '').trim().slice(0, 60); } catch {}
        }
        const payload = {
          kind: 'copy',
          ...(this._clientMode ? { author: 'client', ...(clientName ? { authorName: clientName } : {}) } : {}),
          page: currentRoute(),
          selector,
          label,
          elementText: before.slice(0, 140),
          viewport: { width: window.innerWidth, height: window.innerHeight },
          pane: this._paneName || 'single',
          scrollY: Math.round(window.scrollY),
          ...sectionContextFor(el),
          box: { x: Math.round(rect.left), y: Math.round(rect.top), width: Math.round(rect.width), height: Math.round(rect.height) },
          ...(src ? { source: src } : {}),
          ...(rt && !this._clientMode ? { runtime: rt } : {}),
          copyChanges: [{ selector, label, before, after }],
          text: '',
        };
        const res = await fetch('/__review/comments', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(payload),
        });
        if (!res.ok) {
          el.textContent = before;
          return this._notify(this._clientMode && this._clientLang === 'fr' ? 'Échec de l\'enregistrement' : 'Save failed');
        }
        const data = await res.json();
        if (data.store) this._applyStore(data.store);
        else await this._refresh(true);
        this._notify(this._clientMode ? (this._clientLang === 'fr' ? 'Suggestion enregistrée' : 'Saved copy suggestion') : 'Saved copy edit');
      };

      const onKeyDown = (event) => {
        const composing = event.isComposing || event.keyCode === 229;
        if (event.key === 'Escape' && !composing) {
          event.preventDefault();
          event.stopPropagation();
          finish(true);
        } else if (event.key === 'Enter' && !event.shiftKey && !composing) {
          event.preventDefault();
          event.stopPropagation();
          finish(false);
        } else {
          // Keep typing, Ctrl/Cmd+A, and Backspace inside the active editable heading.
          event.stopPropagation();
        }
      };
      const onBlur = () => finish(false);

      el.addEventListener('keydown', onKeyDown, true);
      el.addEventListener('blur', onBlur);
      this._activeCopyEdit = { el, finish };
      try { window.focus(); } catch {}
      el.focus({ preventScroll: true });
      try {
        const range = document.createRange();
        range.selectNodeContents(el);
        range.collapse(false);
        const sel = window.getSelection();
        sel?.removeAllRanges?.();
        sel?.addRange?.(range);
      } catch {}
    },

    _cancelActiveCopyEdit(cancelled) {
      if (this._activeCopyEdit) {
        this._activeCopyEdit.finish(cancelled);
      }
    },

    _gsapTimelines() {
      const timelines = [];
      const add = (tl) => { if (tl && !timelines.includes(tl)) timelines.push(tl); };
      try { add(window.__baselineMotion?.gsap?.globalTimeline); } catch {}
      try { add(window.gsap?.globalTimeline); } catch {}
      return timelines;
    },

    setMotionSpeed(speed) {
      this._setMotionSpeed(speed);
    },

    _setMotionSpeed(speed) {
      const next = Number(speed);
      if (!Number.isFinite(next) || next < 0.1 || next > 16) return;
      this.state.motionSpeed = next;
      if (next !== 1) {
        try { document.documentElement.dataset.baselineMotionSpeed = String(next); } catch {}
      } else {
        try { delete document.documentElement.dataset.baselineMotionSpeed; } catch {}
      }
      for (const tl of this._gsapTimelines()) {
        try {
          if (typeof tl.timeScale === 'function') tl.timeScale(next);
        } catch {}
      }
      const applyAnimRate = () => {
        try {
          for (const anim of document.getAnimations?.() || []) {
            const target = anim.effect?.target;
            if (target instanceof Element && (target === this || this.contains(target))) continue;
            try { anim.playbackRate = next; } catch {}
          }
        } catch {}
      };
      applyAnimRate();
      // Catch newly-started CSS transitions and @keyframes animations cleanly via WAAPI playbackRate
      // without mutating :root --duration-* custom properties (which would double-slow var(--duration-*)
      // transitions to speed^2 and corrupt Tune slider readings).
      const existingSlowStyle = document.querySelector('style[data-baseline-review-slowmo]');
      if (existingSlowStyle) existingSlowStyle.remove();
      if (Math.abs(next - 1) > 0.005) {
        if (!this._onSlowMoAnimStart) {
          this._onSlowMoAnimStart = (ev) => {
            const t = ev.target;
            if (t instanceof Element && (t === this || this.contains(t))) return;
            const rate = this.state.motionSpeed;
            if (!Number.isFinite(rate) || Math.abs(rate - 1) <= 0.005) return;
            try {
              for (const anim of t?.getAnimations?.() || []) {
                try { anim.playbackRate = rate; } catch {}
              }
            } catch {}
          };
          document.addEventListener('transitionrun', this._onSlowMoAnimStart, true);
          document.addEventListener('animationstart', this._onSlowMoAnimStart, true);
        }
      } else {
        if (this._onSlowMoAnimStart) {
          document.removeEventListener('transitionrun', this._onSlowMoAnimStart, true);
          document.removeEventListener('animationstart', this._onSlowMoAnimStart, true);
          this._onSlowMoAnimStart = null;
        }
      }
      try {
        window.dispatchEvent(new CustomEvent('baseline:motion-speed', { detail: { speed: next } }));
      } catch {}
      this._postShellState();
    },

    _setMotionPaused(paused) {
      const next = Boolean(paused);
      if (this._pauseStyleEl && !this._pauseStyleEl.isConnected) {
        this._pauseStyleEl = null;
      }
      if (!this._pauseStyleEl && document.head) {
        const existing = document.head.querySelector('style[data-baseline-review-pause]');
        if (existing) this._pauseStyleEl = existing;
      }
      if (next === this.state.motionPaused && (next ? Boolean(this._pauseStyleEl) : !this._pauseStyleEl)) return;
      this.state.motionPaused = next;
      if (next) {
        const savedScrollY = Math.round(window.scrollY);
        this._pausedScrollY = savedScrollY;
        try { document.documentElement.dataset.baselineMotionPaused = 'true'; } catch {}
        this._pausedAnims = [];
        try {
          for (const anim of document.getAnimations?.() || []) {
            const target = anim.effect?.target;
            if (target instanceof Element && (target === this || this.contains(target))) continue;
            if (anim.playState === 'running') {
              try { anim.pause(); this._pausedAnims.push(anim); } catch {}
            }
          }
        } catch {}
        this._pausedVideos = [];
        for (const video of document.querySelectorAll('video')) {
          const ambientRoot = video.closest?.('[data-ambient-video]');
          if (ambientRoot?.dataset?.userPaused === 'true') continue;
          if (!video.paused && !video.ended) {
            try { video.pause(); this._pausedVideos.push(video); } catch {}
          }
        }
        this._pausedGsapTimelines = [];
        for (const tl of this._gsapTimelines()) {
          try {
            if (typeof tl.paused === 'function') {
              if (!tl.paused()) {
                tl.paused(true);
                this._pausedGsapTimelines.push(tl);
              }
            } else if (typeof tl.pause === 'function') {
              tl.pause();
              this._pausedGsapTimelines.push(tl);
            }
          } catch {}
        }
        this._pausedLenis = false;
        try {
          const lenis = window.smoothScroll;
          if (lenis && typeof lenis.stop === 'function' && !lenis.isStopped) {
            if (typeof lenis.scrollTo === 'function') {
              try { lenis.scrollTo(savedScrollY, { immediate: true, force: true }); } catch {}
            }
            lenis.stop();
            this._pausedLenis = true;
          }
        } catch {}
        try {
          window.dispatchEvent(new CustomEvent('baseline:motion-pause', { detail: { paused: true } }));
        } catch {}
        if (!this._pauseStyleEl && document.head) {
          const style = document.createElement('style');
          style.setAttribute('data-baseline-review-pause', '');
          style.textContent = '*:not(baseline-review-overlay):not(baseline-review-overlay *), *:not(baseline-review-overlay):not(baseline-review-overlay *)::before, *:not(baseline-review-overlay):not(baseline-review-overlay *)::after { animation-play-state: paused !important; transition: none !important; }';
          document.head.appendChild(style);
          this._pauseStyleEl = style;
        }
        if (Math.abs(window.scrollY - savedScrollY) > 1) {
          try { window.scrollTo({ top: savedScrollY, behavior: 'instant' }); } catch { window.scrollTo(0, savedScrollY); }
        }
      } else {
        const resumeScrollY = Math.round(window.scrollY);
        try { delete document.documentElement.dataset.baselineMotionPaused; } catch {}
        for (const anim of this._pausedAnims) {
          try { anim.play(); } catch {}
        }
        this._pausedAnims = [];
        for (const video of this._pausedVideos) {
          if (!video.isConnected) continue;
          const ambientRoot = video.closest?.('[data-ambient-video]');
          if (ambientRoot?.dataset?.userPaused === 'true') continue;
          try { video.play()?.catch?.(() => {}); } catch {}
        }
        this._pausedVideos = [];
        for (const tl of this._pausedGsapTimelines || []) {
          try {
            if (typeof tl.paused === 'function') tl.paused(false);
            else if (typeof tl.resume === 'function') tl.resume();
            else if (typeof tl.play === 'function') tl.play();
          } catch {}
        }
        this._pausedGsapTimelines = [];
        if (this._pausedLenis) {
          try {
            const lenis = window.smoothScroll;
            if (lenis && typeof lenis.scrollTo === 'function') {
              try { lenis.scrollTo(resumeScrollY, { immediate: true, force: true }); } catch {}
            }
            window.smoothScroll?.start?.();
          } catch {}
          this._pausedLenis = false;
        }
        if (this._pauseStyleEl) {
          this._pauseStyleEl.remove();
          this._pauseStyleEl = null;
        }
        try {
          for (const el of document.querySelectorAll('style[data-baseline-review-pause]')) {
            el.remove();
          }
        } catch {}
        try {
          window.dispatchEvent(new CustomEvent('baseline:motion-pause', { detail: { paused: false } }));
        } catch {}
        try { window.__baselineMotion?.ScrollTrigger?.update?.(); } catch {}
        try { window.ScrollTrigger?.update?.(); } catch {}
        if (Math.abs(window.scrollY - resumeScrollY) > 1) {
          try { window.scrollTo({ top: resumeScrollY, behavior: 'instant' }); } catch { window.scrollTo(0, resumeScrollY); }
        }
      }
      if (this.els.pauseMotionBtn) {
        this.els.pauseMotionBtn.setAttribute('aria-pressed', String(next));
        const lbl = this.els.pauseMotionBtn.querySelector('span');
        if (lbl) lbl.textContent = next ? 'Paused' : 'Pause';
      }
      this._postShellState();
    },

    _syncSendStyle() {
      const openCount = this.state.comments.filter((c) => isActiveStatus(c.status)).length;
      const unsentCount = this.state.comments.filter(
        (c) => c.status === 'open' && !c.sentAt && (!this.state.lastSentAt || String(c.updatedAt || c.createdAt || '') > this.state.lastSentAt),
      ).length;
      const hasVerdict = Boolean(this.state.direction || (this.state.mark !== null && this.state.mark !== undefined));
      if (this.els.unsentCountBadge) {
        this.els.unsentCountBadge.textContent = `${unsentCount} unsent`;
        this.els.unsentCountBadge.hidden = unsentCount === 0;
      }
      this.els.sendBtn.dataset.hasUnsent = String(unsentCount > 0);
      this.els.sendBtn.classList.toggle('btn--primary', (unsentCount > 0 || openCount > 0 || hasVerdict) && !this.state.pickMode && !this.state.copyMode);
    },

    _toggleSelection(el) {
      const idx = this.state.selected.indexOf(el);
      if (idx !== -1) this.state.selected.splice(idx, 1);
      else if (this.state.selected.length < 20) this.state.selected.push(el);
      this._renderSelection();
    },

    _clearSelection() {
      this.state.selected = [];
      this._renderSelection();
    },

    _renderSelection() {
      this.state.selected = this.state.selected.filter((el) => el && el.isConnected);
      const count = this.state.selected.length;
      this.els.selectBar.hidden = count === 0;
      this.els.selectCount.textContent = `${count} selected`;
      this.els.toolbar.dataset.hasSelection = String(count > 0);
      this._syncToolbarHeight();
      this._layoutSelections();
    },

    _layoutSelections() {
      this.els.selectBoxes.innerHTML = '';
      for (const el of this.state.selected) {
        if (!el || !el.isConnected) continue;
        const r = el.getBoundingClientRect();
        const box = document.createElement('div');
        box.className = 'select-box';
        box.style.left = `${r.left}px`;
        box.style.top = `${r.top}px`;
        box.style.width = `${r.width}px`;
        box.style.height = `${r.height}px`;
        this.els.selectBoxes.appendChild(box);
      }
    },

    _layoutTargetBoxes() {
      this.els.targetBoxes.innerHTML = '';
      const appendRegionBox = (region) => {
        if (!region) return;
        const left = region.x - window.scrollX;
        const top = region.y - window.scrollY;
        const right = left + region.width;
        const bottom = top + region.height;
        if (bottom < 0 || top > window.innerHeight || right < 0 || left > window.innerWidth) return;
        const box = document.createElement('div');
        box.className = 'region-box';
        box.style.left = `${left}px`;
        box.style.top = `${top}px`;
        box.style.width = `${region.width}px`;
        box.style.height = `${region.height}px`;
        this.els.targetBoxes.appendChild(box);
      };

      if (!this.els.composer.hidden && this.state.draft?.kind === 'region' && this.state.draft.region) {
        appendRegionBox(this.state.draft.region);
        return;
      }

      let targets = [];
      if (!this.els.composer.hidden && this.state.draftEls.length) {
        targets = this.state.draftEls.filter((el) => el && el.isConnected);
      } else if (this.state.activeId) {
        const comment = this.state.comments.find((c) => c.id === this.state.activeId);
        if (comment && normalizeRoute(comment.page) === currentRoute()) {
          if (comment.region && (comment.kind === 'region' || comment.selector === 'region')) {
            appendRegionBox(comment.region);
            return;
          }
          const selectors = [comment.selector, ...((Array.isArray(comment.group) ? comment.group : []).map((g) => g.selector))];
          const seen = new Set();
          for (const sel of selectors) {
            if (!sel || seen.has(sel)) continue;
            seen.add(sel);
            try {
              const found = document.querySelector(sel);
              if (found && !targets.includes(found)) targets.push(found);
            } catch {}
          }
        }
      }
      for (const el of targets) {
        const r = el.getBoundingClientRect();
        if (r.width === 0 && r.height === 0) continue;
        if (r.bottom < 0 || r.top > window.innerHeight || r.right < 0 || r.left > window.innerWidth) continue;
        const box = document.createElement('div');
        box.className = 'target-box';
        box.style.left = `${r.left}px`;
        box.style.top = `${r.top}px`;
        box.style.width = `${r.width}px`;
        box.style.height = `${r.height}px`;
        this.els.targetBoxes.appendChild(box);
      }
    },

    _nearbyForRegion(left, top, width, height) {
      const right = left + width;
      const bottom = top + height;
      const cx = left + width / 2;
      const cy = top + height / 2;
      const maxX = Math.max(0, window.innerWidth - 1);
      const maxY = Math.max(0, window.innerHeight - 1);
      const rawPoints = [
        [left + 2, top + 2],
        [right - 2, top + 2],
        [left + 2, bottom - 2],
        [right - 2, bottom - 2],
        [cx, top + 2],
        [cx, bottom - 2],
        [left + 2, cy],
        [right - 2, cy],
        [cx, cy],
      ];
      const smaller = [];
      const wrappers = [];
      const seenEls = new Set();
      const vpArea = Math.max(1, window.innerWidth * window.innerHeight);

      for (const [rx, ry] of rawPoints) {
        const px = Math.min(Math.max(0, rx), maxX);
        const py = Math.min(Math.max(0, ry), maxY);
        let stack = [];
        try { stack = document.elementsFromPoint(px, py) || []; } catch { stack = []; }
        for (const el of stack) {
          if (!el || el.nodeType !== 1 || seenEls.has(el)) continue;
          seenEls.add(el);
          if (el === this || this.contains(el)) continue;
          if (el === document.documentElement || el === document.body) continue;
          const r = el.getBoundingClientRect();
          if (r.width <= 0 || r.height <= 0) continue;
          if (r.right < left || r.left > right || r.bottom < top || r.top > bottom) continue;
          const isWrapper = (r.width * r.height) > vpArea * 0.9 || (r.width >= window.innerWidth * 0.9 && r.height >= window.innerHeight * 0.9);
          if (isWrapper) wrappers.push(el);
          else smaller.push(el);
        }
      }

      const candidates = smaller.length ? smaller : wrappers;
      const out = [];
      const seenSelectors = new Set();
      for (const el of candidates) {
        const selector = selectorFor(el);
        if (!selector || seenSelectors.has(selector)) continue;
        seenSelectors.add(selector);
        out.push({ selector, label: labelFor(el), elementText: textFor(el) });
        if (out.length >= 4) break;
      }
      return out;
    },

    _openRegionComposer(rect, clientX, clientY) {
      const docBox = {
        x: Math.round(rect.left + window.scrollX),
        y: Math.round(rect.top + window.scrollY),
        width: Math.round(rect.width),
        height: Math.round(rect.height),
      };
      const nearby = this._nearbyForRegion(rect.left, rect.top, rect.width, rect.height);
      this.state.activeId = null;
      this._renderThread();
      if (window.innerWidth < 768) this._setDrawer(false);
      const centerEl = typeof document.elementFromPoint === 'function'
        ? document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2)
        : null;
      this.state.draft = {
        kind: 'region',
        page: currentRoute(),
        selector: 'region',
        label: 'region',
        elementText: nearby.map((n) => n.label || n.selector).filter(Boolean).join(', ').slice(0, 140),
        viewport: { width: window.innerWidth, height: window.innerHeight },
        pane: this._paneName || 'single',
        scrollY: Math.round(window.scrollY),
        ...(centerEl && !centerEl.closest?.('baseline-review-overlay') ? sectionContextFor(centerEl) : {}),
        box: docBox,
        region: docBox,
        ...(nearby.length ? { nearby } : {}),
        ...(this._stressPreset && this._stressPreset !== 'real' ? { stressPreset: this._stressPreset } : {}),
      };
      this.state.draftEls = [];
      this._resetDraftTags();
      this._setSendPopover(false);
      if (this._shellHosted) {
        this._setPickMode(false);
        this._layoutTargetBoxes();
        this._postToShell({ type: 'baseline-review:comment-draft', draft: this.state.draft, title: `region (${docBox.width}×${docBox.height})` });
        return;
      }
      this.els.composerTarget.textContent = `region (${docBox.width}×${docBox.height})`;
      this.els.textarea.value = '';
      this._syncComposerQuickKeep();
      this._positionPopover(this.els.composer, (clientX ?? rect.left) + 8, (clientY ?? rect.top) + 8);
      this._setPickMode(false);
      this._layoutTargetBoxes();
      window.setTimeout(() => this.els.textarea.focus(), 0);
    },

    _positionPopover(popoverEl, anchorX, anchorY) {
      popoverEl.style.left = '0px';
      popoverEl.style.top = '0px';
      popoverEl.hidden = false;
      const rect = popoverEl.getBoundingClientRect();
      const pos = clampBox(anchorX, anchorY, rect.width || 332, rect.height || 180, this._toolbarClearance());
      popoverEl.style.left = `${pos.left}px`;
      popoverEl.style.top = `${pos.top}px`;
    },

    _openGroupComposer(clientX, clientY) {
      const els = this.state.selected.filter((el) => el && el.isConnected);
      if (!els.length) return;
      if (els.length === 1) {
        const r = els[0].getBoundingClientRect();
        return this._openComposer(els[0], clientX ?? r.left, clientY ?? r.bottom);
      }
      const group = els.map((el, idx) => {
        const r = el.getBoundingClientRect();
        const itemStyles = idx === 0 ? stylesFor(el) : undefined;
        return {
          selector: selectorFor(el),
          label: labelFor(el),
          elementText: textFor(el),
          box: { x: Math.round(r.left), y: Math.round(r.top), width: Math.round(r.width), height: Math.round(r.height) },
          ...(itemStyles ? { styles: itemStyles } : {}),
        };
      });
      const minX = Math.min(...group.map((g) => g.box.x));
      const minY = Math.min(...group.map((g) => g.box.y));
      const maxR = Math.max(...group.map((g) => g.box.x + g.box.width));
      const maxB = Math.max(...group.map((g) => g.box.y + g.box.height));
      const unionBox = { x: minX, y: minY, width: maxR - minX, height: maxB - minY };
      this.state.activeId = null;
      this._renderThread();
      if (window.innerWidth < 768) this._setDrawer(false);
      const src = sourceFor(els[0]);
      const rt = this._runtimeContextFor(els[0]);
      this.state.draft = {
        kind: 'group',
        page: currentRoute(),
        selector: group[0].selector,
        tag: 'group',
        label: `${group.length} elements`,
        elementText: group.map((g) => g.label).join(', ').slice(0, 140),
        viewport: { width: window.innerWidth, height: window.innerHeight },
        pane: this._paneName || 'single',
        scrollY: Math.round(window.scrollY),
        ...sectionContextFor(els[0]),
        box: unionBox,
        ...(group[0].styles ? { styles: group[0].styles } : {}),
        ...(src ? { source: src } : {}),
        ...(rt ? { runtime: rt } : {}),
        ...(this._stressPreset && this._stressPreset !== 'real' ? { stressPreset: this._stressPreset } : {}),
        group,
      };
      this.state.draftEls = els;
      this._resetDraftTags();
      this._setSendPopover(false);
      if (this._shellHosted) {
        this._setPickMode(false);
        this._layoutTargetBoxes();
        this._postToShell({ type: 'baseline-review:comment-draft', draft: this.state.draft, title: `${group[0].selector} (+${group.length - 1} more)` });
        return;
      }
      this.els.composerTarget.textContent = `${group[0].selector} (+${group.length - 1} more)`;
      this.els.textarea.value = '';
      this._syncComposerQuickKeep();
      const firstRect = els[0].getBoundingClientRect();
      this._positionPopover(this.els.composer, (clientX ?? firstRect.left) + 8, (clientY ?? Math.min(firstRect.bottom + 8, window.innerHeight - 240)));
      this._setPickMode(false);
      this._layoutTargetBoxes();
      window.setTimeout(() => this.els.textarea.focus(), 0);
    }
  });
