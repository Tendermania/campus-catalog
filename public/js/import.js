/* Bulk import (videos + text notes) with automatic organization, and "Auto-organize" for existing courses. */
(function () {
  'use strict';
  const { h, ic } = App;
  const VIDEO_EXT = /\.(mp4|m4v|mov|webm|mkv|ogv)$/i;
  const TEXT_EXT = /\.(txt|md|markdown)$/i;
  const stem = (n) => n.replace(/\.[^.]+$/, '');
  const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

  /* ---------- naming + grouping logic ---------- */
  function cleanTitle(base) {
    let t = base.trim();
    if (!/\s/.test(t) && /[-_.]/.test(t)) t = t.replace(/[-_.]+/g, ' ');
    t = t.replace(/_+/g, ' ').replace(/\s+/g, ' ').trim();
    t = t.replace(/^\d{1,3}\s*[-–—._)]\s*(?=\S)/, '');
    if (t && t === t.toLowerCase()) t = cap(t);
    return t || base;
  }
  function parseName(name) {
    let m = /^(week|module|section|chapter|unit|part|day|lesson block)[\s_-]*0*(\d+)\s*[-–—_.:|]*\s*(.*)$/i.exec(name);
    if (m) return { sec: cap(m[1].toLowerCase()) + ' ' + m[2], rest: m[3] || '' };
    m = /^0*(\d{1,2})[.\-_]0*(\d{1,3})[\s._-]+(.+)$/.exec(name);
    if (m) return { sec: 'Section ' + m[1], rest: m[3] };
    return null;
  }
  // items: [{ raw, title, dir }] already in order → [{ title, items }]
  function group(items, mode, n = 8, fallback = 'Lessons') {
    if (!items.length) return [];
    if (mode === 'auto') {
      if (items.some((i) => i.dir)) mode = 'folders';
      else if (items.filter((i) => parseName(i.raw)).length >= Math.max(2, items.length / 2)) mode = 'prefix';
      else mode = 'single';
    }
    const groups = [];
    if (mode === 'folders') {
      const map = new Map();
      for (const it of items) {
        const key = it.dir || '';
        if (!map.has(key)) { const g = { title: key ? cleanTitle(key) : fallback, items: [] }; map.set(key, g); groups.push(g); }
        map.get(key).items.push(it);
      }
    } else if (mode === 'prefix') {
      let cur = null;
      for (const it of items) {
        const p = parseName(it.raw);
        if (p) {
          if (!cur || cur._key !== p.sec) { cur = { title: p.sec, items: [], _key: p.sec }; groups.push(cur); }
          if (p.rest) it.title = cleanTitle(p.rest);
        } else if (!cur) { cur = { title: fallback, items: [], _key: '_' }; groups.push(cur); }
        cur.items.push(it);
      }
    } else if (mode === 'every') {
      const k = Math.max(1, n | 0);
      for (let i = 0; i < items.length; i += k) groups.push({ title: `Section ${groups.length + 1}`, items: items.slice(i, i + k) });
    } else groups.push({ title: fallback, items: items.slice() });
    return groups;
  }
  async function aiGroup(items) {
    const list = items.map((it, i) => `${i}. ${it.raw}${it.snippet ? '  —  ' + it.snippet : ''}`).join('\n');
    const j = await App.ai.json([
      { role: 'system', content: 'You organize online course material. Reply with ONLY a JSON object. No prose, no code fences.' },
      { role: 'user', content: `These ${items.length} course lessons are listed in their current order as "index. file name — optional start of the lesson notes":\n\n${list}\n\nGroup them into logical sections (modules or weeks), keeping the original order. Give each section a short title and each lesson a clean human-readable title (remove file-name junk, keep the real meaning, do not invent topics).\nReturn exactly: {"sections":[{"title":"...","lessons":[{"i":0,"title":"..."}]}]}` },
    ]);
    if (!j || !Array.isArray(j.sections)) throw new Error('The AI reply had no sections. Try again.');
    const seen = new Set(), groups = [];
    for (const s of j.sections) {
      const g = { title: String(s.title || 'Section').trim().slice(0, 80), items: [] };
      for (const l of s.lessons || []) {
        const i = Number(l.i);
        if (!Number.isInteger(i) || i < 0 || i >= items.length || seen.has(i)) continue;
        seen.add(i); items[i].title = String(l.title || items[i].title).trim().slice(0, 120) || items[i].title; g.items.push(items[i]);
      }
      if (g.items.length) groups.push(g);
    }
    if (!groups.length) throw new Error('The AI did not return usable sections.');
    items.forEach((it, i) => { if (!seen.has(i)) groups[groups.length - 1].items.push(it); });
    return groups;
  }
  App.organize = { group, aiGroup, cleanTitle, parseName };

  const MODES = [['auto', 'Auto-detect (recommended)'], ['folders', 'By folder'], ['prefix', 'By “Week 1 – …” / “1.2 …” in names'], ['every', 'Every N lessons'], ['single', 'One section']];

  /* ---------- dropped files / folders ---------- */
  async function readEntries(entry, out) {
    if (entry.isFile) { const f = await new Promise((res) => entry.file(res, () => res(null))); if (f) out.push({ file: f, rel: entry.fullPath.replace(/^\//, '') }); }
    else if (entry.isDirectory) {
      const rd = entry.createReader(); let batch;
      do { batch = await new Promise((res) => rd.readEntries(res, () => res([]))); for (const e of batch) await readEntries(e, out); } while (batch.length);
    }
  }
  async function collectDropped(dt) {
    const out = [];
    const items = [...(dt.items || [])].map((i) => (i.webkitGetAsEntry ? i.webkitGetAsEntry() : null));
    if (items.length && items.every(Boolean)) for (const e of items) await readEntries(e, out);
    else for (const f of dt.files) out.push({ file: f, rel: f.webkitRelativePath || f.name });
    return out;
  }

  /* ---------- import dialog ---------- */
  App.openImport = ({ courseId = null, sectionId = null } = {}) => {
    const course = courseId ? App.course(courseId) : null;
    const targetSection = course && sectionId ? course.sections.find((s) => s.id === sectionId) : null;
    const flat = !!targetSection;
    const st = { provided: [], plan: [], mode: 'auto', n: 8, smart: true, courseTitle: '', layout: '', ignored: 0, busy: false, textsOpen: false, root: '' };
    let body, modal, nameInput = null;

    const videos = () => st.provided.filter((e) => e.isVideo);
    const texts = () => st.provided.filter((e) => !e.isVideo);

    async function addFiles(list) {
      let added = 0;
      for (const { file, rel } of list) {
        const isVideo = VIDEO_EXT.test(file.name) || (file.type || '').startsWith('video/');
        const isText = TEXT_EXT.test(file.name);
        if (!isVideo && !isText) { st.ignored++; continue; }
        if (st.provided.some((e) => e.rel === rel && e.file.size === file.size)) continue;
        const parts = rel.split('/');
        const e = { id: App.uid('f_'), file, name: file.name, rel, isVideo, dir: parts.length > 2 ? parts.slice(1, -1).join(' / ') : '', root: parts.length > 1 ? parts[0] : '' };
        if (isText) { try { e.content = await file.text(); } catch { e.content = ''; } }
        st.provided.push(e); added++;
      }
      if (!st.root) st.root = (videos().find((v) => v.root) || {}).root || '';
      if (added || st.ignored) { buildPlan(); paint(); }
    }

    // Linked entries come from the OS picker / folder scan: we keep only the path, nothing is copied.
    function addLinked(list) {
      let added = 0;
      for (const f of list) {
        const isVideo = f.kind === 'video';
        if (st.provided.some((e) => e.linkPath === f.path)) continue;
        const parts = f.rel.split('/');
        st.provided.push({ id: App.uid('f_'), file: { name: f.name, size: f.size }, name: f.name, rel: f.rel, isVideo, linkPath: isVideo ? f.path : null, content: f.content || '', dir: parts.length > 2 ? parts.slice(1, -1).join(' / ') : '', root: parts.length > 1 ? parts[0] : '' });
        added++;
      }
      if (!st.root) st.root = (videos().find((v) => v.root) || {}).root || '';
      if (added) { buildPlan(); paint(); }
    }
    async function linkFiles() {
      try { const p = await App.pickVideoPaths(); if (!p.length) return; addLinked(p.map((x) => ({ kind: 'video', path: x.path, name: x.name, rel: x.name, size: 0 }))); await fillSizes(); }
      catch (e) { App.toast(e.message, { type: 'error' }); }
    }
    async function linkFolder() {
      try {
        const dirp = await App.pickFolderPath(); if (!dirp) return;
        const r = await fetch('/api/scan-folder', { method: 'POST', body: JSON.stringify({ path: dirp }) }); const j = await r.json();
        if (!r.ok) throw new Error(j.error || 'Could not read that folder');
        if (!j.files.some((f) => f.kind === 'video')) return App.toast('No videos found in that folder.', { type: 'error' });
        addLinked(j.files);
        if (j.truncated) App.toast('Very large folder: only the first 3000 files were read.');
      } catch (e) { App.toast(e.message, { type: 'error' }); }
    }
    async function fillSizes() { // sizes for individually picked files
      const need = st.provided.filter((e) => e.linkPath && !e.file.size);
      if (!need.length) return;
      try { const r = await (await fetch('/api/link-check', { method: 'POST', body: JSON.stringify({ paths: need.map((e) => e.linkPath) }) })).json(); need.forEach((e) => { const x = r.results[e.linkPath]; if (x) e.file.size = x.size; }); paint(); } catch {}
    }

    function firstLine(t) { const l = (t || '').split('\n').map((x) => x.trim()).find(Boolean) || ''; return l.length <= 60 ? l.replace(/^#+\s*/, '') : ''; }
    function snippet(t) { return (t || '').replace(/\s+/g, ' ').trim().slice(0, 70); }

    function buildPlan() {
      const vids = videos();
      const attach = new Map(vids.map((v) => [v.id, []]));
      const paired = new Set();
      let last = null;
      for (const e of st.provided) {
        if (e.isVideo) { last = e; continue; }
        const m = vids.find((v) => norm(stem(v.name)) === norm(stem(e.name)));
        if (m) { attach.get(m.id).push(e); paired.add(e.id); }
        else if (last && !attach.get(last.id).length) { attach.get(last.id).push(e); paired.add(e.id); }
      }
      const sorted = vids.slice().sort((a, b) => App.natCmp((a.dir ? a.dir + '/' : '') + a.name, (b.dir ? b.dir + '/' : '') + b.name));
      const items = sorted.map((v) => ({ raw: stem(v.name), title: cleanTitle(stem(v.name)), dir: v.dir, video: v, texts: attach.get(v.id), snippet: snippet((attach.get(v.id)[0] || {}).content) }));
      const fallback = st.root ? cleanTitle(st.root) : 'Lessons';
      const groups = flat ? [{ title: '', items }] : group(items, st.mode, st.n, fallback);
      fillPlan(groups);
      // text files nobody claimed become their own text-only lessons
      for (const t of texts()) if (!paired.has(t.id)) st.plan.push(textRow(t));
      normalize();
    }
    function textRow(t) { return { kind: 'lesson', id: App.uid('r_'), title: firstLine(t.content) || cleanTitle(stem(t.name)), video: null, texts: [t] }; }
    function fillPlan(groups) {
      st.plan = [];
      for (const g of groups) {
        if (!flat) st.plan.push({ kind: 'section', id: App.uid('r_'), title: g.title });
        for (const it of g.items) st.plan.push({ kind: 'lesson', id: App.uid('r_'), title: it.title, video: it.video, texts: it.texts || [] });
      }
    }
    function normalize() {
      if (flat) { st.plan = st.plan.filter((r) => r.kind === 'lesson'); return; }
      if (st.plan.length && st.plan[0].kind !== 'section') st.plan.unshift({ kind: 'section', id: App.uid('r_'), title: st.root ? cleanTitle(st.root) : 'Lessons' });
    }
    const lessonRows = () => st.plan.filter((r) => r.kind === 'lesson');

    function textTarget(t) { const r = lessonRows().find((x) => x.texts.includes(t)); return r ? (r.video ? r.id : '__new') : '__skip'; }
    function moveText(t, target) {
      lessonRows().forEach((r) => { r.texts = r.texts.filter((x) => x !== t); });
      st.plan = st.plan.filter((r) => !(r.kind === 'lesson' && !r.video && !r.texts.length));
      if (target === '__new') st.plan.push(textRow(t));
      else if (target !== '__skip') { const r = st.plan.find((x) => x.id === target); if (r) r.texts.push(t); }
      normalize();
    }

    function swap(i, d) { const j = i + d; if (j < 0 || j >= st.plan.length) return; App.moveItem(st.plan, i, j); normalize(); paint(); }

    /* ----- painting ----- */
    function dropzone(compact) {
      const input = h('input', { type: 'file', multiple: true, accept: 'video/*,.mp4,.m4v,.mov,.webm,.mkv,.txt,.md', hidden: true, onchange: (e) => { addFiles([...e.target.files].map((f) => ({ file: f, rel: f.name }))); e.target.value = ''; } });
      const dir = h('input', { type: 'file', webkitdirectory: true, hidden: true, onchange: (e) => { addFiles([...e.target.files].map((f) => ({ file: f, rel: f.webkitRelativePath || f.name }))); e.target.value = ''; } });
      return h('div', { class: 'dz' + (compact ? ' compact' : '') },
        h('span', { class: 'dz-ico' }, ic('upload')),
        h('div', { class: 'dz-t' }, h('strong', null, compact ? 'Add more files' : 'Drop videos and notes here'), !compact && h('span', { class: 'muted' }, 'Video files plus optional .txt notes. Folders work too — sub-folders become sections.')),
        h('div', { class: 'dz-b' }, h('button', { class: 'btn sm', type: 'button', onclick: () => input.click() }, ic('video'), 'Choose files'), h('button', { class: 'btn sm', type: 'button', onclick: () => dir.click() }, ic('folder'), 'Choose folder'), h('button', { class: 'btn sm', type: 'button', title: 'Keep the videos where they are on your PC. Nothing is copied, so you can compress or replace them later and they keep working.', onclick: linkFiles }, ic('link'), 'Link videos in place…'), h('button', { class: 'btn sm', type: 'button', title: 'Keep a whole folder where it is on your PC. Nothing is copied.', onclick: linkFolder }, ic('link'), 'Link a folder in place…'), input, dir));
    }

    function previewRow(r, i) {
      if (r.kind === 'section') {
        return h('div', { class: 'pv-sec' }, ic('layers'),
          h('input', { class: 'input bare', value: r.title, 'aria-label': 'Section title', oninput: (e) => { r.title = e.target.value; } }),
          h('span', { class: 'pv-actions' },
            h('button', { class: 'icon-btn sm', title: 'Move up', 'aria-label': 'Move section up', disabled: i === 0, onclick: () => swap(i, -1) }, ic('arrow-up')),
            h('button', { class: 'icon-btn sm', title: 'Remove this section heading (lessons join the one above)', 'aria-label': 'Remove section', onclick: () => { st.plan.splice(i, 1); normalize(); paint(); } }, ic('x'))));
      }
      const meta = r.video ? `${r.video.name} · ${App.fmtBytes(r.video.file.size)}` : 'Text lesson';
      return h('div', { class: 'pv-les' }, ic(r.video ? 'video' : 'file-text', 'pv-ico'),
        h('div', { class: 'pv-main' },
          h('input', { class: 'input bare', value: r.title, 'aria-label': 'Lesson title', oninput: (e) => { r.title = e.target.value; } }),
          h('div', { class: 'pv-meta' }, h('span', null, meta), ...r.texts.filter(() => r.video).map((t) => h('span', { class: 'chip' }, ic('file-text'), t.name)))),
        h('span', { class: 'pv-actions' },
          !flat && h('button', { class: 'icon-btn sm', title: 'Start a new section here', 'aria-label': 'Start a new section here', onclick: () => { st.plan.splice(i, 0, { kind: 'section', id: App.uid('r_'), title: 'New section' }); paint(); } }, ic('scissors')),
          h('button', { class: 'icon-btn sm', title: 'Move up', 'aria-label': 'Move up', disabled: i === 0, onclick: () => swap(i, -1) }, ic('arrow-up')),
          h('button', { class: 'icon-btn sm', title: 'Move down', 'aria-label': 'Move down', disabled: i === st.plan.length - 1, onclick: () => swap(i, 1) }, ic('arrow-down')),
          h('button', { class: 'icon-btn sm danger', title: 'Leave this out', 'aria-label': 'Remove from import', onclick: () => { const rm = st.plan.splice(i, 1)[0]; if (rm.video) st.provided = st.provided.filter((e) => e !== rm.video); rm.texts.forEach((t) => { if (!rm.video) st.provided = st.provided.filter((e) => e !== t); }); normalize(); paint(); } }, ic('x'))));
    }

    function textsPanel() {
      const ts = texts();
      if (!ts.length) return null;
      const opts = lessonRows().filter((r) => r.video);
      return h('details', { class: 'pv-texts', open: st.textsOpen || undefined, ontoggle: (e) => { st.textsOpen = e.target.open; } },
        h('summary', null, ic('file-text'), `Text notes (${ts.length})`, h('span', { class: 'muted' }, ' — choose which lesson each one belongs to')),
        ...ts.map((t) => h('div', { class: 'pv-trow' },
          h('div', { class: 'pv-tinfo' }, h('strong', null, t.name), h('small', { class: 'muted' }, snippet(t.content) || '(empty)')),
          h('select', { class: 'input sm', 'aria-label': 'Attach ' + t.name + ' to', onchange: (e) => { moveText(t, e.target.value); paint(); }, value: textTarget(t) },
            h('option', { value: '__new' }, 'Its own text lesson'),
            ...opts.map((r) => h('option', { value: r.id }, 'Notes for: ' + (r.title || r.video.name))),
            h('option', { value: '__skip' }, 'Skip this file')))));
    }

    async function aiName(btn) {
      if (!App.ai.ready()) return App.toast('Set up your AI connection in Settings first.', { type: 'error' });
      const rows = lessonRows().filter((r) => r.video);
      if (rows.length < 2) return App.toast('Add at least two videos first.', { type: 'error' });
      btn.disabled = true; const lbl = btn.lastChild.textContent; btn.lastChild.textContent = ' Thinking…';
      try {
        const items = rows.map((r) => ({ raw: stem(r.video.name), title: r.title, dir: '', video: r.video, texts: r.texts, snippet: snippet((r.texts[0] || {}).content) }));
        const groups = await aiGroup(items);
        fillPlan(flat ? [{ title: '', items: groups.flatMap((g) => g.items) }] : groups);
        for (const t of texts()) if (!lessonRows().some((r) => r.texts.includes(t))) st.plan.push(textRow(t));
        normalize(); paint(); App.toast('Sections and titles suggested by your AI. Edit anything you like.', { type: 'success' });
      } catch (e) { App.toast(e.message, { type: 'error' }); btn.disabled = false; btn.lastChild.textContent = lbl; }
    }

    function paint() {
      const hasFiles = st.provided.length > 0;
      const nLessons = lessonRows().length;
      body.replaceChildren();
      if (!hasFiles) {
        body.append(dropzone(false));
        if (st.ignored) body.append(h('p', { class: 'muted small' }, `${App.plural(st.ignored, 'file')} skipped — only video files and .txt / .md notes are imported.`));
        body.append(h('p', { class: 'muted small tip' }, ic('info'), 'Tip: select a video and its text file together. A text file with the same name as a video — or listed right after it — becomes that lesson’s description.'));
        syncButtons(); return;
      }
      body.append(dropzone(true));
      if (st.ignored) body.append(h('p', { class: 'muted small' }, `${App.plural(st.ignored, 'file')} skipped (not a video or text file).`));
      const opts = h('div', { class: 'imp-opts' });
      if (!course) {
        if (!st.courseTitle && st.root && !st.nameTouched) st.courseTitle = cleanTitle(st.root);
        opts.append(h('label', { class: 'field' }, h('span', null, 'Course name ', h('em', { class: 'req' }, '(required)')),
          nameInput = h('input', { class: 'input', placeholder: 'e.g. Freelance Framework', value: st.courseTitle, oninput: (e) => { st.courseTitle = e.target.value; st.nameTouched = true; e.target.classList.remove('invalid'); syncButtons(); } })));
      }
      if (!course) opts.append(h('label', { class: 'field' }, h('span', null, 'Course style'),
        h('select', { class: 'input', onchange: (e) => { st.layout = e.target.value; } }, ...Object.entries(App.LAYOUTS).map(([k, v]) => h('option', { value: k, selected: (st.layout || App.db.settings.layout) === k || undefined }, v.name)))));
      else opts.append(h('div', { class: 'field' }, h('span', null, 'Adding to'), h('div', { class: 'static' }, course.title + (targetSection ? ' › ' + targetSection.title : ''))));
      if (!flat) {
        opts.append(h('label', { class: 'field' }, h('span', null, 'Organize into sections'),
          h('select', { class: 'input', value: st.mode, onchange: (e) => { st.mode = e.target.value; buildPlan(); paint(); } }, ...MODES.map(([v, l]) => h('option', { value: v }, l)))));
        if (st.mode === 'every') opts.append(h('label', { class: 'field narrow' }, h('span', null, 'Lessons per section'), h('input', { class: 'input', type: 'number', min: 1, max: 99, value: st.n, onchange: (e) => { st.n = +e.target.value || 8; buildPlan(); paint(); } })));
      }
      body.append(opts);
      const tools = h('div', { class: 'imp-tools' },
        h('label', { class: 'switch' }, h('input', { type: 'checkbox', checked: st.smart, onchange: (e) => { st.smart = e.target.checked; } }), h('i'), h('span', null, 'Smart-format text notes (headings, lists, links)')),
        h('span', { class: 'sp' }),
        (() => { const b = h('button', { class: 'btn sm', type: 'button' }, ic('sparkles'), ' Suggest sections & titles with AI'); b.addEventListener('click', () => aiName(b)); return b; })());
      body.append(tools);
      body.append(h('div', { class: 'pv' }, ...st.plan.map(previewRow)));
      const tp = textsPanel(); if (tp) body.append(tp);
      syncButtons();
    }
    function syncButtons() {
      const n = lessonRows().length, b = modal.btns[1];
      b.lastChild.textContent = n ? `Import ${App.plural(n, 'lesson')}` : 'Import';
      b.disabled = !n;   // never disabled for a missing name: clicking explains what to fill in instead
      if (modal.hint) modal.hint.textContent = !n ? '' : (!course && !st.courseTitle.trim()) ? 'Give the course a name above, then click Import.' : 'Everything above can still be edited. Nothing uploads until you click Import.';
    }

    body = h('div', { class: 'imp' });
    modal = App.modal({
      title: flat ? `Add lessons to “${targetSection.title}”` : course ? 'Import videos' : 'Create a course from videos',
      subtitle: 'Upload videos and notes, and Campus Catalog builds the structure for you. You can fine-tune everything before importing.',
      wide: true, className: 'imp-modal', body,
      actions: [{ label: 'Cancel', ghost: true }, { label: 'Import', primary: true, icon: 'upload', onClick: () => { return startImport(); } }],
    });
    // whole-dialog drop target
    modal.el.addEventListener('dragover', (e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); modal.el.classList.add('dz-over'); } });
    modal.el.addEventListener('dragleave', (e) => { if (!modal.el.contains(e.relatedTarget)) modal.el.classList.remove('dz-over'); });
    modal.el.addEventListener('drop', async (e) => { if (!e.dataTransfer.types.includes('Files')) return; e.preventDefault(); modal.el.classList.remove('dz-over'); addFiles(await collectDropped(e.dataTransfer)); });
    paint();

    /* ----- run ----- */
    function blocksFor(texts, title) {
      const raw = texts.map((t) => (t.content || '').trim()).filter(Boolean).join('\n\n');
      return raw ? Fmt.toBlocks(raw, { smart: st.smart, title }) : [];
    }
    function startImport() {
      if (!course && !st.courseTitle.trim()) {
        if (nameInput) { nameInput.classList.add('invalid'); nameInput.scrollIntoView({ block: 'center', behavior: 'smooth' }); nameInput.focus(); }
        App.toast('Type a course name first, then click Import.', { type: 'error' });
        return false;
      }
      let c = course;
      if (!c) c = App.newCourse({ layout: st.layout, title: st.courseTitle.trim(), hue: [255, 200, 160, 20, 330, 45, 280][App.db.courses.length % 7] });
      const jobs = [];
      let cur = targetSection || null;
      const created = [];
      for (const r of st.plan) {
        if (r.kind === 'section') { cur = App.newSection(r.title.trim() || 'Section'); c.sections.push(cur); created.push(cur); continue; }
        if (!cur) { cur = App.newSection('Lessons'); c.sections.push(cur); created.push(cur); }
        const l = App.newLesson(r.title.trim() || 'Untitled lesson');
        l.blocks = blocksFor(r.texts, r.title);
        cur.lessons.push(l);
        if (r.video) jobs.push({ lesson: l, file: r.video.file, name: r.video.name, path: r.video.linkPath });
      }
      created.forEach((s) => { App.db.ui.expanded[s.id] = true; });
      App.save();
      if (!course) App.go('#/c/' + c.id); else App.refresh();
      if (jobs.length) uploadQueue(c, jobs); else App.toast('Imported.', { type: 'success' });
    }
  };

  /* ---------- upload queue + progress dialog ---------- */
  function uploadQueue(course, jobs) {
    let bg = false, cancelled = false, running = 0;
    const rows = jobs.map((j) => {
      const bar = h('i'); const status = h('span', { class: 'muted' }, 'Waiting');
      return { j, bar, status, el: h('div', { class: 'q-row' }, ic('video'), h('div', { class: 'q-main' }, h('div', { class: 'q-name' }, j.lesson.title), h('div', { class: 'bar thin' }, bar)), status) };
    });
    const sum = h('div', { class: 'q-sum' });
    const list = h('div', { class: 'q-list' }, rows.map((r) => r.el));
    const overallBar = h('i');
    const m = App.modal({ title: jobs.some((j) => !j.path) ? 'Uploading videos' : 'Adding videos', subtitle: 'Keep this tab open until it finishes. You can keep browsing in the meantime.', locked: true, wide: true,
      body: h('div', null, h('div', { class: 'bar' }, overallBar), sum, list),
      actions: [{ label: 'Run in background', ghost: true, onClick: () => { bg = true; } }, { label: 'Stop', danger: true, onClick: () => { cancelled = true; rows.forEach((r) => r.j.lesson._up && r.j.lesson._up.abort && r.j.lesson._up.abort()); return false; } }] });
    const failed = [];
    const onUp = (e) => {
      const r = rows.find((x) => x.j.lesson.id === e.detail.id); if (!r) return;
      const u = r.j.lesson._up;
      if (u) { r.bar.style.width = Math.round(u.pct * 100) + '%'; r.status.textContent = Math.round(u.pct * 100) + '%'; }
      update();
    };
    document.addEventListener('campus:upload', onUp);
    let doneN = 0;
    function update() {
      let tot = 0; rows.forEach((r) => { tot += r.j.done ? 1 : r.j.lesson._up ? r.j.lesson._up.pct : 0; });
      overallBar.style.width = Math.round((tot / rows.length) * 100) + '%';
      sum.textContent = `${doneN} of ${rows.length} uploaded` + (failed.length ? ` · ${failed.length} failed` : '');
    }
    update();
    (async () => {
      for (const r of rows) {
        if (cancelled) { r.status.textContent = 'Cancelled'; continue; }
        try { if (r.j.path) await App.linkVideo(r.j.lesson, { path: r.j.path, name: r.j.name }); else await App.attachVideo(r.j.lesson, r.j.file); r.j.done = true; r.bar.style.width = '100%'; r.status.textContent = 'Done'; r.el.classList.add('ok'); doneN++; }
        catch (e) { failed.push(r); r.status.textContent = e.message === 'Cancelled' ? 'Cancelled' : 'Failed'; r.el.classList.add('bad'); r.el.title = e.message; }
        update();
      }
      document.removeEventListener('campus:upload', onUp);
      App.save();
      const msg = failed.length ? `${doneN} uploaded, ${failed.length} didn’t finish. Open the lessons to add those videos again.` : `All ${doneN} videos uploaded.`;
      if (bg) { m.close(); App.toast(msg, { type: failed.length ? 'error' : 'success' }); App.refresh(); return; }
      m.el.querySelector('.modal-h h3').textContent = failed.length ? 'Finished with problems' : 'All done';
      m.el.querySelector('.modal-t .muted').textContent = msg;
      const f = m.el.querySelector('.modal-f'); f.replaceChildren(h('button', { class: 'btn primary', onclick: () => { m.close(); App.refresh(); } }, 'Close'));
      App.refresh();
    })();
  }

  /* ---------- auto-organize an existing course ---------- */
  App.openOrganize = (courseId) => {
    const c = App.course(courseId);
    const lessons = App.flat(c).map((x) => x.l);
    if (lessons.length < 2) return App.toast('Add a few lessons first.', { type: 'error' });
    const st = { mode: 'prefix', n: 8, rename: false, groups: null };
    const prev = h('div', { class: 'org-prev' });
    const mk = () => lessons.map((l) => ({ raw: l.title, title: l.title, dir: '', lesson: l, snippet: '' }));
    const compute = () => {
      const items = mk();
      st.groups = group(items, st.mode, st.n, 'Lessons');
      paint();
    };
    function paint() {
      prev.replaceChildren(...st.groups.map((g) => h('div', { class: 'org-sec' }, h('strong', null, g.title, h('span', { class: 'muted' }, ` · ${App.plural(g.items.length, 'lesson')}`)),
        h('ul', null, ...g.items.slice(0, 6).map((i) => h('li', null, st.rename ? i.title : i.lesson.title)), g.items.length > 6 ? h('li', { class: 'muted' }, `… and ${g.items.length - 6} more`) : null))));
    }
    const mode = h('select', { class: 'input', onchange: (e) => { st.mode = e.target.value; render(); compute(); } },
      h('option', { value: 'prefix' }, 'Detect from lesson titles (“Week 1 – …”, “1.2 …”)'), h('option', { value: 'every' }, 'Every N lessons'), h('option', { value: 'single' }, 'Everything in one section'));
    const nIn = h('input', { class: 'input', type: 'number', min: 1, max: 99, value: 8, onchange: (e) => { st.n = +e.target.value || 8; compute(); } });
    const nField = h('label', { class: 'field narrow' }, h('span', null, 'Lessons per section'), nIn);
    const render = () => { nField.style.display = st.mode === 'every' ? '' : 'none'; };
    const ren = h('label', { class: 'switch' }, h('input', { type: 'checkbox', onchange: (e) => { st.rename = e.target.checked; paint(); } }), h('i'), h('span', null, 'Also clean up lesson titles (removes “Week 1 –” prefixes)'));
    const aiBtn = h('button', { class: 'btn sm', type: 'button' }, ic('sparkles'), ' Suggest with AI');
    aiBtn.addEventListener('click', async () => {
      if (!App.ai.ready()) return App.toast('Set up your AI connection in Settings first.', { type: 'error' });
      aiBtn.disabled = true; aiBtn.lastChild.textContent = ' Thinking…';
      try { st.groups = await aiGroup(mk()); st.rename = true; ren.querySelector('input').checked = true; paint(); } catch (e) { App.toast(e.message, { type: 'error' }); }
      aiBtn.disabled = false; aiBtn.lastChild.textContent = ' Suggest with AI';
    });
    render(); compute();
    App.modal({ title: 'Auto-organize lessons', subtitle: 'Regroup the lessons you already have into sections. You can undo right after.', wide: true,
      body: h('div', null, h('div', { class: 'imp-opts' }, h('label', { class: 'field' }, h('span', null, 'Strategy'), mode), nField), h('div', { class: 'imp-tools' }, ren, h('span', { class: 'sp' }), aiBtn), prev),
      actions: [{ label: 'Cancel', ghost: true }, { label: 'Apply', primary: true, onClick: () => {
        const snapshot = JSON.parse(JSON.stringify(c.sections));
        c.sections = st.groups.map((g) => { const s = App.newSection(g.title); s.lessons = g.items.map((i) => { if (st.rename) i.lesson.title = i.title; return i.lesson; }); return s; });
        c.sections.forEach((s) => { App.db.ui.expanded[s.id] = true; });
        App.save(); App.refresh();
        App.toast('Lessons reorganized.', { type: 'success', action: { label: 'Undo', onClick: () => { c.sections = snapshot; App.save(); App.refresh(); } } });
      } }] });
  };
})();
