/* Homework: card grid, assignment page, your answer, AI feedback */
(function () {
  'use strict';
  const { h, ic } = App;

  const status = (hw) => hw.done ? ['ok', 'Done'] : hw.feedback && hw.feedback.length ? ['info', 'Feedback ready'] : hw.answer && hw.answer.trim() ? ['warn', 'Draft'] : ['', 'Not started'];

  function moveHw(c, id, refId, pos) {
    const i = c.homework.findIndex((x) => x.id === id); if (i < 0) return;
    const [x] = c.homework.splice(i, 1);
    const ri = c.homework.findIndex((y) => y.id === refId);
    c.homework.splice(ri + (pos === 'after' ? 1 : 0), 0, x);
    App.save(); App.refresh();
  }
  const newHw = (c, title) => { const hw = { id: App.uid('h_'), title, cover: { hue: null, image: null }, blocks: [], rubric: '', answer: '', feedback: [], done: false, updatedAt: Date.now() }; c.homework.push(hw); App.save(); return hw; };


  /* ---------- generate homework from the course content (AI) ---------- */
  const PER_LESSON_CHARS = 2400, PER_REQUEST_CHARS = 14000;
  const STYLES = {
    mixed: ['Mixed', 'A few reflection questions plus one practical task.'],
    practical: ['Practical tasks', 'Hands-on actions the student does and reports back on.'],
    reflect: ['Reflection questions', 'Short-answer questions that test understanding.'],
    quiz: ['Short quiz', 'Eight to ten quick questions, no answer key shown to the student.'],
  };
  App.openHwGen = (c) => {
    const lessons = c.sections.flatMap((s) => s.lessons.map((l) => ({ s, l, text: App.blocksToPlain(l.blocks).trim() })));
    if (!lessons.length) { App.toast('Add some lessons first. Homework is generated from them.', { type: 'error' }); return; }
    const pick = new Set(lessons.map((x) => x.l.id));
    const st = { per: 'section', style: 'mixed', extra: '', results: null, busy: false };
    const body = h('div', { class: 'hg' });
    let modal, abort = null;

    const groups = () => {
      const chosen = lessons.filter((x) => pick.has(x.l.id));
      if (st.per === 'course') return chosen.length ? [{ title: c.title, items: chosen }] : [];
      if (st.per === 'lesson') return chosen.map((x) => ({ title: x.l.title, items: [x] }));
      const m = new Map(); chosen.forEach((x) => { if (!m.has(x.s.id)) m.set(x.s.id, { title: x.s.title, items: [] }); m.get(x.s.id).items.push(x); });
      return [...m.values()];
    };
    const material = (g) => {
      let left = PER_REQUEST_CHARS; const each = Math.max(400, Math.min(PER_LESSON_CHARS, Math.floor(PER_REQUEST_CHARS / g.items.length)));
      return g.items.map((x, i) => { const t = x.text.length > each ? x.text.slice(0, each) + ' …' : x.text; const out = `### Lesson ${i + 1}: ${x.l.title}\n${t || '(no written notes, title only)'}`; left -= out.length; return left > -2000 ? out : `### Lesson ${i + 1}: ${x.l.title}`; }).join('\n\n');
    };
    async function generate() {
      const gs = groups();
      if (!gs.length) { App.toast('Tick at least one lesson first.', { type: 'error' }); return; }
      if (!App.ai.ready()) { App.toast('Connect your AI in Settings first (pick a model).', { type: 'error' }); return; }
      st.busy = true; st.results = []; paint();
      const existing = c.homework.map((x) => x.title).join('; ');
      try {
        for (let i = 0; i < gs.length; i++) {
          st.progress = `Writing ${i + 1} of ${gs.length}: ${gs[i].title}`; paintProgress();
          const j = await App.ai.json([
            { role: 'system', content: 'You write homework assignments for an online course. Reply with ONLY a JSON object, no prose and no code fences. Keys: "title" (short), "instructions" (markdown: use ## headings, - bullet lists, **bold**; address the student as "you"), "rubric" (private grading notes for a coach: what a strong answer contains, common mistakes). Base everything strictly on the course material given. Never invent facts that are not in it.' },
            { role: 'user', content: `Course: ${c.title}\n${c.description ? 'About: ' + c.description + '\n' : ''}Write ONE homework assignment for: "${gs[i].title}".\nStyle: ${STYLES[st.style][0]}. ${STYLES[st.style][1]}\n${st.extra.trim() ? 'Extra instructions from the course owner: ' + st.extra.trim() + '\n' : ''}${existing ? 'Existing assignments (do not duplicate): ' + existing + '\n' : ''}\nCourse material (lesson titles and written notes; the videos themselves are not available):\n\n${material(gs[i])}` },
          ]);
          const instr = String(j.instructions || '').trim();
          if (!instr) throw new Error('The AI returned an assignment with no instructions. Try again.');
          st.results.push({ id: App.uid('g_'), title: String(j.title || 'Homework: ' + gs[i].title).trim().slice(0, 120), text: instr, rubric: String(j.rubric || '').trim(), keep: true });
        }
      } catch (e) { App.toast(e.message, { type: 'error' }); if (!st.results.length) st.results = null; }
      st.busy = false; paint();
    }

    function paintProgress() { const p = body.querySelector('.hg-prog'); if (p) p.lastChild.textContent = st.progress || 'Working…'; }
    function paint() {
      body.replaceChildren();
      modal.btns[1].disabled = false;
      if (st.busy) {
        body.append(h('div', { class: 'hg-prog' }, h('span', { class: 'spin lg' }), h('span', null, st.progress || 'Working…')), h('p', { class: 'muted small' }, 'Local models can take a minute per assignment. Keep this window open.'));
        modal.btns[1].lastChild.textContent = 'Working…'; modal.btns[1].disabled = true; modal.hint.textContent = ''; return;
      }
      if (st.results) {
        modal.btns[1].lastChild.textContent = 'Add to homework';
        body.append(h('p', { class: 'muted' }, 'Review what the AI wrote. Edit anything, or untick the ones you don’t want.'),
          ...st.results.map((r) => h('div', { class: 'hg-res' + (r.keep ? '' : ' off') },
            h('div', { class: 'hg-res-h' }, h('input', { type: 'checkbox', checked: r.keep || undefined, 'aria-label': 'Keep this assignment', onchange: (e) => { r.keep = e.target.checked; paint(); } }), h('input', { class: 'input', value: r.title, 'aria-label': 'Title', oninput: (e) => { r.title = e.target.value; } })),
            (() => { const ta = h('textarea', { class: 'input hg-ta', rows: 8, 'aria-label': 'Instructions', oninput: (e) => { r.text = e.target.value; } }, r.text); ta.value = r.text; return ta; })(),
            r.rubric ? h('details', { class: 'hg-rub' }, h('summary', null, 'Private grading notes (used when the AI reviews answers)'), (() => { const ta = h('textarea', { class: 'input hg-ta', rows: 4, oninput: (e) => { r.rubric = e.target.value; } }, r.rubric); ta.value = r.rubric; return ta; })()) : null)),
          h('button', { class: 'btn sm ghost', type: 'button', onclick: () => { st.results = null; paint(); } }, ic('arrow-left'), 'Back to options'));
        modal.hint.textContent = `${st.results.filter((r) => r.keep).length} of ${st.results.length} will be added`; return;
      }
      modal.btns[1].lastChild.textContent = 'Generate';
      const noNotes = lessons.filter((x) => pick.has(x.l.id) && !x.text).length;
      const list = h('div', { class: 'mv-list' });
      c.sections.forEach((sec) => {
        if (!sec.lessons.length) return;
        const ids = sec.lessons.map((l) => l.id);
        const all = ids.every((id) => pick.has(id)), some = ids.some((id) => pick.has(id));
        const hd = h('label', { class: 'mv-sec' }, h('input', { type: 'checkbox', checked: all || undefined, onchange: (e) => { ids.forEach((id) => e.target.checked ? pick.add(id) : pick.delete(id)); paint(); } }), h('strong', null, sec.title), h('small', { class: 'muted' }, App.plural(ids.length, 'lesson')));
        hd.querySelector('input').indeterminate = !all && some; list.append(hd);
        sec.lessons.forEach((l) => { const x = lessons.find((y) => y.l === l); list.append(h('label', { class: 'mv-les' + (pick.has(l.id) ? ' on' : '') }, h('input', { type: 'checkbox', checked: pick.has(l.id) || undefined, onchange: (e) => { e.target.checked ? pick.add(l.id) : pick.delete(l.id); paint(); } }), ic(l.video ? 'video' : 'file-text'), h('span', { class: 'mv-t' }, l.title || 'Untitled'), x.text ? null : h('small', { class: 'muted' }, 'no notes'))); });
      });
      const n = groups().length;
      body.append(
        !App.ai.ready() ? h('div', { class: 'note warn' }, ic('alert'), h('span', null, 'Your AI isn’t connected yet. ', h('a', { href: '#/settings', onclick: () => modal.close() }, 'Open Settings'), ' and pick a model first.')) : null,
        h('div', { class: 'hg-cols' },
          h('div', null, h('div', { class: 'bed-label' }, 'Base it on'), list),
          h('div', { class: 'mv-dest' },
            h('label', { class: 'field' }, h('span', null, 'How many assignments'), h('select', { class: 'input', onchange: (e) => { st.per = e.target.value; paint(); } },
              h('option', { value: 'section', selected: st.per === 'section' || undefined }, 'One per ' + App.layoutOf(c).section.toLowerCase()), h('option', { value: 'lesson', selected: st.per === 'lesson' || undefined }, 'One per lesson'), h('option', { value: 'course', selected: st.per === 'course' || undefined }, 'One for everything selected'))),
            h('label', { class: 'field' }, h('span', null, 'Style'), h('select', { class: 'input', onchange: (e) => { st.style = e.target.value; paint(); } }, ...Object.entries(STYLES).map(([k, v]) => h('option', { value: k, selected: st.style === k || undefined }, v[0])))),
            h('small', { class: 'muted' }, STYLES[st.style][1]),
            h('label', { class: 'field' }, h('span', null, 'Anything else? (optional)'), h('textarea', { class: 'input', rows: 3, placeholder: 'e.g. Make them about 20 minutes each. Focus on outreach.', oninput: (e) => { st.extra = e.target.value; } }, st.extra)))),
        noNotes ? h('p', { class: 'muted small' }, ic('info'), ` ${App.plural(noNotes, 'selected lesson')} ${noNotes === 1 ? 'has' : 'have'} no written notes. The AI only sees what’s written, not what’s said in the videos, so it will go by the title alone for ${noNotes === 1 ? 'that one' : 'those'}.`) : null);
      body.querySelector('.hg-cols textarea') && (body.querySelector('.hg-cols textarea').value = st.extra);
      modal.hint.textContent = n ? `Will write ${App.plural(n, 'assignment')}` : 'Tick the lessons to base it on.';
    }

    body.className = 'hg';
    modal = App.modal({ title: 'Generate homework with AI', subtitle: 'Written from your lessons’ titles and notes. You review everything before it’s added.', wide: true, className: 'hg-modal', body,
      actions: [{ label: 'Cancel', ghost: true, onClick: () => { st.busy = false; } }, { label: 'Generate', primary: true, icon: 'sparkles', onClick: () => {
        if (st.results) {
          const keep = st.results.filter((r) => r.keep && r.title.trim());
          if (!keep.length) { App.toast('Nothing ticked to add.', { type: 'error' }); return false; }
          keep.forEach((r) => { const hw = newHw(c, r.title.trim()); hw.blocks = [{ id: App.uid('b_'), type: 'text', text: r.text.trim() }]; hw.rubric = r.rubric; });
          App.save(); App.refresh(); App.toast(`Added ${App.plural(keep.length, 'assignment')}.`, { type: 'success' });
          return;
        }
        generate(); return false;
      } }] });
    paint();
  };


  /* ---------- AI revision (edit mode) ---------- */
  function diffLines(a, b) {
    const A = a.split('\n'), B = b.split('\n'), n = A.length, m = B.length;
    const dp = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) dp[i][j] = A[i] === B[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    const out = []; let i = 0, j = 0;
    while (i < n && j < m) { if (A[i] === B[j]) { out.push({ t: '=', s: A[i] }); i++; j++; } else if (dp[i + 1][j] >= dp[i][j + 1]) out.push({ t: '-', s: A[i++] }); else out.push({ t: '+', s: B[j++] }); }
    while (i < n) out.push({ t: '-', s: A[i++] }); while (j < m) out.push({ t: '+', s: B[j++] });
    return out;
  }
  function diffView(oldT, newT) {
    const ops = diffLines(oldT, newT);
    if (!ops.some((o) => o.t !== '=')) return h('p', { class: 'muted small' }, 'No changes here.');
    const keep = ops.map((o) => o.t !== '='), near = ops.map((_, i) => { for (let k = i - 2; k <= i + 2; k++) if (keep[k]) return true; return false; });
    const rows = []; let hidden = 0;
    ops.forEach((o, i) => {
      if (!near[i]) { hidden++; return; }
      if (hidden) { rows.push(h('div', { class: 'df-skip' }, `… ${App.plural(hidden, 'unchanged line')} …`)); hidden = 0; }
      rows.push(h('div', { class: 'df-row ' + (o.t === '+' ? 'add' : o.t === '-' ? 'del' : 'same') }, h('span', { class: 'df-m' }, o.t === '=' ? '' : o.t === '+' ? '+' : '−'), h('span', { class: 'df-t' }, o.s || ' ')));
    });
    if (hidden) rows.push(h('div', { class: 'df-skip' }, `… ${App.plural(hidden, 'unchanged line')} …`));
    return h('div', { class: 'df' }, rows);
  }
  const QUICK = ['Make it shorter', 'Make it harder', 'Simplify the wording', 'Add an example', 'Add a reflection question', 'Turn it into a checklist'];
  const textOf = (hw) => (hw.blocks || []).filter((b) => b.type === 'text').map((b) => b.text || '').join('\n\n').trim();

  App.openHwRevision = (c, hw, ask, done) => {
    const cur = { title: hw.title, text: textOf(hw), rubric: (hw.rubric || '').trim() };
    const next = { title: '', text: '', rubric: '' };
    const body = h('div', { class: 'rv' });
    let modal, view = 'changes';
    const section = (label, o, n, multi) => {
      if (o.trim() === n.trim()) return null;
      return h('div', { class: 'rv-sec' }, h('div', { class: 'bed-label' }, label),
        view === 'changes' ? diffView(o, n) : h('div', { class: 'prose rv-prev', html: Fmt.render(n) || '<p class="muted">(empty)</p>' }));
    };
    const paint = () => {
      body.replaceChildren(...[
        h('div', { class: 'rv-ask' }, ic('sparkles'), h('span', null, h('strong', null, 'You asked: '), ask)),
        h('div', { class: 'seg rv-seg' }, ...[['changes', 'What changed'], ['result', 'How it will look']].map(([k, l]) => h('button', { type: 'button', class: view === k ? 'on' : '', onclick: () => { view = k; paint(); } }, l))),
        section('Title', cur.title, next.title), section('Instructions', cur.text, next.text), section('Grading notes (private)', cur.rubric, next.rubric),
        (cur.title.trim() === next.title.trim() && cur.text.trim() === next.text.trim() && cur.rubric.trim() === next.rubric.trim()) ? h('p', { class: 'muted' }, 'The AI didn’t change anything. Try a more specific request.') : null,
        h('p', { class: 'muted small' }, 'Nothing is saved until you click Apply. Links and files attached to this assignment stay as they are.')].filter(Boolean));
    };
    modal = App.modal({ title: 'Review the AI’s changes', subtitle: 'Green lines are added, red lines are removed.', wide: true, className: 'rv-modal', body,
      actions: [{ label: 'Discard', ghost: true }, { label: 'Apply changes', primary: true, icon: 'check', onClick: () => done(next) }] });
    return { setResult: (r) => { Object.assign(next, r); paint(); }, cur };
  };

  App.views.homeworkList = (cid) => {
    const c = App.course(cid);
    if (!c) return App.notFound('That course doesn’t exist.');
    const edit = App.ui.edit;
    const genBtn = h('button', { class: 'btn', type: 'button', onclick: () => App.openHwGen(c) }, ic('sparkles'), 'Generate with AI');
    const head = App.pageHead('Homework', `${c.title} — write your answers and get feedback from your AI coach.`,
      [genBtn, edit ? h('button', { class: 'btn primary', onclick: async () => { const t = await App.prompt('New homework', { placeholder: 'e.g. Week 1 Homework' }); if (t) { const hw = newHw(c, t); App.go(`#/c/${c.id}/hw/${hw.id}`); } } }, ic('plus'), 'Add homework') : null]);
    if (!c.homework.length) {
      return h('div', { class: 'page' }, head, h('div', { class: 'empty big' }, h('span', { class: 'empty-ico' }, ic('clipboard')), h('h3', null, 'No homework yet'),
        h('p', { class: 'muted' }, 'Let the AI write assignments from your lessons, or add your own. You can answer them here and get AI feedback.'),
        h('div', { class: 'row center' }, h('button', { class: 'btn primary', onclick: () => App.openHwGen(c) }, ic('sparkles'), 'Generate from my lessons'),
          edit ? h('button', { class: 'btn', onclick: async () => { const t = await App.prompt('New homework', { placeholder: 'e.g. Week 1 Homework' }); if (t) { const hw = newHw(c, t); App.go(`#/c/${c.id}/hw/${hw.id}`); } } }, ic('plus'), 'Add manually') : h('button', { class: 'btn', onclick: () => App.setEdit(true) }, ic('pencil'), 'Turn on edit mode'))));
    }
    const grid = h('div', { class: 'hw-grid' });
    c.homework.forEach((hw, i) => {
      const [tone, label] = status(hw);
      const cover = { cover: { hue: hw.cover && hw.cover.hue != null ? hw.cover.hue : (c.cover && c.cover.hue != null ? c.cover.hue : 255) + i * 26, image: hw.cover && hw.cover.image } };
      const card = h('a', { class: 'hcard', href: `#/c/${c.id}/hw/${hw.id}`, 'data-id': hw.id },
        h('div', { class: 'hcover', style: { background: App.coverBg(cover) } }, h('span', { class: 'hico' }, ic('clipboard'))),
        h('div', { class: 'hbody' }, h('h3', null, hw.title), h('div', { class: 'hmeta' }, h('span', { class: 'pill ' + tone }, label),
          hw.feedback && hw.feedback.length ? h('span', { class: 'muted' }, ic('sparkles'), App.plural(hw.feedback.length, 'review')) : null)));
      if (edit) {
        const more = h('button', { class: 'icon-btn card-edit', 'aria-label': 'Homework options', onclick: (e) => { e.preventDefault(); e.stopPropagation(); App.menu(more, [
          { label: 'Edit', icon: 'pencil', onClick: () => App.go(`#/c/${c.id}/hw/${hw.id}`) },
          { label: 'Move earlier', icon: 'arrow-up', onClick: () => { if (i > 0) { App.moveItem(c.homework, i, i - 1); App.save(); App.refresh(); } } },
          { label: 'Move later', icon: 'arrow-down', onClick: () => { if (i < c.homework.length - 1) { App.moveItem(c.homework, i, i + 1); App.save(); App.refresh(); } } },
          '-', { label: 'Delete', icon: 'trash', danger: true, onClick: async () => { if (await App.confirm(`Delete “${hw.title}” including your answer and feedback?`, { danger: true, okLabel: 'Delete' })) { c.homework.splice(i, 1); App.save(); App.refresh(); } } },
        ]); } }, ic('more'));
        card.append(more);
        App.dragSource(card, { kind: 'hw', id: hw.id });
        App.dropTarget(card, { accept: ['hw'], axis: 'x', onDrop: (d, pos) => moveHw(c, d.id, hw.id, pos) });
      }
      grid.append(card);
    });
    return h('div', { class: 'page' }, head, grid);
  };

  App.views.homework = (cid, hid) => {
    const c = App.course(cid);
    const hw = c && c.homework.find((x) => x.id === hid);
    if (!hw) return App.notFound('That homework doesn’t exist.');
    const edit = App.ui.edit;
    const idx = c.homework.indexOf(hw);
    const touch = () => { hw.updatedAt = Date.now(); App.save(); };

    const titleEl = edit ? h('input', { class: 'title-input', value: hw.title, 'aria-label': 'Homework title', oninput: (e) => { hw.title = e.target.value; touch(); } }) : h('h1', { class: 'lesson-title' }, hw.title);
    const doneBtn = h('button', { class: 'btn' });
    const paintDone = () => { doneBtn.className = 'btn' + (hw.done ? ' success' : ''); doneBtn.replaceChildren(ic(hw.done ? 'check-circle' : 'circle'), hw.done ? 'Done' : 'Mark done'); };
    doneBtn.onclick = () => { hw.done = !hw.done; touch(); paintDone(); };
    paintDone();

    const top = h('div', { class: 'lt-top' },
      h('nav', { class: 'crumbs' }, h('a', { href: `#/c/${c.id}/hw` }, 'Homework'), ic('chevron-right'), h('span', null, hw.title)), h('span', { class: 'sp' }),
      h('div', { class: 'row' },
        h('a', { class: 'icon-btn bordered' + (idx > 0 ? '' : ' off'), href: idx > 0 ? `#/c/${c.id}/hw/${c.homework[idx - 1].id}` : undefined, 'aria-label': 'Previous homework', title: 'Previous homework' }, ic('chevron-left')),
        h('a', { class: 'icon-btn bordered' + (idx < c.homework.length - 1 ? '' : ' off'), href: idx < c.homework.length - 1 ? `#/c/${c.id}/hw/${c.homework[idx + 1].id}` : undefined, 'aria-label': 'Next homework', title: 'Next homework' }, ic('chevron-right'))));

    /* instructions */
    const instr = h('section', { class: 'card' });
    if (edit) {
      instr.append(App.blocksEditor(hw, { onChange: touch, label: 'Assignment instructions' }));
    } else {
      instr.append(h('div', { class: 'card-h' }, h('h2', null, 'Assignment')));
      instr.append(App.blocksHaveContent(hw.blocks) ? App.renderBlocks(hw.blocks) : h('p', { class: 'muted' }, 'No instructions yet.'));
    }
    let rubric = null;
    if (edit) {
      const ta = h('textarea', { class: 'input', rows: 4, placeholder: 'Optional. What should a great answer include? The AI uses this to grade — it isn’t shown while you study.', value: hw.rubric || '', oninput: (e) => { hw.rubric = e.target.value; touch(); } });
      App.autosize(ta);
      rubric = h('section', { class: 'card' }, h('div', { class: 'card-h' }, h('h2', null, 'Grading notes for the AI'), h('span', { class: 'pill' }, 'Only visible in edit mode')), ta);
      const coverBtn = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async (e) => { const f = e.target.files[0]; if (!f) return; try { const r = await App.upload(f); hw.cover = { hue: null, image: r.file }; touch(); App.toast('Cover updated.', { type: 'success' }); } catch (er) { App.toast(er.message, { type: 'error' }); } } });
      rubric.append(h('div', { class: 'row', style: { marginTop: '14px' } }, h('button', { class: 'btn sm', onclick: () => coverBtn.click() }, ic('image'), 'Set card cover image'), coverBtn,
        h('button', { class: 'btn sm danger', onclick: async () => { if (await App.confirm(`Delete “${hw.title}”?`, { danger: true, okLabel: 'Delete' })) { c.homework.splice(idx, 1); App.save(); App.go(`#/c/${c.id}/hw`); } } }, ic('trash'), 'Delete homework')));
    }


    /* AI revision (edit mode only) */
    let revCard = null;
    if (edit) {
      const ask = h('textarea', { class: 'input', rows: 3, placeholder: 'What should change? e.g. “Make it about 15 minutes of work and add a short example.”', 'aria-label': 'What to change' });
      App.autosize(ask);
      const go = h('button', { class: 'btn primary', type: 'button' }, ic('sparkles'), h('span', null, 'Preview AI revision'));
      let working = false;
      go.addEventListener('click', async () => {
        const want = ask.value.trim();
        if (!want) { App.toast('Tell the AI what to change first.', { type: 'error' }); ask.focus(); return; }
        if (!App.ai.ready()) { App.toast('Connect your AI first: add a server URL and model in Settings.', { type: 'error', action: { label: 'Open settings', onClick: () => App.go('#/settings') } }); return; }
        if (working) return; working = true; go.disabled = true; go.querySelector('span:last-child').textContent = 'Revising…';
        try {
          const j = await App.ai.json([
            { role: 'system', content: 'You edit homework assignments for an online course. Apply ONLY the change the course owner asks for and keep everything else exactly as it is (same wording, same markdown structure). Reply with ONLY a JSON object, no prose and no code fences, with keys "title", "instructions" (the FULL revised markdown text) and "rubric" (the FULL private grading notes, unchanged unless the request affects them).' },
            { role: 'user', content: `Course: ${c.title}\n\nCurrent title: ${hw.title}\n\nCurrent instructions:\n${textOf(hw) || '(empty)'}\n\nCurrent grading notes:\n${(hw.rubric || '').trim() || '(empty)'}\n\nRequested change: ${want}` },
          ]);
          const next = { title: String(j.title || hw.title).trim(), text: String(j.instructions != null ? j.instructions : textOf(hw)).trim(), rubric: String(j.rubric != null ? j.rubric : hw.rubric || '').trim() };
          const rev = App.openHwRevision(c, hw, want, (n) => {
            const snap = { title: hw.title, blocks: JSON.parse(JSON.stringify(hw.blocks || [])), rubric: hw.rubric || '' };
            hw.title = n.title || hw.title; hw.rubric = n.rubric;
            hw.blocks = [{ id: App.uid('b_'), type: 'text', text: n.text }, ...(hw.blocks || []).filter((b) => b.type !== 'text')];
            touch(); App.refresh();
            App.toast('Changes applied.', { type: 'success', action: { label: 'Undo', onClick: () => { hw.title = snap.title; hw.blocks = snap.blocks; hw.rubric = snap.rubric; touch(); App.refresh(); } } });
          });
          rev.setResult(next);
        } catch (e) { App.toast(e.message, { type: 'error' }); }
        working = false; go.disabled = false; go.querySelector('span:last-child').textContent = 'Preview AI revision';
      });
      revCard = h('section', { class: 'card' }, h('div', { class: 'card-h' }, h('h2', null, 'Revise with AI'), h('span', { class: 'pill' }, 'Only visible in edit mode')),
        h('p', { class: 'muted small', style: { marginTop: '-6px', marginBottom: '12px' } }, 'Describe a change and the AI rewrites this assignment. You’ll see exactly what changed and approve it before anything is saved.'),
        ask, h('div', { class: 'chips-row' }, ...QUICK.map((q) => h('button', { type: 'button', class: 'chip btn-chip', onclick: () => { ask.value = (ask.value.trim() ? ask.value.trim() + ' ' : '') + q + '.'; ask.dispatchEvent(new Event('input')); ask.focus(); } }, q))),
        h('div', { class: 'row end', style: { marginTop: '14px' } }, go),
        !App.ai.ready() ? h('p', { class: 'muted small tip' }, ic('info'), 'This needs a model. ', h('a', { href: '#/settings' }, 'Connect your AI in Settings'), '.') : null);
    }

    /* answer */
    const answer = h('textarea', { class: 'input answer', rows: 8, placeholder: 'Write your answer here. It saves automatically.', value: hw.answer || '' });
    const fit = App.autosize(answer);
    const count = h('small', { class: 'muted' });
    const words = () => { const n = (answer.value.trim().match(/\S+/g) || []).length; count.textContent = App.plural(n, 'word'); evalBtn.disabled = busy || !n; };
    answer.addEventListener('input', () => { hw.answer = answer.value; touch(); words(); });
    let busy = false, abort = null;
    const evalBtn = h('button', { class: 'btn primary' }, ic('sparkles'), h('span', null, 'Get AI feedback'));
    const stopBtn = h('button', { class: 'btn', style: { display: 'none' }, onclick: () => abort && abort.abort() }, ic('square'), 'Stop');
    const fbList = h('div', { class: 'fb-list' });

    function fbCard(f) {
      const body = h('div', { class: 'prose', html: Fmt.render(App.ai.clean(f.content)) });
      return h('article', { class: 'fb-card' }, h('div', { class: 'fb-h' }, h('span', { class: 'fb-t' }, ic('sparkles'), 'AI feedback'), h('small', { class: 'muted' }, `${App.timeAgo(f.ts)}${f.model ? ' · ' + f.model : ''}`), h('span', { class: 'sp' }),
        h('button', { class: 'icon-btn sm', title: 'Copy', 'aria-label': 'Copy feedback', onclick: () => { navigator.clipboard && navigator.clipboard.writeText(App.ai.clean(f.content)); App.toast('Copied.', { type: 'success' }); } }, ic('copy')),
        h('button', { class: 'icon-btn sm danger', title: 'Delete', 'aria-label': 'Delete feedback', onclick: async () => { if (await App.confirm('Delete this feedback?', { danger: true, okLabel: 'Delete' })) { hw.feedback = hw.feedback.filter((x) => x !== f); touch(); paintFb(); } } }, ic('trash'))), body);
    }
    const fbHead = h('h2', { class: 'h2' }, 'Feedback');
    function paintFb(live) {
      fbHead.style.display = live || (hw.feedback && hw.feedback.length) ? '' : 'none';
      fbList.replaceChildren(...(live ? [live] : []), ...(hw.feedback || []).map(fbCard));
    }

    evalBtn.addEventListener('click', async () => {
      if (!answer.value.trim() || busy) return;
      if (!App.ai.ready()) {
        App.toast('Connect your AI first — add a server URL and model in Settings.', { type: 'error', action: { label: 'Open settings', onClick: () => App.go('#/settings') } });
        return;
      }
      busy = true; abort = new AbortController(); words();
      evalBtn.querySelector('span:last-child').textContent = 'Reviewing…'; stopBtn.style.display = '';
      const cfg = App.ai.cfg();
      const liveBody = h('div', { class: 'prose' }, h('p', { class: 'muted' }, 'Thinking…'));
      const live = h('article', { class: 'fb-card live' }, h('div', { class: 'fb-h' }, h('span', { class: 'fb-t' }, h('span', { class: 'spin' }), 'Reviewing your answer'), h('small', { class: 'muted' }, cfg.model)), liveBody);
      paintFb(live);
      const plain = App.blocksToPlain(hw.blocks);
      const user = `Course: ${c.title}\n\n## Assignment: ${hw.title}\n${plain || '(no written instructions provided)'}\n\n${hw.rubric ? `## Grading notes\n${hw.rubric}\n\n` : ''}## Student's answer\n${answer.value}`;
      try {
        const text = await App.ai.chat({ messages: [{ role: 'system', content: cfg.system || App.DEFAULT_SYSTEM }, { role: 'user', content: user }], signal: abort.signal, onToken: (t) => { liveBody.innerHTML = Fmt.render(App.ai.clean(t)) || '<p class="muted">Thinking…</p>'; } });
        const clean = App.ai.clean(text);
        if (!clean.trim()) throw new Error('The model returned an empty reply. Try again or pick another model.');
        hw.feedback = hw.feedback || []; hw.feedback.unshift({ id: App.uid('f_'), ts: Date.now(), model: cfg.model, content: text }); touch();
      } catch (e) {
        if (e.name !== 'AbortError') App.toast(e.message, { type: 'error' });
      }
      busy = false; abort = null; evalBtn.querySelector('span:last-child').textContent = 'Get AI feedback'; stopBtn.style.display = 'none';
      paintFb(); words();
    });

    const resp = h('section', { class: 'card' }, h('div', { class: 'card-h' }, h('h2', null, 'Your response'), count), answer,
      h('div', { class: 'row end' }, stopBtn, evalBtn),
      !App.ai.ready() ? h('p', { class: 'muted small tip' }, ic('info'), 'AI feedback needs a model. ', h('a', { href: '#/settings' }, 'Connect your local AI in Settings'), '.') : null);
    paintFb(); words();
    const page = h('div', { class: 'page narrow' }, top, h('div', { class: 'lt-row' }, h('div', { class: 'lt-t' }, titleEl), edit ? null : doneBtn), instr, ...(edit ? [revCard, rubric] : [resp, fbHead, fbList]));
    return page;
  };
})();
