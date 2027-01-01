  Object.assign(BaselineReviewOverlay.prototype, {
    _postShellState() {
      if (!this._shellHosted) return;
      const openCount = this.state?.comments ? this.state.comments.filter((c) => isActiveStatus(c.status)).length : 0;
      const unsent = this.els?.unsentCountBadge && !this.els.unsentCountBadge.hidden ? (parseInt(this.els.unsentCountBadge.textContent, 10) || 0) : 0;
      this._postToShell({
        type: 'baseline-review:state',
        route: currentRoute(),
        sseStatus: this._sseStatus || 'live',
        pickMode: Boolean(this.state?.pickMode),
        copyMode: Boolean(this.state?.copyMode),
        motionPaused: Boolean(this.state?.motionPaused),
        motionSpeed: this.state?.motionSpeed ?? 1,
        reducedMotion: Boolean(this._reducedMotion),
        guidesOn: Boolean(this._guidesOn),
        remixMode: Boolean(this._remixMode),
        stressPreset: this._stressPreset || 'real',
        drawerOpen: Boolean(this.state?.drawerOpen),
        tunerOpen: Boolean(this.state?.tunerOpen),
        sendOpen: Boolean(this.state?.sendOpen),
        openCount,
        unsent,
      });
    },

    _connectSse() {
      if (typeof EventSource !== 'function') {
        this._setSseStatus('offline');
        return;
      }
      try {
        const es = new EventSource('/__review/events');
        es.onopen = () => this._setSseStatus('live');
        es.onerror = () => this._setSseStatus(es.readyState === 2 ? 'offline' : 'reconnecting');
        es.addEventListener('store', (event) => {
          this._setSseStatus('live');
          try {
            const store = JSON.parse(event.data);
            if (store && store.revision !== this.state.revision) {
              this._applyStore(store, 'remote');
            }
          } catch {}
        });
        this._eventSource = es;
      } catch {
        this._eventSource = null;
        this._setSseStatus('offline');
      }
    },

    _syncToolbarHeight() {
      if (this._shellHosted) {
        this.style.setProperty('--br-toolbar-h', '0px');
        this._postShellState();
        return 0;
      }
      const activeBar = this.state?.collapsed ? this.els?.collapsedPill : this.els?.toolbar;
      const h = activeBar ? Math.max(34, Math.round(activeBar.getBoundingClientRect().height)) : 42;
      this.style.setProperty('--br-toolbar-h', `${h}px`);
      return h;
    },

    _syncTopBarOffset() {
      if (this._isFramed || !this.els?.topVpBar || this.state?.collapsed) {
        this.style.setProperty('--br-drawer-top', '12px');
        return;
      }
      const vpW = window.innerWidth || 1280;
      const barRect = this.els.topVpBar.getBoundingClientRect();
      const barW = barRect.width || 250;
      const barLeft = vpW - barW - 12;
      let clearance = 10;
      for (const el of document.querySelectorAll('header, [data-sticky-header], nav')) {
        if (el.closest('baseline-review-overlay')) continue;
        const cs = window.getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden') continue;
        const r = el.getBoundingClientRect();
        if (r.height < 16 || r.height > 180 || r.width < 40) continue;
        if (r.top <= 48 && r.bottom > 10 && r.right > barLeft && r.left < vpW) {
          clearance = Math.max(clearance, Math.min(140, Math.ceil(r.bottom) + 8));
        }
      }
      this.els.topVpBar.style.top = `${clearance}px`;
      const barH = Math.ceil(barRect.height || 34);
      this.style.setProperty('--br-drawer-top', `${clearance + barH + 8}px`);
    },

    _toolbarClearance() {
      return this._syncToolbarHeight() + 20;
    },

    _setPickStylesheet(on) {
      if (this._pickStyleEl && !this._pickStyleEl.isConnected) {
        this._pickStyleEl = null;
      }
      if (on) {
        if (!this._pickStyleEl && document.head) {
          const style = document.createElement('style');
          style.setAttribute('data-baseline-review-pick', '');
          style.textContent = 'html, body, body * { cursor: crosshair !important; user-select: none !important; -webkit-user-select: none !important; }';
          document.head.appendChild(style);
          this._pickStyleEl = style;
        }
      } else if (this._pickStyleEl) {
        this._pickStyleEl.remove();
        this._pickStyleEl = null;
      }
    },

    _isTransparentZPlaneShell(node, stack, idx) {
      if (!node || node.nodeType !== 1) return false;
      if (!node.hasAttribute?.('data-z-plane') && !node.classList?.contains('showcase-hud')) return false;
      const sandwich = node.closest?.('[data-z-sandwich]');
      if (!sandwich) return false;
      const hasDirectText = Array.from(node.childNodes || []).some((ch) => ch.nodeType === 3 && ch.textContent?.trim());
      if (hasDirectText) return false;
      const cs = typeof window.getComputedStyle === 'function' ? window.getComputedStyle(node) : null;
      const bg = cs ? cs.backgroundColor : '';
      const transparentBg = !bg || bg === 'transparent' || bg === 'rgba(0, 0, 0, 0)';
      if (!transparentBg) return false;
      for (let j = idx + 1; j < stack.length; j++) {
        const below = stack[j];
        if (!below || below.nodeType !== 1 || below === sandwich || !sandwich.contains(below)) continue;
        if (node.contains(below) || below.contains(node)) continue;
        if (below.matches?.('h1,h2,h3,h4,h5,h6,p,img,picture,video,canvas,a,button,figure,[data-split-heading],[data-section-split]') || below.closest?.('[data-z-plane="back"]')) {
          return true;
        }
      }
      return false;
    },

    _pickTargetAt(x, y, fallback) {
      let stack = [];
      try {
        stack = typeof document.elementsFromPoint === 'function' ? document.elementsFromPoint(x, y) : [];
      } catch {
        stack = [];
      }
      if (!stack.length) {
        const single = document.elementFromPoint(x, y) || (fallback instanceof Element ? fallback : null);
        if (single) stack = [single];
      }
      for (let i = 0; i < stack.length; i++) {
        const raw = stack[i];
        if (!raw || raw.nodeType !== 1 || raw === this || this.contains(raw)) continue;
        if (raw === document.documentElement || raw === document.body) continue;
        if (isPinSpacer(raw)) continue;
        if (this._isTransparentZPlaneShell(raw, stack, i)) continue;
        const resolved = resolveSemanticTarget(raw) || raw;
        if (resolved === this || this.contains(resolved)) continue;
        const r = resolved.getBoundingClientRect();
        if (r.width <= 0 || r.height <= 0) continue;
        return resolved;
      }
      return null;
    },

    _notify(message, jumpId = null) {
      clearTimeout(this._statusTimer);
      this.els.status.innerHTML = '';
      const span = document.createElement('span');
      span.textContent = message;
      this.els.status.appendChild(span);
      if (jumpId) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'pill';
        btn.dataset.act = 'toast-jump';
        btn.dataset.id = jumpId;
        btn.textContent = 'Jump';
        this.els.status.appendChild(btn);
      }
      this.els.status.hidden = false;
      this._syncToolbarHeight();
      this._statusTimer = window.setTimeout(() => {
        this.els.status.hidden = true;
        this.els.status.innerHTML = '';
        this._syncToolbarHeight();
      }, jumpId ? 4500 : 1800);
    },

    _scheduleLayout() {
      if (this._raf) return;
      this._raf = window.requestAnimationFrame(() => {
        this._raf = 0;
        this._syncToolbarHeight();
        this._syncTopBarOffset();
        this._layoutPins();
        this._layoutSelections();
        this._layoutTargetBoxes();
        if (this.state.pickMode && this.state.hoverEl) this._updateHover();
        if (this.state.tunePickMode && this.state.hoverEl) this._updateHover();
        if (this.state.copyMode && this.state.hoverEl) this._updateHover();
      });
    },

    _setCollapsed(collapsed) {
      this.state.collapsed = Boolean(collapsed);
      this.els.toolbar.hidden = this._shellHosted || this.state.collapsed;
      if (this.els.topVpBar && !this._isFramed) this.els.topVpBar.hidden = this.state.collapsed;
      this.els.collapsedPill.hidden = this._shellHosted || !this.state.collapsed;
      if (this.state.collapsed && this.state.pickMode) this._setPickMode(false);
      if (this.state.collapsed && this.state.tunePickMode) this._setTunePickMode(false);
      if (this.state.collapsed && this.state.copyMode) this._setCopyMode(false);
      if (this.state.collapsed && this.state.sendOpen) this._setSendPopover(false);
      this._syncToolbarHeight();
      this._syncTopBarOffset();
    },

    _bindEvents(shadow) {
      shadow.addEventListener('click', (event) => {
        const target = event.target instanceof Element ? event.target.closest('[data-act], [data-filter], [data-tag], [data-direction], .pin, .item__goto') : null;
        if (!target) return;
        const act = target.dataset.act;
        if (act === 'pick') return this._setPickMode(!this.state.pickMode);
        if (act === 'copy-edit') return this._setCopyMode(!this.state.copyMode);
        if (act === 'pause-motion') return this._setMotionPaused(!this.state.motionPaused);
        if (act === 'tune') return this._setTuner(!this.state.tunerOpen);
        if (act === 'close-tuner') return this._setTuner(false);
        if (act === 'tune-pick') return this._setTunePickMode(!this.state.tunePickMode);
        if (act === 'tune-reset') return this._resetTuner();
        if (act === 'tune-copy') return this._copyTunerCss();
        if (act === 'tune-save') return this._saveTunerComment();
        if (act === 'collapse') return this._setCollapsed(true);
        if (act === 'expand') return this._setCollapsed(false);
        if (act === 'replay') return window.location.reload();
        if (act === 'vp-full') return this._notify('Full width');
        if (act === 'vp') return window.location.assign(`/__review/shell?path=${encodeURIComponent(currentRoute())}&w=${encodeURIComponent(target.dataset.w)}`);
        if (act === 'comment-group') return this._openGroupComposer();
        if (act === 'clear-select') return this._clearSelection();
        if (act === 'drawer') return this._setDrawer(!this.state.drawerOpen);
        if (act === 'close-drawer') return this._setDrawer(false);
        if (act === 'quick-keep') return this._submitQuickKeep();
        if (act === 'cancel-compose') return this._closeComposer();
        if (act === 'cancel-send') return this._setSendPopover(false);
        if (act === 'toast-jump') return this._jumpTo(target.dataset.id);
        if (act === 'copy') return this._copyOpen();
        if (act === 'send') return this._setSendPopover(!this.state.sendOpen);
        if (act === 'prev') return this._stepPage(-1);
        if (act === 'next') return this._stepPage(1);
        if (target.dataset.tag) return this._toggleDraftTag(target.dataset.tag);
        if (target.dataset.direction) {
          const dir = target.dataset.direction;
          this.state.direction = this.state.direction === dir ? null : dir;
          this._syncSendDirectionPills();
          return;
        }
        if (act === 'toggle-scope') {
          this.state.allPages = !this.state.allPages;
          target.setAttribute('aria-pressed', String(this.state.allPages));
          return this._renderDrawer();
        }
        if (target.dataset.filter) {
          this.state.filter = target.dataset.filter;
          for (const btn of shadow.querySelectorAll('[data-filter]')) {
            btn.setAttribute('aria-pressed', String(btn.dataset.filter === this.state.filter));
          }
          return this._renderDrawer();
        }
        if (target.classList.contains('pin')) {
          const id = target.dataset.id;
          this.state.activeId = this.state.activeId === id ? null : id;
          if (this.state.activeId && window.innerWidth < 768) this._setDrawer(false);
          return this._renderThread();
        }
        if (target.classList.contains('item__goto')) {
          return this._jumpTo(target.dataset.id);
        }
        if (act === 'resolve' || act === 'reopen') {
          return this._setStatus(target.dataset.id, act === 'resolve' ? 'resolved' : 'open');
        }
        if (act === 'delete') {
          return this._deleteComment(target.dataset.id);
        }
        if (act === 'close-thread') {
          this.state.activeId = null;
          return this._renderThread();
        }
      });

      this.els.navSelect.addEventListener('change', () => {
        const val = this.els.navSelect.value;
        if (val) window.location.assign(pageHref(val));
      });

      this.els.composer.addEventListener('submit', (event) => {
        event.preventDefault();
        this._submitDraft();
      });

      this.els.sendPopover.addEventListener('submit', (event) => {
        event.preventDefault();
        this._sendFeedback();
      });

      this.els.textarea.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' && !event.shiftKey && !event.isComposing && event.keyCode !== 229) {
          event.preventDefault();
          this._submitDraft();
        }
      });

      this.els.textarea.addEventListener('input', () => {
        this._syncComposerQuickKeep();
      });

      const updateRegionDragBox = (drag) => {
        if (!drag || !drag.active) return;
        const sx = window.scrollX || 0;
        const sy = window.scrollY || 0;
        const left = Math.min(drag.startPageX, drag.curPageX) - sx;
        const top = Math.min(drag.startPageY, drag.curPageY) - sy;
        const width = Math.abs(drag.curPageX - drag.startPageX);
        const height = Math.abs(drag.curPageY - drag.startPageY);
        this.els.regionDragBox.hidden = false;
        this.els.regionDragBox.style.left = `${left}px`;
        this.els.regionDragBox.style.top = `${top}px`;
        this.els.regionDragBox.style.width = `${width}px`;
        this.els.regionDragBox.style.height = `${height}px`;
      };

      const cancelDrag = () => {
        if (!this._drag) return false;
        const prevUserSelect = this._drag.prevUserSelect;
        this._drag = null;
        this.els.regionDragBox.hidden = true;
        if (prevUserSelect !== undefined) document.documentElement.style.userSelect = prevUserSelect;
        return true;
      };

      const onPointerMove = (event) => {
        if (this.state.pickMode && this.state.selected.length > 0 && !this.els.selectBar.hidden) {
          const rect = this.els.selectBar.getBoundingClientRect();
          const dist = Math.hypot(
            Math.max(rect.left - event.clientX, 0, event.clientX - rect.right),
            Math.max(rect.top - event.clientY, 0, event.clientY - rect.bottom)
          );
          if (!this._selectYielding && dist <= 80) {
            this._selectYielding = true;
            this.els.selectBar.classList.add('is-yielding');
          } else if (this._selectYielding && dist >= 96) {
            this._selectYielding = false;
            this.els.selectBar.classList.remove('is-yielding');
          }
        } else if (this._selectYielding) {
          this._selectYielding = false;
          this.els.selectBar.classList.remove('is-yielding');
        }
        const activePickTool = this.state.pickMode || this.state.tunePickMode || this.state.copyMode;
        if (activePickTool && !this._activeCopyEdit && this.els.topVpBar && !this.els.topVpBar.hidden) {
          const vpRect = this.els.topVpBar.getBoundingClientRect();
          const vpDist = Math.hypot(
            Math.max(vpRect.left - event.clientX, 0, event.clientX - vpRect.right),
            Math.max(vpRect.top - event.clientY, 0, event.clientY - vpRect.bottom)
          );
          if (!this._topVpYielding && vpDist <= 72) {
            this._topVpYielding = true;
            this.els.topVpBar.classList.add('is-yielding');
          } else if (this._topVpYielding && vpDist >= 88) {
            this._topVpYielding = false;
            this.els.topVpBar.classList.remove('is-yielding');
          }
        } else if (this._topVpYielding) {
          this._topVpYielding = false;
          this.els.topVpBar?.classList.remove('is-yielding');
        }
        if (!activePickTool) return;
        if (this._activeCopyEdit) return;
        if (this.state.pickMode && this._drag) {
          const sx = window.scrollX || 0;
          const sy = window.scrollY || 0;
          const curPageX = event.clientX + sx;
          const curPageY = event.clientY + sy;
          this._drag.curPageX = curPageX;
          this._drag.curPageY = curPageY;
          const dx = curPageX - this._drag.startPageX;
          const dy = curPageY - this._drag.startPageY;
          if (!this._drag.active && Math.hypot(dx, dy) > 12) {
            this._drag.active = true;
            this.state.hoverEl = null;
            this.els.hoverBox.hidden = true;
            this.els.hoverTip.hidden = true;
          }
          if (this._drag.active) {
            updateRegionDragBox(this._drag);
            return;
          }
        }
        if (event.composedPath().includes(this)) {
          this.state.hoverEl = null;
          this.els.hoverBox.hidden = true;
          this.els.hoverTip.hidden = true;
          return;
        }
        const el = this.state.copyMode
          ? this._pickCopyTargetAt(event.clientX, event.clientY, null)
          : this._pickTargetAt(event.clientX, event.clientY, null);
        this.state.hoverEl = el;
        this._updateHover();
      };

      const onPointerDownCapture = (event) => {
        if (this.state.copyMode && this._activeCopyEdit) return;
        if (!this.state.pickMode && !this.state.tunePickMode && !this.state.copyMode) return;
        if (event.composedPath().includes(this)) return;
        event.preventDefault();
        try { window.getSelection()?.removeAllRanges?.(); } catch {}
        if (this.state.pickMode && event.type === 'pointerdown' && event.button === 0 && !event.shiftKey) {
          const sx = window.scrollX || 0;
          const sy = window.scrollY || 0;
          const prevUserSelect = document.documentElement.style.userSelect;
          document.documentElement.style.userSelect = 'none';
          this._drag = {
            pointerId: event.pointerId,
            startPageX: event.clientX + sx,
            startPageY: event.clientY + sy,
            curPageX: event.clientX + sx,
            curPageY: event.clientY + sy,
            prevUserSelect,
            active: false,
          };
        }
      };

      const onPointerUpCapture = (event) => {
        if (!this._drag) return;
        const drag = this._drag;
        this._drag = null;
        this.els.regionDragBox.hidden = true;
        if (drag.prevUserSelect !== undefined) document.documentElement.style.userSelect = drag.prevUserSelect;
        if (!this.state.pickMode || !drag.active) return;
        const sx = window.scrollX || 0;
        const sy = window.scrollY || 0;
        const endPageX = Number.isFinite(event.clientX) ? event.clientX + sx : drag.curPageX;
        const endPageY = Number.isFinite(event.clientY) ? event.clientY + sy : drag.curPageY;
        const left = Math.min(drag.startPageX, endPageX) - sx;
        const top = Math.min(drag.startPageY, endPageY) - sy;
        const width = Math.round(Math.abs(endPageX - drag.startPageX));
        const height = Math.round(Math.abs(endPageY - drag.startPageY));
        if (width >= 12 && height >= 12) {
          this._suppressNextClick = true;
          window.setTimeout(() => { this._suppressNextClick = false; }, 200);
          event.preventDefault();
          event.stopPropagation();
          this._openRegionComposer({ left, top, width, height }, endPageX - sx, endPageY - sy);
        }
      };

      const onPointerCancel = (event) => {
        if (!this._drag) return;
        if (event && typeof event.pointerId === 'number' && typeof this._drag.pointerId === 'number' && event.pointerId !== this._drag.pointerId) return;
        cancelDrag();
      };

      const onClickCapture = (event) => {
        if (this._suppressNextClick) {
          this._suppressNextClick = false;
          event.preventDefault();
          event.stopPropagation();
          event.stopImmediatePropagation();
          return;
        }
        if (this.state.tunePickMode) {
          if (event.composedPath().includes(this)) return;
          event.preventDefault();
          event.stopPropagation();
          event.stopImmediatePropagation();
          try { window.getSelection()?.removeAllRanges?.(); } catch {}
          const el = this._pickTargetAt(event.clientX, event.clientY, event.target);
          if (!el) return;
          const imgTarget = this._resolveImageTarget(el, event.clientX, event.clientY, { strictClick: true });
          const clickedThroughStretchedLink = Boolean(
            imgTarget && el.matches?.('a, .clickable-parent, .card-link') && (() => {
              const nr = el.getBoundingClientRect();
              return event.clientX < nr.left || event.clientX > nr.right || event.clientY < nr.top || event.clientY > nr.bottom;
            })(),
          );
          this.state.tuneTargetEl = clickedThroughStretchedLink ? imgTarget.imgEl : el;
          this._setTunePickMode(false);
          if (this._shellHosted) {
            this._postTunerData({ picked: true, hasFocalImage: Boolean(imgTarget) });
            if (imgTarget) this._activateFocalTarget(imgTarget, { notifyShell: true });
          } else {
            this._renderTuner();
          }
          return;
        }
        if (this.state.copyMode) {
          if (this._activeCopyEdit && event.composedPath().includes(this._activeCopyEdit.el)) return;
          if (event.composedPath().includes(this)) return;
          event.preventDefault();
          event.stopPropagation();
          event.stopImmediatePropagation();
          const el = this._pickCopyTargetAt(event.clientX, event.clientY, event.target);
          if (el) this._startCopyEdit(el);
          return;
        }
        if (!this.state.pickMode) {
          if (this.state.activeId) {
            const path = event.composedPath();
            const insideThread = path.includes(this.els.thread);
            const onPin = path.some((node) => node instanceof Element && node.classList && node.classList.contains('pin'));
            if (!insideThread && !onPin && !path.includes(this.els.drawer) && !path.includes(this.els.tuner)) {
              this.state.activeId = null;
              this._renderThread();
            }
          }
          return;
        }
        if (event.composedPath().includes(this)) return;
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
        try { window.getSelection()?.removeAllRanges?.(); } catch {}
        const el = this._pickTargetAt(event.clientX, event.clientY, event.target);
        if (!el) return;
        if (event.shiftKey && !this._clientMode) {
          this._toggleSelection(el);
          return;
        }
        if (!this._clientMode && this.state.selected.length > 0) {
          if (!this.state.selected.includes(el)) this._toggleSelection(el);
          this._openGroupComposer(event.clientX, event.clientY);
          return;
        }
        this._openComposer(el, event.clientX, event.clientY);
      };

      const onKeyDown = (event) => {
        if (event.isComposing || event.keyCode === 229) return;
        const active = document.activeElement;
        const inShadowInput = this.shadowRoot && this.shadowRoot.activeElement && /^(INPUT|TEXTAREA|SELECT)$/.test(this.shadowRoot.activeElement.tagName);
        const typing = inShadowInput || (active && (active.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName)));
      if (this._activeCopyEdit && event.key !== 'Escape') {
        return;
      }
      if (!this._clientMode && event.key === 'Alt' && !event.repeat && !typing && this.els.composer.hidden && this.els.sendPopover.hidden && !this.state.pickMode && !this.state.copyMode && !this.state.tunePickMode) {
          this._altHoldPick = true;
          this._setPickMode(true);
          return;
        }
        if (event.key === 'Escape') {
          event.stopPropagation();
          if (this._activeCopyEdit) {
            event.preventDefault();
            return this._cancelActiveCopyEdit(true);
          }
          if (this._drag) {
            event.preventDefault();
            return cancelDrag();
          }
          if (!this.els.sendPopover.hidden) {
            event.preventDefault();
            return this._setSendPopover(false);
          }
          if (!this.els.composer.hidden) {
            event.preventDefault();
            return this._closeComposer();
          }
          if (this.state.activeId) {
            event.preventDefault();
            this.state.activeId = null;
            return this._renderThread();
          }
          if (this.state.tunePickMode) {
            event.preventDefault();
            this._setTunePickMode(false);
          } else if (this._focalPickMode) {
            event.preventDefault();
            this._setFocalPickMode(false);
            if (this._shellHosted) {
              this._postToShell({ type: 'baseline-review:focal-cancel', reason: 'escape-pick' });
            }
          } else if (this._focalTarget) {
            event.preventDefault();
            this._clearFocalOverlay(false);
            if (this._shellHosted) {
              this._postToShell({ type: 'baseline-review:focal-cancel', reason: 'escape-active' });
            }
          } else if (this._remixMode) {
            event.preventDefault();
            this._setRemixMode(false);
          } else if (this.state.copyMode) {
            event.preventDefault();
            this._setCopyMode(false);
          } else if (this.state.tunerOpen) {
            event.preventDefault();
            return this._setTuner(false);
          } else if (this.state.drawerOpen) {
            event.preventDefault();
            return this._setDrawer(false);
          } else if (this.state.selected.length) {
            event.preventDefault();
            return this._clearSelection();
          } else if (this.state.pickMode) {
            event.preventDefault();
            this._setPickMode(false);
          }
          if (this._shellHosted) {
            this._postToShell({ type: 'baseline-review:shortcut', key: 'Escape' });
          }
          return;
        }
        if (this._shellHosted && !this._clientMode && !typing && (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
          event.preventDefault();
          this._postToShell({ type: 'baseline-review:shortcut', key: 'palette' });
          return;
        }
        if (!typing && !this.els.composer.hidden && !event.ctrlKey && !event.metaKey && !event.altKey && event.key.length === 1) {
          event.preventDefault();
          this.els.textarea.focus();
          this.els.textarea.value += event.key;
          this._syncComposerQuickKeep();
          return;
        }
        if (!this._clientMode && !typing && event.key === 'Enter' && this.state.pickMode && this.state.selected.length && this.els.composer.hidden) {
          event.preventDefault();
          return this._openGroupComposer();
        }
        if (!typing && !event.ctrlKey && !event.metaKey && !event.altKey) {
          const lower = event.key.toLowerCase();
          if (this._clientMode) {
            if (lower === 'c' || lower === 'e') {
              event.preventDefault();
              if (this._shellHosted) {
                this._postToShell({ type: 'baseline-review:shortcut', key: lower });
              } else if (lower === 'c') {
                this._setPickMode(!this.state.pickMode);
              } else {
                this._setCopyMode(!this.state.copyMode);
              }
            }
            return;
          }
          if (this._shellHosted && (['c', 'r', 'e', 'g', 'p', 't', '1', '2', '3', '4', '5', '[', ']'].includes(lower) || event.key === '?')) {
            event.preventDefault();
            this._postToShell({ type: 'baseline-review:shortcut', key: event.key === '?' ? '?' : lower });
            return;
          }
          if (lower === 'c') {
            event.preventDefault();
            this._setPickMode(!this.state.pickMode);
          } else if (lower === 't') {
            event.preventDefault();
            this._setTuner(!this.state.tunerOpen);
          } else if (lower === 'e') {
            event.preventDefault();
            this._setCopyMode(!this.state.copyMode);
          } else if (lower === 'p') {
            event.preventDefault();
            this._setMotionPaused(!this.state.motionPaused);
          }
        }
      };

      const onKeyUp = (event) => {
        if (event.key === 'Alt' && this._altHoldPick) {
          this._altHoldPick = false;
          if (this.state.pickMode) this._setPickMode(false);
        }
      };

      const onWinBlur = () => {
        if (this._altHoldPick) {
          this._altHoldPick = false;
          if (this.state.pickMode) this._setPickMode(false);
        }
      };

      let lastMotionMetrics = '';
      let motionInfoTimer = 0;
      const scheduleMotionInfo = (force = false) => {
        if (!this._shellHosted) return;
        if (window.innerWidth <= 0 || window.innerHeight <= 0) {
          if (motionInfoTimer) {
            window.clearTimeout(motionInfoTimer);
            motionInfoTimer = 0;
          }
          return;
        }
        const rootEl = document.documentElement;
        const sig = `${window.innerWidth}x${window.innerHeight}:${rootEl?.scrollHeight || 0}`;
        if (!force && sig === lastMotionMetrics) return;
        lastMotionMetrics = sig;
        if (motionInfoTimer) window.clearTimeout(motionInfoTimer);
        motionInfoTimer = window.setTimeout(() => {
          motionInfoTimer = 0;
          this._postMotionInfo();
        }, 80);
      };
      const onScrollOrResize = () => {
        if (this._drag?.active) updateRegionDragBox(this._drag);
        this._scheduleLayout();
      };
      const onResizeMetrics = () => {
        onScrollOrResize();
        scheduleMotionInfo(false);
      };
      const onMotionReady = () => {
        onScrollOrResize();
        if (Math.abs((this.state?.motionSpeed ?? 1) - 1) > 0.005) {
          this._setMotionSpeed(this.state.motionSpeed);
        }
        scheduleMotionInfo(true);
      };
      let lastRouteUrl = `${window.location.pathname}${window.location.search}`;
      let sawBeforeSwap = false;
      const onBeforeSwap = (rawEvent) => {
        sawBeforeSwap = true;
        const nextDoc = rawEvent?.newDocument;
        const nextRoot = nextDoc?.documentElement;
        if (!nextRoot) return;
        if (this._tunerEdits && this._tunerEdits.size > 0) {
          for (const entry of this._tunerEdits.values()) {
            if (entry && (entry.target === ':root' || entry.target === 'html') && entry.property) {
              try { nextRoot.style.setProperty(entry.property, entry.after); } catch {}
            }
          }
        }
        if (this._reducedMotion) {
          try { nextRoot.dataset.baselineReducedMotion = 'true'; } catch {}
        }
        if (this.state?.motionPaused) {
          try { nextRoot.dataset.baselineMotionPaused = 'true'; } catch {}
        }
        if (Math.abs((this.state?.motionSpeed ?? 1) - 1) > 0.005) {
          try { nextRoot.dataset.baselineMotionSpeed = String(this.state.motionSpeed); } catch {}
        }
        // Carry active overlay stylesheets and shader preset into the incoming head/DOM before swap paints.
        if (nextDoc?.head) {
          for (const sel of ['#__br-mood', '#__br-reduced-motion', '#__br-focus-preview', 'style[data-baseline-review-pause]']) {
            const existing = document.head?.querySelector(sel);
            if (existing && !nextDoc.head.querySelector(sel)) {
              try { nextDoc.head.appendChild(existing.cloneNode(true)); } catch {}
            }
          }
        }
        if (this._activeShaderPreset && nextDoc) {
          for (const el of nextDoc.querySelectorAll('[data-shader-surface]')) {
            if (el.dataset) {
              if (!el.dataset.brInitialShaderPreset) {
                el.dataset.brInitialShaderPreset = el.dataset.shaderPreset || 'caustics';
              }
              el.dataset.shaderPreset = this._activeShaderPreset;
            }
          }
        }
      };
      const onRouteChange = () => {
        const nextRouteUrl = `${window.location.pathname}${window.location.search}`;
        const isActualRouteChange = sawBeforeSwap || nextRouteUrl !== lastRouteUrl;
        sawBeforeSwap = false;
        lastRouteUrl = nextRouteUrl;
        this.state.activeId = null;
        this._sectionSnapshot = null;
        if (isActualRouteChange) {
          this._recentErrors = [];
          this._clsValue = 0;
          try { this._clsObserver?.takeRecords?.(); } catch {}
          this._clsIgnoreUntil = (typeof performance !== 'undefined' ? performance.now() : 0) + 700;
        }
        if (this.state.tuneTargetEl && !this.state.tuneTargetEl.isConnected) {
          this.state.tuneTargetEl = null;
        }
        if (this._variantOriginals && this._variantOriginals.size > 0) {
          for (const [rid, rec] of Array.from(this._variantOriginals.entries())) {
            if (!rec?.hostNode?.isConnected && !rec?.origNode?.isConnected) {
              this._variantOriginals.delete(rid);
            }
          }
        }
        this._reconcileFocalTarget?.();
        if (isActualRouteChange) {
          this._cancelActiveCopyEdit(true);
          this._setCopyMode(false);
          this._setSendPopover(false);
          this._closeComposer();
        }
        let hadRootEdits = false;
        if (this._tunerEdits && this._tunerEdits.size > 0) {
          for (const [editKey, entry] of Array.from(this._tunerEdits.entries())) {
            if (entry.target === ':root' || entry.target === 'html') {
              try {
                document.documentElement.style.setProperty(entry.property, entry.after);
                hadRootEdits = true;
              } catch {}
            } else {
              let alive = false;
              try { alive = Boolean(entry.target && document.querySelector(entry.target)); } catch { alive = false; }
              if (!alive) this._tunerEdits.delete(editKey);
            }
          }
        }
        if (this._lastMood) {
          this._moodHeadBaselines = null;
          this._moodSecBaselines = null;
          this._applyMood(this._lastMood);
        }
        if (this._reducedMotion) {
          this._setReducedMotion(true);
        }
        if (Math.abs((this.state?.motionSpeed ?? 1) - 1) > 0.005) {
          this._setMotionSpeed(this.state.motionSpeed);
        }
        if (this.state?.motionPaused) {
          this._setMotionPaused(true);
        }
        this._setPickStylesheet(Boolean(this.state?.pickMode || this.state?.tunePickMode || this._focalPickMode));
        if (this._focusRingsOn) {
          this._setStatePreview({ focusRings: true });
        }
        if (isActualRouteChange && this._stressPreset && this._stressPreset !== 'real') {
          try {
            const res = applyStressTransform(document, this._stressPreset, null);
            this._stressSnapshot = res.snapshot;
          } catch {}
        }
        if (this._activeShaderPreset) {
          this._setShaderPreset(this._activeShaderPreset);
        }
        if (hadRootEdits) {
          try { window.dispatchEvent(new CustomEvent('baseline:tune', { detail: { property: ':root', routeSwap: true } })); } catch {}
          if (document.querySelector('[data-shader-surface]')) {
            try { window.dispatchEvent(new CustomEvent('baseline:shader-redraw', { detail: {} })); } catch {}
          }
        }
        this._renderAll();
        scheduleMotionInfo(true);
        this._postOutline?.();
        if (this._shellHosted) {
          this._postShellState();
          if (!this._clientMode) {
            this._postSections?.();
            this._runDiagnostics?.(true);
          }
        }
      };

      window.addEventListener('pointermove', onPointerMove, true);
      window.addEventListener('pointerdown', onPointerDownCapture, true);
      window.addEventListener('mousedown', onPointerDownCapture, true);
      window.addEventListener('pointerup', onPointerUpCapture, true);
      window.addEventListener('pointercancel', onPointerCancel, true);
      window.addEventListener('lostpointercapture', onPointerCancel, true);
      window.addEventListener('click', onClickCapture, true);
      window.addEventListener('keydown', onKeyDown, true);
      window.addEventListener('keyup', onKeyUp, true);
      window.addEventListener('blur', onWinBlur);
      window.addEventListener('scroll', onScrollOrResize, { capture: true, passive: true });
      window.addEventListener('resize', onResizeMetrics, { passive: true });
      window.addEventListener('baseline:lenis', onScrollOrResize);
      window.addEventListener('baseline:motion-ready', onMotionReady);
      window.addEventListener('popstate', onRouteChange);
      document.addEventListener('astro:before-swap', onBeforeSwap);
      document.addEventListener('astro:page-load', onRouteChange);

      let ro = null;
      if (typeof ResizeObserver !== 'undefined') {
        ro = new ResizeObserver(onResizeMetrics);
        ro.observe(document.documentElement);
      }

      this._cleanupGlobal = () => {
        if (motionInfoTimer) { window.clearTimeout(motionInfoTimer); motionInfoTimer = 0; }
        window.removeEventListener('pointermove', onPointerMove, true);
        window.removeEventListener('pointerdown', onPointerDownCapture, true);
        window.removeEventListener('mousedown', onPointerDownCapture, true);
        window.removeEventListener('pointerup', onPointerUpCapture, true);
        window.removeEventListener('pointercancel', onPointerCancel, true);
        window.removeEventListener('lostpointercapture', onPointerCancel, true);
        window.removeEventListener('click', onClickCapture, true);
        window.removeEventListener('keydown', onKeyDown, true);
        window.removeEventListener('keyup', onKeyUp, true);
        window.removeEventListener('blur', onWinBlur);
        window.removeEventListener('scroll', onScrollOrResize, true);
        window.removeEventListener('resize', onResizeMetrics);
        window.removeEventListener('baseline:lenis', onScrollOrResize);
        window.removeEventListener('baseline:motion-ready', onMotionReady);
        window.removeEventListener('popstate', onRouteChange);
        document.removeEventListener('astro:before-swap', onBeforeSwap);
        document.removeEventListener('astro:page-load', onRouteChange);
        if (ro) ro.disconnect();
      };
    }
  });
