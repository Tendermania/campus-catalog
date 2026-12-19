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
  // Drop a section at an exact slot (used by the "add section here" gaps while dragging).
  function moveSectionTo(c, sid, index, gid) {
    const i = c.sections.findIndex((s) => s.id === sid); if (i < 0) return;
    const [s] = c.sections.splice(i, 1);
    if (i < index) index--;
    s.group = gid || null;
    c.sections.splice(Math.max(0, Math.min(index, c.sections.length)), 0, s);
    App.fixGroups(c); App.save(); App.refresh();
  }
  function moveSection(c, sid, refSid, pos) {
    const i = c.sections.findIndex((s) => s.id === sid); if (i < 0) return;
    const [s] = c.sections.splice(i, 1);
    const ri = c.sections.findIndex((x) => x.id === refSid);
    if (ri >= 0) s.group = c.sections[ri].group || null;
    c.sections.splice(ri + (pos === 'after' ? 1 : 0), 0, s);
    App.fixGroups(c); App.save(); App.refresh();
  }
  const rnBtn = (label, run) => h('button', { class: 'icon-btn sm rn-btn', type: 'button', title: label, 'aria-label': label, onclick: (e) => { e.preventDefault(); e.stopPropagation(); run(); } }, ic('pencil'));

  async function insertSection(c, index, { splitFrom = null, group = null } = {}) {
    const L = App.layoutOf(c);
    const t = await App.prompt('New ' + L.section.toLowerCase(), { placeholder: 'e.g. Week 2 – Foundations' });
    if (!t) return;
    const sec = App.newSection(t);
    if (group) sec.group = group;
    if (splitFrom) { sec.group = splitFrom.s.group || null; // lessons from this one to the end of its section move into the new section
      const { s, i } = splitFrom; sec.lessons = s.lessons.splice(i); index = c.sections.indexOf(s) + 1;
    }
    c.sections.splice(Math.max(0, Math.min(index, c.sections.length)), 0, sec);
    App.db.ui.expanded[sec.id] = true; App.save(); App.refresh();
    App.toast(`Added “${t}”.`, { type: 'success' });
  }

  // Move any lessons to any section, at a position you choose.
  App.openMove = (c, preIds = []) => {
    const pick = new Set(preIds);
    const st = { to: '', pos: 'end', name: '' };
    st.to = (c.sections.find((s) => s.lessons.some((l) => pick.has(l.id))) || c.sections[0] || {}).id || '__new';
    const L = App.layoutOf(c);
    const listEl = h('div', { class: 'mv-list', role: 'group', 'aria-label': 'Lessons to move' });
    const destEl = h('div', { class: 'mv-dest' });
    let modal;
    const count = () => pick.size;
    const paintList = () => {
      listEl.replaceChildren();
      c.sections.forEach((s) => {
        const all = s.lessons.length && s.lessons.every((l) => pick.has(l.id));
        const some = s.lessons.some((l) => pick.has(l.id));
        const head = h('label', { class: 'mv-sec' }, h('input', { type: 'checkbox', checked: all || undefined, onchange: (e) => { s.lessons.forEach((l) => e.target.checked ? pick.add(l.id) : pick.delete(l.id)); paintList(); paintDest(); } }), h('strong', null, s.title), h('small', { class: 'muted' }, App.plural(s.lessons.length, 'lesson')));
        head.querySelector('input').indeterminate = !all && some;
        listEl.append(head);
        s.lessons.forEach((l) => listEl.append(h('label', { class: 'mv-les' + (pick.has(l.id) ? ' on' : '') }, h('input', { type: 'checkbox', checked: pick.has(l.id) || undefined, onchange: (e) => { e.target.checked ? pick.add(l.id) : pick.delete(l.id); paintList(); paintDest(); } }), ic(l.video ? 'video' : 'file-text'), h('span', { class: 'mv-t' }, l.title || 'Untitled'), l.video && l.video.duration ? h('small', { class: 'muted' }, App.fmtDur(l.video.duration)) : null)));
      });
      if (!c.sections.length) listEl.append(h('p', { class: 'muted pad' }, 'No lessons yet.'));
    };
    const paintDest = () => {
      destEl.replaceChildren();
      const sel = h('select', { class: 'input', 'aria-label': 'Destination', onchange: (e) => { st.to = e.target.value; st.pos = 'end'; paintDest(); } },
        ...c.sections.map((s) => h('option', { value: s.id, selected: s.id === st.to || undefined }, s.title)),
        h('option', { value: '__new', selected: st.to === '__new' || undefined }, '＋ New ' + L.section.toLowerCase() + '…'));
      destEl.append(h('label', { class: 'field' }, h('span', null, 'Move to'), sel));
      if (st.to === '__new') {
        destEl.append(h('label', { class: 'field' }, h('span', null, 'New ' + L.section.toLowerCase() + ' name'), h('input', { class: 'input', placeholder: 'e.g. Week 2 – Foundations', value: st.name, oninput: (e) => { st.name = e.target.value; } })));
      } else {
        const dest = c.sections.find((s) => s.id === st.to);
        const others = dest ? dest.lessons.filter((l) => !pick.has(l.id)) : [];
        if (!others.some((l) => 'after:' + l.id === st.pos) && st.pos.startsWith('after:')) st.pos = 'end';
        destEl.append(h('label', { class: 'field' }, h('span', null, 'Position'),
          h('select', { class: 'input', 'aria-label': 'Position', onchange: (e) => { st.pos = e.target.value; } },
            h('option', { value: 'end', selected: st.pos === 'end' || undefined }, 'At the end'),
            h('option', { value: 'start', selected: st.pos === 'start' || undefined }, 'At the start'),
            ...others.map((l) => h('option', { value: 'after:' + l.id, selected: st.pos === 'after:' + l.id || undefined }, 'After: ' + (l.title || 'Untitled'))))));
      }
      modal && (modal.hint.textContent = count() ? `${App.plural(count(), 'lesson')} selected` : 'Tick the lessons you want to move.');
    };
    paintList(); paintDest();
    modal = App.modal({ title: 'Move lessons', subtitle: 'Tick one or more lessons, then choose where they go.', wide: true, className: 'mv-modal',
      body: h('div', { class: 'mv' }, listEl, destEl),
      actions: [{ label: 'Cancel', ghost: true }, { label: 'Move', primary: true, icon: 'arrows', onClick: () => {
        if (!count()) { App.toast('Tick at least one lesson to move.', { type: 'error' }); return false; }
        if (st.to === '__new' && !st.name.trim()) { App.toast('Give the new ' + L.section.toLowerCase() + ' a name.', { type: 'error' }); return false; }
        // pull the chosen lessons out (keeping course order)
        const moving = [];
        c.sections.forEach((s) => { s.lessons = s.lessons.filter((l) => { if (pick.has(l.id)) { moving.push(l); return false; } return true; }); });
        let dest;
        if (st.to === '__new') { dest = App.newSection(st.name.trim()); c.sections.push(dest); } else dest = c.sections.find((s) => s.id === st.to);
        let at = dest.lessons.length;
        if (st.pos === 'start') at = 0;
        else if (st.pos.startsWith('after:')) { const ri = dest.lessons.findIndex((l) => l.id === st.pos.slice(6)); if (ri >= 0) at = ri + 1; }
        dest.lessons.splice(at, 0, ...moving);
        App.db.ui.expanded[dest.id] = true; App.save(); App.refresh();
        App.toast(`Moved ${App.plural(moving.length, 'lesson')} to “${dest.title}”.`, { type: 'success' });
      } }] });
    modal.hint.textContent = count() ? `${App.plural(count(), 'lesson')} selected` : 'Tick the lessons you want to move.';
  };

  function openMoveSection(c, sec) {
    const L = App.layoutOf(c);
    const others = c.sections.filter((x) => x !== sec);
    let pos = 'start';
    const cur = c.sections.indexOf(sec);
    pos = cur > 0 ? 'after:' + c.sections[cur - 1].id : 'start';
    const sel = h('select', { class: 'input', 'aria-label': 'Position', onchange: (e) => { pos = e.target.value; } },
      h('option', { value: 'start', selected: pos === 'start' || undefined }, 'At the very top'),
      ...others.map((x) => h('option', { value: 'after:' + x.id, selected: pos === 'after:' + x.id || undefined }, 'After: ' + x.title)));
    App.modal({ title: `Move “${sec.title}”`, subtitle: `Choose where this ${L.section.toLowerCase()} should sit.`, body: h('label', { class: 'field' }, h('span', null, 'Position'), sel),
      actions: [{ label: 'Cancel', ghost: true }, { label: 'Move', primary: true, onClick: () => {
        c.sections.splice(c.sections.indexOf(sec), 1);
        let at = 0; if (pos.startsWith('after:')) at = c.sections.findIndex((x) => x.id === pos.slice(6)) + 1;
        c.sections.splice(at, 0, sec); App.save(); App.refresh();
      } }] });
  }


  /* ---------- groups: several sections under one bigger heading ---------- */
  App.openGroup = (c, preIds = [], presetGroup = null) => {
    App.fixGroups(c);
    const L = App.layoutOf(c), G = L.group.toLowerCase(), S = L.section.toLowerCase();
    const pick = new Set(preIds);
    const st = { to: presetGroup || (c.groups.find((g) => c.sections.some((s) => pick.has(s.id) && s.group === g.id)) || {}).id || '__new', name: '' };
    if (st.to === '__new' && !pick.size && c.groups.length) st.to = c.groups[0].id;
    const listEl = h('div', { class: 'mv-list', role: 'group', 'aria-label': 'Sections' }), destEl = h('div', { class: 'mv-dest' });
    let modal;
    const gname = (id) => (c.groups.find((g) => g.id === id) || {}).title;
    const paintList = () => {
      listEl.replaceChildren(...c.sections.map((s) => h('label', { class: 'mv-les mv-flat' + (pick.has(s.id) ? ' on' : '') },
        h('input', { type: 'checkbox', checked: pick.has(s.id) || undefined, onchange: (e) => { e.target.checked ? pick.add(s.id) : pick.delete(s.id); paintList(); paintHint(); } }),
        h('span', { class: 'mv-t' }, s.title), h('small', { class: 'muted' }, s.group ? gname(s.group) : App.plural(s.lessons.length, 'lesson')))));
    };
    const paintHint = () => { modal && (modal.hint.textContent = pick.size ? `${App.plural(pick.size, S)} selected` : `Tick the ${S}s to put together.`); };
    const paintDest = () => {
      destEl.replaceChildren(h('label', { class: 'field' }, h('span', null, 'Put them in'),
        h('select', { class: 'input', 'aria-label': 'Destination', onchange: (e) => { st.to = e.target.value; paintDest(); } },
          h('option', { value: '__new', selected: st.to === '__new' || undefined }, '＋ New ' + G + '…'),
          ...c.groups.map((g) => h('option', { value: g.id, selected: st.to === g.id || undefined }, g.title)),
          h('option', { value: '__none', selected: st.to === '__none' || undefined }, 'No ' + G + ' (take them out of any)'))));
      if (st.to === '__new') destEl.append(h('label', { class: 'field' }, h('span', null, L.group + ' name'), h('input', { class: 'input', placeholder: 'e.g. Week 1', value: st.name, oninput: (e) => { st.name = e.target.value; } })));
    };
    paintList(); paintDest();
    modal = App.modal({ title: 'Group ' + S + 's', subtitle: `Gather several ${S}s under one bigger heading, like all of Week 1.`, wide: true, className: 'mv-modal', body: h('div', { class: 'mv' }, listEl, destEl),
      actions: [{ label: 'Cancel', ghost: true }, { label: 'Apply', primary: true, icon: 'layers', onClick: () => {
        if (!pick.size) { App.toast(`Tick at least one ${S}.`, { type: 'error' }); return false; }
        let gid = null;
        if (st.to === '__new') {
          if (!st.name.trim()) { App.toast(`Give the ${G} a name.`, { type: 'error' }); return false; }
          const g = { id: App.uid('g_'), title: st.name.trim() }; c.groups.push(g); gid = g.id;
        } else if (st.to !== '__none') gid = st.to;
        c.sections.forEach((s) => { if (pick.has(s.id)) s.group = gid; });
        if (gid) App.db.ui.expanded[gid] = true;
        App.fixGroups(c); App.save(); App.refresh();
        App.toast(gid ? `Grouped ${App.plural(pick.size, S)}.` : `Took ${App.plural(pick.size, S)} out of their ${G}.`, { type: 'success' });
      } }] });
    paintHint();
  };

  function moveGroup(c, gid, dir) {
    const items = []; c.sections.forEach((s) => { if (s.group) { let it = items.find((x) => x.g === s.group); if (!it) items.push(it = { g: s.group, secs: [] }); it.secs.push(s); } else items.push({ g: null, secs: [s] }); });
    const i = items.findIndex((x) => x.g === gid), j = i + dir; if (i < 0 || j < 0 || j >= items.length) return;
    [items[i], items[j]] = [items[j], items[i]];
    c.sections.splice(0, c.sections.length, ...items.flatMap((x) => x.secs)); App.save(); App.refresh();
  }
  function groupMenu(anchor, c, g, members) {
    const L = App.layoutOf(c), G = L.group.toLowerCase(), S = L.section.toLowerCase();
    App.menu(anchor, [
      { label: 'Rename ' + G, icon: 'pencil', onClick: async () => { const t = await App.prompt('Rename ' + G, { value: g.title }); if (t) { g.title = t; App.save(); App.refresh(); } } },
      { label: 'Add a new ' + S + ' inside', icon: 'plus', onClick: () => insertSection(c, c.sections.indexOf(members[members.length - 1]) + 1, { group: g.id }) },
      { label: 'Add existing ' + S + 's…', icon: 'layers', onClick: () => App.openGroup(c, [], g.id) },
      '-',
      { label: 'Move up', icon: 'arrow-up', onClick: () => moveGroup(c, g.id, -1) },
      { label: 'Move down', icon: 'arrow-down', onClick: () => moveGroup(c, g.id, 1) },
      '-',
      { label: 'Ungroup (keep the ' + S + 's)', icon: 'x', onClick: async () => { if (await App.confirm(`Ungroup “${g.title}”? Its ${S}s and lessons stay, they just stop being grouped.`, { okLabel: 'Ungroup' })) { members.forEach((s) => { s.group = null; }); App.fixGroups(c); App.save(); App.refresh(); } } },
    ]);
  }
  function groupEl(c, g, members, kids) {
    const L = App.layoutOf(c);
    const open = g.id in App.db.ui.expanded ? App.db.ui.expanded[g.id] : true;
    const lessons = members.flatMap((s) => s.lessons), done = lessons.filter((l) => App.isDone(l.id)).length;
    const dur = lessons.reduce((t, l) => t + ((l.video && l.video.duration) || 0), 0);
    const pct = lessons.length ? Math.round((done / lessons.length) * 100) : 0;
    const t = h('strong', null, g.title);
    const head = h('div', { class: 'grp-h', role: 'button', tabindex: '0', 'aria-expanded': String(open),
      onclick: (e) => { if (e.target.closest('.sec-tools, .rn-btn, .rn-input')) return; toggle(); },
      onkeydown: (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target === head) { e.preventDefault(); toggle(); } } },
      h('div', { class: 'grp-t' }, h('span', { class: 'sec-name' }, t, rnBtn('Rename ' + L.group.toLowerCase(), () => App.inlineRename(t, g.title, (v) => { g.title = v; App.save(); App.refresh(); }))),
        h('span', { class: 'muted' }, [App.plural(members.length, L.section.toLowerCase()), App.plural(lessons.length, 'lesson'), App.fmtTotal(dur)].filter(Boolean).join(' · '))),
      h('div', { class: 'sec-r' }, h('span', { class: 'grp-prog' }, h('span', { class: 'bar thin' }, h('i', { style: { width: pct + '%' } })), h('span', { class: 'sec-done' + (done === lessons.length && lessons.length ? ' all' : '') }, `${pct}%`)),
        App.ui.edit ? h('span', { class: 'sec-tools' }, (() => { const b = h('button', { class: 'icon-btn sm', title: L.group + ' options', 'aria-label': L.group + ' options', onclick: () => groupMenu(b, c, g, members) }, ic('more')); return b; })()) : null,
        h('span', { class: 'chev' }, ic('chevron-down'))));
    const el = h('section', { class: 'grp' + (open ? ' open' : ''), 'data-id': g.id }, head, h('div', { class: 'grp-body' }, h('div', { class: 'grp-inner' }, ...kids)));
    function toggle() { const o = !el.classList.contains('open'); el.classList.toggle('open', o); head.setAttribute('aria-expanded', String(o)); App.db.ui.expanded[g.id] = o; App.save(); }
    return el;
  }

  function addLesson(c, s) {
    const l = App.newLesson('New lesson'); s.lessons.push(l); App.db.ui.expanded[s.id] = true; App.save();
    App.ui.pendingEdit = l.id;
    App.go(`#/c/${c.id}/l/${l.id}`);
  }
  async function renameLesson(c, l) { const t = await App.prompt('Rename lesson', { value: l.title }); if (t) { l.title = t; App.save(); App.refresh(); } }
  function lessonMenu(anchor, c, s, l) {
    const i = s.lessons.indexOf(l);
    App.menu(anchor, [
      { label: 'Edit lesson', icon: 'pencil', onClick: () => { App.ui.pendingEdit = l.id; App.go(`#/c/${c.id}/l/${l.id}`); } },
      { label: 'Rename', icon: 'type', onClick: () => renameLesson(c, l) },
      { label: 'Move to…', icon: 'arrows', onClick: () => App.openMove(c, [l.id]) },
      { label: 'Move earlier', icon: 'arrow-up', onClick: () => { if (i > 0) { App.moveItem(s.lessons, i, i - 1); App.save(); App.refresh(); } } },
      { label: 'Move later', icon: 'arrow-down', onClick: () => { if (i < s.lessons.length - 1) { App.moveItem(s.lessons, i, i + 1); App.save(); App.refresh(); } } },
      { label: 'Start a new ' + App.layoutOf(c).section.toLowerCase() + ' from here', icon: 'scissors', onClick: () => insertSection(c, 0, { splitFrom: { s, i } }) },
      '-',
      { label: 'Delete lesson', icon: 'trash', danger: true, onClick: async () => { if (await App.confirm(`Delete “${l.title}”?`, { danger: true, okLabel: 'Delete' })) { s.lessons.splice(i, 1); App.removeLessonData(l); App.save(); App.refresh(); } } },
    ]);
  }
  function sectionMenu(anchor, c, s) {
    const i = c.sections.indexOf(s);
    App.menu(anchor, [
      { label: 'Rename ' + App.layoutOf(c).section.toLowerCase(), icon: 'pencil', onClick: async () => { const t = await App.prompt('Rename section', { value: s.title }); if (t) { s.title = t; App.save(); App.refresh(); } } },
      { label: 'Add lesson', icon: 'plus', onClick: () => addLesson(c, s) },
      { label: 'Import videos here', icon: 'upload', onClick: () => App.openImport({ courseId: c.id, sectionId: s.id }) },
      '-',
      { label: 'Add a ' + App.layoutOf(c).section.toLowerCase() + ' above', icon: 'plus', onClick: () => insertSection(c, i, { group: s.group || null }) },
      { label: 'Add a ' + App.layoutOf(c).section.toLowerCase() + ' below', icon: 'plus', onClick: () => insertSection(c, i + 1, { group: s.group || null }) },
      { label: s.group ? 'Change ' + App.layoutOf(c).group.toLowerCase() + '…' : 'Put in a ' + App.layoutOf(c).group.toLowerCase() + '…', icon: 'layers', onClick: () => App.openGroup(c, [s.id]) },
      '-',
      { label: 'Move to…', icon: 'arrows', onClick: () => openMoveSection(c, s) },
      { label: 'Move up', icon: 'arrow-up', onClick: () => { if (i > 0) { App.moveItem(c.sections, i, i - 1); App.save(); App.refresh(); } } },
      { label: 'Move down', icon: 'arrow-down', onClick: () => { if (i < c.sections.length - 1) { App.moveItem(c.sections, i, i + 1); App.save(); App.refresh(); } } },
      '-',
      { label: 'Delete ' + App.layoutOf(c).section.toLowerCase(), icon: 'trash', danger: true, onClick: async () => { if (await App.confirm(`Delete “${s.title}” and its ${App.plural(s.lessons.length, 'lesson')}?`, { danger: true, okLabel: 'Delete section' })) { s.lessons.forEach(App.removeLessonData); c.sections.splice(i, 1); App.save(); App.refresh(); } } },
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
      h('span', { class: 'lr-main' }, (() => { const t = h('span', { class: 'lr-t' }, l.title || 'Untitled'); return h('span', { class: 'lr-tr' }, t, rnBtn('Rename lesson', () => App.inlineRename(t, l.title, (v) => { l.title = v; App.save(); App.refresh(); }))); })(), h('small', { class: 'lr-m' }, ic(l.video ? 'video' : 'file-text'), meta)),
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
    const card = h('a', { class: 'lcard' + (done ? ' done' : ''), href: `#/c/${c.id}/l/${l.id}`, 'data-id': l.id, draggable: App.ui.edit ? undefined : 'false' }, thumb, h('div', { class: 'lmeta' }, status, (() => { const t = h('span', { class: 'lt-text' }, l.title || 'Untitled'); const w = h('div', { class: 'ltitle' }, t, rnBtn('Rename lesson', () => App.inlineRename(t, l.title, (v) => { l.title = v; App.save(); App.refresh(); }))); return w; })()));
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
      onclick: (e) => { if (e.target.closest('.sec-tools, .rn-btn, .rn-input')) return; toggle(); }, onkeydown: (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target === head) { e.preventDefault(); toggle(); } } },
      App.ui.edit ? h('span', { class: 'grip', title: 'Drag to reorder' }, ic('grip')) : null,
      key === 'som' ? h('span', { class: 'sec-num' }, String(si + 1).padStart(2, '0')) : null,
      h('div', { class: 'sec-t' }, (() => { const t = h('strong', null, s.title); return h('span', { class: 'sec-name' }, t, rnBtn('Rename ' + L.section.toLowerCase(), () => App.inlineRename(t, s.title, (v) => { s.title = v; App.save(); App.refresh(); }))); })(), h('span', { class: 'muted' }, [App.plural(s.lessons.length, 'lesson'), App.fmtTotal(dur)].filter(Boolean).join(' · '))),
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
    App.fixGroups(c);
    const st = App.stats(c), next = App.nextUp(c);
    const openIds = new Set(next ? [next.s.id] : c.sections[0] ? [c.sections[0].id] : []);
    const back = App.ui.lastLesson && App.ui.lastLesson.cid === c.id ? App.ui.lastLesson.lid : null;
    if (back) { // coming back from a lesson: make sure its section (and group) is open, then scroll to it after the page is built
      delete App.ui.lastLesson;
      const sec = c.sections.find((x) => x.lessons.some((l) => l.id === back));
      if (sec) { App.db.ui.expanded[sec.id] = true; if (sec.group) App.db.ui.expanded[sec.group] = true; }
      setTimeout(() => {
        const el = document.querySelector(`.lcard[data-id="${back}"], .lrow[data-id="${back}"]`);
        if (!el) return;
        el.scrollIntoView({ block: 'center' }); el.classList.add('just-left');
        setTimeout(() => el.classList.remove('just-left'), 2200);
      }, 30);
    }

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
          c.sections.some((x) => x.lessons.length) ? h('button', { class: 'btn sm', onclick: () => App.openMove(c) }, ic('arrows'), 'Move lessons') : null,
          c.sections.length > 1 ? h('button', { class: 'btn sm', onclick: () => App.openGroup(c) }, ic('layers'), 'Group ' + App.layoutOf(c).sections.toLowerCase()) : null,
          h('button', { class: 'btn sm', onclick: async () => { const t = await App.prompt('New ' + App.layoutOf(c).section.toLowerCase(), { placeholder: 'e.g. Week 2 – Foundations' }); if (t) { const s = App.newSection(t); c.sections.push(s); App.db.ui.expanded[s.id] = true; App.save(); App.refresh(); } } }, ic('plus'), App.layoutOf(c).section),
          h('button', { class: 'btn sm', onclick: () => App.openCourseForm(c) }, ic('pencil'), 'Course settings'),
        ] : null));

    const gap = (i, gid) => { const g = h('div', { class: 'sec-gap' }, h('button', { class: 'sec-gap-btn', type: 'button', title: 'Add a ' + App.layoutOf(c).section.toLowerCase() + ' here', 'aria-label': 'Add a ' + App.layoutOf(c).section.toLowerCase() + ' here', onclick: () => insertSection(c, i, { group: gid || null }) }, ic('plus'), 'Add ' + App.layoutOf(c).section.toLowerCase() + ' here')); g.append(h('span', { class: 'sec-gap-drop' }, 'Drop here')); App.dropTarget(g, { accept: ['section'], into: true, onDrop: (d) => moveSectionTo(c, d.id, i, gid) }); return g; };
    const list = h('div', { class: 'secs' });
    const items = [];
    c.sections.forEach((s, i) => {
      const g = s.group && c.groups.find((x) => x.id === s.group);
      if (g) { let it = items.find((x) => x.g === g); if (!it) items.push(it = { g, secs: [] }); it.secs.push({ s, i }); } else items.push({ secs: [{ s, i }] });
    });
    items.forEach((it) => {
      const first = it.secs[0].i, last = it.secs[it.secs.length - 1].i;
      if (App.ui.edit) list.append(gap(first));
      if (!it.g) { list.append(sectionEl(c, it.secs[0].s, first, openIds)); return; }
      const kids = [];
      if (App.ui.edit) kids.push(gap(first, it.g.id));
      it.secs.forEach(({ s, i }, k) => { if (App.ui.edit && k > 0) kids.push(gap(i, it.g.id)); kids.push(sectionEl(c, s, i, openIds)); });
      if (App.ui.edit) kids.push(gap(last + 1, it.g.id));
      list.append(groupEl(c, it.g, it.secs.map((x) => x.s), kids));
    });
    if (App.ui.edit && c.sections.length) list.append(gap(c.sections.length));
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
    App.fixGroups(c);
    const flat = App.flat(c), idx = flat.findIndex((x) => x.l.id === lid);
    if (idx < 0) return notFound('That lesson doesn’t exist.');
    const { l, s } = flat[idx];
    App.ui.lastLesson = { cid: c.id, lid: l.id };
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
        h('div', { class: 'ol-list' }, c.sections.flatMap((sec, si) => {
          const grp = sec.group && (si === 0 || c.sections[si - 1].group !== sec.group) ? (c.groups || []).find((g) => g.id === sec.group) : null;
          const grpEl = grp ? h('div', { class: 'ol-grp' }, grp.title) : null;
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
                (() => { const t = h('span', { class: 'ol-t' }, x.title || 'Untitled'); return h('span', { class: 'ol-tw' }, t, rnBtn('Rename lesson', () => App.inlineRename(t, x.title, (v) => { x.title = v; App.save(); if (x.id === l.id) App.refresh(); else refreshOutline(); }))); })(), x.video && x.video.duration ? h('small', null, App.fmtDur(x.video.duration)) : null);
            })));
          return [grpEl, box].filter(Boolean);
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
    async function linkVideoFile(m) {
      let picked;
      try { picked = await App.pickVideoPaths(); } catch (e) { return App.toast(e.message, { type: 'error' }); }
      if (!picked.length) return;
      if (m) m.close();
      try { await App.linkVideo(l, picked[0]); App.toast('Linked. The video plays from where it is on your PC.', { type: 'success' }); }
      catch (e) { App.toast(e.message, { type: 'error' }); }
      App.refresh();
    }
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
        const z = h('div', { class: 'stage drop', tabindex: '0', role: 'button', onclick: pickVideo, onkeydown: (e) => { if (e.key === 'Enter') pickVideo(); } }, h('div', { class: 'up-in' }, ic('upload'), h('strong', null, 'Add a video'), h('span', { class: 'muted' }, 'Click or drop a video file here. Leave empty for a text-only lesson.'), h('button', { class: 'btn sm', type: 'button', onclick: (e) => { e.stopPropagation(); linkVideoFile(); } }, ic('folder'), 'Link a file instead (no copy)')));
        z.addEventListener('dragover', (e) => { e.preventDefault(); z.classList.add('over'); });
        z.addEventListener('dragleave', () => z.classList.remove('over'));
        z.addEventListener('drop', (e) => { e.preventDefault(); z.classList.remove('over'); const f = [...e.dataTransfer.files].find((x) => x.type.startsWith('video/') || /\.(mp4|m4v|mov|webm|mkv)$/i.test(x.name)); if (f) { App.attachVideo(l, f).catch((err) => App.toast(err.message, { type: 'error' })).finally(() => App.refresh()); App.refresh(); } });
        return z;
      }
      const linked = !!l.video.path;
      vEl = h('video', { controls: true, preload: 'metadata', playsinline: true, poster: l.thumb ? App.mediaUrl(l.thumb) : undefined, src: linked ? undefined : App.mediaUrl(l.video.file) });
      const wrap = h('div', { class: 'stage' }, vEl);
      if (linked) {
        const missing = (why) => {
          vEl.remove();
          wrap.append(h('div', { class: 'v-err' }, ic('alert'), h('strong', null, 'Video file not found'),
            h('span', null, why || 'It isn’t at the saved location any more:'), h('code', { class: 'v-path' }, l.video.path),
            h('span', { class: 'muted' }, 'Put it back there (same folder and name) and reload, or point the lesson at the new location.'),
            h('div', { class: 'row wrap', style: { justifyContent: 'center' } },
              h('button', { class: 'btn sm primary', onclick: () => relocate() }, ic('video'), 'Locate file…'),
              h('button', { class: 'btn sm', onclick: () => { App.go('#/settings'); } }, ic('folder'), 'Find in a folder (Settings)'))));
        };
        const relocate = async () => {
          try { const p = await App.pickVideoPaths(); if (!p.length) return; await App.linkVideo(l, p[0]); App.toast('Video re-linked.', { type: 'success' }); App.refresh(); }
          catch (e) { App.toast(e.message, { type: 'error' }); }
        };
        App.registerLink(l.video.path, true).then((info) => {
          if (!info.exists) return missing();
          // the file may have been replaced by a compressed copy: keep size and duration current
          if (info.size !== l.video.size) { l.video.size = info.size; App.save(); }
          vEl.src = App.linkUrl(info);
        }).catch((e) => missing(e.message));
      }
      const pr = (App.db.progress[l.id] = App.db.progress[l.id] || {});
      vEl.addEventListener('loadedmetadata', () => {
        vEl.playbackRate = App.db.settings.rate || 1;
        if (vEl.duration && isFinite(vEl.duration) && (!l.video.duration || (linked && Math.abs(l.video.duration - vEl.duration) > 1))) { l.video.duration = Math.round(vEl.duration); App.save(); }
        if (pr.pos > 5 && pr.pos < vEl.duration - 10 && !App.ui.noResume) vEl.currentTime = pr.pos;
      });
      const rec = () => { if (vEl && vEl.currentTime > 0) { pr.pos = Math.floor(vEl.currentTime); pr.ts = Date.now(); App.save(); } };
      vEl.addEventListener('timeupdate', App.throttle(() => {
        rec();
        if (App.db.settings.autoComplete && vEl.duration && vEl.currentTime / vEl.duration > 0.9 && !App.isDone(l.id)) { App.setDone(l.id, true); syncDone(); }
      }, 4000));
      vEl.addEventListener('pause', rec);
      // Volume is one global setting. We apply it whenever the player (re)loads, and only save changes the viewer makes.
      const wantVol = () => { const v = App.db.settings.volume; return typeof v === 'number' ? Math.min(1, Math.max(0, v)) : 0.75; };
      let applying = 0;
      const applyVol = () => { applying = Date.now(); if (Math.abs(vEl.volume - wantVol()) > 0.001) vEl.volume = wantVol(); if (vEl.muted !== !!App.db.settings.muted) vEl.muted = !!App.db.settings.muted; };
      applyVol();
      vEl.addEventListener('loadstart', applyVol); vEl.addEventListener('loadedmetadata', applyVol); vEl.addEventListener('canplay', applyVol); vEl.addEventListener('play', applyVol, { once: true });
      vEl.addEventListener('volumechange', () => {
        if (Date.now() - applying < 400) return; // echo of our own change
        App.db.settings.volume = Math.round(vEl.volume * 100) / 100; App.db.settings.muted = vEl.muted;
        App.save();
      });
      vEl.addEventListener('ratechange', () => { App.db.settings.rate = vEl.playbackRate; App.save(); });
      vEl.addEventListener('error', () => { if (wrap.querySelector('.v-err')) return; wrap.append(h('div', { class: 'v-err' }, ic('alert'), h('strong', null, 'This video can’t be played'), h('span', null, 'Your browser couldn’t decode it. Convert it to MP4 (H.264 + AAC) and re-upload.'))); });
      vEl.addEventListener('ended', () => {
        pr.pos = 0; if (!App.isDone(l.id)) { App.setDone(l.id, true); syncDone(); }
        if (App.db.settings.autoplayNext && next) {
          let n = 5;
          const ov = h('div', { class: 'upnext' }, h('div', null, h('small', null, 'Up next'), h('strong', null, next.l.title)), h('div', { class: 'row' },
            h('button', { class: 'btn primary sm', onclick: go }, ic('play'), h('span', { class: 'pn-lbl' }, `Play now (${n})`)), h('button', { class: 'btn sm', onclick: stop }, 'Cancel')));
          const t = setInterval(() => { if (App.db.settings.autoplayNext === false) return stop(); n--; if (n <= 0) go(); else ov.querySelector('.pn-lbl').textContent = `Play now (${n})`; }, 1000);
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
    const titleH = h('h1', { class: 'lesson-title' }, l.title);
    const titleWrap = h('div', { class: 'lt-name' }, titleH,
      h('button', { class: 'icon-btn sm rn-btn show', type: 'button', title: 'Rename this lesson', 'aria-label': 'Rename lesson', onclick: () => App.inlineRename(titleH, l.title, (v) => { l.title = v; App.save(); App.refresh(); }) }, ic('pencil')));
    const editBtn = h('button', { class: 'btn', type: 'button', onclick: () => openLessonEditor() }, ic('pencil'), 'Edit');
    const titleRow = h('div', { class: 'lt-row' }, h('div', { class: 'lt-t' }, titleWrap, l.video && l.video.duration ? h('p', { class: 'muted' }, ic('clock'), App.fmtDur(l.video.duration)) : null), h('div', { class: 'row' }, editBtn, doneBtn, navBtns));

    /* body: description (read-only here; editing happens in the popup) */
    const desc = h('div', { class: 'lesson-desc' });
    if (App.blocksHaveContent(l.blocks)) desc.append(App.renderBlocks(l.blocks));
    else if (!l.video) desc.append(h('p', { class: 'muted' }, 'This lesson has no content yet. ', h('a', { href: '#', onclick: (e) => { e.preventDefault(); openLessonEditor(); } }, 'Add some'), '.'));

    /* the lesson editor: a popup, so closing it drops you right back where you were */
    function openLessonEditor() {
      if (vEl) vEl.pause();
      let changed = false, gone = false, m;
      const touch = () => { changed = true; App.save(); };
      const titleIn = h('input', { class: 'input', value: l.title, placeholder: 'Lesson title', 'aria-label': 'Lesson title', oninput: (e) => { l.title = e.target.value; touch(); } });
      const secSel = h('select', { class: 'input', 'aria-label': 'Section', onchange: (e) => { changed = true; moveLesson(c, l.id, e.target.value, null); } },
        c.sections.map((x) => h('option', { value: x.id, selected: x.id === s.id || undefined }, x.title)));
      const videoBox = h('div', { class: 'ep-box' });
      const thumbInput = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async (e) => { const f = e.target.files[0]; if (!f) return; try { const r = await App.upload(f); l.thumb = r.file; l.thumbCustom = true; touch(); App.toast('Thumbnail updated.', { type: 'success' }); } catch (err) { App.toast(err.message, { type: 'error' }); } } });
      const frameThumb = async () => {
        if (!vEl) return;
        try {
          const cv = document.createElement('canvas'); cv.width = 640; cv.height = 360; const ctx = cv.getContext('2d');
          const k = Math.max(640 / vEl.videoWidth, 360 / vEl.videoHeight);
          ctx.drawImage(vEl, (640 - vEl.videoWidth * k) / 2, (360 - vEl.videoHeight * k) / 2, vEl.videoWidth * k, vEl.videoHeight * k);
          const blob = await new Promise((r) => cv.toBlob(r, 'image/jpeg', 0.85));
          const r = await App.upload(blob, { name: 'thumb.jpg' }); l.thumb = r.file; l.thumbCustom = true; touch();
          App.toast('Thumbnail updated from the current frame.', { type: 'success' });
        } catch { App.toast('Couldn’t capture that frame.', { type: 'error' }); }
      };
      const paintVideo = () => {
        videoBox.replaceChildren();
        if (l.video) {
          videoBox.append(h('div', { class: 'ep-info' }, ic('video'), h('div', null, h('strong', null, l.video.name || 'Video'), h('small', { class: 'muted' }, [l.video.path ? 'Linked' : 'Uploaded', App.fmtBytes(l.video.size), l.video.duration ? App.fmtDur(l.video.duration) : ''].filter(Boolean).join(' · ')), l.video.path && h('small', { class: 'muted v-path-s' }, l.video.path))),
            h('div', { class: 'row wrap' },
              h('button', { class: 'btn sm', type: 'button', onclick: () => { m.close(); pickVideo(); } }, ic('refresh'), 'Replace video (upload)'),
              h('button', { class: 'btn sm', type: 'button', title: 'Play the file from where it already is on your PC, with no copy', onclick: () => linkVideoFile(m) }, ic('folder'), 'Link file…'),
              h('button', { class: 'btn sm', type: 'button', onclick: frameThumb }, ic('image'), 'Use current frame as thumbnail'),
              h('button', { class: 'btn sm', type: 'button', onclick: () => thumbInput.click() }, ic('upload'), 'Upload thumbnail'), thumbInput,
              h('button', { class: 'btn sm danger', type: 'button', onclick: async () => { if (await App.confirm('Remove the video from this lesson? The notes stay.', { danger: true, okLabel: 'Remove video' })) { l.video = null; if (!l.thumbCustom) l.thumb = null; delete (App.db.progress[l.id] || {}).pos; touch(); paintVideo(); } } }, ic('trash'), 'Remove video')));
        } else {
          videoBox.append(h('div', { class: 'ep-info' }, ic('file-text'), h('div', null, h('strong', null, 'Text-only lesson'), h('small', { class: 'muted' }, 'No video attached.'))),
            h('div', { class: 'row wrap' }, h('button', { class: 'btn sm', type: 'button', onclick: () => { m.close(); pickVideo(); } }, ic('upload'), 'Upload a video'), h('button', { class: 'btn sm', type: 'button', title: 'Play the file from where it already is on your PC, with no copy', onclick: () => linkVideoFile(m) }, ic('folder'), 'Link file…')));
        }
      };
      paintVideo();
      const body = h('div', { class: 'le' },
        h('label', { class: 'field' }, h('span', null, 'Title'), titleIn),
        h('div', { class: 'le-two' },
          h('label', { class: 'field' }, h('span', null, App.layoutOf(c).section), secSel),
          h('div', { class: 'field' }, h('span', null, 'Order'), h('button', { class: 'btn', type: 'button', onclick: () => { m.close(); App.openMove(c, [l.id]); } }, ic('arrows'), 'Move to…'))),
        h('div', { class: 'field' }, h('span', null, 'Video'), videoBox),
        App.blocksEditor(l, { onChange: touch, label: 'Description, links & downloads' }));
      m = App.modal({ title: 'Edit lesson', subtitle: 'Changes save as you type. Close this when you’re done.', wide: true, className: 'lesson-modal', body,
        actions: [{ label: 'Delete lesson', danger: true, left: true, icon: 'trash', onClick: async () => { if (await App.confirm(`Delete “${l.title}”? This can’t be undone.`, { danger: true, okLabel: 'Delete lesson' })) { gone = true; s.lessons.splice(s.lessons.indexOf(l), 1); App.removeLessonData(l); App.save(); App.go('#/c/' + c.id); } else return false; } },
          { label: 'Done', primary: true }],
        onClose: () => { if (changed && !gone) App.refresh(); } });
    }

    const pn = h('div', { class: 'pn' },
      prev ? h('a', { class: 'pn-card', href: `#/c/${c.id}/l/${prev.l.id}` }, ic('arrow-left'), h('div', null, h('small', null, 'Previous'), h('strong', null, prev.l.title))) : h('span'),
      next ? h('a', { class: 'pn-card next', href: `#/c/${c.id}/l/${next.l.id}` }, h('div', null, h('small', null, 'Next'), h('strong', null, next.l.title)), ic('arrow-right')) : h('span'));

    paintDone();
    const autoSw = h('label', { class: 'switch autoplay-sw', title: 'When a video ends, start the next lesson automatically' },
      h('input', { type: 'checkbox', checked: App.db.settings.autoplayNext !== false, onchange: (e) => { App.db.settings.autoplayNext = e.target.checked; App.save(); App.toast(e.target.checked ? 'Autoplay on: the next lesson starts when this one ends.' : 'Autoplay off: you’ll stay on the lesson when it ends.'); } }), h('i'), h('span', null, 'Autoplay next'));
    const completeBar = h('div', { class: 'complete-bar' }, pbar, h('div', { class: 'row' }, next ? autoSw : null, doneBtn2, nextBtn2));
    mainEl.append(...[topbar, stage, titleRow, desc, completeBar, pn].filter(Boolean));
    layout.append(outline, mainEl, h('div', { class: 'ol-scrim', onclick: () => toggleOutline(false) }));

    /* keyboard shortcuts */
    const onKey = (e) => {
      if ((App._modals && App._modals.length) || e.target.closest('input,textarea,select,[contenteditable]') || e.metaKey || e.ctrlKey || e.altKey) return;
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
    if (App.ui.pendingEdit === l.id) { App.ui.pendingEdit = null; setTimeout(openLessonEditor, 60); }
    App.onLeave(() => { document.removeEventListener('keydown', onKey); if (vEl && vEl.currentTime > 0 && App.db.progress[l.id] && !App.isDone(l.id)) { App.db.progress[l.id].pos = Math.floor(vEl.currentTime); App.save(); } });
    return layout;
  };
})();
