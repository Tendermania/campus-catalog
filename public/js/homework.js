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

  App.views.homeworkList = (cid) => {
    const c = App.course(cid);
    if (!c) return App.notFound('That course doesn’t exist.');
    const edit = App.ui.edit;
    const head = App.pageHead('Homework', `${c.title} — write your answers and get feedback from your AI coach.`,
      edit ? h('button', { class: 'btn primary', onclick: async () => { const t = await App.prompt('New homework', { placeholder: 'e.g. Week 1 Homework' }); if (t) { const hw = newHw(c, t); App.go(`#/c/${c.id}/hw/${hw.id}`); } } }, ic('plus'), 'Add homework') : null);
    if (!c.homework.length) {
      return h('div', { class: 'page' }, head, h('div', { class: 'empty big' }, h('span', { class: 'empty-ico' }, ic('clipboard')), h('h3', null, 'No homework yet'),
        h('p', { class: 'muted' }, edit ? 'Add an assignment, paste in the instructions, and you can answer it here with AI feedback.' : 'Turn on edit mode to add assignments.'),
        edit ? h('button', { class: 'btn primary', onclick: async () => { const t = await App.prompt('New homework', { placeholder: 'e.g. Week 1 Homework' }); if (t) { const hw = newHw(c, t); App.go(`#/c/${c.id}/hw/${hw.id}`); } } }, ic('plus'), 'Add homework') : h('button', { class: 'btn', onclick: () => App.setEdit(true) }, ic('pencil'), 'Turn on edit mode')));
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
    const page = h('div', { class: 'page narrow' }, top, h('div', { class: 'lt-row' }, h('div', { class: 'lt-t' }, titleEl), doneBtn), instr, rubric, resp, fbHead, fbList);
    return page;
  };
})();
