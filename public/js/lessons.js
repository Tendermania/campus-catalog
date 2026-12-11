/* Courses home, course overview (sections + lesson grid), lesson player + lesson editor */
(function () {
  'use strict';
  const { h, ic } = App;
  const HUES = [255, 205, 165, 130, 45, 20, 340, 295];

  App.pageHead = (title, sub, actions) => h('header', { class: 'page-head' }, h('div', { class: 'ph-t' }, h('h1', null, title), sub ? h('p', { class: 'muted' }, sub) : null), actions ? h('div', { class: 'ph-actions' }, actions) : null);
  const notFound = (msg) => h('div', { class: 'page' }, h('div', { class: 'empty' }, ic('alert'), h('h3', null, msg), h('a', { class: 'btn', href: '#/' }, 'Back to courses')));
  App.notFound = notFound;
  const bar = (pct) => h('div', { class: 'bar' }, h('i', { style: { width: pct + '%' } }));

  /* ---------- course create / edit ---------- */
  App.openCourseForm = (course, { thenImport = false } = {}) => {
    const d = { title: course ? course.title : '', description: course ? course.description : '', hue: course && course.cover ? course.cover.hue : HUES[App.db.courses.length % HUES.length], image: course && course.cover ? course.cover.image : null, layout: course && course.layout ? course.layout : '' };
    const sw = h('div', { class: 'swatches' });
    const paintSw = () => { sw.replaceChildren(...HUES.map((hu) => h('button', { type: 'button', class: 'swatch' + (!d.image && d.hue === hu ? ' on' : ''), 'aria-label': 'Color ' + hu, style: { background: App.coverBg({ cover: { hue: hu } }) }, onclick: () => { d.hue = hu; d.image = null; paintSw(); paintPrev(); } }))); };
    const prev = h('div', { class: 'cover-prev' });
    const paintPrev = () => { prev.style.background = App.coverBg({ cover: { hue: d.hue, image: d.image } }); };
    const file = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async (e) => {
      const f = e.target.files[0]; if (!f) return;
      try { const r = await App.upload(f); d.image = r.file; paintSw(); paintPrev(); } catch (err) { App.toast(err.message, { type: 'error' }); }
    } });
    const title = h('input', { class: 'input', placeholder: 'Course title', value: d.title, oninput: (e) => { d.title = e.target.value; } });
    const desc = h('textarea', { class: 'input', rows: 3, placeholder: 'What is this course about? (optional)', value: d.description, oninput: (e) => { d.description = e.target.value; } });
    paintSw(); paintPrev();
    const lay = h('div', { class: 'lay-pick', role: 'radiogroup', 'aria-label': 'Course style' });
    const wire = {
      circle: '<rect x="3" y="4" width="54" height="7" rx="2.5"/><rect x="3" y="15" width="16" height="11" rx="2"/><rect x="22" y="15" width="16" height="11" rx="2"/><rect x="41" y="15" width="16" height="11" rx="2"/><rect x="3" y="31" width="54" height="7" rx="2.5"/>',
      skool: '<rect x="3" y="4" width="54" height="7" rx="2.5"/><circle cx="8" cy="19" r="3"/><rect x="15" y="17" width="36" height="4" rx="2"/><circle cx="8" cy="29" r="3"/><rect x="15" y="27" width="30" height="4" rx="2"/><circle cx="8" cy="39" r="3"/><rect x="15" y="37" width="34" height="4" rx="2"/>',
      som: '<rect x="3" y="4" width="8" height="8" rx="2"/><rect x="15" y="6" width="30" height="4" rx="2"/><rect x="15" y="16" width="10" height="8" rx="1.5"/><rect x="29" y="18" width="26" height="4" rx="2"/><rect x="15" y="27" width="10" height="8" rx="1.5"/><rect x="29" y="29" width="22" height="4" rx="2"/><rect x="3" y="40" width="8" height="5" rx="2"/>',
    };
    const paintLay = () => {
      const cur = d.layout || App.db.settings.layout || 'circle';
      lay.replaceChildren(...Object.entries(App.LAYOUTS).map(([k, v]) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(cur === k), class: 'lay-opt' + (cur === k ? ' on' : ''), onclick: () => { d.layout = k; paintLay(); } },
        h('span', { class: 'lay-svg', 'aria-hidden': 'true', html: `<svg viewBox="0 0 60 48" fill="currentColor">${wire[k]}</svg>` }), h('strong', null, v.name), h('small', null, v.blurb))));
    };
    paintLay();
    const save = (goImport) => () => {
      if (!d.title.trim()) { App.toast('Give the course a title.', { type: 'error' }); return false; }
      let c = course;
      if (c) { c.title = d.title.trim(); c.description = d.description.trim(); c.cover = { hue: d.hue, image: d.image }; c.layout = d.layout || c.layout || App.db.settings.layout; App.save(); App.refresh(); }
      else { c = App.newCourse({ title: d.title.trim(), description: d.description.trim(), hue: d.hue, image: d.image }); App.go('#/c/' + c.id); if (d.layout) { c.layout = d.layout; App.save(); } if (goImport) setTimeout(() => App.openImport({ courseId: c.id }), 50); }
    };
    const actions = [{ label: 'Cancel', ghost: true }];
    if (course) actions.unshift({ label: 'Delete course', danger: true, left: true, onClick: async () => { if (await App.confirm(`Delete “${course.title}” and all its lessons and homework? Uploaded files stay on disk until you clean up in Settings.`, { danger: true, okLabel: 'Delete course' })) { App.db.courses = App.db.courses.filter((x) => x !== course); App.flat(course).forEach(({ l }) => App.removeLessonData(l)); App.save(); App.go('#/'); } else return false; } });
    actions.push({ label: course ? 'Save' : 'Create course', primary: true, onClick: save(false) });
    if (!course) actions.push({ label: 'Create & import videos', primary: true, icon: 'upload', onClick: save(true) });
    App.modal({ title: course ? 'Edit course' : 'New course', body: h('div', { class: 'form' },
      h('label', { class: 'field' }, h('span', null, 'Title'), title), h('label', { class: 'field' }, h('span', null, 'Description'), desc),
      h('div', { class: 'field' }, h('span', null, 'Course style'), lay),
      h('div', { class: 'field' }, h('span', null, 'Cover'), h('div', { class: 'cover-row' }, prev, h('div', { class: 'cover-opts' }, sw, h('div', { class: 'row' }, h('button', { class: 'btn sm', type: 'button', onclick: () => file.click() }, ic('image'), 'Upload image'), d.image ? h('button', { class: 'btn sm ghost', type: 'button', onclick: () => { d.image = null; paintSw(); paintPrev(); } }, 'Remove image') : null, file))))), actions });
  };

  /* ---------- home: all courses ---------- */
  App.views.home = () => {
    const courses = App.db.courses;
    const head = App.pageHead('Your courses', courses.length ? 'Pick up where you left off.' : 'Create your first course to get started.', h('button', { class: 'btn primary', onclick: () => App.openCourseForm(null) }, ic('plus'), 'New course'));
    if (!courses.length) {
      return h('div', { class: 'page' }, head, h('div', { class: 'empty big' }, h('span', { class: 'empty-ico' }, ic('layers')), h('h3', null, 'No courses yet'),
        h('p', { class: 'muted' }, 'Drop in a folder of videos and Campus Catalog will organize them into sections for you — or start with an empty course and build it by hand.'),
        h('div', { class: 'row center' }, h('button', { class: 'btn primary', onclick: () => App.openImport({}) }, ic('upload'), 'Create from videos'), h('button', { class: 'btn', onclick: () => App.openCourseForm(null) }, ic('plus'), 'Empty course'))));
    }
    const grid = h('div', { class: 'course-grid' });
    for (const c of courses) {
      const st = App.stats(c);
      const card = h('a', { class: 'ccard', href: '#/c/' + c.id },
        h('div', { class: 'ccover', style: { background: App.coverBg(c) } }, h('span', { class: 'chip glass' }, ic('book'), App.plural(st.total, 'lesson')), st.dur ? h('span', { class: 'chip glass' }, ic('clock'), App.fmtTotal(st.dur)) : null),
        h('div', { class: 'cbody' }, h('h3', null, c.title), c.description ? h('p', { class: 'muted clamp' }, c.description) : h('p', { class: 'muted' }, 'No description'),
          h('div', { class: 'cprog' }, bar(st.pct), h('small', null, st.total ? `${st.done}/${st.total} · ${st.pct}%` : 'Empty'))));
      if (App.ui.edit) card.append(h('button', { class: 'icon-btn card-edit', 'aria-label': 'Edit course', title: 'Edit course', onclick: (e) => { e.preventDefault(); e.stopPropagation(); App.openCourseForm(c); } }, ic('pencil')));
      grid.append(card);
    }
    grid.append(h('button', { class: 'ccard new', onclick: () => App.openCourseForm(null) }, h('span', { class: 'new-ico' }, ic('plus')), h('strong', null, 'New course'), h('small', { class: 'muted' }, 'Empty, or from a folder of videos')));
    return h('div', { class: 'page' }, head, grid);
  };

  /* ---------- course overview ---------- */
  function moveLesson(c, lid, toSid, refLid, pos) {
    let lesson;
    for (const s of c.sections) { const i = s.lessons.findIndex((l) => l.id === lid); if (i >= 0) { lesson = s.lessons.splice(i, 1)[0]; break; } }
    const to = c.sections.find((s) => s.id === toSid);
    if (!lesson || !to) return;
    let idx = to.lessons.length;
    if (refLid) { const ri = to.lessons.findIndex((l) => l.id === refLid); if (ri >= 0) idx = ri + (pos === 'after' ? 1 : 0); }
    to.lessons.splice(idx, 0, lesson);
    App.db.ui.expanded[toSid] = true;
    App.save(); App.refresh();
  }
  function moveSection(c, sid, refSid, pos) {
    const i = c.sections.findIndex((s) => s.id === sid); if (i < 0) return;
    const [s] = c.sections.splice(i, 1);
    const ri = c.sections.findIndex((x) => x.id === refSid);
    c.sections.splice(ri + (pos === 'after' ? 1 : 0), 0, s);
    App.save(); App.refresh();
  }
  function addLesson(c, s) {
    const l = App.newLesson('New lesson'); s.lessons.push(l); App.db.ui.expanded[s.id] = true; App.save();
    App.go(`#/c/${c.id}/l/${l.id}`);
  }
  function lessonMenu(anchor, c, s, l) {
    const i = s.lessons.indexOf(l);
    App.menu(anchor, [
      { label: 'Edit lesson', icon: 'pencil', onClick: () => App.go(`#/c/${c.id}/l/${l.id}`) },
      { label: 'Move earlier', icon: 'arrow-up', onClick: () => { if (i > 0) { App.moveItem(s.lessons, i, i - 1); App.save(); App.refresh(); } } },
      { label: 'Move later', icon: 'arrow-down', onClick: () => { if (i < s.lessons.length - 1) { App.moveItem(s.lessons, i, i + 1); App.save(); App.refresh(); } } },
      '-',
      { label: 'Delete lesson', icon: 'trash', danger: true, onClick: async () => { if (await App.confirm(`Delete “${l.title}”?`, { danger: true, okLabel: 'Delete' })) { s.lessons.splice(i, 1); App.removeLessonData(l); App.save(); App.refresh(); } } },
    ]);
  }
  function sectionMenu(anchor, c, s) {
    const i = c.sections.indexOf(s);
    App.menu(anchor, [
      { label: 'Rename section', icon: 'pencil', onClick: async () => { const t = await App.prompt('Rename section', { value: s.title }); if (t) { s.title = t; App.save(); App.refresh(); } } },
      { label: 'Add lesson', icon: 'plus', onClick: () => addLesson(c, s) },
      { label: 'Import videos here', icon: 'upload', onClick: () => App.openImport({ courseId: c.id, sectionId: s.id }) },
      '-',
      { label: 'Move up', icon: 'arrow-up', onClick: () => { if (i > 0) { App.moveItem(c.sections, i, i - 1); App.save(); App.refresh(); } } },
      { label: 'Move down', icon: 'arrow-down', onClick: () => { if (i < c.sections.length - 1) { App.moveItem(c.sections, i, i + 1); App.save(); App.refresh(); } } },
      '-',
      { label: 'Delete section', icon: 'trash', danger: true, onClick: async () => { if (await App.confirm(`Delete “${s.title}” and its ${App.plural(s.lessons.length, 'lesson')}?`, { danger: true, okLabel: 'Delete section' })) { s.lessons.forEach(App.removeLessonData); c.sections.splice(i, 1); App.save(); App.refresh(); } } },
    ]);
  }

  function chk(l, cls = '') {
    const d = App.isDone(l.id);
    return h('button', { type: 'button', class: 'chk ' + cls + (d ? ' on' : ''), 'aria-pressed': String(d), title: d ? 'Completed. Click to mark as not done' : 'Mark as complete', 'aria-label': (d ? 'Mark not complete: ' : 'Mark complete: ') + (l.title || 'lesson'),
      onclick: (e) => { e.preventDefault(); e.stopPropagation(); App.setDone(l.id, !App.isDone(l.id)); App.refresh(); } }, ic(d ? 'check-circle' : 'circle'));
  }

  function lessonRow(c, s, l, idx, n, key) {
    const done = App.isDone(l.id), p = App.db.progress[l.id] || {};
    const dur = l.video && l.video.duration;
    const pct = !done && dur && p.pos ? Math.min(99, Math.round((p.pos / dur) * 100)) : 0;
    const meta = [l._up ? 'Uploading ' + Math.round(l._up.pct * 100) + '%' : l.video ? (dur ? App.fmtDur(dur) : 'Video') : 'Text', pct ? pct + '% watched' : ''].filter(Boolean).join(' · ');
    const thumb = key === 'som' ? h('span', { class: 'lr-thumb', style: l.thumb ? null : { background: App.coverBg(c, idx * 14) } }, l.thumb ? h('img', { src: App.mediaUrl(l.thumb), alt: '', loading: 'lazy', draggable: 'false' }) : ic(l.video ? 'play' : 'file-text')) : null;
    const row = h('a', { class: 'lrow' + (done ? ' done' : ''), href: `#/c/${c.id}/l/${l.id}`, 'data-id': l.id, draggable: App.ui.edit ? undefined : 'false' },
      key === 'skool' ? chk(l) : null, h('span', { class: 'lr-n' }, String(n)), thumb,
      h('span', { class: 'lr-main' }, h('span', { class: 'lr-t' }, l.title || 'Untitled'), h('small', { class: 'lr-m' }, ic(l.video ? 'video' : 'file-text'), meta)),
      key === 'som' ? chk(l) : null);
    if (App.ui.edit) {
      const more = h('button', { class: 'icon-btn sm lr-more', 'aria-label': 'Lesson options', onclick: (e) => { e.preventDefault(); e.stopPropagation(); lessonMenu(more, c, s, l); } }, ic('more'));
      row.append(more);
      App.dragSource(row, { kind: 'lesson', id: l.id });
      App.dropTarget(row, { accept: ['lesson'], axis: 'y', onDrop: (d, pos) => moveLesson(c, d.id, s.id, l.id, pos) });
    }
    return row;
  }

  function lessonCard(c, s, l, idx) {
    const done = App.isDone(l.id), p = App.db.progress[l.id] || {};
    const dur = l.video && l.video.duration;
    const pct = !done && dur && p.pos ? Math.min(99, Math.round((p.pos / dur) * 100)) : 0;
    const thumb = h('div', { class: 'lthumb', style: l.thumb ? null : { background: App.coverBg(c, idx * 14) } },
      l.thumb ? h('img', { src: App.mediaUrl(l.thumb), alt: '', loading: 'lazy', draggable: 'false' }) : h('span', { class: 'lth-ico' }, ic(l.video ? 'play' : 'file-text')),
      l.video && dur ? h('span', { class: 'dur' }, App.fmtDur(dur)) : null,
      !l.video && !l._up ? h('span', { class: 'dur text' }, 'Text') : null,
      pct ? h('span', { class: 'lprog' }, h('i', { style: { width: pct + '%' } })) : null,
      l._up ? h('span', { class: 'lup' }, h('span', { class: 'spin' }), Math.round(l._up.pct * 100) + '%') : null);
    const status = done ? h('span', { class: 'lstat ok' }, ic('check-circle'), 'Complete') : pct ? h('span', { class: 'lstat' }, ic('clock'), `${pct}% watched`) : null;
    thumb.append(chk(l, 'on-thumb'));
    const card = h('a', { class: 'lcard' + (done ? ' done' : ''), href: `#/c/${c.id}/l/${l.id}`, 'data-id': l.id, draggable: App.ui.edit ? undefined : 'false' }, thumb, h('div', { class: 'lmeta' }, status, h('div', { class: 'ltitle' }, l.title || 'Untitled')));
    if (App.ui.edit) {
      const more = h('button', { class: 'icon-btn card-edit', 'aria-label': 'Lesson options', onclick: (e) => { e.preventDefault(); e.stopPropagation(); lessonMenu(more, c, s, l); } }, ic('more'));
      card.append(more);
      App.dragSource(card, { kind: 'lesson', id: l.id });
      App.dropTarget(card, { accept: ['lesson'], axis: 'x', onDrop: (d, pos) => moveLesson(c, d.id, s.id, l.id, pos) });
    }
    return card;
  }

  function sectionEl(c, s, si, openIds) {
    const open = App.layoutKey(c) === 'som' || (s.id in App.db.ui.expanded ? App.db.ui.expanded[s.id] : openIds.has(s.id));
    const dur = s.lessons.reduce((t, l) => t + ((l.video && l.video.duration) || 0), 0);
    const done = s.lessons.filter((l) => App.isDone(l.id)).length;
    const key = App.layoutKey(c), L = App.LAYOUTS[key];
    const list = key !== 'circle';
    const grid = list ? h('div', { class: 'llist' }, s.lessons.map((l, i) => lessonRow(c, s, l, si * 5 + i, i + 1, key))) : h('div', { class: 'lgrid' }, s.lessons.map((l, i) => lessonCard(c, s, l, si * 5 + i)));
    if (App.ui.edit) grid.append(list ? h('button', { class: 'lrow add', onclick: () => addLesson(c, s) }, ic('plus'), 'Add lesson') : h('button', { class: 'lcard add', onclick: () => addLesson(c, s) }, h('div', { class: 'lthumb add' }, ic('plus')), h('div', { class: 'lmeta' }, h('div', { class: 'ltitle muted' }, 'Add lesson'))));
    const head = h('div', { class: 'sec-h', role: 'button', tabindex: '0', 'aria-expanded': String(open), 'data-id': s.id,
      onclick: (e) => { if (e.target.closest('.sec-tools')) return; toggle(); }, onkeydown: (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target === head) { e.preventDefault(); toggle(); } } },
      App.ui.edit ? h('span', { class: 'grip', title: 'Drag to reorder' }, ic('grip')) : null,
      key === 'som' ? h('span', { class: 'sec-num' }, String(si + 1).padStart(2, '0')) : null,
      h('div', { class: 'sec-t' }, h('strong', null, s.title), h('span', { class: 'muted' }, [App.plural(s.lessons.length, 'lesson'), App.fmtTotal(dur)].filter(Boolean).join(' · '))),
      h('div', { class: 'sec-r' }, s.lessons.length ? h('span', { class: 'sec-done' + (done === s.lessons.length ? ' all' : '') }, done === s.lessons.length ? ic('check-circle') : null, `${done}/${s.lessons.length}`) : null,
        App.ui.edit ? h('span', { class: 'sec-tools' }, h('button', { class: 'icon-btn sm', title: 'Add lesson', 'aria-label': 'Add lesson', onclick: () => addLesson(c, s) }, ic('plus')), (() => { const b = h('button', { class: 'icon-btn sm', title: 'Section options', 'aria-label': 'Section options', onclick: () => sectionMenu(b, c, s) }, ic('more')); return b; })()) : null,
        h('span', { class: 'chev' }, ic('chevron-down'))));
    const el = h('section', { class: 'sec v-' + key + (open ? ' open' : ''), 'data-id': s.id }, head, h('div', { class: 'sec-body' }, h('div', { class: 'sec-inner' }, s.lessons.length || App.ui.edit ? grid : h('p', { class: 'muted pad' }, 'No lessons in this section yet.'))));
    function toggle() { const o = !el.classList.contains('open'); el.classList.toggle('open', o); head.setAttribute('aria-expanded', String(o)); App.db.ui.expanded[s.id] = o; App.save(); }
    if (App.ui.edit) {
      App.dragSource(head, { kind: 'section', id: s.id });
      App.dropTarget(el, { accept: ['section'], axis: 'y', onDrop: (d, pos) => moveSection(c, d.id, s.id, pos) });
      App.dropTarget(head, { accept: ['lesson'], into: true, onDrop: (d) => moveLesson(c, d.id, s.id, null) });
      App.dropTarget(grid, { accept: ['lesson'], into: true, onDrop: (d) => moveLesson(c, d.id, s.id, null) });
    }
    return el;
  }

  App.views.course = (cid) => {
    const c = App.course(cid);
    if (!c) return notFound('That course doesn’t exist.');
    const st = App.stats(c), next = App.nextUp(c);
    const openIds = new Set(next ? [next.s.id] : c.sections[0] ? [c.sections[0].id] : []);

    const hero = h('div', { class: 'hero' },
      h('div', { class: 'hero-bg', style: { background: App.coverBg(c) } }),
      h('div', { class: 'hero-in' },
        h('div', { class: 'hero-t' }, h('h1', null, c.title), c.description ? h('p', { class: 'hero-d' }, c.description) : null,
          h('div', { class: 'chips' }, h('span', { class: 'chip glass' }, ic('layers'), App.plural(c.sections.length, App.layoutOf(c).section.toLowerCase())), h('span', { class: 'chip glass' }, ic('book'), App.plural(st.total, 'lesson')), st.dur ? h('span', { class: 'chip glass' }, ic('clock'), App.fmtTotal(st.dur)) : null)),
        h('div', { class: 'hero-side' },
          h('div', { class: 'prog-card' }, h('div', { class: 'prog-top' }, h('span', null, `Completed ${st.done} of ${st.total} lessons`), h('b', null, st.pct + '%')), bar(st.pct)),
          next ? h('a', { class: 'btn primary lg', href: `#/c/${c.id}/l/${next.l.id}` }, ic('play'), (next.started ? 'Continue: ' : 'Start: ') + next.l.title) : null)));

    const expandAll = (v) => { c.sections.forEach((s) => { App.db.ui.expanded[s.id] = v; }); App.save(); App.refresh(); };
    const allOpen = c.sections.length && c.sections.every((s) => (s.id in App.db.ui.expanded ? App.db.ui.expanded[s.id] : openIds.has(s.id)));
    const bartools = h('div', { class: 'sec-bar' },
      h('h2', null, 'Lessons'),
      h('div', { class: 'row' },
        c.sections.length ? h('button', { class: 'btn sm ghost', onclick: () => expandAll(!allOpen) }, ic('chevrons-up-down'), allOpen ? 'Collapse all' : 'Expand all') : null,
        App.ui.edit ? [
          h('button', { class: 'btn sm', onclick: () => App.openImport({ courseId: c.id }) }, ic('upload'), 'Import videos'),
          c.sections.length ? h('button', { class: 'btn sm', onclick: () => App.openOrganize(c.id) }, ic('wand'), 'Auto-organize') : null,
          h('button', { class: 'btn sm', onclick: async () => { const t = await App.prompt('New ' + App.layoutOf(c).section.toLowerCase(), { placeholder: 'e.g. Week 2 – Foundations' }); if (t) { const s = App.newSection(t); c.sections.push(s); App.db.ui.expanded[s.id] = true; App.save(); App.refresh(); } } }, ic('plus'), App.layoutOf(c).section),
          h('button', { class: 'btn sm', onclick: () => App.openCourseForm(c) }, ic('pencil'), 'Course settings'),
        ] : null));

    const list = h('div', { class: 'secs' }, c.sections.map((s, i) => sectionEl(c, s, i, openIds)));
    let empty = null;
    if (!c.sections.length) {
      empty = h('div', { class: 'empty big' }, h('span', { class: 'empty-ico' }, ic('video')), h('h3', null, 'This course is empty'),
        h('p', { class: 'muted' }, 'Import a batch of videos and Campus Catalog will group them into sections, or add sections and lessons yourself.'),
        h('div', { class: 'row center' }, h('button', { class: 'btn primary', onclick: () => { if (!App.ui.edit) App.setEdit(true); App.openImport({ courseId: c.id }); } }, ic('upload'), 'Import videos'),
          h('button', { class: 'btn', onclick: () => { App.setEdit(true); const s = App.newSection('Week 1'); c.sections.push(s); App.db.ui.expanded[s.id] = true; App.save(); App.refresh(); } }, ic('plus'), 'Add a section')));
    }
    return h('div', { class: 'page' }, hero, bartools, list, empty);
  };

  /* ---------- lesson player ---------- */
  App.views.lesson = (cid, lid) => {
    const c = App.course(cid);
    if (!c) return notFound('That course doesn’t exist.');
    const flat = App.flat(c), idx = flat.findIndex((x) => x.l.id === lid);
    if (idx < 0) return notFound('That lesson doesn’t exist.');
    const { l, s } = flat[idx];
    const prev = flat[idx - 1], next = flat[idx + 1];
    const edit = App.ui.edit;
    if (App.db.ui.last[cid] !== lid) { App.db.ui.last[cid] = lid; App.save(); }

    const layout = h('div', { class: 'lesson-layout' + (App.db.ui.outlineHidden ? ' no-outline' : '') + (App.layoutKey(c) === 'som' ? ' outline-right' : '') });
    const openSecs = new Set([s.id]);

    /* outline */
    let outline;
    const buildOutline = () => {
      const st = App.stats(c);
      return h('aside', { class: 'outline', 'aria-label': 'Course outline' },
        h('div', { class: 'ol-head' },
          h('a', { class: 'icon-btn', href: '#/c/' + c.id, title: 'Back to all lessons', 'aria-label': 'Back to all lessons' }, ic('arrow-left')),
          h('div', { class: 'ol-prog' }, h('div', { class: 'ol-prog-t' }, h('span', null, `${st.done} of ${st.total} completed`), h('b', null, st.pct + '%')), bar(st.pct)),
          h('button', { class: 'icon-btn ol-close', title: 'Hide outline', 'aria-label': 'Hide outline', onclick: () => toggleOutline(false) }, ic('x'))),
        h('div', { class: 'ol-list' }, c.sections.map((sec) => {
          const open = openSecs.has(sec.id);
          const box = h('div', { class: 'ol-sec' + (open ? ' open' : '') },
            h('button', { class: 'ol-sh', 'aria-expanded': String(open), onclick: (e) => { const o = !box.classList.contains('open'); box.classList.toggle('open', o); e.currentTarget.setAttribute('aria-expanded', String(o)); o ? openSecs.add(sec.id) : openSecs.delete(sec.id); } },
              h('span', null, sec.title), h('small', null, `${sec.lessons.filter((x) => App.isDone(x.id)).length}/${sec.lessons.length}`), ic('chevron-down')),
            h('div', { class: 'ol-items' }, sec.lessons.map((x) => {
              const d = App.isDone(x.id);
              return h('a', { class: 'ol-item' + (x.id === l.id ? ' cur' : '') + (d ? ' done' : ''), href: `#/c/${c.id}/l/${x.id}`, 'aria-current': x.id === l.id ? 'page' : undefined },
                h('span', { class: 'ol-st', role: 'checkbox', 'aria-checked': String(d), tabindex: '0', title: d ? 'Completed. Click to undo' : 'Mark as complete',
                  onclick: (e) => { e.preventDefault(); e.stopPropagation(); App.setDone(x.id, !App.isDone(x.id)); if (x.id === l.id) paintDone(); refreshOutline(); },
                  onkeydown: (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); e.currentTarget.click(); } } },
                  d ? ic('check-circle') : x.id === l.id ? ic('play') : ic(x.video ? 'circle' : 'file-text')),
                h('span', { class: 'ol-t' }, x.title || 'Untitled'), x.video && x.video.duration ? h('small', null, App.fmtDur(x.video.duration)) : null);
            })));
          return box;
        })));
    };
    const refreshOutline = () => { const n = buildOutline(); outline.replaceWith(n); outline = n; };
    function toggleOutline(show) {
      const mobile = matchMedia('(max-width: 900px)').matches;
      if (mobile) layout.classList.toggle('outline-open', show);
      else { App.db.ui.outlineHidden = !show; layout.classList.toggle('no-outline', !show); App.save(); }
    }
    outline = buildOutline();

    /* video */
    const mainEl = h('div', { class: 'lesson-main' });
    let vEl = null;
    const stage = h('div', { class: 'stage-wrap' });
    const upBox = () => {
      const u = l._up; const b = h('i', { style: { width: Math.round(u.pct * 100) + '%' } });
      const t = h('span', null, Math.round(u.pct * 100) + '%');
      const on = (e) => { if (e.detail.id === l.id && l._up) { b.style.width = Math.round(l._up.pct * 100) + '%'; t.textContent = Math.round(l._up.pct * 100) + '%'; } else if (e.detail.id === l.id) { document.removeEventListener('campus:upload', on); if (document.contains(stage)) App.refresh(); } };
      document.addEventListener('campus:upload', on); App.onLeave(() => document.removeEventListener('campus:upload', on));
      return h('div', { class: 'stage up' }, h('div', { class: 'up-in' }, h('div', { class: 'spin lg' }), h('strong', null, 'Uploading “' + u.name + '”'), h('div', { class: 'bar' }, b), t, h('button', { class: 'btn sm', onclick: () => u.abort && u.abort() }, 'Cancel')));
    };
    function pickVideo() {
      const input = h('input', { type: 'file', accept: 'video/*', hidden: true, onchange: async (e) => {
        const f = e.target.files[0]; if (!f) return;
        const p = App.attachVideo(l, f).then((r) => { if (r && r.noPreview) App.toast('Uploaded, but your browser may not be able to play this format. MP4 (H.264/AAC) is safest.', { type: 'error' }); }).catch((err) => { if (err.message !== 'Cancelled') App.toast(err.message, { type: 'error' }); });
        App.refresh(); await p; App.refresh();
      } });
      document.body.append(input); input.click(); input.remove();
    }
    function buildStage() {
      if (l._up) return upBox();
      if (!l.video) {
        if (!edit) return null;
        const z = h('div', { class: 'stage drop', tabindex: '0', role: 'button', onclick: pickVideo, onkeydown: (e) => { if (e.key === 'Enter') pickVideo(); } }, h('div', { class: 'up-in' }, ic('upload'), h('strong', null, 'Add a video'), h('span', { class: 'muted' }, 'Click or drop a video file here. Leave empty for a text-only lesson.')));
        z.addEventListener('dragover', (e) => { e.preventDefault(); z.classList.add('over'); });
        z.addEventListener('dragleave', () => z.classList.remove('over'));
        z.addEventListener('drop', (e) => { e.preventDefault(); z.classList.remove('over'); const f = [...e.dataTransfer.files].find((x) => x.type.startsWith('video/') || /\.(mp4|m4v|mov|webm|mkv)$/i.test(x.name)); if (f) { App.attachVideo(l, f).catch((err) => App.toast(err.message, { type: 'error' })).finally(() => App.refresh()); App.refresh(); } });
        return z;
      }
      vEl = h('video', { controls: true, preload: 'metadata', playsinline: true, poster: l.thumb ? App.mediaUrl(l.thumb) : undefined, src: App.mediaUrl(l.video.file) });
      const wrap = h('div', { class: 'stage' }, vEl);
      const pr = (App.db.progress[l.id] = App.db.progress[l.id] || {});
      vEl.addEventListener('loadedmetadata', () => {
        vEl.playbackRate = App.db.settings.rate || 1;
        if (!l.video.duration && vEl.duration) { l.video.duration = Math.round(vEl.duration); App.save(); }
        if (pr.pos > 5 && pr.pos < vEl.duration - 10 && !App.ui.noResume) vEl.currentTime = pr.pos;
      });
      const rec = () => { if (vEl && vEl.currentTime > 0) { pr.pos = Math.floor(vEl.currentTime); pr.ts = Date.now(); App.save(); } };
      vEl.addEventListener('timeupdate', App.throttle(() => {
        rec();
        if (App.db.settings.autoComplete && vEl.duration && vEl.currentTime / vEl.duration > 0.9 && !App.isDone(l.id)) { App.setDone(l.id, true); syncDone(); }
      }, 4000));
      vEl.addEventListener('pause', rec);
      vEl.addEventListener('ratechange', () => { App.db.settings.rate = vEl.playbackRate; App.save(); });
      vEl.addEventListener('error', () => { if (wrap.querySelector('.v-err')) return; wrap.append(h('div', { class: 'v-err' }, ic('alert'), h('strong', null, 'This video can’t be played'), h('span', null, 'Your browser couldn’t decode it. Convert it to MP4 (H.264 + AAC) and re-upload.'))); });
      vEl.addEventListener('ended', () => {
        pr.pos = 0; if (!App.isDone(l.id)) { App.setDone(l.id, true); syncDone(); }
        if (App.db.settings.autoplayNext && next) {
          let n = 5;
          const ov = h('div', { class: 'upnext' }, h('div', null, h('small', null, 'Up next'), h('strong', null, next.l.title)), h('div', { class: 'row' },
            h('button', { class: 'btn primary sm', onclick: go }, ic('play'), h('span', null, `Play now (${n})`)), h('button', { class: 'btn sm', onclick: stop }, 'Cancel')));
          const t = setInterval(() => { n--; if (n <= 0) go(); else ov.querySelector('.btn.primary span').textContent = `Play now (${n})`; }, 1000);
          function stop() { clearInterval(t); ov.remove(); }
          function go() { stop(); App.ui.autoplay = true; App.go(`#/c/${c.id}/l/${next.l.id}`); }
          App.onLeave(() => clearInterval(t));
          wrap.append(ov);
        }
      });
      if (App.ui.autoplay) { App.ui.autoplay = false; App.ui.noResume = false; vEl.addEventListener('loadedmetadata', () => vEl.play().catch(() => {}), { once: true }); }
      return wrap;
    }
    stage.append(buildStage() || '');
    if (!stage.firstChild) stage.remove();

    /* title row */
    const doneBtn = h('button', { class: 'btn', onclick: () => { App.setDone(l.id, !App.isDone(l.id)); syncDone(); } });
    const doneBtn2 = h('button', { class: 'btn lg', onclick: () => { App.setDone(l.id, !App.isDone(l.id)); syncDone(); } });
    const nextBtn2 = next ? h('a', { class: 'btn primary lg', href: `#/c/${c.id}/l/${next.l.id}`, onclick: () => { if (!App.isDone(l.id)) App.setDone(l.id, true); } }, 'Complete & next', ic('arrow-right')) : null;
    const paintDone = () => {
      const d = App.isDone(l.id); doneBtn.className = 'btn' + (d ? ' success' : ''); doneBtn.replaceChildren(ic(d ? 'check-circle' : 'circle'), d ? 'Completed' : 'Mark complete');
      doneBtn2.className = 'btn lg' + (d ? ' success' : ''); doneBtn2.replaceChildren(ic(d ? 'check-circle' : 'circle'), d ? 'Completed' : 'Mark as complete');
      if (nextBtn2) { nextBtn2.firstChild.textContent = d ? 'Next lesson' : 'Complete & next'; }
      const st = App.stats(c); pbar.firstChild.textContent = `${st.done} of ${st.total} lessons complete`; pbar.lastChild.textContent = st.pct + '%';
    };
    const pbar = h('div', { class: 'cb-prog' }, h('span', null, ''), h('b', null, ''));
    function syncDone() { paintDone(); refreshOutline(); }
    paintDone();
    const navBtns = h('div', { class: 'row' },
      h('a', { class: 'icon-btn bordered' + (prev ? '' : ' off'), href: prev ? `#/c/${c.id}/l/${prev.l.id}` : undefined, title: prev ? 'Previous: ' + prev.l.title : 'No previous lesson', 'aria-label': 'Previous lesson', 'aria-disabled': prev ? undefined : 'true' }, ic('chevron-left')),
      h('a', { class: 'icon-btn bordered' + (next ? '' : ' off'), href: next ? `#/c/${c.id}/l/${next.l.id}` : undefined, title: next ? 'Next: ' + next.l.title : 'No next lesson', 'aria-label': 'Next lesson', 'aria-disabled': next ? undefined : 'true' }, ic('chevron-right')));
    const topbar = h('div', { class: 'lt-top' },
      h('button', { class: 'btn sm ghost show-outline', onclick: () => toggleOutline(true) }, ic('panel-left'), 'Outline'),
      h('nav', { class: 'crumbs', 'aria-label': 'Breadcrumb' }, h('a', { href: '#/c/' + c.id }, c.title), ic('chevron-right'), h('span', null, s.title)),
      h('span', { class: 'sp' }), h('span', { class: 'kbd-hint', title: 'Keyboard: K play/pause · J/L ±10s · N/P next/prev · F fullscreen' }, ic('keyboard')));
    const titleEl = edit
      ? h('input', { class: 'title-input', value: l.title, placeholder: 'Lesson title', 'aria-label': 'Lesson title', oninput: (e) => { l.title = e.target.value; App.save(); } })
      : h('h1', { class: 'lesson-title' }, l.title);
    if (edit) titleEl.addEventListener('change', refreshOutline);
    const titleRow = h('div', { class: 'lt-row' }, h('div', { class: 'lt-t' }, titleEl, !edit && l.video && l.video.duration ? h('p', { class: 'muted' }, ic('clock'), App.fmtDur(l.video.duration)) : null), h('div', { class: 'row' }, doneBtn, navBtns));

    /* body: description */
    const desc = h('div', { class: 'lesson-desc' });
    if (edit) {
      desc.append(App.blocksEditor(l, { onChange: App.save, label: 'Description & notes' }));
    } else if (App.blocksHaveContent(l.blocks)) desc.append(App.renderBlocks(l.blocks));
    else if (!l.video) desc.append(h('p', { class: 'muted' }, 'This lesson has no content yet.', ' ', h('a', { href: '#', onclick: (e) => { e.preventDefault(); App.setEdit(true); } }, 'Turn on edit mode')), ' to add some.');

    /* edit-only panel */
    let editPanel = null;
    if (edit) {
      const sel = h('select', { class: 'input sm', 'aria-label': 'Section', onchange: (e) => { moveLesson(c, l.id, e.target.value, null); } }, c.sections.map((x) => h('option', { value: x.id, selected: x.id === s.id || undefined }, x.title)));
      const items = [];
      if (l.video) {
        const thumbInput = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async (e) => { const f = e.target.files[0]; if (!f) return; try { const r = await App.upload(f); l.thumb = r.file; l.thumbCustom = true; App.save(); App.refresh(); } catch (err) { App.toast(err.message, { type: 'error' }); } } });
        items.push(h('div', { class: 'ep-row' }, h('div', { class: 'ep-info' }, ic('video'), h('div', null, h('strong', null, l.video.name || 'Video'), h('small', { class: 'muted' }, [App.fmtBytes(l.video.size), l.video.duration ? App.fmtDur(l.video.duration) : ''].filter(Boolean).join(' · ')))),
          h('div', { class: 'row wrap' },
            h('button', { class: 'btn sm', onclick: pickVideo }, ic('refresh'), 'Replace video'),
            h('button', { class: 'btn sm', onclick: async () => { if (!vEl) return; try { const cv = document.createElement('canvas'); cv.width = 640; cv.height = 360; const ctx = cv.getContext('2d'); const s0 = Math.max(640 / vEl.videoWidth, 360 / vEl.videoHeight); ctx.drawImage(vEl, (640 - vEl.videoWidth * s0) / 2, (360 - vEl.videoHeight * s0) / 2, vEl.videoWidth * s0, vEl.videoHeight * s0); const blob = await new Promise((r) => cv.toBlob(r, 'image/jpeg', 0.85)); const r = await App.upload(blob, { name: 'thumb.jpg' }); l.thumb = r.file; l.thumbCustom = true; App.save(); App.toast('Thumbnail updated from the current frame.', { type: 'success' }); } catch { App.toast('Couldn’t capture that frame.', { type: 'error' }); } } }, ic('image'), 'Use current frame as thumbnail'),
            h('button', { class: 'btn sm', onclick: () => thumbInput.click() }, ic('upload'), 'Upload thumbnail'), thumbInput,
            h('button', { class: 'btn sm danger', onclick: async () => { if (await App.confirm('Remove the video from this lesson? The notes stay.', { danger: true, okLabel: 'Remove video' })) { l.video = null; if (!l.thumbCustom) l.thumb = null; delete (App.db.progress[l.id] || {}).pos; App.save(); App.refresh(); } } }, ic('trash'), 'Remove video'))));
      }
      items.push(h('div', { class: 'ep-row' }, h('label', { class: 'ep-sec' }, h('span', null, 'Section'), sel),
        h('button', { class: 'btn sm danger', onclick: async () => { if (await App.confirm(`Delete “${l.title}”? This can’t be undone.`, { danger: true, okLabel: 'Delete lesson' })) { s.lessons.splice(s.lessons.indexOf(l), 1); App.removeLessonData(l); App.save(); App.go('#/c/' + c.id); } } }, ic('trash'), 'Delete lesson')));
      editPanel = h('div', { class: 'edit-panel' }, h('div', { class: 'bed-label' }, 'Lesson settings'), ...items);
    }

    const pn = h('div', { class: 'pn' },
      prev ? h('a', { class: 'pn-card', href: `#/c/${c.id}/l/${prev.l.id}` }, ic('arrow-left'), h('div', null, h('small', null, 'Previous'), h('strong', null, prev.l.title))) : h('span'),
      next ? h('a', { class: 'pn-card next', href: `#/c/${c.id}/l/${next.l.id}` }, h('div', null, h('small', null, 'Next'), h('strong', null, next.l.title)), ic('arrow-right')) : h('span'));

    paintDone();
    const completeBar = h('div', { class: 'complete-bar' }, pbar, h('div', { class: 'row' }, doneBtn2, nextBtn2));
    mainEl.append(...[topbar, stage, titleRow, desc, editPanel, completeBar, pn].filter(Boolean));
    layout.append(outline, mainEl, h('div', { class: 'ol-scrim', onclick: () => toggleOutline(false) }));

    /* keyboard shortcuts */
    const onKey = (e) => {
      if (e.target.closest('input,textarea,select,[contenteditable]') || e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === 'n' && next) return App.go(`#/c/${c.id}/l/${next.l.id}`);
      if (k === 'p' && prev) return App.go(`#/c/${c.id}/l/${prev.l.id}`);
      if (!vEl) return;
      if (k === 'k') { e.preventDefault(); vEl.paused ? vEl.play() : vEl.pause(); }
      else if (k === 'j') vEl.currentTime = Math.max(0, vEl.currentTime - 10);
      else if (k === 'l') vEl.currentTime = Math.min(vEl.duration || 1e9, vEl.currentTime + 10);
      else if (k === 'f') { document.fullscreenElement ? document.exitFullscreen() : vEl.requestFullscreen && vEl.requestFullscreen(); }
    };
    document.addEventListener('keydown', onKey);
    App.onLeave(() => { document.removeEventListener('keydown', onKey); if (vEl && vEl.currentTime > 0 && App.db.progress[l.id] && !App.isDone(l.id)) { App.db.progress[l.id].pos = Math.floor(vEl.currentTime); App.save(); } });
    return layout;
  };
})();
