  // Notes tab: Comment composer + live list + Send verdict
  const commentComposer = document.getElementById('comment-composer');
  const commentCancel = document.getElementById('comment-cancel');
  const commentTarget = document.getElementById('comment-target');
  const commentTagsEl = document.getElementById('comment-tags');
  const commentText = document.getElementById('comment-text');
  const commentCmsToggle = document.getElementById('comment-cms-toggle');
  const commentPromoteBlock = document.getElementById('comment-promote-block');
  const commentKeep = document.getElementById('comment-keep');
  const commentSave = document.getElementById('comment-save');
  const notesList = document.getElementById('notes-list');
  const notesCopy = document.getElementById('notes-copy');
  const sendDirections = document.getElementById('send-directions');
  const sendMark = document.getElementById('send-mark');
  const sendNote = document.getElementById('send-note');
  const sendSubmit = document.getElementById('send-submit');
  const sendMeta = document.getElementById('send-meta');
  const dockCount = document.getElementById('dock-count');
  const dockSend = document.getElementById('dock-send');
  const dockUnsent = document.getElementById('dock-unsent');

  const NOTE_TAGS = [
    ['keep', 'Keep'],
    ['too-generic', 'Too generic'],
    ['too-busy', 'Too busy'],
    ['too-wordy', 'Too wordy'],
    ['wrong-tone', 'Wrong tone'],
    ['off-brand', 'Off-brand'],
    ['spacing-off', 'Spacing off'],
  ];
  let currentDraft = null;
  let draftSourceFrame = null;
  const draftTags = new Set();
  let sendDirection = '';
  let cachedComments = [];
  let lastStore = null;

  for (const [id, lbl] of NOTE_TAGS) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'chip chip--amber'; b.textContent = lbl;
    b.setAttribute('aria-pressed', 'false');
    b.addEventListener('click', () => {
      const on = !draftTags.has(id);
      if (on) draftTags.add(id); else draftTags.delete(id);
      b.setAttribute('aria-pressed', String(on));
    });
    commentTagsEl.appendChild(b);
  }
  const clearCommentDraft = () => {
    currentDraft = null;
    commentComposer.hidden = true;
    commentText.value = '';
    commentText.placeholder = 'What should change here?';
    if (commentPromoteBlock) commentPromoteBlock.checked = false;
    draftTags.clear();
    for (const c of commentTagsEl.querySelectorAll('.chip')) c.setAttribute('aria-pressed', 'false');
    if (draftSourceFrame) postToFrame(draftSourceFrame, { type: 'baseline-review:cmd', action: 'clear-draft' });
  };
  commentCancel.addEventListener('click', clearCommentDraft);
  const saveDraftComment = async (tagsOverride = null) => {
    if (!currentDraft) return;
    const promoteToBlock = isEmdashProfile() && Boolean(commentPromoteBlock?.checked);
    const mergedTags = tagsOverride
      ? Array.from(new Set([...Array.from(draftTags), ...tagsOverride]))
      : Array.from(draftTags);
    const payload = {
      ...currentDraft,
      ...(stressPreset !== 'real' && !currentDraft.stressPreset ? { stressPreset } : {}),
      ...(hasAnyLiveMood() ? { captureMood: effectiveMoodPayload() } : {}),
      ...(promoteToBlock ? { promoteToBlock: true } : {}),
      tags: mergedTags,
      text: commentText.value.trim(),
    };
    if (!payload.text && !payload.tags.length && !payload.motionSpec) return;
    commentSave.disabled = true;
    try {
      const res = await fetch('/__review/comments', {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload),
      });
      if (res.ok) {
        clearCommentDraft();
        await loadNotes();
      }
    } finally {
      commentSave.disabled = false;
    }
  };
  commentSave.addEventListener('click', () => saveDraftComment(null));
  commentKeep.addEventListener('click', () => saveDraftComment(['keep']));

  for (const b of sendDirections.querySelectorAll('[data-dir]')) {
    b.addEventListener('click', () => {
      sendDirection = sendDirection === b.dataset.dir ? '' : b.dataset.dir;
      for (const x of sendDirections.querySelectorAll('[data-dir]')) x.setAttribute('aria-pressed', String(x.dataset.dir === sendDirection));
    });
  }
  const truncatePreview = (raw, maxLen = 120) => {
    const s = String(raw || '').replace(/\s+/g, ' ').trim();
    if (s.length <= maxLen) return s;
    const sliced = s.slice(0, maxLen);
    const lastSpace = sliced.lastIndexOf(' ');
    const cut = lastSpace >= Math.floor(maxLen * 0.5) ? sliced.slice(0, lastSpace) : sliced;
    return cut.replace(/[\s,.;:]+$/g, '') + '…';
  };
  const collectPendingDesignChanges = () => {
    const changes = [...tunerChanges];
    for (const [name, after] of Object.entries(moodState.colors)) {
      const before = moodBaseline.colors[name] || '';
      if (before && after && before.toLowerCase() !== after.toLowerCase()) changes.push({ target: ':root', property: name, before, after });
    }
    if (moodState.displayScale !== 1 || moodState.displayToken) {
      changes.push({
        target: ':root',
        property: 'display-scale',
        before: '1.00×',
        after: moodState.displayScale.toFixed(2) + '×',
        ...(moodState.displayToken ? { token: moodState.displayToken } : {}),
      });
    }
    if (moodState.rhythmScale !== 1 || moodState.rhythmToken) {
      changes.push({
        target: ':root',
        property: 'vertical-rhythm',
        before: '1.00×',
        after: moodState.rhythmScale.toFixed(2) + '×',
        ...(moodState.rhythmToken ? { token: moodState.rhythmToken } : {}),
      });
    }
    if ((moodState.radiusPx !== null && moodState.radiusPx !== moodBaseline.radiusPx) || moodState.radiusToken) {
      changes.push({
        target: ':root',
        property: '--radius-card',
        before: moodBaseline.radiusPx !== null ? moodBaseline.radiusPx + 'px' : 'default',
        after: moodState.radiusToken ? ('var(' + moodState.radiusToken + ')') : (moodState.radiusPx + 'px'),
        ...(moodState.radiusToken ? { token: moodState.radiusToken } : {}),
      });
    }
    if (moodState.fontPair) changes.push({ target: ':root', property: 'font-pairing', before: 'site-default', after: moodState.fontPair });
    if (shaderPresetOverride && shaderPresetOverride !== shaderBaselinePreset) {
      changes.push({
        target: '[data-shader-surface]',
        property: 'data-shader-preset',
        before: shaderBaselinePreset || 'default',
        after: shaderPresetOverride,
      });
    }
    return changes;
  };
  const isOrderDirty = () => {
    if (!orderBaseline.length || orderCurrent.length !== orderBaseline.length) return false;
    return orderCurrent.some((s, i) => s.selector !== orderBaseline[i].selector);
  };
  const isCommentDispatched = (c, lastSentMs) => {
    if (!c) return false;
    if (c.status === 'acknowledged') return true;
    if (c.sentAt) return true;
    if (!lastSentMs) return false;
    const effectiveMs = Math.max(Date.parse(c.createdAt || '') || 0, Date.parse(c.reopenedAt || '') || 0);
    return effectiveMs > 0 && effectiveMs <= lastSentMs;
  };
  const computeUnsentSummary = (storeOverride = null) => {
    const s = storeOverride || lastStore;
    const designPending = collectPendingDesignChanges();
    const orderDirty = isOrderDirty();
    const all = Array.isArray(s?.comments) ? s.comments : (cachedComments || []);
    const open = all.filter((c) => c.status !== 'resolved' && c.status !== 'dismissed');
    const lastSentMs = s?.lastSentAt ? Date.parse(s.lastSentAt) : 0;
    const unsent = open.filter((c) => c.kind !== 'doubt' && c.status === 'open' && !isCommentDispatched(c, lastSentMs)).length;
    const unsentDoubts = open.filter((c) => c.kind === 'doubt' && c.resolution?.choice && (!lastSentMs || (Date.parse(c.resolution.resolvedAt || c.updatedAt || '') || 0) > lastSentMs)).length;
    const unsentLearnings = (s?.learnings || []).filter(
      (l) => l.status !== 'proposed' && l.status !== 'applied' && (!lastSentMs || (Date.parse(l.decidedAt || l.updatedAt || '') || 0) > lastSentMs),
    ).length;
    const unsentRetirements = (s?.retirements || []).filter(
      (r) => r.status === 'open' && (!lastSentMs || (Date.parse(r.createdAt || '') || 0) > lastSentMs),
    ).length;
    const unsentAssumptions = (s?.assumptionDecisions || []).filter(
      (a) => (a.status === 'confirmed' || a.status === 'rejected') && (!lastSentMs || (Date.parse(a.decidedAt || a.updatedAt || '') || 0) > lastSentMs),
    ).length;
    const totalUnsent = unsent + designPending.length + (orderDirty ? 1 : 0) + unsentDoubts + unsentLearnings + unsentRetirements + unsentAssumptions;
    return { open, designPending, orderDirty, unsent, unsentDoubts, unsentLearnings, unsentRetirements, unsentAssumptions, totalUnsent };
  };
  const renderSendManifest = ({ syncStatus = true } = {}) => {
    if (!sendManifestEl) return;
    const { open, designPending, orderDirty, unsent, unsentDoubts, unsentLearnings, unsentRetirements, unsentAssumptions, totalUnsent } = computeUnsentSummary(lastStore);
    const lines = [];
    if (unsent > 0) lines.push(['Notes & pins', unsent + ' unsent']);
    if (unsentDoubts > 0) lines.push(['Doubt calls', unsentDoubts + ' answered']);
    if (designPending.length) lines.push(['Design overrides', designPending.length + ' unsent']);
    if (orderDirty) lines.push(['Section order', 'modified']);
    if (unsentLearnings > 0) lines.push(['Learning decisions', unsentLearnings + ' unsent']);
    if (unsentRetirements > 0) lines.push(['Rule retirements', unsentRetirements + ' queued']);
    if (unsentAssumptions > 0) lines.push(['Brief assumptions', unsentAssumptions + ' decided']);
    if (dockUnsent) {
      dockUnsent.textContent = String(totalUnsent);
      dockUnsent.hidden = totalUnsent === 0;
    }
    if (dockSend) dockSend.dataset.hasUnsent = String(totalUnsent > 0);
    if (sendMeta) sendMeta.textContent = totalUnsent > 0 ? totalUnsent + ' unsent' : (open.length + ' sent');
    if (!lines.length) {
      sendManifestEl.hidden = true;
      sendManifestEl.innerHTML = '';
    } else {
      sendManifestEl.hidden = false;
      sendManifestEl.innerHTML = '';
      for (const [k, v] of lines) {
        const row = document.createElement('div');
        row.className = 'manifest-line';
        const a = document.createElement('span'); a.textContent = k;
        const b = document.createElement('span'); b.textContent = v; b.style.fontWeight = '600';
        row.append(a, b);
        sendManifestEl.appendChild(row);
      }
    }
    if (syncStatus) renderRoundStatus(lastStore);
  };

  sendSubmit.addEventListener('click', async () => {
    sendSubmit.disabled = true; sendSubmit.textContent = 'Sending…';
    try {
      // Package any live unsent Design overrides or Section reorders before waking the agent.
      const pendingDesign = collectPendingDesignChanges();
      if (pendingDesign.length) {
        const dr = await fetch('/__review/comments', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            kind: 'tune',
            page: lastPath || '/',
            selector: ':root',
            label: 'Design studio',
            ...(stressPreset !== 'real' ? { stressPreset } : {}),
            tunerChanges: pendingDesign,
            text: 'Design update (' + pendingDesign.length + ' change' + (pendingDesign.length === 1 ? '' : 's') + ')',
          }),
        });
        if (dr.ok) {
          moodBaselineFrozen = true;
          for (const [name, after] of Object.entries(moodState.colors)) moodBaseline.colors[name] = after;
          moodState.colors = {};
          moodState.displayScale = 1; moodDisplay.value = '1'; moodDisplayVal.textContent = '1.00×'; moodDisplay.setAttribute('aria-valuetext', '1.00×');
          moodState.rhythmScale = 1; moodRhythm.value = '1'; moodRhythmVal.textContent = '1.00×'; moodRhythm.setAttribute('aria-valuetext', '1.00×');
          if (moodState.radiusPx !== null) moodBaseline.radiusPx = moodState.radiusPx;
          moodState.displayToken = null;
          moodState.rhythmToken = null;
          moodState.radiusToken = null;
          moodState.fontPair = ''; moodState.fontSpec = null; moodFont.value = '';
          tunerChanges = [];
          if (shaderPresetOverride) shaderBaselinePreset = shaderPresetOverride;
          shaderPresetOverride = null;
          elementSnapUpdaters = [];
          tuneElWrap.innerHTML = TUNE_EL_EMPTY_HTML;
          disarmTunePick();
          for (const f of allPreviewFrames()) postToFrame(f, { type: 'baseline-review:cmd', action: 'clear-tuner-changes' });
          updateAllSnapHints();
        }
      }
      if (isOrderDirty()) {
        const or = await fetch('/__review/comments', {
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
        if (or.ok) orderBaseline = orderCurrent.slice();
      }
      const body = { ...captureFrameSnapshot() };
      if (sendDirection) body.direction = sendDirection;
      if (sendMark.value.trim() !== '') body.mark = Number(sendMark.value);
      if (sendNote.value.trim()) body.note = sendNote.value.trim();
      const res = await fetch('/__review/send', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      if (res.ok) {
        sendSubmit.textContent = 'Sent!';
        await loadNotes();
        renderSendManifest();
        setTimeout(() => { sendSubmit.textContent = 'Send review'; sendSubmit.disabled = false; }, 1400);
      } else {
        sendSubmit.textContent = 'Failed';
        setTimeout(() => { sendSubmit.textContent = 'Send review'; sendSubmit.disabled = false; }, 1400);
      }
    } catch {
      sendSubmit.textContent = 'Failed';
      setTimeout(() => { sendSubmit.textContent = 'Send review'; sendSubmit.disabled = false; }, 1400);
    }
  });
  notesCopy.addEventListener('click', async () => {
    const lines = cachedComments.filter((c) => c.status !== 'resolved' && c.status !== 'dismissed')
      .map((c) => '- [' + c.id + '] ' + (c.page || '/') + ' ' + (c.selector || '') + ': ' + (c.text || (c.tags || []).join(', ')));
    try { await navigator.clipboard.writeText(lines.join('\n') || 'No open notes.'); notesCopy.textContent = 'Copied'; setTimeout(() => { notesCopy.textContent = 'Copy'; }, 1200); } catch {}
  });

  const answerDoubt = async (id, payload) => {
    try {
      const res = await fetch('/__review/comments/' + encodeURIComponent(id) + '/answer', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.store) renderNotes(data.store);
      }
    } catch {}
  };

  const renderDoubts = (openDoubts) => {
    if (!doubtsSection || !doubtsList) return;
    if (!openDoubts.length) {
      doubtsSection.hidden = true;
      doubtsList.innerHTML = '';
      return;
    }
    doubtsSection.hidden = false;
    const unanswered = openDoubts.filter((d) => !d.resolution?.choice).length;
    if (doubtsTitle) doubtsTitle.textContent = unanswered ? ('Needs your call (' + unanswered + ')') : ('Doubts answered (' + openDoubts.length + ')');
    doubtsList.innerHTML = '';
    for (const d of openDoubts) {
      const card = document.createElement('div');
      card.className = 'doubt-card';
      card.dataset.doubtId = d.id;
      const answered = Boolean(d.resolution?.choice);
      card.dataset.answered = String(answered);

      const meta = document.createElement('div');
      meta.className = 'note-meta';
      const sel = document.createElement('span');
      sel.className = 'note-sel';
      sel.style.color = '#67e8f9';
      sel.textContent = d.sectionLabel || d.label || d.selector || 'element';
      const st = document.createElement('span');
      st.className = 'note-status';
      st.textContent = answered ? 'answered' : 'doubt';
      meta.append(sel, st);

      const q = document.createElement('div');
      q.className = 'doubt-question';
      q.textContent = d.question || d.text || '';
      card.append(meta, q);

      if (d.ruleRef) {
        const rf = document.createElement('div');
        rf.className = 'doubt-rule';
        rf.textContent = 'Rule: ' + d.ruleRef;
        card.appendChild(rf);
      }

      if (Array.isArray(d.options) && d.options.length) {
        const optsWrap = document.createElement('div');
        optsWrap.className = 'doubt-opts';
        for (const opt of d.options) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'doubt-opt';
          btn.textContent = opt;
          btn.setAttribute('aria-pressed', String(d.resolution?.choice === opt));
          btn.addEventListener('click', () => answerDoubt(d.id, { choice: opt }));
          optsWrap.appendChild(btn);
        }
        card.appendChild(optsWrap);
      }

      if (answered) {
        const call = document.createElement('div');
        call.className = 'size';
        call.style.color = '#86efac';
        call.textContent = 'Your call: ' + d.resolution.choice + (d.resolution.note ? ' (' + d.resolution.note + ')' : '');
        const undoRow = document.createElement('div');
        undoRow.className = 'note-actions';
        const bUndo = document.createElement('button');
        bUndo.type = 'button'; bUndo.className = 'btn btn--sm btn--ghost'; bUndo.textContent = 'Change';
        bUndo.addEventListener('click', () => answerDoubt(d.id, { clear: true }));
        undoRow.appendChild(bUndo);
        card.append(call, undoRow);
      } else {
        const row = document.createElement('div');
        row.className = 'doubt-answer-row';
        const inp = document.createElement('input');
        inp.type = 'text'; inp.className = 'input'; inp.placeholder = 'Or write your call…';
        const bGo = document.createElement('button');
        bGo.type = 'button'; bGo.className = 'btn btn--sm btn--primary'; bGo.textContent = 'Save';
        bGo.addEventListener('click', () => {
          const v = inp.value.trim();
          if (v) answerDoubt(d.id, { choice: v });
        });
        row.append(inp, bGo);
        card.appendChild(row);
      }

      doubtsList.appendChild(card);
    }
  };

  let resolvedUserToggled = false;
  if (resolvedRoundSection) {
    resolvedRoundSection.addEventListener('toggle', () => {
      if (resolvedRoundSection.dataset.autoToggle === '1') {
        delete resolvedRoundSection.dataset.autoToggle;
        return;
      }
      resolvedUserToggled = true;
    });
  }
  if (roundStatusEl) {
    roundStatusEl.addEventListener('click', () => {
      selectTab('notes');
      const targetEl = roundStatusEl.dataset.state === 'done' && resolvedRoundSection && !resolvedRoundSection.hidden
        ? resolvedRoundSection
        : document.getElementById('send-card');
      if (targetEl) window.setTimeout(() => targetEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 40);
    });
  }

  const classifyNoteLifecycle = (c, lastSentMs) => {
    if (c.status === 'acknowledged') return { key: 'working', label: 'Working' };
    if (c.status === 'resolved') return { key: 'resolved', label: 'Resolved' };
    if (c.status === 'dismissed') return { key: 'dismissed', label: 'Dismissed' };
    return isCommentDispatched(c, lastSentMs) ? { key: 'sent', label: 'Sent' } : { key: 'draft', label: 'Draft' };
  };

  const formatNoteKindBadge = (c) => {
    if (c.variantDecision?.action === 'keep') {
      const isIns = c.variantDecision.mode === 'insert' || c.kind === 'insert';
      return { kind: 'keep', label: isIns ? 'keep · insert' : 'keep · remix' };
    }
    if (c.kind === 'site') return { kind: 'site', label: 'site' };
    if (c.kind === 'remix') return { kind: 'remix', label: 'remix' };
    if (c.kind === 'insert') return { kind: 'insert', label: 'insert' };
    if (c.kind === 'carry') return { kind: 'carry', label: 'carry' };
    if (c.kind === 'revert') return { kind: 'revert', label: 'revert' };
    if (c.kind === 'focal') return { kind: 'focal', label: 'focal' };
    if (c.kind === 'compass') return { kind: 'compass', label: 'compass' };
    if (c.kind === 'motion') return { kind: 'motion', label: 'motion' };
    if (c.kind === 'reorder') return { kind: 'order', label: 'order' };
    if (c.kind === 'tune') return { kind: 'tune', label: 'tune' };
    if (c.kind === 'copy') return { kind: 'copy', label: 'copy' };
    if (c.kind === 'region') return { kind: 'region', label: 'region' };
    if (c.kind === 'group') return { kind: 'group', label: 'group' };
    return null;
  };

  const buildNoteDetailText = (c) => {
    const detailLines = [];
    const noteGround = c.targetGround || c.insertSpec?.targetGround || '';
    if (c.stressPreset) detailLines.push('Stress: ' + c.stressPreset);
    if (c.kind === 'insert' && c.insertSpec) {
      detailLines.push(c.insertSpec.sectionType + ' · ' + c.insertSpec.position + ' ' + (c.insertSpec.anchorLabel || c.insertSpec.anchorSelector) + (noteGround ? ' · ground: ' + noteGround : ''));
    }
    if (!c.variantDecision && Array.isArray(c.layoutGrammars) && c.layoutGrammars.length) {
      detailLines.push(c.layoutGrammars.length + ' divergent design:layout grammars dealt (' + c.layoutGrammars.map((g) => String(g.key || '').toUpperCase()).join('/') + ')');
    }
    if (c.kind === 'focal' && c.focalSpec) {
      const fs = c.focalSpec;
      const beforeTxt = fs.beforeFocus && fs.beforeFocus !== fs.focus ? (' (was ' + fs.beforeFocus + ')') : '';
      let contrastTxt = '';
      if (fs.contrast?.tainted) contrastTxt = ' · contrast: cross-origin (CORS)';
      else if (fs.contrast?.needsScrim) contrastTxt = ' · scrim needed (' + (fs.contrast.worstRatio ?? '?') + ':1)';
      else if (fs.contrast?.worstRatio) contrastTxt = ' · contrast ' + fs.contrast.worstRatio + ':1';
      detailLines.push('focus="' + fs.focus + '"' + beforeTxt + ' [' + (fs.component || 'img') + ']' + contrastTxt);
    }
    if (c.kind === 'compass' && c.compassSpec) {
      const cs = c.compassSpec;
      const nudgeTxt = Array.isArray(cs.nudges) && cs.nudges.length ? (' · ' + cs.nudges.join(', ')) : '';
      detailLines.push((cs.label || cs.quadrant) + ' (Energy ' + cs.x + '%, Structure ' + cs.y + '%)' + nudgeTxt);
    }
    if (c.kind === 'motion' && c.motionSpec) {
      const ms = c.motionSpec;
      const spdTxt = Number.isFinite(ms.speed) && Math.abs(ms.speed - 1) > 0.01 ? (' · ' + ms.speed + '× slow-mo') : '';
      const frameCnt = Array.isArray(ms.frames) ? ms.frames.length : 5;
      detailLines.push('Pinned @ ' + ms.progressPct + '%' + spdTxt + ' · ' + frameCnt + '-frame filmstrip');
    }
    if (c.kind === 'carry' && c.carrySpec) {
      const cs = c.carrySpec;
      const bits = [cs.dna?.ground?.attr || cs.dna?.ground?.bg, cs.dna?.typeScale?.displaySize, cs.dna?.surface?.radius ? ('r ' + cs.dna.surface.radius) : ''].filter(Boolean);
      detailLines.push('From ' + (cs.fromLabel || cs.fromSelector) + ' (' + (cs.fromRoute || '/') + ') -> ' + (cs.targetLabel || cs.targetSelector) + (bits.length ? ' · ' + bits.join(' · ') : ''));
    }
    if (c.kind === 'revert' && c.revertSpec) {
      const rs = c.revertSpec;
      detailLines.push('Revert ' + (rs.sectionLabel || rs.sectionSelector) + ' -> ' + (rs.roundLabel || rs.roundId));
    }
    if (Array.isArray(c.tunerChanges) && c.tunerChanges.length) {
      for (const tc of c.tunerChanges.slice(0, 4)) detailLines.push(tc.target + ' ' + tc.property + ': ' + tc.before + ' -> ' + tc.after + (tc.token ? ' [' + tc.token + ']' : ''));
      if (c.tunerChanges.length > 4) detailLines.push('+' + (c.tunerChanges.length - 4) + ' more change(s)');
    }
    if (Array.isArray(c.copyChanges) && c.copyChanges.length) {
      for (const cc of c.copyChanges.slice(0, 2)) {
        const b = truncatePreview(cc.before, 120);
        const a = truncatePreview(cc.after, 120);
        detailLines.push('"' + b + '" -> "' + a + '"');
      }
    }
    if (c.text) detailLines.push(c.text);
    return detailLines.join('\n') || (Array.isArray(c.tags) ? c.tags.join(', ') : '');
  };

  const buildNoteRepliesEl = (c) => {
    if (!Array.isArray(c.replies) || !c.replies.length) return null;
    const wrap = document.createElement('div');
    wrap.className = 'note-replies';
    for (const r of c.replies) {
      const text = String(r?.text || '').trim();
      if (!text) continue;
      const author = r?.author === 'owner' ? 'owner' : 'agent';
      const item = document.createElement('div');
      item.className = 'note-reply';
      item.dataset.author = author;
      const who = document.createElement('span');
      who.className = 'note-reply__author';
      who.textContent = author === 'owner' ? 'You' : 'Agent';
      const body = document.createElement('span');
      body.className = 'note-reply__text';
      body.textContent = text;
      item.append(who, body);
      wrap.appendChild(item);
    }
    return wrap.childElementCount ? wrap : null;
  };

  const selectResolvedLastRound = (store) => {
    const all = Array.isArray(store?.comments) ? store.comments : [];
    const closed = all.filter((c) => c.status === 'resolved' || c.status === 'dismissed');
    if (!closed.length) return [];
    const lastSentMs = store?.lastSentAt ? Date.parse(store.lastSentAt) : 0;
    const lastVarMs = store?.lastVariantRequestAt ? Date.parse(store.lastVariantRequestAt) : 0;
    let picked = [];
    if (lastSentMs > 0) {
      picked = closed.filter((c) => (Date.parse(c.updatedAt || c.createdAt || '') || 0) >= lastSentMs);
    }
    if (!picked.length && lastVarMs > 0) {
      picked = closed.filter((c) => (Date.parse(c.updatedAt || c.createdAt || '') || 0) >= lastVarMs);
    }
    if (!picked.length) {
      picked = closed.slice(-12);
    }
    return picked.slice().sort((a, b) => (Date.parse(b.updatedAt || b.createdAt || '') || 0) - (Date.parse(a.updatedAt || a.createdAt || '') || 0));
  };

  let roundStatusTimer = 0;
  let roundStatusMeta = { state: 'idle', startMs: 0, lastActivityMs: 0, agentListening: false, sentWithoutListener: false, hasActivity: false, directApprove: false, resolveMs: null };

  const formatElapsedMmSs = (ms) => {
    const totalSec = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return mins + ':' + String(secs).padStart(2, '0');
  };

  const formatShortDuration = (ms) => {
    const totalSec = Math.max(0, Math.round((Number(ms) || 0) / 1000));
    if (totalSec < 60) return totalSec + 's';
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return mins + 'm ' + secs + 's';
  };

  const syncRoundElapsedTick = () => {
    const { state, startMs, lastActivityMs, agentListening, sentWithoutListener, hasActivity, directApprove, resolveMs } = roundStatusMeta;
    const isActive = state === 'working' || state === 'waiting';
    if (!isActive || !startMs) {
      if (state === 'done' && Number.isFinite(resolveMs)) {
        if (sendStatusElapsed) {
          sendStatusElapsed.textContent = '· ' + formatShortDuration(resolveMs);
          sendStatusElapsed.hidden = false;
        }
      } else if (sendStatusElapsed) {
        sendStatusElapsed.hidden = true;
        sendStatusElapsed.textContent = '';
      }
      if (roundStatusElapsed) { roundStatusElapsed.hidden = true; roundStatusElapsed.textContent = ''; }
      if (sendStatusHint) {
        if (state === 'done' && directApprove && sentWithoutListener && !hasActivity) {
          sendStatusHint.textContent = agentListening
            ? 'Agent is ready now, but started after you sent · click Send review again or ask your agent to run list.'
            : 'No agent waiting when you sent · run npm run design:review -- wait or tell your agent to run design:review -- list.';
          sendStatusHint.hidden = false;
        } else {
          sendStatusHint.hidden = true;
          sendStatusHint.textContent = '';
        }
      }
      return;
    }
    const now = Date.now();
    const elapsedText = '· ' + formatElapsedMmSs(now - startMs);
    if (sendStatusElapsed) {
      sendStatusElapsed.textContent = elapsedText;
      sendStatusElapsed.hidden = false;
    }
    if (roundStatusElapsed) {
      roundStatusElapsed.textContent = elapsedText;
      roundStatusElapsed.hidden = false;
    }
    if (sendStatusHint) {
      const quietMs = Math.max(0, now - (lastActivityMs || startMs));
      if (state === 'waiting' && sentWithoutListener && !hasActivity) {
        sendStatusHint.textContent = agentListening
          ? 'Agent is ready now, but started after you sent · click Send review again or ask your agent to run list.'
          : 'No agent waiting when you sent · run npm run design:review -- wait or tell your agent to run design:review -- list.';
        sendStatusHint.hidden = false;
      } else if (quietMs > 60_000) {
        const quietMins = Math.max(1, Math.floor(quietMs / 60_000));
        sendStatusHint.textContent = state === 'working'
          ? ('Quiet for ' + quietMins + 'm+ · agent may still be editing files or running checks; check terminal if stuck.')
          : ('Quiet for ' + quietMins + 'm+ · waiting for agent pickup; verify design:review -- wait is running.');
        sendStatusHint.hidden = false;
      } else {
        sendStatusHint.hidden = true;
        sendStatusHint.textContent = '';
      }
    }
  };

  const renderRoundStatus = (store) => {
    const s = store || lastStore;
    const agentListening = s?.agentListening === true;
    if (agentListenerEl && agentListenerText) {
      agentListenerEl.dataset.listening = String(agentListening);
      agentListenerText.textContent = agentListening ? 'Agent ready' : 'No agent waiting';
      agentListenerEl.title = agentListening
        ? 'Agent wait listener is active and will pick up Send immediately'
        : 'No wait listener active · start npm run design:review -- wait so your agent picks up feedback immediately';
    }
    if (dockSend) {
      dockSend.dataset.agentListening = String(agentListening);
      dockSend.title = agentListening
        ? 'Agent ready · review queued changes and send to agent'
        : 'No agent waiting · run npm run design:review -- wait before sending';
    }
    if (!sendStatusEl && !roundStatusEl) return;
    const all = Array.isArray(s?.comments) ? s.comments : [];
    const lastSentMs = s?.lastSentAt ? Date.parse(s.lastSentAt) : 0;
    const lastVarMs = s?.lastVariantRequestAt ? Date.parse(s.lastVariantRequestAt) : 0;
    const regularOpen = all.filter((c) => c.kind !== 'doubt' && c.status !== 'resolved' && c.status !== 'dismissed');
    const sentOpen = regularOpen.filter((c) => isCommentDispatched(c, lastSentMs));
    const ackedCount = sentOpen.filter((c) => c.status === 'acknowledged').length;
    const scopedOpenStarts = sentOpen
      .map((c) => Date.parse(c.sentAt || '') || 0)
      .filter((ms) => ms > 0);
    const hasNewerScopedDispatch = lastVarMs > lastSentMs
      && sentOpen.length > 0
      && scopedOpenStarts.length === sentOpen.length
      && scopedOpenStarts.every((ms) => ms > lastSentMs);
    const scopedStartMs = hasNewerScopedDispatch ? Math.min(...scopedOpenStarts) : 0;
    const resolvedSinceSend = hasNewerScopedDispatch
      ? all.filter((c) => c.kind !== 'doubt'
        && c.variantDecision?.action !== 'discard'
        && (c.status === 'resolved' || c.status === 'dismissed')
        && (Date.parse(c.updatedAt || '') || 0) >= scopedStartMs
        && (Date.parse(c.sentAt || '') || 0) >= scopedStartMs)
      : (lastSentMs > 0
        ? all.filter((c) => c.kind !== 'doubt'
          && c.variantDecision?.action !== 'discard'
          && (c.status === 'resolved' || c.status === 'dismissed')
          && (Date.parse(c.updatedAt || '') || 0) >= lastSentMs
          && Math.max(Date.parse(c.createdAt || '') || 0, Date.parse(c.reopenedAt || '') || 0) <= lastSentMs)
        : []);
    const doneCount = resolvedSinceSend.length;
    const totalRound = sentOpen.length + doneCount;
    const sentDoubts = lastSentMs > 0
      ? all.filter((c) => c.kind === 'doubt' && c.status !== 'resolved' && c.status !== 'dismissed' && c.resolution?.choice && (Date.parse(c.resolution.resolvedAt || c.updatedAt || '') || 0) <= lastSentMs).length
      : 0;
    const sentLearnings = lastSentMs > 0
      ? (s?.learnings || []).filter((l) => l.status !== 'proposed' && l.status !== 'applied' && (Date.parse(l.decidedAt || l.updatedAt || '') || 0) <= lastSentMs).length
      : 0;
    const sentRetirements = lastSentMs > 0
      ? (s?.retirements || []).filter((r) => r.status === 'open' && (Date.parse(r.createdAt || '') || 0) <= lastSentMs).length
      : 0;
    const sentAssumptions = lastSentMs > 0
      ? (s?.assumptionDecisions || []).filter((a) => (a.status === 'confirmed' || a.status === 'rejected') && (Date.parse(a.decidedAt || a.updatedAt || '') || 0) <= lastSentMs).length
      : 0;
    const sentDecisions = sentDoubts + sentLearnings + sentRetirements + sentAssumptions;

    const { totalUnsent } = computeUnsentSummary(s);
    const hasUnsentDrafts = totalUnsent > 0;

    let state = 'idle';
    let bannerText = '';
    let pillText = '';
    let titleText = '';

    if (sentOpen.length > 0 && (ackedCount > 0 || doneCount > 0)) {
      state = 'working';
      bannerText = 'Agent working (' + doneCount + '/' + totalRound + ')';
      pillText = bannerText;
      titleText = doneCount + ' resolved, ' + ackedCount + ' in progress of ' + totalRound + ' sent notes.';
    } else if (sentOpen.length > 0) {
      state = 'waiting';
      bannerText = 'Sent · waiting for agent (' + sentOpen.length + ' ' + (sentOpen.length === 1 ? 'note' : 'notes') + ')';
      pillText = 'Sent · waiting for agent';
      titleText = sentOpen.length + ' sent note(s) waiting for agent pickup.';
    } else if (doneCount > 0 && !hasUnsentDrafts) {
      state = 'done';
      bannerText = 'Round complete · ' + doneCount + ' resolved';
      pillText = doneCount + ' resolved';
      titleText = 'All ' + doneCount + ' note(s) from the last round have been handled. Expand Resolved last round to inspect.';
    } else if (sentDecisions > 0) {
      state = 'waiting';
      bannerText = 'Sent · waiting for agent (' + sentDecisions + ' ' + (sentDecisions === 1 ? 'decision' : 'decisions') + ')';
      pillText = 'Sent · waiting for agent';
      titleText = sentDecisions + ' sent review decision(s) waiting for agent pickup.';
    } else if (!hasUnsentDrafts && lastSentMs > 0 && (s?.direction || (s?.mark !== null && s?.mark !== undefined) || s?.sendNote)) {
      const dirLabels = { approve: 'Approved', on_track: 'On track', refine: 'Refine', rethink: 'Rethink' };
      const parts = [];
      if (s.direction) parts.push(dirLabels[s.direction] || s.direction);
      if (s.mark !== null && s.mark !== undefined) parts.push(s.mark + '/10');
      state = s.direction === 'approve' ? 'done' : 'waiting';
      bannerText = s.direction === 'approve'
        ? ('Sent · ' + (parts.join(' · ') || 'Approved'))
        : ('Sent · waiting for agent' + (parts.length ? ' (' + parts.join(' · ') + ')' : ''));
      pillText = s.direction === 'approve' ? 'Sent · Approved' : 'Sent · waiting for agent';
      titleText = 'Review verdict sent to agent.';
    }

    const activeDispatchedStarts = sentOpen
      .map((c) => Date.parse(c.sentAt || c.createdAt || '') || 0)
      .filter((n) => n > 0);
    const roundStartMs = hasNewerScopedDispatch
      ? scopedStartMs
      : (lastSentMs || lastVarMs || (activeDispatchedStarts.length ? Math.min(...activeDispatchedStarts) : 0));
    const activityObj = s?.agentActivity && typeof s.agentActivity === 'object' ? s.agentActivity : null;
    const activityMs = activityObj?.updatedAt ? (Date.parse(activityObj.updatedAt) || 0) : 0;
    const activityMsg = activityObj?.message && (!roundStartMs || activityMs >= roundStartMs) ? String(activityObj.message) : '';
    const noteUpdateMsList = [...sentOpen, ...resolvedSinceSend]
      .map((c) => Date.parse(c.updatedAt || c.sentAt || c.createdAt || '') || 0)
      .filter((n) => n > 0);
    const lastActivityMs = Math.max(roundStartMs, activityMs, ...(noteUpdateMsList.length ? noteUpdateMsList : [0]));

    if (sendStatusStep) {
      if ((state === 'working' || state === 'waiting') && activityMsg) {
        sendStatusStep.textContent = activityMsg;
        sendStatusStep.title = activityMsg;
        sendStatusStep.hidden = false;
      } else {
        sendStatusStep.textContent = '';
        sendStatusStep.hidden = true;
      }
    }

    const sentWithoutListener = !hasNewerScopedDispatch
      && lastSentMs > 0
      && s?.lastSendHadListener === false;
    const directApprove = state === 'done' && doneCount === 0 && s?.direction === 'approve';
    const resolveMs = state === 'done'
      && s?.turnaround?.sentAt
      && s?.lastSentAt
      && s.turnaround.sentAt === s.lastSentAt
      && Number.isFinite(s.turnaround.sendToResolveMs)
      ? s.turnaround.sendToResolveMs
      : null;
    roundStatusMeta = { state, startMs: roundStartMs, lastActivityMs, agentListening, sentWithoutListener, hasActivity: Boolean(activityMsg), directApprove, resolveMs };
    if (roundStatusTimer) {
      window.clearInterval(roundStatusTimer);
      roundStatusTimer = 0;
    }
    if ((state === 'working' || state === 'waiting') && roundStartMs > 0) {
      roundStatusTimer = window.setInterval(syncRoundElapsedTick, 1000);
    }

    if (sendStatusEl && sendStatusText) {
      if (state === 'idle') {
        sendStatusEl.hidden = true;
        sendStatusEl.dataset.state = 'idle';
      } else {
        sendStatusEl.dataset.state = state;
        sendStatusText.textContent = bannerText;
        sendStatusEl.title = titleText;
        sendStatusEl.hidden = false;
      }
    }
    if (roundStatusEl && roundStatusText) {
      const remixPillVisible = Boolean(remixPendingEl && !remixPendingEl.hidden);
      if (state === 'idle' || remixPillVisible) {
        roundStatusEl.hidden = true;
      } else {
        roundStatusEl.dataset.state = state;
        roundStatusText.textContent = pillText;
        roundStatusEl.title = titleText;
        roundStatusEl.hidden = false;
      }
    }
    syncRoundElapsedTick();
  };

  const renderResolvedLastRound = (store, regularOpen, openDoubts) => {
    if (!resolvedRoundSection || !resolvedRoundList) return;
    const items = selectResolvedLastRound(store);
    if (!items.length) {
      resolvedRoundSection.hidden = true;
      resolvedRoundList.innerHTML = '';
      if (resolvedRoundCount) resolvedRoundCount.textContent = '0';
      return;
    }
    resolvedRoundSection.hidden = false;
    if (resolvedRoundTitle) resolvedRoundTitle.textContent = 'Resolved last round';
    if (resolvedRoundCount) resolvedRoundCount.textContent = String(items.length);
    if (!resolvedUserToggled) {
      const shouldOpen = regularOpen.length === 0 && openDoubts.length === 0;
      if (resolvedRoundSection.open !== shouldOpen) {
        resolvedRoundSection.dataset.autoToggle = '1';
        resolvedRoundSection.open = shouldOpen;
      }
    }
    resolvedRoundList.innerHTML = '';
    for (const c of items) {
      const card = document.createElement('div');
      card.className = 'note-card note-card--resolved';
      card.dataset.commentId = c.id || '';
      card.dataset.kind = c.kind || 'element';
      card.dataset.lifecycle = c.status;

      const meta = document.createElement('div');
      meta.className = 'note-meta';
      const isSharedNote = c.kind === 'site' || c.scope === 'shared' || c.page === '*';
      const sel = document.createElement('span');
      sel.className = 'note-sel';
      sel.textContent = (isSharedNote ? 'Shared · ' : '') + (c.sectionLabel || c.label || c.selector || 'element');
      const badges = document.createElement('span');
      badges.className = 'note-badges';
      const kindInfo = formatNoteKindBadge(c);
      if (kindInfo) {
        const kb = document.createElement('span');
        kb.className = 'note-kind';
        kb.dataset.kind = kindInfo.kind;
        kb.textContent = kindInfo.label;
        badges.appendChild(kb);
      }
      const st = document.createElement('span');
      st.className = 'note-status';
      st.dataset.lifecycle = c.status;
      st.textContent = c.status === 'dismissed' ? 'Dismissed' : 'Resolved';
      badges.appendChild(st);
      meta.append(sel, badges);

      const origText = buildNoteDetailText(c);
      const body = document.createElement('div');
      body.className = 'note-text';
      body.textContent = origText;

      const replies = Array.isArray(c.replies) ? c.replies.filter((r) => String(r?.text || '').trim()) : [];
      const resolutionBox = document.createElement('div');
      resolutionBox.className = 'note-resolution';
      if (replies.length) {
        const latest = replies[replies.length - 1];
        resolutionBox.textContent = latest.text;
      } else {
        resolutionBox.textContent = c.status === 'dismissed' ? 'Dismissed' : 'Resolved';
      }

      const acts = document.createElement('div');
      acts.className = 'note-actions';
      if (!isSharedNote && c.selector && c.selector !== ':root' && c.selector !== 'region' && c.selector !== 'main' && c.selector !== 'site') {
        const jumpBtn = document.createElement('button');
        jumpBtn.type = 'button'; jumpBtn.className = 'btn btn--sm btn--ghost'; jumpBtn.textContent = 'Jump';
        jumpBtn.addEventListener('click', () => postToFrame(activeFrame(), {
          type: 'baseline-review:cmd',
          action: 'jump-section',
          selector: c.selector,
          commentId: c.id,
          ...(Number.isFinite(c.scrollY) ? { scrollY: c.scrollY } : {}),
        }));
        acts.appendChild(jumpBtn);
      }
      const reopenBtn = document.createElement('button');
      reopenBtn.type = 'button'; reopenBtn.className = 'btn btn--sm btn--ghost'; reopenBtn.textContent = 'Reopen';
      reopenBtn.addEventListener('click', async () => {
        await fetch('/__review/comments/' + encodeURIComponent(c.id), { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ status: 'open' }) });
        loadNotes();
      });
      acts.appendChild(reopenBtn);

      card.append(meta);
      if (origText) card.appendChild(body);
      card.appendChild(resolutionBox);
      if (replies.length > 1) {
        const earlier = buildNoteRepliesEl({ replies: replies.slice(0, -1) });
        if (earlier) card.appendChild(earlier);
      }
      card.appendChild(acts);
      resolvedRoundList.appendChild(card);
    }
  };

  const renderNotes = (store) => {
    if (store && typeof store === 'object') {
      if (lastStore && Number.isInteger(store.revision) && Number.isInteger(lastStore.revision) && store.revision < lastStore.revision) {
        return;
      }
      lastStore = store;
    }
    renderLearningsPanel(lastStore);
    if (reviewContext) renderHarnessContext(reviewContext);
    settledSections = Array.isArray(lastStore?.settledSections) ? lastStore.settledSections : [];
    storedRounds = Array.isArray(lastStore?.rounds) ? lastStore.rounds : [];
    renderSettledDna();
    if (orderCurrent.length) renderOrderList();
    syncRoundsUi();
    if (viewMode === 'site' && siteRoutes.length) updateSiteCarryButtons();
    const all = Array.isArray(store?.comments) ? store.comments : [];
    cachedComments = all;
    const open = all.filter((c) => c.status !== 'resolved' && c.status !== 'dismissed');
    const openDoubts = open.filter((c) => c.kind === 'doubt');
    const regularOpen = open.filter((c) => c.kind !== 'doubt');
    renderDoubts(openDoubts);
    const lastSentMs = store?.lastSentAt ? Date.parse(store.lastSentAt) : 0;
    const unsent = regularOpen.filter((c) => c.status === 'open' && !isCommentDispatched(c, lastSentMs)).length;
    dockCount.textContent = String(open.length);
    dockUnsent.textContent = String(unsent);
    dockUnsent.hidden = unsent === 0;
    dockSend.dataset.hasUnsent = String(unsent > 0);
    sendMeta.textContent = unsent > 0 ? unsent + ' unsent' : (open.length + ' sent');
    notesList.innerHTML = '';
    renderResolvedLastRound(lastStore || store, regularOpen, openDoubts);
    if (allVariants.length) renderVariantBar();
    if (!regularOpen.length) {
      const hasResolved = selectResolvedLastRound(lastStore || store).length > 0;
      notesList.innerHTML = openDoubts.length
        ? '<div class="empty-hint">No open owner notes. Answer the reviewer doubts above, then click Send review.</div>'
        : (hasResolved
          ? '<div class="empty-hint">All notes from the last round are resolved. Review what changed below or pin new feedback.</div>'
          : '<div class="empty-hint">No open notes yet. Use Comment to pin feedback on any element or region.</div>');
      renderSendManifest({ syncStatus: false });
      renderRoundStatus(lastStore || store);
      return;
    }
    for (const c of regularOpen.slice().reverse()) {
      const lifecycle = classifyNoteLifecycle(c, lastSentMs);
      const card = document.createElement('div');
      card.className = 'note-card';
      card.dataset.commentId = c.id || '';
      card.dataset.kind = c.kind || 'element';
      card.dataset.lifecycle = lifecycle.key;
      const meta = document.createElement('div');
      meta.className = 'note-meta';
      const isSharedNote = c.kind === 'site' || c.scope === 'shared' || c.page === '*';
      const sel = document.createElement('span');
      sel.className = 'note-sel';
      sel.textContent = (isSharedNote ? 'Shared · ' : '') + (c.sectionLabel || c.label || c.selector || 'element');
      const badges = document.createElement('span');
      badges.className = 'note-badges';
      const kindInfo = formatNoteKindBadge(c);
      if (kindInfo) {
        const kb = document.createElement('span');
        kb.className = 'note-kind';
        kb.dataset.kind = kindInfo.kind;
        kb.textContent = kindInfo.label;
        badges.appendChild(kb);
      }
      const st = document.createElement('span');
      st.className = 'note-status';
      st.dataset.lifecycle = lifecycle.key;
      st.textContent = lifecycle.label;
      badges.appendChild(st);
      meta.append(sel, badges);

      const noteGround = c.targetGround || c.insertSpec?.targetGround || '';
      const body = document.createElement('div');
      body.className = 'note-text';
      body.textContent = buildNoteDetailText(c);

      const repliesEl = buildNoteRepliesEl(c);

      let tagsWrap = null;
      const hasPills = Boolean((Array.isArray(c.tags) && c.tags.length) || noteGround || c.promoteToBlock === true);
      if (hasPills) {
        tagsWrap = document.createElement('div');
        tagsWrap.className = 'pill-grid';
        if (c.promoteToBlock === true) {
          const cmsPill = document.createElement('span');
          cmsPill.className = 'note-pill note-pill--cms';
          cmsPill.textContent = 'CMS block';
          tagsWrap.appendChild(cmsPill);
        }
        if (noteGround) {
          const gMatch = (reviewContext?.grounds || []).find((g) => g.name.toLowerCase() === noteGround.toLowerCase());
          const gPill = document.createElement('span');
          gPill.className = 'note-pill note-pill--ground';
          const dot = document.createElement('span');
          dot.className = 'ground-swatch';
          dot.setAttribute('aria-hidden', 'true');
          dot.style.background = gMatch?.bg || (noteGround === 'dark' ? '#18181b' : '#a1a1aa');
          const txt = document.createElement('span');
          txt.textContent = 'Ground: ' + (gMatch?.label || noteGround);
          gPill.append(dot, txt);
          tagsWrap.appendChild(gPill);
        }
        for (const t of Array.isArray(c.tags) ? c.tags : []) {
          const pill = document.createElement('span');
          pill.className = 'wcag-badge wcag-large';
          pill.textContent = t;
          tagsWrap.appendChild(pill);
        }
      }

      const acts = document.createElement('div');
      acts.className = 'note-actions';
      if (!isSharedNote && c.selector && c.selector !== ':root' && c.selector !== 'region' && c.selector !== 'main' && c.selector !== 'site') {
        const jumpBtn = document.createElement('button');
        jumpBtn.type = 'button'; jumpBtn.className = 'btn btn--sm btn--ghost'; jumpBtn.textContent = 'Jump';
        jumpBtn.addEventListener('click', () => postToFrame(activeFrame(), {
          type: 'baseline-review:cmd',
          action: 'jump-section',
          selector: c.selector,
          commentId: c.id,
          ...(Number.isFinite(c.scrollY) ? { scrollY: c.scrollY } : {}),
        }));
        acts.appendChild(jumpBtn);
      }
      const disBtn = document.createElement('button');
      disBtn.type = 'button'; disBtn.className = 'btn btn--sm btn--ghost'; disBtn.textContent = 'Dismiss';
      disBtn.addEventListener('click', async () => {
        await fetch('/__review/comments/' + encodeURIComponent(c.id), { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ status: 'dismissed' }) });
        if (c.kind === 'copy' && Array.isArray(c.copyChanges) && c.copyChanges.length) {
          for (const cc of c.copyChanges) {
            if (cc.selector && typeof cc.before === 'string') {
              for (const f of allPreviewFrames()) postToFrame(f, { type: 'baseline-review:cmd', action: 'apply-copy-preview', selector: cc.selector, text: cc.before });
            }
          }
        }
        loadNotes();
      });
      const resBtn = document.createElement('button');
      resBtn.type = 'button'; resBtn.className = 'btn btn--sm btn--ghost'; resBtn.textContent = 'Resolve';
      resBtn.addEventListener('click', async () => {
        await fetch('/__review/comments/' + encodeURIComponent(c.id), { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ status: 'resolved' }) });
        loadNotes();
      });
      acts.append(disBtn, resBtn);
      card.append(meta, body);
      if (c.kind === 'compass' && c.compassSpec?.tokens) {
        const swWrap = document.createElement('div');
        swWrap.className = 'compass-note-swatches';
        for (const tokKey of ['--color-page', '--color-surface', '--color-text', '--color-action']) {
          const val = c.compassSpec.tokens[tokKey];
          if (!val) continue;
          const sw = document.createElement('span');
          sw.className = 'compass-swatch';
          sw.style.background = val;
          sw.title = tokKey + ': ' + val;
          swWrap.appendChild(sw);
        }
        if (swWrap.childElementCount) card.appendChild(swWrap);
      }
      if (c.kind === 'motion' && c.motionSpec && Array.isArray(c.motionSpec.frames) && c.motionSpec.frames.length) {
        const strip = document.createElement('div');
        strip.className = 'motion-filmstrip';
        strip.setAttribute('aria-label', 'Captured 5-frame motion filmstrip');
        for (const fr of c.motionSpec.frames) {
          const fBtn = document.createElement('button');
          fBtn.type = 'button';
          fBtn.className = 'motion-frame-btn';
          fBtn.dataset.pinned = String(Boolean(fr.pinned));
          fBtn.dataset.framePct = String(fr.progressPct);
          fBtn.title = 'Scrub to ' + fr.progressPct + '%' + (fr.pinned ? ' (pinned frame)' : '');
          if (fr.capture) {
            const img = document.createElement('img');
            img.src = '/__review/captures/' + encodeURIComponent(fr.capture.split('/').pop());
            img.alt = 'Frame at ' + fr.progressPct + '% scroll';
            img.loading = 'lazy';
            fBtn.appendChild(img);
          } else {
            const ph = document.createElement('span');
            ph.className = 'motion-frame-placeholder';
            ph.textContent = (fr.pinned ? '★ ' : '') + fr.progressPct + '%';
            fBtn.appendChild(ph);
          }
          const lbl = document.createElement('span');
          lbl.className = 'motion-frame-lbl';
          lbl.textContent = (fr.pinned ? '★' : '') + fr.progressPct + '%';
          fBtn.appendChild(lbl);
          fBtn.addEventListener('click', () => {
            if (typeof scrubToPercent !== 'function') return;
            if (compassMode) setCompassMode(false);
            if (remixCompareMode) setRemixCompareMode(false);
            if (roundCompareMode) setRoundCompareMode(false);
            if (viewMode !== 'page') setViewMode('page');
            motionScrubberOverride = true;
            if (typeof syncMotionScrubberVisibility === 'function') syncMotionScrubberVisibility();
            if (c.page && c.page !== (lastPath || '/')) {
              pendingScrubPct = fr.progressPct;
              navigateRoute(c.page);
              return;
            }
            scrubToPercent(fr.progressPct, { broadcast: true });
          });
          strip.appendChild(fBtn);
        }
        card.appendChild(strip);
      }
      if (repliesEl) card.appendChild(repliesEl);
      if (tagsWrap) card.appendChild(tagsWrap);
      card.appendChild(acts);
      notesList.appendChild(card);
    }
    renderSendManifest({ syncStatus: false });
    renderRoundStatus(lastStore || store);
    if (allVariants.length) renderVariantBar();
  };

  const loadNotes = async () => {
    try {
      const res = await fetch('/__review/comments', { cache: 'no-store' });
      if (!res.ok) return;
      const store = await res.json();
      renderNotes(store);
      updatePendingIndicator(lastStore || store);
    } catch {}
  };

  const updatePendingIndicator = (store) => {
    if (pendingTimer) { clearInterval(pendingTimer); pendingTimer = 0; }
    const list = Array.isArray(store?.comments) ? store.comments : [];
    const lastSentMs = store?.lastSentAt ? Date.parse(store.lastSentAt) : 0;
    const candidates = list.filter((c) => (c.kind === 'remix' || c.kind === 'insert') && (c.status === 'open' || c.status === 'acknowledged'));
    if (!candidates.length) {
      remixPendingEl.hidden = true;
      delete remixPendingEl.dataset.commentId;
      delete remixPendingEl.dataset.kind;
      delete remixPendingEl.dataset.decision;
      renderRoundStatus(store);
      return;
    }
    const classify = (c) => {
      if (c.status === 'acknowledged') return 'active';
      return isCommentDispatched(c, lastSentMs) ? 'waiting' : 'queued';
    };
    const reversed = candidates.slice().reverse();
    const pending = reversed.find((c) => classify(c) === 'active')
      || reversed.find((c) => classify(c) === 'queued')
      || reversed[0];
    const state = classify(pending);
    const vd = pending.variantDecision && typeof pending.variantDecision === 'object' ? pending.variantDecision : null;
    const isInsert = pending.kind === 'insert' || vd?.mode === 'insert';
    const rawLabel = isInsert
      ? (pending.insertSpec?.sectionType || String(pending.sectionLabel || pending.label || 'section').trim())
      : String(pending.sectionLabel || pending.label || '').trim();
    const remixCleanLabel = rawLabel.replace(/^remix\s+/i, '').trim();
    const remixSubject = rawLabel ? (/^remix\b/i.test(rawLabel) ? rawLabel : ('Remix ' + rawLabel)) : 'Remix';
    const keyUpper = vd?.key ? String(vd.key).toUpperCase() : '';
    let subject = isInsert ? rawLabel : remixSubject;
    let activePrefix = isInsert ? ('Adding ' + rawLabel + '...') : ('Remixing ' + (remixCleanLabel || 'section') + '...');
    if (vd?.action === 'keep') {
      const anchor = String(pending.sectionLabel || pending.label || 'section').trim();
      subject = isInsert
        ? ('Keep insert ' + (keyUpper ? keyUpper + ' ' : '') + '(' + anchor + ')')
        : ('Keep ' + (keyUpper ? keyUpper + ' ' : '') + '(' + anchor + ')');
      activePrefix = isInsert
        ? ('Promoting insert ' + (keyUpper || anchor) + '...')
        : ('Promoting ' + (keyUpper || anchor) + '...');
    } else if (vd?.action === 'iterate') {
      const anchor = String(pending.sectionLabel || pending.label || 'section').trim();
      subject = isInsert ? ('Iterate insert (' + anchor + ')') : ('Iterate ' + anchor);
      activePrefix = isInsert ? ('Iterating insert...') : ('Iterating ' + anchor + '...');
    }

    remixPendingEl.dataset.state = state;
    remixPendingEl.dataset.kind = pending.kind;
    remixPendingEl.dataset.commentId = pending.id || '';
    if (vd?.action) remixPendingEl.dataset.decision = vd.action;
    else delete remixPendingEl.dataset.decision;

    if (state === 'queued') {
      remixPendingText.textContent = 'Queued: ' + subject + ' (Send)';
      remixPendingEl.title = 'Queued locally. Click to open Send and deliver to agent.';
      remixPendingEl.hidden = false;
      renderRoundStatus(store);
      return;
    }
    if (state === 'waiting') {
      remixPendingText.textContent = 'Waiting: ' + subject;
      remixPendingEl.title = 'Sent to agent. Waiting for agent pickup. Click to view in Notes.';
      remixPendingEl.hidden = false;
      renderRoundStatus(store);
      return;
    }
    const started = Date.parse(pending.updatedAt || pending.createdAt || '') || Date.now();
    const tick = () => {
      const sec = Math.max(0, Math.floor((Date.now() - started) / 1000));
      const m = Math.floor(sec / 60);
      const s = String(sec % 60).padStart(2, '0');
      remixPendingText.textContent = activePrefix;
      remixPendingEl.title = 'Agent is working on this request (' + m + ':' + s + '). Click to view in Notes.';
    };
    tick();
    remixPendingEl.hidden = false;
    pendingTimer = setInterval(tick, 1000);
    renderRoundStatus(store);
  };
  if (remixPendingEl) {
    remixPendingEl.addEventListener('click', () => {
      if (remixPendingEl.dataset.state === 'queued') {
        selectTab('notes');
        renderSendManifest();
        window.setTimeout(() => {
          const sc = document.getElementById('send-card');
          if (sc) sc.scrollIntoView({ behavior: 'smooth', block: 'end' });
          sendMark.focus();
        }, 40);
      } else {
        selectTab('notes');
      }
    });
  }

  const checkPendingFromStore = async () => {
    try {
      const res = await fetch('/__review/comments', { cache: 'no-store' });
      if (!res.ok) return;
      const store = await res.json();
      renderNotes(store);
      updatePendingIndicator(lastStore || store);
    } catch {}
  };

  try {
    const studioSseDot = document.getElementById('sse-dot');
    const es = new EventSource('/__review/events');
    es.onopen = () => {
      if (studioSseDot) studioSseDot.dataset.sse = 'live';
    };
    es.onerror = () => {
      if (studioSseDot) studioSseDot.dataset.sse = es.readyState === 2 ? 'offline' : 'reconnecting';
    };
    es.addEventListener('variants', () => loadVariants());
    es.addEventListener('upstream', (ev) => {
      try {
        const data = JSON.parse(ev.data);
        const wasUnreachable = upstreamHealth.reachable === false
          || Array.from(frameLoadErrorByPane.values()).some((item) => item && item.kind === 'proxy-error');
        upstreamHealth = {
          configuredOrigin: data.configuredOrigin || upstreamHealth.configuredOrigin || '',
          activeOrigin: data.activeOrigin || upstreamHealth.activeOrigin || '',
          reachable: typeof data.reachable === 'boolean' ? data.reachable : upstreamHealth.reachable,
          error: data.error || '',
        };
        if (data.reachable === false) {
          diagByFrame.clear();
          frameLoadErrorByPane.set(dualMode ? 'desktop' : 'single', {
            kind: 'proxy-error',
            status: 502,
            route: lastPath || '/',
            upstream: upstreamHealth.configuredOrigin || upstreamHealth.activeOrigin || '',
            message: upstreamHealth.error || 'ECONNREFUSED',
          });
          renderDiagnostics();
        } else if (data.reachable === true && wasUnreachable) {
          reloadActivePreviewFrames();
        }
      } catch {}
    });
    es.addEventListener('progress', (ev) => {
      try {
        const data = JSON.parse(ev.data);
        if (lastStore && (!Number.isInteger(data.revision) || !Number.isInteger(lastStore.revision) || data.revision >= lastStore.revision)) {
          lastStore = { ...lastStore, agentActivity: data.agentActivity || null };
          renderRoundStatus(lastStore);
        }
      } catch {}
    });
    es.addEventListener('store', (ev) => {
      try {
        const store = JSON.parse(ev.data);
        renderNotes(store);
        updatePendingIndicator(lastStore || store);
        for (const f of allPreviewFrames()) postToFrame(f, { type: 'baseline-review:cmd', action: 'apply-store', store });
        if (viewMode === 'site' && siteRoutes.length) {
          const active = (store.comments || []).filter((c) => c.status !== 'resolved' && c.status !== 'dismissed');
          const shared = active.filter((c) => c.kind === 'site' || c.scope === 'shared').length;
          const counts = new Map();
          for (const c of active) {
            if (c.kind === 'site' || c.scope === 'shared') continue;
            const p = c.page === '/index.html' ? '/' : (c.page || '/');
            counts.set(p, (counts.get(p) || 0) + 1);
          }
          siteMeta.sharedNotes = shared;
          siteRoutes = siteRoutes.map((r) => ({ ...r, openNotes: counts.get(r.path) || 0, sharedNotes: shared }));
          for (const item of siteRoutes) updateSiteCardBadges(item.path);
        }
      } catch {
        checkPendingFromStore();
      }
    });
  } catch {}
  checkPendingFromStore();

  // Inspect popover controls
  const stateFocus = document.getElementById('state-focus');
  const stateDetailsOpen = document.getElementById('state-details-open');
  const stateDetailsClose = document.getElementById('state-details-close');
  const stateClear = document.getElementById('state-clear');
  let stateFocusOn = false;
  const broadcastState = (patch) => {
    const targets = dualMode ? [dualDeskFrame, dualPhoneFrame] : [frame];
    for (const f of targets) postToFrame(f, { type: 'baseline-review:cmd', action: 'state-preview', state: patch });
  };
  stateFocus.addEventListener('click', () => {
    stateFocusOn = !stateFocusOn;
    stateFocus.setAttribute('aria-pressed', String(stateFocusOn));
    broadcastState({ focusRings: stateFocusOn });
  });
  stateDetailsOpen.addEventListener('click', () => broadcastState({ details: 'open' }));
  stateDetailsClose.addEventListener('click', () => broadcastState({ details: 'close' }));
  stateClear.addEventListener('click', () => {
    stateFocusOn = false;
    stateFocus.setAttribute('aria-pressed', 'false');
    broadcastState({ focusRings: false, details: 'close' });
    if (typeof stopScrubberPlay === 'function') stopScrubberPlay();
    if (typeof setScrubberMotionSpeed === 'function') setScrubberMotionSpeed(1);
    for (const f of allPreviewFrames()) {
      postToFrame(f, { type: 'baseline-review:cmd', action: 'guides', enabled: false });
      postToFrame(f, { type: 'baseline-review:cmd', action: 'pause-motion', enabled: false });
      postToFrame(f, { type: 'baseline-review:cmd', action: 'reduced-motion', enabled: false });
    }
    for (const cmd of ['guides', 'pause-motion', 'reduced-motion']) {
      const b = document.querySelector('[data-cmd="' + cmd + '"]');
      if (b) b.setAttribute('aria-pressed', 'false');
    }
    setStressPreset('real');
  });

  const applyDockState = (s) => {
    if (!s || typeof s !== 'object') return;
    const sseDot = document.getElementById('sse-dot');
    if (sseDot && s.sseStatus) sseDot.dataset.sse = s.sseStatus;
    let activeToolSeen = false;
    for (const [cmd, key] of [['pick', 'pickMode'], ['remix', 'remixMode'], ['copy-edit', 'copyMode'], ['pause-motion', 'motionPaused'], ['reduced-motion', 'reducedMotion'], ['guides', 'guidesOn']]) {
      const btn = document.querySelector('[data-cmd="' + cmd + '"]');
      if (!btn || !(key in s)) continue;
      const isTool = cmd === 'pick' || cmd === 'remix' || cmd === 'copy-edit';
      let val = Boolean(s[key]);
      if (isTool) {
        if (val && activeToolSeen) val = false;
        else if (val) activeToolSeen = true;
      }
      btn.setAttribute('aria-pressed', String(val));
    }
    if ('motionPaused' in s) scrubberMotionPaused = Boolean(s.motionPaused);
    syncRemixEmpty();
  };
