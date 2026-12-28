  // Layers tab: Section order + Add section
  const orderList = document.getElementById('order-list');
  const orderReset = document.getElementById('order-reset');
  const orderSend = document.getElementById('order-send');
  const addSectionBtn = document.getElementById('add-section-btn');
  const insertComposer = document.getElementById('insert-composer');
  const insertClose = document.getElementById('insert-close');
  const insertAnchorSelect = document.getElementById('insert-anchor-select');
  const insertSlotLabel = document.getElementById('insert-slot-label');
  const insertPosBefore = document.getElementById('insert-pos-before');
  const insertPosAfter = document.getElementById('insert-pos-after');
  const insertTypesEl = document.getElementById('insert-types');
  const insertGroundsEl = document.getElementById('insert-grounds');
  const insertNote = document.getElementById('insert-note');
  const insertCmsToggle = document.getElementById('insert-cms-toggle');
  const insertPromoteBlock = document.getElementById('insert-promote-block');
  const insertN2 = document.getElementById('insert-n2');
  const insertN3 = document.getElementById('insert-n3');
  const insertQueue = document.getElementById('insert-queue');
  const insertSubmit = document.getElementById('insert-submit');
  const DEFAULT_SECTION_TYPES = [
    'Editorial band', 'Feature split', 'Index / List', 'Gallery',
    'Pricing', 'Reviews / Proof', 'FAQ', 'Call to action', 'Comparison', 'Metrics / Facts',
    'Schedule / Facts', 'Process', 'Team', 'Contact', 'Custom',
  ];
  let sectionChipOptions = DEFAULT_SECTION_TYPES.map((label) => ({ label, source: 'default' }));
  let orderBaseline = [];
  let orderCurrent = [];
  let insertAnchor = null;
  let insertPosition = 'after';
  let insertType = sectionChipOptions[0].label;
  let insertGround = '';
  let insertCount = 3;

  const isEmdashProfile = () => reviewContext?.platformProfile === 'emdash';
  const syncCmsToggles = () => {
    const show = isEmdashProfile();
    const hideCommentCms = !show || (typeof currentDraft !== 'undefined' && currentDraft?.kind === 'site');
    for (const [wrapId, boxId, hidden] of [
      ['insert-cms-toggle', 'insert-promote-block', !show],
      ['variant-cms-toggle', 'variant-promote-block', !show],
      ['comment-cms-toggle', 'comment-promote-block', hideCommentCms],
    ]) {
      const wrap = document.getElementById(wrapId);
      const box = document.getElementById(boxId);
      if (wrap) wrap.hidden = hidden;
      if (hidden && box) box.checked = false;
    }
  };
  const renderInsertGrounds = (declaredGrounds) => {
    if (!insertGroundsEl) return;
    const opts = [
      { name: '', label: 'Default', bg: '#f4f4f5', text: '#18181b', title: 'Default page ground' },
      { name: 'dark', label: 'Dark surface', bg: '#18181b', text: '#f4f4f5', title: 'Dark surface ([data-surface="dark"])' },
    ];
    const seen = new Set(['', 'default', 'dark']);
    for (const g of Array.isArray(declaredGrounds) ? declaredGrounds : []) {
      const slug = String(g?.name || '').trim().toLowerCase();
      if (!slug || seen.has(slug)) {
        if (slug === 'dark') {
          if (g?.bg) opts[1].bg = g.bg;
          if (g?.text) opts[1].text = g.text;
        }
        continue;
      }
      seen.add(slug);
      opts.push({
        name: slug,
        label: g.label || slug,
        bg: g.bg || '#a1a1aa',
        text: g.text || '',
        title: 'Site ground [data-ground="' + slug + '"]' + (g.bg ? ' (' + g.bg + ')' : ''),
      });
    }
    if (!opts.some((o) => o.name === insertGround)) insertGround = '';
    insertGroundsEl.innerHTML = '';
    for (const opt of opts) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'chip chip--ground';
      chip.dataset.ground = opt.name;
      chip.title = opt.title;
      chip.setAttribute('aria-pressed', String(insertGround === opt.name));
      const dot = document.createElement('span');
      dot.className = 'ground-swatch';
      dot.setAttribute('aria-hidden', 'true');
      if (opt.bg) dot.style.background = opt.bg;
      if (opt.text) dot.style.borderColor = opt.text;
      const lbl = document.createElement('span');
      lbl.className = 'ground-label';
      lbl.textContent = opt.label;
      chip.append(dot, lbl);
      chip.addEventListener('click', () => {
        insertGround = opt.name;
        for (const c of insertGroundsEl.querySelectorAll('.chip--ground')) {
          c.setAttribute('aria-pressed', String(c.dataset.ground === insertGround));
        }
      });
      insertGroundsEl.appendChild(chip);
    }
  };
  renderInsertGrounds([]);

  const syncInsertPos = () => {
    insertPosBefore.setAttribute('aria-pressed', String(insertPosition === 'before'));
    insertPosAfter.setAttribute('aria-pressed', String(insertPosition === 'after'));
    if (insertAnchor) insertSlotLabel.textContent = (insertPosition === 'before' ? 'Before: ' : 'After: ') + insertAnchor.label;
  };
  const syncInsertCount = () => {
    insertN2.setAttribute('aria-pressed', String(insertCount === 2));
    insertN3.setAttribute('aria-pressed', String(insertCount === 3));
    const hint = document.getElementById('insert-grammar-hint');
    if (hint) hint.textContent = 'Auto-deals ' + insertCount + ' divergent design:layout grammars';
  };
  const renderInsertTypes = (suggestions) => {
    const next = Array.isArray(suggestions) && suggestions.length
      ? suggestions
      : DEFAULT_SECTION_TYPES.map((label) => ({ label, source: 'default' }));
    sectionChipOptions = next;
    if (!next.some((item) => item.label === insertType)) insertType = next[0].label;
    insertTypesEl.innerHTML = '';
    for (const item of next) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = item.source === 'world' ? 'chip chip--world' : 'chip';
      chip.textContent = item.label;
      if (item.source === 'world') chip.title = 'From this site\'s World inventory';
      chip.setAttribute('aria-pressed', String(item.label === insertType));
      chip.addEventListener('click', () => {
        insertType = item.label;
        for (const c of insertTypesEl.querySelectorAll('.chip')) c.setAttribute('aria-pressed', String(c.textContent === item.label));
      });
      insertTypesEl.appendChild(chip);
    }
  };
  renderInsertTypes(sectionChipOptions);

  const populateFontOptions = (fontOptions) => {
    if (!moodFont) return;
    const prev = moodFont.value;
    const opts = Array.isArray(fontOptions) && fontOptions.length
      ? fontOptions
      : [{ id: '', label: 'Keep site fonts', display: '', body: '', source: 'site' }];
    moodFont.innerHTML = '';
    for (const item of opts) {
      const opt = document.createElement('option');
      opt.value = item.id || '';
      opt.textContent = item.label || 'Keep site fonts';
      moodFont.appendChild(opt);
    }
    moodFont.value = opts.some((o) => (o.id || '') === prev) ? prev : '';
    if (moodFontHint) {
      if (opts.length <= 1) {
        moodFontHint.textContent = 'Add faces via design:world -- faces to preview candidates here.';
        moodFontHint.hidden = false;
      } else {
        moodFontHint.textContent = (opts.length - 1) + ' site candidate(s) from AGENTS.md / faces.md';
        moodFontHint.hidden = false;
      }
    }
  };

  const normalizeAssumptionKey = (text) => String(text || '').toLowerCase().replace(/\s+/g, ' ').trim();
  const findAssumptionDecision = (text) => {
    const key = normalizeAssumptionKey(text);
    return (lastStore?.assumptionDecisions || []).find((a) => normalizeAssumptionKey(a.text) === key) || null;
  };

  const updateHarnessBadge = () => {
    if (!harnessTabDot) return;
    const decidedSet = new Set(
      (lastStore?.assumptionDecisions || []).map((a) => normalizeAssumptionKey(a.text)).filter(Boolean),
    );
    const pendingGuesses = (reviewContext?.assumptions || []).filter(
      (a) => a.isGuess && !decidedSet.has(normalizeAssumptionKey(a.text)),
    ).length;
    const proposed = (lastStore?.learnings || []).filter((l) => l.status === 'proposed').length;
    const openRet = (lastStore?.retirements || []).filter((r) => r.status === 'open').length;
    harnessTabDot.hidden = pendingGuesses + proposed + openRet === 0;
  };

  const decideAssumption = async (text, action, cardEl) => {
    const buttons = cardEl ? Array.from(cardEl.querySelectorAll('button')) : [];
    for (const b of buttons) b.disabled = true;
    try {
      const res = await fetch('/__review/assumptions/decision', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ text, action }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.store) renderNotes(data.store);
        return;
      }
      if (res.status === 409) {
        await Promise.all([loadNotes(), loadReviewContext()]);
        return;
      }
    } catch {}
    for (const b of buttons) b.disabled = false;
  };

  const decideLearning = async (id, action) => {
    try {
      const res = await fetch('/__review/learnings/' + encodeURIComponent(id) + '/decision', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.store) renderNotes(data.store);
      }
    } catch {}
  };

  const toggleRuleRetirement = async (target, match) => {
    const existing = (lastStore?.retirements || []).find(
      (r) => r.status === 'open' && r.target === target && r.match.toLowerCase() === match.toLowerCase(),
    );
    try {
      const res = existing
        ? await fetch('/__review/retirements/' + encodeURIComponent(existing.id), {
          method: 'DELETE',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({}),
        })
        : await fetch('/__review/retirements', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ target, match }),
        });
      if (res.ok) {
        const data = await res.json();
        if (data.store) renderNotes(data.store);
      }
    } catch {}
  };

  const renderLearningsPanel = (store) => {
    if (!harnessLearnings) return;
    const all = Array.isArray(store?.learnings) ? store.learnings : [];
    const visible = all.filter((l) => l.status !== 'applied');
    if (!visible.length) {
      harnessLearnings.hidden = true;
      harnessLearnings.innerHTML = '';
      updateHarnessBadge();
      return;
    }
    harnessLearnings.hidden = false;
    harnessLearnings.innerHTML = '';
    const sec = document.createElement('div');
    sec.className = 'sec';
    const pendingCount = visible.filter((l) => l.status === 'proposed').length;
    const head = document.createElement('div');
    head.className = 'sec-head';
    const title = document.createElement('h3');
    title.className = 'sec-title';
    title.textContent = pendingCount ? ('Proposed Learnings (' + pendingCount + ' pending)') : ('Learnings Decisions (' + visible.length + ')');
    head.appendChild(title);
    sec.appendChild(head);

    const list = document.createElement('div');
    list.className = 'learning-list';
    for (const l of visible) {
      const card = document.createElement('div');
      card.className = 'learning-card';
      card.dataset.learningId = l.id;
      card.dataset.status = l.status;

      const meta = document.createElement('div');
      meta.className = 'learning-meta';
      const scope = document.createElement('span');
      scope.className = 'learning-scope';
      scope.textContent = l.scope;
      const st = document.createElement('span');
      st.className = 'learning-status';
      st.textContent = l.status === 'one_off' ? 'one-off' : l.status;
      meta.append(scope, st);

      const rule = document.createElement('div');
      rule.className = 'learning-rule';
      rule.textContent = l.rule;

      const why = document.createElement('div');
      why.className = 'learning-why';
      why.textContent = 'Why: ' + l.why;

      const actions = document.createElement('div');
      actions.className = 'learning-actions';
      if (l.status === 'proposed') {
        const bPromote = document.createElement('button');
        bPromote.type = 'button'; bPromote.className = 'btn btn--sm btn--keep'; bPromote.textContent = 'Promote';
        bPromote.addEventListener('click', () => decideLearning(l.id, 'approve'));
        const bOneOff = document.createElement('button');
        bOneOff.type = 'button'; bOneOff.className = 'btn btn--sm btn--ghost'; bOneOff.textContent = 'One-off';
        bOneOff.addEventListener('click', () => decideLearning(l.id, 'one_off'));
        const bReject = document.createElement('button');
        bReject.type = 'button'; bReject.className = 'btn btn--sm btn--danger'; bReject.textContent = 'Reject';
        bReject.addEventListener('click', () => decideLearning(l.id, 'reject'));
        actions.append(bPromote, bOneOff, bReject);
      } else {
        const bUndo = document.createElement('button');
        bUndo.type = 'button'; bUndo.className = 'btn btn--sm btn--ghost'; bUndo.textContent = 'Undo';
        bUndo.addEventListener('click', () => decideLearning(l.id, 'reopen'));
        actions.appendChild(bUndo);
      }

      card.append(meta, rule, why);
      if (Array.isArray(l.evidence) && l.evidence.length) {
        const ev = document.createElement('div');
        ev.className = 'size';
        ev.textContent = 'Evidence: ' + l.evidence.join(', ');
        card.appendChild(ev);
      }
      card.appendChild(actions);
      list.appendChild(card);
    }
    sec.appendChild(list);
    harnessLearnings.appendChild(sec);
    updateHarnessBadge();
  };

  const buildBriefSection = (ctx, openDetails = new Set()) => {
    const brief = ctx?.brief || null;
    const sec = document.createElement('div');
    sec.className = 'sec';
    sec.id = 'harness-brief-section';
    const head = document.createElement('div');
    head.className = 'sec-head brief-sec-head';
    const h = document.createElement('h3');
    h.className = 'sec-title';
    h.textContent = 'Brief & Assumptions';
    head.appendChild(h);

    const guesses = (brief?.assumptions || []).filter((a) => a.isGuess);
    const pendingGuesses = guesses.filter((g) => !findAssumptionDecision(g.text)).length;
    const summaryParts = [];
    if (guesses.length) {
      summaryParts.push(pendingGuesses ? (pendingGuesses + ' [guess]') : (guesses.length + ' resolved'));
    }
    const evSum = brief?.evidenceSummary;
    if (evSum && evSum.total > 0) {
      if (evSum.restricted > 0 && evSum.unverified > 0) summaryParts.push((evSum.unverified + evSum.restricted) + ' flagged');
      else if (evSum.restricted > 0) summaryParts.push(evSum.restricted + ' restricted');
      else if (evSum.unverified > 0) summaryParts.push(evSum.unverified + ' unverified');
      else if (evSum.backed > 0) summaryParts.push(evSum.backed + ' backed');
    }
    if (summaryParts.length) {
      const sum = document.createElement('span');
      sum.className = 'brief-summary';
      sum.id = 'harness-brief-summary';
      sum.textContent = summaryParts.join(' · ');
      head.appendChild(sum);
    }
    sec.appendChild(head);

    if (!brief || !brief.present) {
      const empty = document.createElement('div');
      empty.className = 'empty-hint';
      empty.id = 'harness-brief-empty';
      empty.textContent = 'No PRODUCT.md found. Copy PRODUCT.example.md to surface [guess] assumptions, claim evidence, and excluded scope here.';
      sec.appendChild(empty);
      return sec;
    }

    if (!brief.hasContent) {
      const empty = document.createElement('div');
      empty.className = 'empty-hint';
      empty.id = 'harness-brief-empty';
      empty.textContent = 'PRODUCT.md has no [guess] assumptions, claim evidence, or excluded scope recorded yet.';
      sec.appendChild(empty);
      return sec;
    }

    const card = document.createElement('div');
    card.className = 'harness-card brief-card';
    card.id = 'harness-brief-card';

    if (brief.leadMessage && brief.leadMessage.text) {
      const sub = document.createElement('div');
      sub.className = 'brief-sub';
      const sh = document.createElement('div');
      sh.className = 'brief-sub-head';
      const sl = document.createElement('span');
      sl.className = 'brief-sub-label';
      sl.textContent = 'Lead message';
      sh.appendChild(sl);
      if (brief.leadMessage.confidence) {
        const pill = document.createElement('span');
        const cls = brief.leadMessage.confidence === 'approved'
          ? 'brief-pill--confirmed'
          : (brief.leadMessage.confidence === 'assumed' ? 'brief-pill--guess' : '');
        pill.className = 'brief-pill' + (cls ? ' ' + cls : '');
        pill.textContent = brief.leadMessage.confidence;
        sh.appendChild(pill);
      }
      const txt = document.createElement('div');
      txt.className = 'brief-lead-text';
      txt.textContent = brief.leadMessage.text;
      sub.append(sh, txt);
      card.appendChild(sub);
    }

    if (guesses.length) {
      const sub = document.createElement('div');
      sub.className = 'brief-sub';
      const sh = document.createElement('div');
      sh.className = 'brief-sub-head';
      const sl = document.createElement('span');
      sl.className = 'brief-sub-label';
      sl.textContent = '[guess] assumptions';
      const sp = document.createElement('span');
      sp.className = 'brief-pill ' + (pendingGuesses ? 'brief-pill--guess' : 'brief-pill--confirmed');
      sp.textContent = pendingGuesses ? (pendingGuesses + ' pending') : 'all decided';
      sh.append(sl, sp);
      sub.appendChild(sh);

      const list = document.createElement('div');
      list.className = 'brief-guess-list';
      for (const g of guesses) {
        const dec = findAssumptionDecision(g.text);
        const st = dec?.status || 'pending';
        const gCard = document.createElement('div');
        gCard.className = 'brief-guess-card';
        gCard.dataset.assumptionText = g.text;
        gCard.dataset.status = st;
        if (dec?.id) gCard.dataset.assumptionId = dec.id;

        const meta = document.createElement('div');
        meta.className = 'learning-meta';
        const tag = document.createElement('span');
        const tagCls = st === 'confirmed'
          ? 'brief-pill--confirmed'
          : (st === 'rejected' ? 'brief-pill--rejected' : (st === 'applied' ? '' : 'brief-pill--guess'));
        tag.className = 'brief-pill' + (tagCls ? ' ' + tagCls : '');
        tag.textContent = st === 'pending' ? 'guess' : st;
        const src = document.createElement('span');
        src.className = 'size';
        src.textContent = 'PRODUCT.md';
        meta.append(tag, src);

        const body = document.createElement('div');
        body.className = 'brief-guess-text';
        body.textContent = g.text;

        gCard.append(meta, body);

        if (st === 'pending') {
          const actions = document.createElement('div');
          actions.className = 'learning-actions';
          const bConfirm = document.createElement('button');
          bConfirm.type = 'button';
          bConfirm.className = 'btn btn--sm btn--keep';
          bConfirm.textContent = 'Confirm';
          bConfirm.addEventListener('click', () => decideAssumption(g.text, 'confirm', gCard));
          const bReject = document.createElement('button');
          bReject.type = 'button';
          bReject.className = 'btn btn--sm btn--danger';
          bReject.textContent = 'Reject';
          bReject.addEventListener('click', () => decideAssumption(g.text, 'reject', gCard));
          actions.append(bConfirm, bReject);
          gCard.appendChild(actions);
        } else if (st === 'confirmed' || st === 'rejected') {
          const actions = document.createElement('div');
          actions.className = 'learning-actions';
          const bUndo = document.createElement('button');
          bUndo.type = 'button';
          bUndo.className = 'btn btn--sm btn--ghost';
          bUndo.textContent = 'Undo';
          bUndo.addEventListener('click', () => decideAssumption(g.text, 'reopen', gCard));
          actions.appendChild(bUndo);
          gCard.appendChild(actions);
        }
        list.appendChild(gCard);
      }
      sub.appendChild(list);
      card.appendChild(sub);
    }

    const confirmedAssumptions = (brief.assumptions || []).filter((a) => !a.isGuess);
    if (confirmedAssumptions.length) {
      const sub = document.createElement('div');
      sub.className = 'brief-sub';
      const det = document.createElement('details');
      det.className = 'brief-details';
      det.dataset.briefDetails = 'confirmed-assumptions';
      if (openDetails.has('confirmed-assumptions')) det.open = true;
      const sum = document.createElement('summary');
      sum.textContent = 'Confirmed assumptions (' + confirmedAssumptions.length + ')';
      const ul = document.createElement('ul');
      ul.className = 'brief-excluded-list brief-details__body';
      for (const item of confirmedAssumptions) {
        const li = document.createElement('li');
        li.className = 'brief-excluded-item';
        li.textContent = item.text;
        ul.appendChild(li);
      }
      det.append(sum, ul);
      sub.appendChild(det);
      card.appendChild(sub);
    }

    if (Array.isArray(brief.deferred) && brief.deferred.length) {
      const sub = document.createElement('div');
      sub.className = 'brief-sub';
      const sh = document.createElement('div');
      sh.className = 'brief-sub-head';
      const sl = document.createElement('span');
      sl.className = 'brief-sub-label';
      sl.textContent = 'Deferred or excluded';
      const sp = document.createElement('span');
      sp.className = 'brief-pill brief-pill--excluded';
      sp.textContent = brief.deferred.length + ' out of scope';
      sh.append(sl, sp);
      sub.appendChild(sh);

      const ul = document.createElement('ul');
      ul.className = 'brief-excluded-list';
      const inlineDeferred = brief.deferred.length > 4 ? brief.deferred.slice(0, 3) : brief.deferred;
      for (const item of inlineDeferred) {
        const li = document.createElement('li');
        li.className = 'brief-excluded-item';
        li.textContent = item;
        ul.appendChild(li);
      }
      sub.appendChild(ul);
      if (brief.deferred.length > 4) {
        const det = document.createElement('details');
        det.className = 'brief-details';
        det.dataset.briefDetails = 'deferred-more';
        if (openDetails.has('deferred-more')) det.open = true;
        const sum = document.createElement('summary');
        sum.textContent = 'Show ' + (brief.deferred.length - 3) + ' more excluded';
        const moreUl = document.createElement('ul');
        moreUl.className = 'brief-excluded-list brief-details__body';
        for (const item of brief.deferred.slice(3)) {
          const li = document.createElement('li');
          li.className = 'brief-excluded-item';
          li.textContent = item;
          moreUl.appendChild(li);
        }
        det.append(sum, moreUl);
        sub.appendChild(det);
      }
      card.appendChild(sub);
    }

    const evidenceItems = Array.isArray(brief.evidence) ? brief.evidence : [];
    const openQuestions = Array.isArray(brief.openQuestions) ? brief.openQuestions : [];
    const placeholders = Array.isArray(brief.placeholders) ? brief.placeholders : [];
    if (evidenceItems.length || openQuestions.length || placeholders.length) {
      const sub = document.createElement('div');
      sub.className = 'brief-sub';
      const sh = document.createElement('div');
      sh.className = 'brief-sub-head';
      const sl = document.createElement('span');
      sl.className = 'brief-sub-label';
      sl.textContent = 'Evidence & confidence';
      sh.appendChild(sl);
      sub.appendChild(sh);

      const pills = document.createElement('div');
      pills.className = 'brief-confidence-counts';
      const addPill = (txt, cls) => {
        const p = document.createElement('span');
        p.className = 'brief-pill ' + cls;
        p.textContent = txt;
        pills.appendChild(p);
      };
      if (evSum?.backed) addPill(evSum.backed + ' backed', 'brief-pill--backed');
      if (evSum?.unverified) addPill(evSum.unverified + ' unverified', 'brief-pill--unverified');
      if (evSum?.restricted) addPill(evSum.restricted + ' restricted', 'brief-pill--restricted');
      if (openQuestions.length) addPill(openQuestions.length + ' open', 'brief-pill--guess');
      if (placeholders.length) addPill(placeholders.length + ' placeholder' + (placeholders.length === 1 ? '' : 's'), 'brief-pill--unverified');
      sub.appendChild(pills);

      if (evidenceItems.length) {
        const order = { restricted: 0, unverified: 1, backed: 2 };
        const sorted = evidenceItems.slice().sort((a, b) => (order[a.confidence] ?? 3) - (order[b.confidence] ?? 3));
        const makeEvidenceRow = (ev) => {
          const row = document.createElement('div');
          row.className = 'brief-evidence-row';
          row.dataset.confidence = ev.confidence || 'unverified';
          const rh = document.createElement('div');
          rh.className = 'brief-evidence-head';
          const claim = document.createElement('span');
          claim.className = 'brief-evidence-claim';
          claim.textContent = ev.claim;
          const badge = document.createElement('span');
          const bCls = ev.confidence === 'backed'
            ? 'brief-pill--backed'
            : (ev.confidence === 'restricted' ? 'brief-pill--restricted' : 'brief-pill--unverified');
          badge.className = 'brief-pill ' + bCls;
          badge.textContent = ev.confidence || 'unverified';
          rh.append(claim, badge);
          row.appendChild(rh);
          const metaParts = [ev.source, ev.status].filter(Boolean);
          if (metaParts.length) {
            const meta = document.createElement('div');
            meta.className = 'brief-evidence-meta';
            meta.textContent = metaParts.join(' · ');
            row.appendChild(meta);
          }
          return row;
        };

        const inlineEv = sorted.length > 3 ? sorted.slice(0, 3) : sorted;
        const evList = document.createElement('div');
        evList.className = 'brief-evidence-list';
        for (const ev of inlineEv) evList.appendChild(makeEvidenceRow(ev));
        sub.appendChild(evList);
        if (sorted.length > 3) {
          const det = document.createElement('details');
          det.className = 'brief-details';
          det.dataset.briefDetails = 'evidence-more';
          if (openDetails.has('evidence-more')) det.open = true;
          const sum = document.createElement('summary');
          sum.textContent = 'Show ' + (sorted.length - 3) + ' more evidence item' + (sorted.length - 3 === 1 ? '' : 's');
          const more = document.createElement('div');
          more.className = 'brief-evidence-list brief-details__body';
          for (const ev of sorted.slice(3)) more.appendChild(makeEvidenceRow(ev));
          det.append(sum, more);
          sub.appendChild(det);
        }
      }

      if (openQuestions.length || placeholders.length) {
        const det = document.createElement('details');
        det.className = 'brief-details';
        det.dataset.briefDetails = 'open-questions';
        if (openDetails.has('open-questions')) det.open = true;
        const total = openQuestions.length + placeholders.length;
        const sum = document.createElement('summary');
        sum.textContent = 'Open questions & placeholders (' + total + ')';
        const ul = document.createElement('ul');
        ul.className = 'brief-excluded-list brief-details__body';
        for (const q of openQuestions) {
          const li = document.createElement('li');
          li.className = 'brief-excluded-item';
          li.textContent = q.topic + ': ' + q.detail + ' [' + q.status + ']';
          ul.appendChild(li);
        }
        for (const ph of placeholders) {
          const li = document.createElement('li');
          li.className = 'brief-excluded-item';
          li.textContent = ph;
          ul.appendChild(li);
        }
        det.append(sum, ul);
        sub.appendChild(det);
      }

      card.appendChild(sub);
    }

    sec.appendChild(card);
    return sec;
  };

  let latestRouteOutline = { route: '', headings: [], controls: [] };

  const buildOutlineSpineSection = (openDetails) => {
    const det = document.createElement('details');
    det.className = 'brief-details';
    det.id = 'harness-outline-card';
    det.dataset.briefDetails = 'outline-spine';
    if (openDetails.has('outline-spine')) det.open = true;

    const sum = document.createElement('summary');
    const headings = Array.isArray(latestRouteOutline.headings) ? latestRouteOutline.headings : [];
    sum.textContent = 'Heading & Claim Spine' + (headings.length ? ' (' + headings.length + ')' : '');
    det.appendChild(sum);

    const body = document.createElement('div');
    body.className = 'harness-stack';

    const normRoute = (p) => String(p || '/').replace(/\/+$/, '') || '/';
    const curRoute = normRoute(latestRouteOutline.route || (typeof lastPath === 'string' ? lastPath : '/'));
    const findings = (typeof importedDiagnostics === 'object' && Array.isArray(importedDiagnostics?.findings))
      ? importedDiagnostics.findings.filter((f) => !f.route || f.route === '*' || normRoute(f.route) === curRoute)
      : [];
    const copyTellCount = findings.filter((f) => String(f.rule || '').includes('copy-tell')).length;
    const claimCount = findings.filter((f) => String(f.rule || '').includes('unverified-claim')).length;
    const p0Count = findings.filter((f) => f.severity === 'error' || /^(blank-screen|text-clipped|surface-opacity-zero|no-horizontal-overflow|asset-404)$/.test(String(f.rule || ''))).length;

    const countsRow = document.createElement('div');
    countsRow.className = 'harness-kv';
    const ck = document.createElement('span'); ck.className = 'harness-k'; ck.textContent = curRoute;
    const cv = document.createElement('span'); cv.className = 'harness-v';
    cv.textContent = 'P0: ' + p0Count + ' · Tells: ' + copyTellCount + ' · Claims: ' + claimCount;
    countsRow.append(ck, cv);
    body.appendChild(countsRow);

    if (!headings.length) {
      const empty = document.createElement('div');
      empty.className = 'empty-hint';
      empty.textContent = 'No heading outline reported for ' + curRoute + ' yet.';
      body.appendChild(empty);
    } else {
      let prevLevel = 0;
      const list = document.createElement('div');
      list.className = 'harness-stack';
      for (const h of headings) {
        const lvl = Number(h.level) || 1;
        const skipped = prevLevel > 0 && lvl > prevLevel + 1;
        prevLevel = lvl;
        const row = document.createElement('div');
        row.className = 'harness-kv';
        row.style.paddingLeft = String(Math.max(0, lvl - 1) * 10) + 'px';
        const tag = document.createElement('span');
        tag.className = 'harness-k';
        tag.textContent = 'H' + lvl + (skipped ? ' !skip' : '');
        const txt = document.createElement('span');
        txt.className = 'harness-v';
        txt.textContent = h.text || '(empty)';
        row.append(tag, txt);
        list.appendChild(row);
      }
      body.appendChild(list);
    }

    det.appendChild(body);
    return det;
  };

  const renderHarnessContext = (ctx) => {
    if (!harnessContent) return;
    const openDetails = new Set(
      Array.from(harnessContent.querySelectorAll('details[data-brief-details][open]')).map((d) => d.dataset.briefDetails),
    );
    harnessContent.innerHTML = '';
    const stack = document.createElement('div');
    stack.className = 'harness-stack';
    updateHarnessBadge();

    if (!ctx || !ctx.present) {
      const empty = document.createElement('div');
      empty.className = 'empty-hint';
      empty.textContent = 'No ## Art Direction Record found in AGENTS.md yet. Save one before visual rollout so intent, decisions, and settled rules appear here.';
      stack.appendChild(empty);
      stack.appendChild(buildBriefSection(ctx, openDetails));
      stack.appendChild(buildOutlineSpineSection(openDetails));
      harnessContent.appendChild(stack);
      return;
    }

    const rec = ctx.record || {};
    if (ctx.isLaneStub) {
      const stub = document.createElement('div');
      stub.className = 'harness-card harness-card--warn';
      const st = document.createElement('div');
      st.className = 'harness-v';
      st.textContent = 'Art Direction Record still holds lane defaults. Replace it with this site\'s own decisions.';
      stub.appendChild(st);
      stack.appendChild(stub);
    }

    const kvFields = [
      ['Aesthetic Lane', rec.lane],
      ['Governing Idea', rec.governingIdea],
      ['Narrative Metaphor', rec.metaphor],
      ['Motion Tier', rec.motionTier],
      ['Typography', rec.typography?.raw],
      ['Layout Grid', rec.layoutGrid],
      ['Header', rec.header],
    ].filter(([, v]) => Boolean(v));
    if (kvFields.length) {
      const card = document.createElement('div');
      card.className = 'harness-card';
      for (const [k, v] of kvFields) {
        const row = document.createElement('div');
        row.className = 'harness-kv';
        const ke = document.createElement('span'); ke.className = 'harness-k'; ke.textContent = k;
        const ve = document.createElement('span'); ve.className = 'harness-v'; ve.textContent = v;
        row.append(ke, ve);
        card.appendChild(row);
      }
      stack.appendChild(card);
    }

    stack.appendChild(buildBriefSection(ctx, openDetails));
    stack.appendChild(buildOutlineSpineSection(openDetails));

    if (Array.isArray(rec.decisions) && rec.decisions.length) {
      const sec = document.createElement('div');
      sec.className = 'sec';
      const h = document.createElement('h3'); h.className = 'sec-title'; h.textContent = 'Decisions (Easy vs. Ours)';
      sec.appendChild(h);
      for (const d of rec.decisions) {
        const box = document.createElement('div');
        box.className = 'harness-decision';
        if (d.easy && d.ours) {
          if (d.category) {
            const cat = document.createElement('span'); cat.className = 'harness-k'; cat.textContent = d.category;
            box.appendChild(cat);
          }
          const eLine = document.createElement('div'); eLine.className = 'harness-decision__easy'; eLine.textContent = 'Easy: ' + d.easy;
          const oLine = document.createElement('div'); oLine.className = 'harness-decision__ours'; oLine.textContent = 'Ours: ' + d.ours;
          box.append(eLine, oLine);
        } else {
          box.textContent = d.raw;
        }
        sec.appendChild(box);
      }
      stack.appendChild(sec);
    }

    if (Array.isArray(rec.antiPatterns) && rec.antiPatterns.length) {
      const sec = document.createElement('div');
      sec.className = 'sec';
      const h = document.createElement('h3'); h.className = 'sec-title'; h.textContent = 'Site Anti-Patterns';
      const ul = document.createElement('ul'); ul.className = 'harness-ban-list';
      for (const ban of rec.antiPatterns) {
        const li = document.createElement('li'); li.className = 'harness-ban';
        const row = document.createElement('div'); row.className = 'harness-rule-head';
        const txt = document.createElement('span'); txt.textContent = ban;
        const queued = (lastStore?.retirements || []).some((r) => r.status === 'open' && r.target === 'antipattern' && r.match.toLowerCase() === ban.toLowerCase());
        const rBtn = document.createElement('button');
        rBtn.type = 'button'; rBtn.className = 'harness-retire-btn';
        rBtn.dataset.queued = String(queued);
        rBtn.textContent = queued ? 'Undo retire' : 'Retire';
        rBtn.title = queued ? 'Cancel queued retirement' : 'Queue loosening or retiring this anti-pattern on Send';
        rBtn.addEventListener('click', () => toggleRuleRetirement('antipattern', ban));
        row.append(txt, rBtn);
        li.appendChild(row);
        ul.appendChild(li);
      }
      sec.append(h, ul);
      stack.appendChild(sec);
    }

    if (Array.isArray(rec.settled) && rec.settled.length) {
      const sec = document.createElement('div');
      sec.className = 'sec';
      const h = document.createElement('h3'); h.className = 'sec-title'; h.textContent = 'Settled Treatments (' + rec.settled.length + ')';
      sec.appendChild(h);
      for (const s of rec.settled) {
        const box = document.createElement('div');
        box.className = 'harness-settled';
        const headRow = document.createElement('div');
        headRow.className = 'harness-rule-head';
        const title = document.createElement('strong');
        title.textContent = s.title || s.text;
        const matchKey = s.exemplarPath || s.text;
        const queued = (lastStore?.retirements || []).some((r) => r.status === 'open' && r.target === 'settled' && r.match.toLowerCase() === matchKey.toLowerCase());
        const rBtn = document.createElement('button');
        rBtn.type = 'button'; rBtn.className = 'harness-retire-btn';
        rBtn.dataset.queued = String(queued);
        rBtn.textContent = queued ? 'Undo retire' : 'Loosen';
        rBtn.title = queued ? 'Cancel queued loosening' : 'Queue loosening or retiring this settled treatment on Send';
        rBtn.addEventListener('click', () => toggleRuleRetirement('settled', matchKey));
        headRow.append(title, rBtn);
        box.appendChild(headRow);
        if (s.why) {
          const why = document.createElement('div');
          why.className = 'harness-settled__why';
          why.textContent = 'Why: ' + s.why;
          box.appendChild(why);
        } else if (s.title && s.text) {
          const note = document.createElement('div');
          note.className = 'harness-settled__why';
          note.textContent = s.text;
          box.appendChild(note);
        }
        if (s.source) {
          const src = document.createElement('div');
          src.className = 'size';
          src.textContent = s.source;
          box.appendChild(src);
        }
        const imgs = [
          ...(s.doImages || []).slice(0, 2).map((p) => ({ rel: p, kind: 'Do' })),
          ...(s.avoidImages || []).slice(0, 1).map((p) => ({ rel: p, kind: 'Avoid' })),
        ];
        if (imgs.length) {
          const grid = document.createElement('div');
          grid.className = 'harness-thumbs';
          for (const im of imgs) {
            const url = '/__review/context-asset/' + im.rel.split('/').map(encodeURIComponent).join('/');
            const a = document.createElement('a');
            a.className = im.kind === 'Avoid' ? 'harness-thumb harness-thumb--avoid' : 'harness-thumb';
            a.href = url;
            a.target = '_blank';
            a.rel = 'noopener noreferrer';
            const img = document.createElement('img');
            img.src = url;
            img.alt = im.kind + ': ' + (s.title || im.rel);
            img.loading = 'lazy';
            const cap = document.createElement('span');
            cap.textContent = im.kind;
            a.append(img, cap);
            grid.appendChild(a);
          }
          box.appendChild(grid);
        }
        if (s.avoidNote) {
          const av = document.createElement('div');
          av.className = 'size';
          av.style.color = '#fca5a5';
          av.textContent = 'Avoid: ' + s.avoidNote;
          box.appendChild(av);
        }
        sec.appendChild(box);
      }
      stack.appendChild(sec);
    }

    if (Array.isArray(ctx.references) && ctx.references.length) {
      const sec = document.createElement('div');
      sec.className = 'sec';
      const h = document.createElement('h3'); h.className = 'sec-title'; h.textContent = 'Selected References (' + ctx.references.length + ')';
      sec.appendChild(h);
      for (const ref of ctx.references) {
        const card = document.createElement('div');
        card.className = 'harness-card';
        const t = document.createElement('strong'); t.textContent = ref.label;
        card.appendChild(t);
        if (ref.note) {
          const n = document.createElement('div'); n.className = 'harness-v'; n.textContent = ref.note;
          card.appendChild(n);
        }
        if (ref.images?.length) {
          const grid = document.createElement('div');
          grid.className = 'harness-thumbs';
          for (const rel of ref.images.slice(0, 2)) {
            const url = '/__review/context-asset/' + rel.split('/').map(encodeURIComponent).join('/');
            const a = document.createElement('a');
            a.className = 'harness-thumb';
            a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer';
            const img = document.createElement('img');
            img.src = url; img.alt = ref.label; img.loading = 'lazy';
            a.appendChild(img);
            grid.appendChild(a);
          }
          card.appendChild(grid);
        }
        sec.appendChild(card);
      }
      stack.appendChild(sec);
    }

    harnessContent.appendChild(stack);
  };

  const loadReviewContext = async () => {
    try {
      const res = await fetch('/__review/context', { cache: 'no-store' });
      if (!res.ok) return;
      reviewContext = await res.json();
      renderHarnessContext(reviewContext);
      renderInsertTypes(reviewContext.sectionSuggestions);
      renderInsertGrounds(reviewContext.grounds);
      populateFontOptions(reviewContext.fontOptions);
      syncCmsToggles();
      if (typeof syncMotionScrubberVisibility === 'function') syncMotionScrubberVisibility();
      if (typeof activeFrame === 'function') {
        postToFrame(activeFrame(), { type: 'baseline-review:cmd', action: 'read-outline' });
      }
    } catch {}
  };

  window.addEventListener('message', (event) => {
    if (event.origin !== window.location.origin) return;
    const d = event.data;
    if (!d || d.type !== 'baseline-review:outline') return;
    latestRouteOutline = {
      route: d.route || '',
      headings: Array.isArray(d.headings) ? d.headings : [],
      controls: Array.isArray(d.controls) ? d.controls : [],
    };
    if (harnessContent) renderHarnessContext(reviewContext);
  });
  if (harnessRefresh) harnessRefresh.addEventListener('click', () => loadReviewContext());
  loadReviewContext();
  const renderInsertAnchorSelect = () => {
    if (!insertAnchorSelect) return;
    insertAnchorSelect.innerHTML = '';
    if (!orderCurrent.length) {
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = 'No sections detected';
      insertAnchorSelect.appendChild(opt);
      insertAnchorSelect.disabled = true;
      return;
    }
    insertAnchorSelect.disabled = false;
    orderCurrent.forEach((sec, idx) => {
      const opt = document.createElement('option');
      opt.value = sec.selector;
      opt.textContent = (idx + 1) + '. ' + sec.label;
      insertAnchorSelect.appendChild(opt);
    });
    const matched = insertAnchor && orderCurrent.find((s) => s.selector === insertAnchor.selector);
    const chosen = matched || orderCurrent[0];
    insertAnchor = chosen;
    insertAnchorSelect.value = chosen.selector;
    syncInsertPos();
  };
  if (insertAnchorSelect) {
    insertAnchorSelect.addEventListener('change', () => {
      const next = orderCurrent.find((s) => s.selector === insertAnchorSelect.value);
      if (!next) return;
      insertAnchor = next;
      syncInsertPos();
      postToFrame(activeFrame(), { type: 'baseline-review:cmd', action: 'highlight-section', selector: next.selector });
      window.setTimeout(() => {
        if (!insertComposer.hidden) postToFrame(activeFrame(), { type: 'baseline-review:cmd', action: 'clear-highlight' });
      }, 900);
    });
  }
  const openInsertComposer = (anchor, position = 'after') => {
    if (!anchor) return;
    insertAnchor = anchor;
    insertPosition = position === 'before' ? 'before' : 'after';
    renderInsertAnchorSelect();
    syncInsertPos();
    insertComposer.hidden = false;
    insertComposer.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };
  addSectionBtn.addEventListener('click', () => {
    const currentValid = insertAnchor && orderCurrent.find((s) => s.selector === insertAnchor.selector);
    const fallback = currentValid || orderCurrent[0] || null;
    if (fallback) openInsertComposer(fallback, insertPosition || 'after');
  });
  insertClose.addEventListener('click', () => { insertComposer.hidden = true; });
  insertPosBefore.addEventListener('click', () => { insertPosition = 'before'; syncInsertPos(); });
  insertPosAfter.addEventListener('click', () => { insertPosition = 'after'; syncInsertPos(); });
  insertN2.addEventListener('click', () => { insertCount = 2; syncInsertCount(); });
  insertN3.addEventListener('click', () => { insertCount = 3; syncInsertCount(); });
  const submitInsertRequest = async (sendNow) => {
    if (!insertAnchor) return;
    const activeBtn = sendNow ? insertSubmit : insertQueue;
    if (insertSubmit) insertSubmit.disabled = true;
    if (insertQueue) insertQueue.disabled = true;
    if (activeBtn) activeBtn.textContent = sendNow ? 'Sending…' : 'Queuing…';
    try {
      const dir = insertNote.value.trim();
      const targetGround = insertGround || undefined;
      const promoteToBlock = isEmdashProfile() && Boolean(insertPromoteBlock?.checked);
      const res = await fetch('/__review/comments', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          kind: 'insert',
          sendNow: Boolean(sendNow),
          page: lastPath || '/',
          selector: insertAnchor.selector,
          label: 'New ' + insertType + ' section',
          sectionSelector: insertAnchor.selector,
          sectionLabel: insertAnchor.label,
          ...(stressPreset !== 'real' ? { stressPreset } : {}),
          variantCount: insertCount,
          ...(targetGround ? { targetGround } : {}),
          ...(promoteToBlock ? { promoteToBlock: true } : {}),
          insertSpec: {
            position: insertPosition,
            anchorSelector: insertAnchor.selector,
            anchorLabel: insertAnchor.label,
            sectionType: insertType,
            ...(targetGround ? { targetGround } : {}),
          },
          text: dir || ('Add ' + insertType + ' section ' + insertPosition + ' ' + insertAnchor.label + (targetGround ? ' on ' + targetGround + ' ground' : '')),
        }),
      });
      if (res.ok) {
        insertNote.value = '';
        insertGround = '';
        renderInsertGrounds(reviewContext?.grounds || []);
        if (insertPromoteBlock) insertPromoteBlock.checked = false;
        insertComposer.hidden = true;
        await loadNotes();
      }
    } finally {
      if (insertSubmit) { insertSubmit.disabled = false; insertSubmit.textContent = 'Generate now'; }
      if (insertQueue) { insertQueue.disabled = false; insertQueue.textContent = 'Queue with review'; }
    }
  };
  if (insertSubmit) insertSubmit.addEventListener('click', () => submitInsertRequest(true));
  if (insertQueue) insertQueue.addEventListener('click', () => submitInsertRequest(false));

  const makeInsertSlot = (anchor, pos, title) => {
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'insert-slot'; b.textContent = '+';
    b.title = title; b.setAttribute('aria-label', title);
    b.addEventListener('click', () => openInsertComposer(anchor, pos));
    li.appendChild(b);
    return li;
  };
  const broadcastOrder = () => {
    const targets = dualMode ? [dualDeskFrame, dualPhoneFrame] : [frame];
    const selectors = orderCurrent.map((s) => s.selector);
    for (const f of targets) postToFrame(f, { type: 'baseline-review:cmd', action: 'apply-order', order: selectors });
    renderSendManifest();
  };
