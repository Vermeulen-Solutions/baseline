  Object.assign(BaselineReviewOverlay.prototype, {
    _setDrawer(open) {
      if (this._shellHosted) {
        this.state.drawerOpen = Boolean(open);
        this.els.drawer.hidden = true;
        if (this.state.drawerOpen) {
          try { window.parent.postMessage({ type: 'baseline-review:open-rail', tab: 'notes' }, window.location.origin); } catch {}
        }
        return;
      }
      this.state.drawerOpen = Boolean(open);
      if (this.state.drawerOpen && this.state.tunerOpen) this._setTuner(false);
      this.els.drawer.hidden = !this.state.drawerOpen;
      this.els.drawerBtn.setAttribute('aria-expanded', String(this.state.drawerOpen));
      if (this.state.drawerOpen) {
        this.state.activeId = null;
        this._renderThread();
        this._syncToolbarHeight();
        this._layoutPins();
        this._renderDrawer();
      }
    },

    _setTuner(open) {
      if (this._shellHosted) {
        this.state.tunerOpen = Boolean(open);
        this.els.tuner.hidden = true;
        if (this.state.tunerOpen) {
          try { window.parent.postMessage({ type: 'baseline-review:open-rail', tab: 'design' }, window.location.origin); } catch {}
          this._postTunerData();
        }
        return;
      }
      this.state.tunerOpen = Boolean(open);
      if (this.state.tunerOpen && this.state.drawerOpen) this._setDrawer(false);
      if (this.state.tunerOpen && this.state.collapsed) this._setCollapsed(false);
      if (!this.state.tunerOpen && this.state.tunePickMode) this._setTunePickMode(false);
      this.els.tuner.hidden = !this.state.tunerOpen;
      this.els.tuneBtn.setAttribute('aria-pressed', String(this.state.tunerOpen));
      this.els.tuneBtn.setAttribute('aria-expanded', String(this.state.tunerOpen));
      if (this.state.tunerOpen) {
        this.state.activeId = null;
        this._renderThread();
        this._syncToolbarHeight();
        this._renderTuner();
      }
    },

    _setTunePickMode(on) {
      this.state.tunePickMode = Boolean(on);
      if (this.state.tunePickMode && this.state.pickMode) this._setPickMode(false);
      if (this.state.tunePickMode && this.state.copyMode) this._setCopyMode(false);
      if (this.state.tunePickMode && this._remixMode) this._setRemixMode(false);
      if (this.state.tunePickMode && this._focalPickMode) this._setFocalPickMode(false);
      this.els.tunerPickBtn.setAttribute('aria-pressed', String(this.state.tunePickMode));
      this.els.pickHint.hidden = this._shellHosted || !(this.state.pickMode || this.state.tunePickMode || this.state.copyMode);
      if (this.state.tunePickMode && this.els.pickHintText) {
        this.els.pickHintText.textContent = 'Click any element to tune · Esc exits';
      }
      this._setPickStylesheet(this.state.pickMode || this.state.tunePickMode);
      if (!this.state.tunePickMode) {
        try { window.getSelection()?.removeAllRanges?.(); } catch {}
        window.requestAnimationFrame(() => {
          if (!this.state.tunePickMode && !this._activeCopyEdit) {
            try { window.getSelection()?.removeAllRanges?.(); } catch {}
          }
        });
      }
      if (!this.state.tunePickMode && !this.state.copyMode && !this.state.pickMode) {
        this.state.hoverEl = null;
        this.els.hoverBox.hidden = true;
        this.els.hoverBox.style.cssText = '';
        this.els.hoverTip.hidden = true;
        this.els.flashBox.hidden = true;
      }
    },

    _applyTunerEdit(ctrl, rawNum, opts = {}) {
      const safeToken = typeof opts.token === 'string' && /^--[a-zA-Z0-9_-]{1,64}$/.test(opts.token.trim())
        ? opts.token.trim()
        : '';
      const rawCssValue = typeof opts.cssValue === 'string' && !/[;{}]/.test(opts.cssValue) ? opts.cssValue.trim() : '';
      const valueStr = safeToken && safeToken !== ctrl.property
        ? (rawCssValue || `var(${safeToken})`)
        : `${rawNum}${ctrl.unit || ''}`;
      const key = `${ctrl.targetSelector}\0${ctrl.property}`;
      let entry = this._tunerEdits.get(key);
      if (!entry) {
        const inlineBefore = ctrl.targetEl.style.getPropertyValue(ctrl.property);
        const inlinePriority = ctrl.targetEl.style.getPropertyPriority(ctrl.property);
        const hadInline = inlineBefore !== '';
        const before = ctrl.initialDisplay || inlineBefore || window.getComputedStyle(ctrl.targetEl).getPropertyValue(ctrl.property).trim() || 'initial';
        entry = {
          target: ctrl.targetSelector,
          property: ctrl.property,
          before,
          after: valueStr,
          ...(safeToken ? { token: safeToken } : {}),
          restore: () => {
            if (hadInline) ctrl.targetEl.style.setProperty(ctrl.property, inlineBefore, inlinePriority);
            else ctrl.targetEl.style.removeProperty(ctrl.property);
          },
        };
        this._tunerEdits.set(key, entry);
      } else {
        entry.after = valueStr;
        if (safeToken) entry.token = safeToken;
        else delete entry.token;
      }
      ctrl.targetEl.style.setProperty(ctrl.property, valueStr);
      if (ctrl.property === '--lenis-lerp' && window.smoothScroll?.options) {
        const parsedLerp = Number(rawNum);
        if (Number.isFinite(parsedLerp)) window.smoothScroll.options.lerp = parsedLerp;
      }
      if (ctrl.property.startsWith('--motion-') || ctrl.property === '--lenis-lerp' || ctrl.property.startsWith('--shader-')) {
        try {
          window.dispatchEvent(
            new CustomEvent('baseline:tune', {
              detail: { property: ctrl.property, value: valueStr, numericValue: Number(rawNum), reset: false },
            }),
          );
        } catch {}
      }
      if (ctrl.property.startsWith('--shader-')) {
        try { window.dispatchEvent(new CustomEvent('baseline:shader-redraw')); } catch {}
      }
      this._syncTunerFooter();
      this._scheduleLayout();
    },

    _syncTunerFooter() {
      const count = this._tunerEdits.size;
      this.els.tunerChangedCount.textContent = `${count} changed`;
      this.els.tunerResetBtn.disabled = count === 0;
      this.els.tunerCopyBtn.disabled = count === 0;
      this.els.tunerSaveBtn.disabled = count === 0;
    },

    _renderTunerSection(title, controls, targetNote) {
      const section = document.createElement('section');
      section.className = 'tuner__section';
      const head = document.createElement('div');
      head.className = 'tuner__section-head';
      const heading = document.createElement('span');
      heading.textContent = title;
      head.appendChild(heading);
      if (targetNote) {
        const note = document.createElement('span');
        note.className = 'tuner__target';
        note.textContent = targetNote;
        note.title = targetNote;
        head.appendChild(note);
      }
      section.appendChild(head);

      for (const ctrl of controls) {
        const key = `${ctrl.targetSelector}\0${ctrl.property}`;
        const existing = this._tunerEdits.get(key);
        const parsedExisting = existing ? parseNumericCss(existing.after) : null;
        const currentVal = parsedExisting ? Math.min(ctrl.max, Math.max(ctrl.min, parsedExisting.num)) : ctrl.value;
        const currentDisplay = existing ? existing.after : `${currentVal}${ctrl.unit || ''}`;

        const row = document.createElement('div');
        row.className = 'tuner__row';

        const labelRow = document.createElement('div');
        labelRow.className = 'tuner__label-row';
        const nameEl = document.createElement('label');
        nameEl.className = 'tuner__name';
        nameEl.textContent = ctrl.label;
        const valEl = document.createElement('span');
        valEl.className = 'tuner__val';
        valEl.textContent = currentDisplay;
        labelRow.append(nameEl, valEl);

        const range = document.createElement('input');
        range.type = 'range';
        range.className = 'tuner__range';
        range.min = String(ctrl.min);
        range.max = String(ctrl.max);
        range.step = String(ctrl.step);
        range.value = String(currentVal);
        range.setAttribute('aria-label', `${ctrl.label} (${ctrl.targetSelector})`);
        range.addEventListener('input', () => {
          const num = Number(range.value);
          valEl.textContent = `${num}${ctrl.unit || ''}`;
          this._applyTunerEdit(ctrl, num);
        });

        row.append(labelRow, range);
        section.appendChild(row);
      }
      return section;
    },

    _renderTuner() {
      this.els.tunerBody.innerHTML = '';
      const manifest = readTunerManifest();
      const manifestVars = new Set(manifest.filter((c) => c.property.startsWith('--')).map((c) => c.property));
      const rootTokens = discoverRootTokens(manifestVars);

      if (manifest.length) {
        this.els.tunerBody.appendChild(this._renderTunerSection('Controls', manifest));
      }

      if (this.state.tuneTargetEl && this.state.tuneTargetEl.isConnected) {
        const elControls = elementControlsFor(this.state.tuneTargetEl);
        const elSel = selectorFor(this.state.tuneTargetEl);
        this.els.tunerBody.appendChild(this._renderTunerSection('Element', elControls, elSel));
      } else {
        const hint = document.createElement('div');
        hint.className = 'tuner__empty';
        hint.textContent = 'Use Pick element to adjust font-size, line-height, padding, gap, or radius on any element.';
        this.els.tunerBody.appendChild(hint);
      }

      const shaderTokens = rootTokens.filter((t) => t.group === 'shader');
      const generalRootTokens = rootTokens.filter((t) => t.group !== 'shader');

      if (shaderTokens.length) {
        this.els.tunerBody.appendChild(this._renderTunerSection('Shader', shaderTokens));
      }

      if (generalRootTokens.length) {
        this.els.tunerBody.appendChild(this._renderTunerSection('Tokens (:root)', generalRootTokens));
      } else if (!manifest.length && !shaderTokens.length) {
        const empty = document.createElement('div');
        empty.className = 'tuner__empty';
        empty.textContent = 'No numeric :root tokens found in same-origin stylesheets.';
        this.els.tunerBody.appendChild(empty);
      }

      this._syncTunerFooter();
    },

    _resetTuner() {
      let hadMotionEdit = false;
      let hadShaderEdit = false;
      for (const entry of this._tunerEdits.values()) {
        if (entry.property.startsWith('--motion-') || entry.property === '--lenis-lerp') hadMotionEdit = true;
        if (entry.property.startsWith('--shader-')) hadShaderEdit = true;
        try { entry.restore(); } catch {}
      }
      this._tunerEdits.clear();
      if (this._activeShaderPreset) {
        this._activeShaderPreset = '';
        for (const el of document.querySelectorAll('[data-shader-surface]')) {
          if (el.dataset && el.dataset.brInitialShaderPreset) {
            el.dataset.shaderPreset = el.dataset.brInitialShaderPreset;
            hadShaderEdit = true;
          }
        }
      }
      if (hadMotionEdit || hadShaderEdit) {
        try {
          window.dispatchEvent(new CustomEvent('baseline:tune', { detail: { reset: true } }));
        } catch {}
      }
      if (hadShaderEdit) {
        try {
          window.dispatchEvent(new CustomEvent('baseline:shader-redraw'));
        } catch {}
      }
      this._renderTuner();
      this._scheduleLayout();
      this._notify('Reset');
    },

    async _copyTunerCss() {
      if (!this._tunerEdits.size) return this._notify('No changes');
      const byTarget = new Map();
      for (const entry of this._tunerEdits.values()) {
        if (!byTarget.has(entry.target)) byTarget.set(entry.target, []);
        byTarget.get(entry.target).push(`  ${entry.property}: ${entry.after};`);
      }
      const blocks = Array.from(byTarget.entries()).map(([target, props]) => `${target} {\n${props.join('\n')}\n}`);
      try {
        await navigator.clipboard.writeText(blocks.join('\n\n'));
        this._notify('Copied CSS');
      } catch {
        this._notify('Clipboard unavailable');
      }
    },

    async _saveTunerComment() {
      if (!this._tunerEdits.size) return this._notify('No changes');
      const tunerChanges = Array.from(this._tunerEdits.values()).map(({ target, property, before, after, token }) => ({
        target,
        property,
        before,
        after,
        ...(token ? { token } : {}),
      }));
      const summary = tunerChanges.map((c) => `${c.target} ${c.property}: ${c.before} -> ${c.after}`).join('; ');
      const note = this.els.tunerNote.value.trim();
      const text = note ? `${note} (${summary})` : `Live tune: ${summary}`;
      const uniqueTargets = Array.from(new Set(tunerChanges.map((c) => c.target)));
      const selector = uniqueTargets.length === 1 ? uniqueTargets[0] : 'tune';
      const payload = {
        kind: 'tune',
        page: currentRoute(),
        selector,
        label: 'live tuner',
        viewport: { width: window.innerWidth, height: window.innerHeight },
        ...(this._stressPreset && this._stressPreset !== 'real' ? { stressPreset: this._stressPreset } : {}),
        tunerChanges,
        text,
      };
      const res = await fetch('/__review/comments', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) return this._notify('Save failed');
      const data = await res.json();
      this.els.tunerNote.value = '';
      if (data.store) this._applyStore(data.store);
      else await this._refresh(true);
      this._notify('Saved tune');
    },

    _updateHover() {
      const el = this.state.hoverEl;
      if (!el || !el.isConnected) {
        this.els.hoverBox.hidden = true;
        this.els.hoverTip.hidden = true;
        return;
      }
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) {
        this.els.hoverBox.hidden = true;
        this.els.hoverTip.hidden = true;
        return;
      }
      this.els.hoverBox.hidden = false;
      this.els.hoverBox.style.left = `${r.left}px`;
      this.els.hoverBox.style.top = `${r.top}px`;
      this.els.hoverBox.style.width = `${r.width}px`;
      this.els.hoverBox.style.height = `${r.height}px`;

      this.els.hoverTip.innerHTML = '';
      const lbl = document.createElement('span');
      if (this._clientMode) {
        lbl.textContent = labelFor(el);
        this.els.hoverTip.append(lbl);
      } else {
        const shortSrc = formatSourceShort(sourceFor(el));
        lbl.textContent = shortSrc ? `${labelFor(el)} · ${shortSrc}` : labelFor(el);
        const dim = document.createElement('span');
        dim.className = 'hover-tip__dim';
        dim.textContent = `${Math.round(r.width)}×${Math.round(r.height)}`;
        this.els.hoverTip.append(lbl, dim);
      }
      this.els.hoverTip.hidden = false;
      const tipRect = this.els.hoverTip.getBoundingClientRect();
      const tipPos = clampBox(r.left, r.top - 28 < 46 ? r.bottom + 6 : r.top - 28, tipRect.width || 160, tipRect.height || 24, this._toolbarClearance());
      this.els.hoverTip.style.left = `${tipPos.left}px`;
      this.els.hoverTip.style.top = `${tipPos.top}px`;
    },

    _openComposer(el, clientX, clientY, options = {}) {
      const r = el.getBoundingClientRect();
      const selector = selectorFor(el);
      const styles = stylesFor(el);
      const src = sourceFor(el);
      const rt = this._runtimeContextFor(el);
      this.state.activeId = null;
      this._renderThread();
      if (window.innerWidth < 768) this._setDrawer(false);
      this.state.draft = {
        kind: 'element',
        page: currentRoute(),
        selector,
        tag: el.tagName.toLowerCase(),
        label: labelFor(el),
        elementText: textFor(el),
        viewport: { width: window.innerWidth, height: window.innerHeight },
        pane: this._paneName || 'single',
        scrollY: Math.round(window.scrollY),
        ...sectionContextFor(el),
        box: { x: Math.round(r.left), y: Math.round(r.top), width: Math.round(r.width), height: Math.round(r.height) },
        ...(styles ? { styles } : {}),
        ...(src ? { source: src } : {}),
        ...(rt ? { runtime: rt } : {}),
        ...(this._stressPreset && this._stressPreset !== 'real' ? { stressPreset: this._stressPreset } : {}),
      };
      this.state.draftEls = [el];
      this._resetDraftTags();
      this._setSendPopover(false);
      const shortSrc = formatSourceShort(src);
      const prefillText = typeof options?.prefillText === 'string' ? options.prefillText : '';
      const diagnosticCode = typeof options?.diagnosticCode === 'string' ? options.diagnosticCode : '';
      if (this._shellHosted) {
        this._setPickMode(false);
        this._layoutTargetBoxes();
        try {
          window.parent.postMessage({
            type: 'baseline-review:comment-draft',
            draft: this.state.draft,
            title: shortSrc ? `${selector} · ${shortSrc}` : selector,
            ...(prefillText ? { prefillText } : {}),
            ...(diagnosticCode ? { diagnosticCode } : {}),
          }, window.location.origin);
        } catch {}
        return;
      }
      this.els.composerTarget.textContent = shortSrc ? `${selector} · ${shortSrc}` : selector;
      this.els.textarea.value = prefillText;
      this._syncComposerQuickKeep();
      this._positionPopover(this.els.composer, (clientX ?? r.left) + 8, (clientY ?? r.bottom) + 8);
      this._setPickMode(false);
      this._layoutTargetBoxes();
      window.setTimeout(() => this.els.textarea.focus(), 0);
    },

    _syncComposerQuickKeep() {
      if (!this.els.quickKeepBtn) return;
      const busy = Boolean(this.els.textarea.value.trim()) || this.state.draftTags.length > 0;
      this.els.quickKeepBtn.disabled = busy;
    },

    async _submitQuickKeep() {
      if (!this.state.draft) return;
      const payload = { ...this.state.draft, tags: ['keep'], text: '' };
      const res = await fetch('/__review/comments', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) return this._notify('Save failed');
      const data = await res.json();
      this._closeComposer();
      if (data.store) this._applyStore(data.store, 'local');
      else await this._refresh(true);
      this._notify('Marked Keep');
    },

    _resetDraftTags() {
      this.state.draftTags = [];
      for (const btn of this.els.composer.querySelectorAll('[data-tag]')) {
        btn.setAttribute('aria-pressed', 'false');
      }
      this._syncComposerQuickKeep();
    },

    _toggleDraftTag(tagId) {
      const idx = this.state.draftTags.indexOf(tagId);
      if (idx === -1) this.state.draftTags.push(tagId);
      else this.state.draftTags.splice(idx, 1);
      const btn = this.els.composer.querySelector(`[data-tag="${cssEscape(tagId)}"]`);
      if (btn) btn.setAttribute('aria-pressed', String(idx === -1));
      this._syncComposerQuickKeep();
    },

    _closeComposer() {
      this.state.draft = null;
      this.state.draftEls = [];
      this._resetDraftTags();
      this.els.composer.hidden = true;
      this.els.textarea.value = '';
      this._syncComposerQuickKeep();
      this._layoutTargetBoxes();
    },

    async _submitDraft() {
      const text = this.els.textarea.value.trim();
      const tags = [...this.state.draftTags];
      if ((!text && !tags.length) || !this.state.draft) return;
      const payload = { ...this.state.draft, ...(tags.length ? { tags } : {}), text };
      const res = await fetch('/__review/comments', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) return this._notify('Save failed');
      const data = await res.json();
      this._closeComposer();
      if (data.store) this._applyStore(data.store, 'local');
      else await this._refresh(true);
      this._notify('Saved');
    },

    _syncSendDirectionPills() {
      for (const btn of this.els.sendPopover.querySelectorAll('[data-direction]')) {
        btn.setAttribute('aria-pressed', String(btn.dataset.direction === this.state.direction));
      }
    },

    _setSendPopover(open) {
      if (this._shellHosted) {
        this.state.sendOpen = Boolean(open);
        this.els.sendPopover.hidden = true;
        if (this.state.sendOpen) {
          try { window.parent.postMessage({ type: 'baseline-review:open-rail', tab: 'notes', focusSend: true }, window.location.origin); } catch {}
        }
        return;
      }
      this.state.sendOpen = Boolean(open);
      if (!this.state.sendOpen) {
        this.els.sendPopover.hidden = true;
        return;
      }
      if (this.state.pickMode) this._setPickMode(false);
      if (this.state.copyMode) this._setCopyMode(false);
      if (!this.els.composer.hidden) this._closeComposer();
      this.state.activeId = null;
      this._renderThread();
      this.els.sendMarkInput.value = this.state.mark !== null && this.state.mark !== undefined ? String(this.state.mark) : '';
      this.els.sendNoteInput.value = this.state.sendNote || '';
      this._syncSendDirectionPills();
      this._positionPopover(this.els.sendPopover, window.innerWidth - 344, window.innerHeight - this._toolbarClearance() - 280);
      window.setTimeout(() => this.els.sendMarkInput.focus(), 0);
    },

    async _setStatus(id, status) {
      const res = await fetch(`/__review/comments/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) return this._notify('Update failed');
      const data = await res.json();
      if (!isActiveStatus(status) && this.state.activeId === id) this.state.activeId = null;
      if (data.store) this._applyStore(data.store);
      else await this._refresh(true);
    },

    async _deleteComment(id) {
      const res = await fetch(`/__review/comments/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({}),
      });
      if (!res.ok) {
        if (this._clientMode) {
          if (res.status === 429) return this._notify(this._clientLang === 'fr' ? 'Trop de requêtes' : 'Too many requests');
          return this._notify(this._clientLang === 'fr' ? 'Suppression impossible' : 'Could not remove comment');
        }
        return this._notify('Delete failed');
      }
      const data = await res.json();
      if (this.state.activeId === id) this.state.activeId = null;
      if (data.store) this._applyStore(data.store);
      else await this._refresh(true);
    },

    async _copyOpen() {
      const open = this.state.comments.filter((c) => isActiveStatus(c.status));
      if (!open.length && !this.state.direction && (this.state.mark === null || this.state.mark === undefined) && !this.state.sendNote) {
        return this._notify('No open comments');
      }
      const md = formatMarkdown(open, { direction: this.state.direction, mark: this.state.mark, sendNote: this.state.sendNote });
      try {
        await navigator.clipboard.writeText(md);
        this._notify(`Copied ${open.length}`);
      } catch {
        this._notify('Clipboard unavailable');
      }
    },

    async _sendFeedback() {
      const rawMark = this.els.sendMarkInput.value.trim();
      let mark = null;
      if (rawMark !== '') {
        const parsed = Number(rawMark);
        if (!Number.isFinite(parsed) || parsed < 0 || parsed > 10) {
          return this._notify('Mark must be 0-10');
        }
        mark = parsed;
      }
      const note = this.els.sendNoteInput.value.trim();
      const res = await fetch('/__review/send', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          page: currentRoute(),
          direction: this.state.direction,
          mark,
          note,
        }),
      });
      if (!res.ok) return this._notify('Send failed');
      const data = await res.json();
      this._setSendPopover(false);
      if (data.store) this._applyStore(data.store);
      this._notify('Sent');
    },

    async _loadPages() {
      try {
        const res = await fetch('/__review/pages', { cache: 'no-store' });
        if (!res.ok) return;
        const data = await res.json();
        const pages = Array.isArray(data.pages) ? data.pages : [];
        this.state.pages = pages;
        if (pages.length <= 1) {
          this.els.navGroup.hidden = true;
          return;
        }
        const cur = currentRoute() === '/' ? 'index.html' : currentRoute().replace(/^\/+/, '');
        this.els.navSelect.innerHTML = '';
        for (const p of pages) {
          const opt = document.createElement('option');
          opt.value = p;
          opt.textContent = p;
          if (p === cur) opt.selected = true;
          this.els.navSelect.appendChild(opt);
        }
        this.els.navGroup.hidden = false;
      } catch {}
    },

    _stepPage(delta) {
      const pages = this.state.pages;
      if (pages.length <= 1) return;
      const cur = currentRoute() === '/' ? 'index.html' : currentRoute().replace(/^\/+/, '');
      const idx = Math.max(0, pages.indexOf(cur));
      const next = pages[(idx + delta + pages.length) % pages.length];
      window.location.assign(pageHref(next));
    },

    async _refresh(force, origin = 'remote') {
      try {
        const res = await fetch('/__review/comments', { cache: 'no-store' });
        if (!res.ok) return;
        const store = await res.json();
        if (force || store.revision !== this.state.revision) {
          this._applyStore(store, origin);
        }
      } catch {}
    },

    _applyStore(store, origin = 'local') {
      const prevById = new Map(this.state.comments.map((c) => [c.id, c]));
      const hadInitial = this.state.revision >= 0;
      this.state.revision = store.revision ?? 0;
      this.state.lastSentAt = store.lastSentAt ?? null;
      this.state.direction = store.direction ?? null;
      this.state.mark = store.mark !== undefined ? store.mark : null;
      this.state.sendNote = store.sendNote || '';
      this.state.comments = Array.isArray(store.comments) ? store.comments : [];

      if (!this._clientMode && hadInitial && origin === 'remote') {
        const route = currentRoute();
        let notice = null;
        for (const next of this.state.comments) {
          if (normalizeRoute(next.page) !== route) continue;
          const prev = prevById.get(next.id);
          if (!prev) continue;
          if (next.status !== prev.status && (next.status === 'acknowledged' || next.status === 'resolved' || next.status === 'dismissed')) {
            notice = { text: `Agent ${next.status} ${next.id}`, id: next.id };
          } else if ((next.replies?.length || 0) > (prev.replies?.length || 0)) {
            const latestReply = next.replies[next.replies.length - 1];
            if (latestReply?.author && latestReply.author !== 'owner') {
              notice = { text: `Agent replied on ${next.id}`, id: next.id };
            }
          }
        }
        if (notice) this._notify(notice.text, notice.id);
      }

      this._renderAll();
    },

    _routeComments() {
      const route = currentRoute();
      return this.state.comments.filter((c) => normalizeRoute(c.page) === route);
    },

    _renderAll() {
      const openCount = this.state.comments.filter((c) => isActiveStatus(c.status)).length;
      this.els.countBadge.textContent = String(openCount);
      this.els.collapsedCount.textContent = String(openCount);
      this.els.collapsedCount.hidden = openCount === 0;
      this._postShellState();
      this._syncSendStyle();
      this._renderPins();
      this._renderThread();
      if (this.state.drawerOpen) this._renderDrawer();
    },

    _renderPins() {
      this.els.pins.innerHTML = '';
      const clientKinds = new Set(['element', 'region', 'copy', 'site']);
      const open = this._routeComments().filter((c) => isActiveStatus(c.status) && (!this._clientMode || clientKinds.has(c.kind)));
      open.forEach((comment, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'pin';
        btn.dataset.id = comment.id;
        btn.dataset.status = comment.status || 'open';
        if (comment.kind === 'doubt') {
          const answered = Boolean(comment.resolution && comment.resolution.choice);
          btn.dataset.kind = 'doubt';
          btn.dataset.answered = String(answered);
          btn.textContent = answered ? '✓' : '?';
          btn.setAttribute('aria-label', `Reviewer doubt: ${comment.question || comment.text || comment.selector}`);
        } else {
          btn.textContent = String(idx + 1);
          btn.setAttribute('aria-label', `Pin ${idx + 1}: ${comment.text || comment.selector}`);
        }
        btn.dataset.active = String(this.state.activeId === comment.id);
        this.els.pins.appendChild(btn);
      });
      this._layoutPins();
    },

    _layoutPins() {
      const pins = this.els.pins.querySelectorAll('.pin');
      const placed = [];
      const unanchored = new Set();
      const maxTop = Math.max(12, window.innerHeight - this._toolbarClearance() - 12);
      for (const pin of pins) {
        const comment = this.state.comments.find((c) => c.id === pin.dataset.id);
        if (!comment) { pin.hidden = true; continue; }
        let left;
        let top;
        if (comment.region && (comment.kind === 'region' || comment.selector === 'region')) {
          const rx = comment.region.x - window.scrollX;
          const ry = comment.region.y - window.scrollY;
          if (ry + comment.region.height < 0 || ry > window.innerHeight || rx + comment.region.width < 0 || rx > window.innerWidth) {
            pin.hidden = true;
            continue;
          }
          left = Math.min(Math.max(8, rx), window.innerWidth - 32);
          top = Math.min(Math.max(8, ry), maxTop);
        } else {
          if (comment.kind === 'tune' && (!comment.selector || comment.selector === 'tune' || comment.selector === ':root')) {
            pin.hidden = true;
            continue;
          }
          let target = null;
          try { target = document.querySelector(comment.selector); } catch {}
          if (!target) {
            unanchored.add(comment.id);
            pin.hidden = true;
            continue;
          }
          const r = target.getBoundingClientRect();
          if (r.width === 0 && r.height === 0) {
            unanchored.add(comment.id);
            pin.hidden = true;
            continue;
          }
          if (r.bottom < 0 || r.top > window.innerHeight || r.right < 0 || r.left > window.innerWidth) {
            pin.hidden = true;
            continue;
          }
          left = Math.min(Math.max(8, r.right - 12), window.innerWidth - 32);
          top = Math.min(Math.max(8, r.top - 10), maxTop);
        }
        for (let tries = 0; tries < 6; tries++) {
          const hit = placed.some((p) => Math.abs(p.left - left) < 22 && Math.abs(p.top - top) < 22);
          if (!hit) break;
          if (left > 36) left -= 26;
          else top = Math.min(top + 26, maxTop);
        }
        placed.push({ left, top });
        pin.hidden = false;
        pin.style.left = `${left}px`;
        pin.style.top = `${top}px`;
        pin.dataset.active = String(this.state.activeId === comment.id);
      }
      this.state.unanchoredIds = unanchored;
      if (this.els.unanchoredBadge) {
        this.els.unanchoredBadge.textContent = `${unanchored.size} unanchored`;
        this.els.unanchoredBadge.hidden = unanchored.size === 0;
      }
      if (this.state.activeId) this._positionThread();
    },

    _renderThread() {
      const comment = this.state.comments.find((c) => c.id === this.state.activeId);
      if (!comment) {
        this.els.thread.hidden = true;
        this.els.thread.innerHTML = '';
        this._layoutTargetBoxes();
        return;
      }
      this.els.thread.innerHTML = '';
      const head = document.createElement('div');
      head.className = 'popover__head';
      const sel = document.createElement('span');
      sel.className = 'popover__sel';
      const hasGroup = Array.isArray(comment.group) && comment.group.length > 1;
      const hasNearby = Array.isArray(comment.nearby) && comment.nearby.length > 0;
      const groupNote = hasGroup ? ` (+${comment.group.length - 1} more)` : '';
      const regionNote = comment.region ? ` (${comment.region.width}×${comment.region.height})` : '';
      const statusBadge = comment.status === 'acknowledged' ? ' · Working...' : '';
      sel.textContent = this._clientMode
        ? `${comment.sectionLabel || comment.label || (this._clientLang === 'fr' ? 'Note' : 'Note')}${comment.authorName ? ` · ${comment.authorName}` : ''}`
        : `${comment.id} · ${comment.selector}${regionNote}${groupNote}${statusBadge}`;
      const close = document.createElement('button');
      close.type = 'button';
      close.className = 'btn btn--icon';
      close.dataset.act = 'close-thread';
      close.setAttribute('aria-label', 'Close thread');
      close.textContent = '×';
      head.append(sel, close);

      const note = document.createElement('p');
      note.className = 'item__note';
      note.textContent = comment.text;
      this.els.thread.appendChild(head);
      if (comment.text) this.els.thread.appendChild(note);

      if (!this._clientMode && Array.isArray(comment.tags) && comment.tags.length) {
        const tagRow = document.createElement('div');
        tagRow.className = 'group-chips';
        for (const tagId of comment.tags) {
          const found = QUICK_TAGS.find((t) => t.id === tagId);
          const chip = document.createElement('span');
          chip.className = 'tag-badge';
          chip.textContent = found ? found.label : tagId;
          tagRow.appendChild(chip);
        }
        this.els.thread.appendChild(tagRow);
      }

      if (Array.isArray(comment.copyChanges) && comment.copyChanges.length) {
        for (const ch of comment.copyChanges) {
          const diff = document.createElement('div');
          diff.className = 'copy-diff';
          const bef = document.createElement('span');
          bef.className = 'copy-diff__before';
          bef.textContent = ch.before;
          const aft = document.createElement('span');
          aft.className = 'copy-diff__after';
          aft.textContent = ch.after;
          diff.append(bef, aft);
          this.els.thread.appendChild(diff);
        }
      }

      if (!this._clientMode && hasGroup) {
        const chips = document.createElement('div');
        chips.className = 'group-chips';
        for (const item of comment.group.slice(0, 4)) {
          const chip = document.createElement('span');
          chip.className = 'group-chip';
          chip.textContent = item.selector;
          chips.appendChild(chip);
        }
        if (comment.group.length > 4) {
          const more = document.createElement('span');
          more.className = 'group-chip';
          more.textContent = `+${comment.group.length - 4} more`;
          chips.appendChild(more);
        }
        this.els.thread.appendChild(chips);
      }

      if (!this._clientMode && hasNearby) {
        const chips = document.createElement('div');
        chips.className = 'group-chips';
        for (const item of comment.nearby.slice(0, 4)) {
          const chip = document.createElement('span');
          chip.className = 'group-chip';
          chip.textContent = item.selector;
          chips.appendChild(chip);
        }
        this.els.thread.appendChild(chips);
      }

      if (Array.isArray(comment.replies) && comment.replies.length) {
        const list = document.createElement('div');
        list.className = 'replies';
        for (const reply of comment.replies) {
          const line = document.createElement('div');
          const authorLabel = this._clientMode
            ? (reply.author === 'client'
              ? (comment.authorName || 'Client')
              : (this._clientLang === 'fr' ? 'Équipe' : 'Studio'))
            : (reply.author || 'agent');
          line.textContent = `${authorLabel}: ${reply.text}`;
          list.appendChild(line);
        }
        this.els.thread.appendChild(list);
      }

      const actions = document.createElement('div');
      actions.className = 'row row--between';
      const vp = document.createElement('span');
      vp.style.fontSize = '11px';
      vp.style.color = 'var(--br-muted)';
      vp.textContent = !this._clientMode && comment.viewport ? `${comment.viewport.width}×${comment.viewport.height}` : '';

      const btns = document.createElement('div');
      btns.className = 'row';
      if (this._clientMode) {
        if (comment.author === 'client') {
          const del = document.createElement('button');
          del.type = 'button';
          del.className = 'btn btn--danger';
          del.dataset.act = 'delete';
          del.dataset.id = comment.id;
          del.textContent = this._clientLang === 'fr' ? 'Supprimer' : 'Remove';
          btns.append(del);
        }
      } else {
        const del = document.createElement('button');
        del.type = 'button';
        del.className = 'btn btn--danger';
        del.dataset.act = 'delete';
        del.dataset.id = comment.id;
        del.textContent = 'Delete';

        const toggle = document.createElement('button');
        toggle.type = 'button';
        toggle.className = 'btn btn--primary';
        toggle.dataset.act = isActiveStatus(comment.status) ? 'resolve' : 'reopen';
        toggle.dataset.id = comment.id;
        toggle.textContent = isActiveStatus(comment.status) ? 'Resolve' : 'Reopen';

        btns.append(del, toggle);
      }
      actions.append(vp, btns);
      this.els.thread.appendChild(actions);
      this.els.thread.hidden = false;
      this._layoutTargetBoxes();
      this._positionThread();
    },

    _positionThread() {
      const pin = this.els.pins.querySelector(`.pin[data-id="${cssEscape(this.state.activeId)}"]`);
      this.els.thread.style.left = '0px';
      this.els.thread.style.top = '0px';
      const tr = this.els.thread.getBoundingClientRect();
      const clearance = this._toolbarClearance();
      if (!pin || pin.hidden) {
        const pos = clampBox(window.innerWidth - (tr.width || 332) - 16, 20, tr.width || 332, tr.height || 180, clearance);
        this.els.thread.style.left = `${pos.left}px`;
        this.els.thread.style.top = `${pos.top}px`;
        return;
      }
      const r = pin.getBoundingClientRect();
      const pos = clampBox(r.left - 140, r.bottom + 8, tr.width || 332, tr.height || 180, clearance);
      this.els.thread.style.left = `${pos.left}px`;
      this.els.thread.style.top = `${pos.top}px`;
    },

    _renderDrawer() {
      const route = currentRoute();
      const filtered = this.state.comments.filter((c) => {
        if (!this.state.allPages && normalizeRoute(c.page) !== route) return false;
        if (this.state.filter === 'open') return isActiveStatus(c.status);
        if (this.state.filter === 'resolved') return !isActiveStatus(c.status);
        return true;
      });
      if (this.els.unanchoredBadge) {
        const unCount = this.state.unanchoredIds?.size || 0;
        this.els.unanchoredBadge.textContent = `${unCount} unanchored`;
        this.els.unanchoredBadge.hidden = unCount === 0;
      }
      this.els.drawerList.innerHTML = '';
      if (!filtered.length) {
        const empty = document.createElement('div');
        empty.className = 'empty';
        empty.textContent = 'No comments in this view.';
        this.els.drawerList.appendChild(empty);
        return;
      }

      for (const comment of filtered) {
        const card = document.createElement('article');
        card.className = 'item';

        const meta = document.createElement('div');
        meta.className = 'item__meta';
        const left = document.createElement('span');
        const statusText = comment.status === 'acknowledged' ? 'Working...' : comment.status;
        left.textContent = `${comment.id} · ${statusText}`;
        const right = document.createElement('span');
        const srcShort = formatSourceShort(comment.source);
        right.textContent = `${comment.page}${comment.viewport ? ` · ${comment.viewport.width}px` : ''}${srcShort ? ` · ${srcShort}` : ''}`;
        meta.append(left, right);
        if (this.state.unanchoredIds?.has(comment.id)) {
          const ub = document.createElement('span');
          ub.className = 'badge badge--warn';
          ub.textContent = 'unanchored';
          meta.appendChild(ub);
        }

        const goto = document.createElement('button');
        goto.type = 'button';
        goto.className = 'item__goto';
        goto.dataset.id = comment.id;

        const note = document.createElement('p');
        note.className = 'item__note';
        if (comment.text) note.textContent = comment.text;
        else if (Array.isArray(comment.copyChanges) && comment.copyChanges.length) {
          const ch = comment.copyChanges[0];
          note.textContent = `"${ch.before}" -> "${ch.after}"`;
        } else if (Array.isArray(comment.tags) && comment.tags.length) {
          note.textContent = comment.tags.map((id) => QUICK_TAGS.find((t) => t.id === id)?.label || id).join(', ');
        }
        const sel = document.createElement('span');
        sel.className = 'item__sel';
        const grp = Array.isArray(comment.group) && comment.group.length > 1 ? ` (+${comment.group.length - 1} elements)` : '';
        sel.textContent = `${comment.selector}${grp}${comment.elementText ? ` — ${comment.elementText}` : ''}`;
        goto.append(note, sel);

        card.append(meta, goto);

        if (Array.isArray(comment.tags) && comment.tags.length && comment.text) {
          const tagRow = document.createElement('div');
          tagRow.className = 'group-chips';
          for (const tagId of comment.tags) {
            const chip = document.createElement('span');
            chip.className = 'tag-badge';
            chip.textContent = QUICK_TAGS.find((t) => t.id === tagId)?.label || tagId;
            tagRow.appendChild(chip);
          }
          card.appendChild(tagRow);
        }

        if (Array.isArray(comment.replies) && comment.replies.length) {
          const replies = document.createElement('div');
          replies.className = 'replies';
          for (const reply of comment.replies) {
            const rLine = document.createElement('div');
            rLine.textContent = `${reply.author || 'agent'}: ${reply.text}`;
            replies.appendChild(rLine);
          }
          card.appendChild(replies);
        }

        const actions = document.createElement('div');
        actions.className = 'row';
        const del = document.createElement('button');
        del.type = 'button';
        del.className = 'btn btn--danger';
        del.dataset.act = 'delete';
        del.dataset.id = comment.id;
        del.textContent = 'Delete';

        const toggle = document.createElement('button');
        toggle.type = 'button';
        toggle.className = 'btn btn--ghost';
        toggle.dataset.act = isActiveStatus(comment.status) ? 'resolve' : 'reopen';
        toggle.dataset.id = comment.id;
        toggle.textContent = isActiveStatus(comment.status) ? 'Resolve' : 'Reopen';

        actions.append(del, toggle);
        card.appendChild(actions);
        this.els.drawerList.appendChild(card);
      }
    },

    _jumpTo(id) {
      const comment = this.state.comments.find((c) => c.id === id);
      if (!comment) return;
      if (normalizeRoute(comment.page) !== currentRoute()) {
        window.location.assign(normalizeRoute(comment.page));
        return;
      }
      if (comment.region && (comment.kind === 'region' || comment.selector === 'region')) {
        if (window.innerWidth < 768) this._setDrawer(false);
        const targetTop = Number.isFinite(comment.scrollY) ? comment.scrollY : Math.max(0, comment.region.y - window.innerHeight / 3);
        this._scrollToY(targetTop, { immediate: Boolean(window.smoothScroll) });
        if (comment.region.x > window.innerWidth) {
          window.scrollTo({ left: Math.max(0, comment.region.x - window.innerWidth / 3), top: window.scrollY, behavior: 'instant' });
        }
        this.state.activeId = comment.status === 'resolved' ? null : comment.id;
        this._layoutPins();
        if (this.state.activeId) this._renderThread();
        window.cancelAnimationFrame(this._jumpRaf);
        clearTimeout(this._flashTimer);
        const started = performance.now();
        const trackRegion = (now) => {
          this.els.flashBox.style.left = `${comment.region.x - window.scrollX}px`;
          this.els.flashBox.style.top = `${comment.region.y - window.scrollY}px`;
          this.els.flashBox.style.width = `${comment.region.width}px`;
          this.els.flashBox.style.height = `${comment.region.height}px`;
          this.els.flashBox.hidden = false;
          this._layoutPins();
          this._layoutTargetBoxes();
          if (this.state.activeId) this._positionThread();
          if (now - started < 1400) this._jumpRaf = window.requestAnimationFrame(trackRegion);
          else this.els.flashBox.hidden = true;
        };
        this._jumpRaf = window.requestAnimationFrame(trackRegion);
        return;
      }
      let target = null;
      try { target = document.querySelector(comment.selector); } catch {}
      if (!target) {
        if (comment.kind === 'tune') {
          this.state.activeId = comment.status === 'resolved' ? null : comment.id;
          if (this.state.activeId) this._renderThread();
          return;
        }
        return this._notify('Element not on page');
      }
      if (window.innerWidth < 768) this._setDrawer(false);
      const restorePinnedScroll = Number.isFinite(comment.scrollY) && isInsideStickyOrPinned(target);
      if (restorePinnedScroll) {
        this._scrollToY(comment.scrollY, { immediate: true });
      }
      let tRect = target.getBoundingClientRect();
      const inView = tRect.bottom > 0 && tRect.top < window.innerHeight;
      if (!restorePinnedScroll || !inView) {
        if (window.smoothScroll) {
          const targetTop = Math.max(0, Math.round(tRect.top + window.scrollY - window.innerHeight / 3));
          this._scrollToY(targetTop, { immediate: true });
        } else {
          target.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
        tRect = target.getBoundingClientRect();
      }
      if (this.state.drawerOpen && !this.els.drawer.hidden) {
        const dRect = this.els.drawer.getBoundingClientRect();
        const overlapsDrawer = tRect.right > dRect.left - 12 && tRect.bottom > dRect.top && tRect.top < dRect.bottom;
        this.els.drawer.dataset.side = overlapsDrawer ? 'left' : '';
      } else {
        this.els.drawer.dataset.side = '';
      }
      const clearance = this._toolbarClearance();
      if (!restorePinnedScroll && tRect.bottom > window.innerHeight - clearance) {
        this._scrollToY(window.scrollY + Math.round(tRect.bottom - (window.innerHeight - clearance) + 24), { immediate: Boolean(window.smoothScroll) });
      }
      this.state.activeId = isActiveStatus(comment.status) ? comment.id : null;
      this._layoutPins();
      if (this.state.activeId) this._renderThread();

      window.cancelAnimationFrame(this._jumpRaf);
      clearTimeout(this._flashTimer);
      const started = performance.now();
      const track = (now) => {
        if (!target.isConnected) {
          this.els.flashBox.hidden = true;
          return;
        }
        const r = target.getBoundingClientRect();
        this.els.flashBox.style.left = `${r.left}px`;
        this.els.flashBox.style.top = `${r.top}px`;
        this.els.flashBox.style.width = `${r.width}px`;
        this.els.flashBox.style.height = `${r.height}px`;
        this.els.flashBox.hidden = false;
        this._layoutPins();
        this._layoutTargetBoxes();
        if (this.state.activeId) this._positionThread();
        if (now - started < 1400) {
          this._jumpRaf = window.requestAnimationFrame(track);
        } else {
          this.els.flashBox.hidden = true;
        }
      };
      this._jumpRaf = window.requestAnimationFrame(track);
    }
  });
