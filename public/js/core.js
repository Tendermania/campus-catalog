/* Core: DOM helper, icons, state + persistence, uploads, modals, menus, toasts, drag & drop, AI client */
(function () {
  'use strict';
  const App = (window.App = { db: null, ui: { edit: localStorage.getItem('campus.edit') === '1' }, views: {} });

  /* ---------- DOM helper ---------- */
  function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    let value;
    if (props) {
      for (const [k, v] of Object.entries(props)) {
        if (v == null || v === false) continue;
        if (k === 'class') el.className = v;
        else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
        else if (k === 'html') el.innerHTML = v;
        else if (k === 'value') value = v;
        else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
        else if (v === true) el.setAttribute(k, '');
        else el.setAttribute(k, v);
      }
    }
    for (const k of kids.flat(Infinity)) {
      if (k == null || k === false || k === true) continue;
      el.append(k.nodeType ? k : document.createTextNode(String(k)));
    }
    if (value !== undefined) el.value = value;
    return el;
  }
  App.h = h;
  App.$ = (s, r = document) => r.querySelector(s);
  App.$$ = (s, r = document) => [...r.querySelectorAll(s)];

  const ICONS = {
    play: '<polygon points="7.4 3.4 21 12 7.4 20.6 7.4 3.4"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    'check-circle': '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>',
    circle: '<circle cx="12" cy="12" r="10"/>',
    'chevron-down': '<path d="m6 9 6 6 6-6"/>',
    'chevron-right': '<path d="m9 18 6-6-6-6"/>',
    'chevron-left': '<path d="m15 18-6-6 6-6"/>',
    'chevrons-up-down': '<path d="m7 15 5 5 5-5"/><path d="m7 9 5-5 5 5"/>',
    plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
    x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    pencil: '<path d="M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/>',
    trash: '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>',
    book: '<path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/>',
    clipboard: '<rect width="8" height="4" x="8" y="2" rx="1" ry="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="m9 14 2 2 4-4"/>',
    sliders: '<path d="M4 21v-7"/><path d="M4 10V3"/><path d="M12 21v-9"/><path d="M12 8V3"/><path d="M20 21v-5"/><path d="M20 12V3"/><path d="M2 14h4"/><path d="M10 8h4"/><path d="M18 16h4"/>',
    sparkles: '<path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z"/>',
    upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m17 8-5-5-5 5"/><path d="M12 3v12"/>',
    arrows: '<path d="m21 16-4 4-4-4"/><path d="M17 20V4"/><path d="m3 8 4-4 4 4"/><path d="M7 4v16"/>',
    type: '<polyline points="4 7 4 4 20 4 20 7"/><line x1="9" x2="15" y1="20" y2="20"/><line x1="12" x2="12" y1="4" y2="20"/>',
    paperclip: '<path d="m21.4 11.6-9.2 9.2a6 6 0 0 1-8.5-8.5l9.2-9.2a4 4 0 0 1 5.7 5.7l-9.2 9.2a2 2 0 0 1-2.8-2.8l8.5-8.5"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
    grip: '<circle cx="9" cy="6" r="1"/><circle cx="9" cy="12" r="1"/><circle cx="9" cy="18" r="1"/><circle cx="15" cy="6" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="15" cy="18" r="1"/>',
    'arrow-up': '<path d="m5 12 7-7 7 7"/><path d="M12 19V5"/>',
    'arrow-down': '<path d="M12 5v14"/><path d="m19 12-7 7-7-7"/>',
    'arrow-left': '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
    'arrow-right': '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
    external: '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
    link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
    'file-text': '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/>',
    video: '<path d="m16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5"/><rect x="2" y="6" width="14" height="12" rx="2"/>',
    grid: '<rect width="7" height="7" x="3" y="3" rx="1"/><rect width="7" height="7" x="14" y="3" rx="1"/><rect width="7" height="7" x="14" y="14" rx="1"/><rect width="7" height="7" x="3" y="14" rx="1"/>',
    menu: '<path d="M4 6h16"/><path d="M4 12h16"/><path d="M4 18h16"/>',
    'panel-left': '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M9 3v18"/>',
    clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
    folder: '<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>',
    refresh: '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
    more: '<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>',
    image: '<rect width="18" height="18" x="3" y="3" rx="2" ry="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/>',
    layers: '<path d="m12 2 10 5-10 5L2 7Z"/><path d="m2 17 10 5 10-5"/><path d="m2 12 10 5 10-5"/>',
    copy: '<rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
    square: '<rect width="14" height="14" x="5" y="5" rx="2"/>',
    wand: '<path d="m15 4-1.5 1.5"/><path d="m21 10-1.5 1.5"/><path d="M5 20 18 7l-1-1L4 19Z"/><path d="M9 2v2"/><path d="M3 8h2"/><path d="M15 2v2"/><path d="M19 4h2"/>',
    info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
    alert: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
    keyboard: '<rect width="20" height="16" x="2" y="4" rx="2"/><path d="M6 8h.01M10 8h.01M14 8h.01M18 8h.01M8 12h.01M12 12h.01M16 12h.01M7 16h10"/>',
    scissors: '<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4 8.12 15.88"/><path d="M14.47 14.48 20 20"/><path d="M8.12 8.12 12 12"/>',
  };
  App.ic = (name, cls = '') => h('span', { class: 'ic ' + cls, 'aria-hidden': 'true', html: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICONS[name] || ''}</svg>` });
  const ic = App.ic;

  /* ---------- small utils ---------- */
  App.uid = (p = '') => p + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
  App.fmtDur = (s) => { s = Math.round(s || 0); const H = Math.floor(s / 3600), M = Math.floor((s % 3600) / 60), X = s % 60; return H ? `${H}:${String(M).padStart(2, '0')}:${String(X).padStart(2, '0')}` : `${String(M).padStart(2, '0')}:${String(X).padStart(2, '0')}`; };
  App.fmtTotal = (s) => { s = Math.round(s || 0); if (!s) return ''; const H = Math.floor(s / 3600), M = Math.round((s % 3600) / 60); if (!H && !M) return '<1 min'; return H ? `${H} hr${M ? ' ' + M + ' min' : ''}` : `${M} min`; };
  App.fmtBytes = (b) => { if (!b) return '0 B'; const u = ['B', 'KB', 'MB', 'GB', 'TB']; const i = Math.min(4, Math.floor(Math.log(b) / Math.log(1024))); return (b / 1024 ** i).toFixed(i > 1 ? 1 : 0) + ' ' + u[i]; };
  App.natCmp = (a, b) => String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' });
  App.plural = (n, w, pl) => `${n} ${n === 1 ? w : pl || w + 's'}`;
  App.timeAgo = (ts) => { const d = (Date.now() - ts) / 1000; if (d < 60) return 'just now'; if (d < 3600) return Math.floor(d / 60) + ' min ago'; if (d < 86400) return Math.floor(d / 3600) + ' hr ago'; return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }); };
  App.throttle = (fn, ms) => { let last = 0, t; return (...a) => { const now = Date.now(); clearTimeout(t); if (now - last >= ms) { last = now; fn(...a); } else t = setTimeout(() => { last = Date.now(); fn(...a); }, ms - (now - last)); }; };
  App.debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
  App.mediaUrl = (f) => '/media/' + f;
  App.download = (name, text, type = 'application/json') => { const a = h('a', { href: URL.createObjectURL(new Blob([text], { type })), download: name }); document.body.append(a); a.click(); a.remove(); };
  App.autosize = (ta) => { const fit = () => { ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 2 + 'px'; }; ta.addEventListener('input', fit); requestAnimationFrame(fit); return fit; };

  // Swap an element's contents for a text field. Enter/blur saves, Esc cancels.
  App.inlineRename = (host, value, onSave) => {
    const input = h('input', { class: 'rn-input', value, 'aria-label': 'Rename', maxlength: 200 });
    const kids = [...host.childNodes]; let done = false;
    const finish = (save) => { if (done) return; done = true; const v = input.value.trim(); if (save && v && v !== value) onSave(v); else host.replaceChildren(...kids); };
    input.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); finish(true); } else if (e.key === 'Escape') { e.preventDefault(); finish(false); } });
    input.addEventListener('blur', () => finish(true));
    for (const ev of ['click', 'mousedown', 'dblclick']) input.addEventListener(ev, (e) => e.stopPropagation());
    host.replaceChildren(input); input.focus(); input.select();
  };

  /* ---------- state ---------- */
  const DEFAULT_SYSTEM = "You are a thoughtful, honest coach reviewing a student's homework for an online course. Judge the answer against the assignment instructions and any grading notes. Reply in markdown with: **What's working**, **What's missing or weak**, **Specific improvements** (concrete rewrites or next steps), and a **Score out of 10** with one sentence of justification. Be direct and encouraging, never vague, and don't pad.";
  App.DEFAULT_SYSTEM = DEFAULT_SYSTEM;
  App.defaultDb = () => ({
    v: 1,
    settings: { layout: 'circle', accent: '#8b7bff', autoplayNext: true, autoComplete: true, rate: 1, ai: { preset: 'ollama', baseUrl: 'http://localhost:11434/v1', apiKey: '', model: '', temperature: 0.4, system: DEFAULT_SYSTEM } },
    courses: [], progress: {}, ui: { expanded: {}, last: {}, outlineHidden: false },
  });
  const merge = (def, src) => { if (!src || typeof src !== 'object' || Array.isArray(src)) return def; const o = { ...def }; for (const k of Object.keys(src)) o[k] = def[k] && typeof def[k] === 'object' && !Array.isArray(def[k]) ? merge(def[k], src[k]) : src[k]; return o; };

  App.load = async () => {
    const r = await fetch('/api/db');
    const j = await r.json();
    App.db = merge(App.defaultDb(), j && j.courses ? j : {});
    applyAccent();
  };

  let saveTimer = null, inflight = false, dirty = false;
  const statusCbs = [];
  App.onStatus = (cb) => statusCbs.push(cb);
  const setStatus = (s) => statusCbs.forEach((cb) => cb(s));
  const serialize = () => JSON.stringify(App.db, (k, v) => (typeof k === 'string' && k[0] === '_' ? undefined : v));
  App.save = () => { dirty = true; setStatus('saving'); clearTimeout(saveTimer); saveTimer = setTimeout(flush, 400); };
  async function flush() {
    if (inflight) { saveTimer = setTimeout(flush, 300); return; }
    if (!dirty) return;
    dirty = false; inflight = true;
    try {
      const r = await fetch('/api/db', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: serialize() });
      if (!r.ok) throw new Error((await r.json()).error || 'Save failed');
      setStatus(dirty ? 'saving' : 'saved');
    } catch (e) { dirty = true; setStatus('error'); setTimeout(flush, 3000); }
    finally { inflight = false; }
  }
  window.addEventListener('pagehide', () => { if (dirty && App.db) { try { fetch('/api/db', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: serialize(), keepalive: true }); } catch {} } });

  /* ---------- accent ---------- */
  function applyAccent() {
    const c = App.db.settings.accent || '#8b7bff';
    const r = document.documentElement;
    r.style.setProperty('--accent', c);
    const [R, G, B] = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
    r.style.setProperty('--accent-fg', (0.299 * R + 0.587 * G + 0.114 * B) > 160 ? '#0b0c10' : '#ffffff');
  }
  App.applyAccent = applyAccent;

  /* ---------- course helpers ---------- */
  App.course = (id) => App.db.courses.find((c) => c.id === id);
  App.flat = (c) => c.sections.flatMap((s) => s.lessons.map((l) => ({ l, s })));
  /* ---------- course layout styles ---------- */
  App.LAYOUTS = {
    circle: { name: 'Circle', blurb: 'Collapsible sections with a thumbnail grid. Outline on the left.', section: 'Section', sections: 'Sections', group: 'Group' },
    skool:  { name: 'Skool',  blurb: 'Modules with a compact lesson list and check-offs. Outline on the left.', section: 'Module', sections: 'Modules', group: 'Group' },
    som:    { name: 'SOM',    blurb: 'Numbered chapters, always open, with small thumbnails. Outline on the right.', section: 'Chapter', sections: 'Chapters', group: 'Part' },
  };
  App.layoutKey = (c) => (c && App.LAYOUTS[c.layout] ? c.layout : App.LAYOUTS[App.db.settings.layout] ? App.db.settings.layout : 'circle');
  // Groups sit above sections (e.g. "Week 1" holding several sections). A section points at its group with `group`.
  // Keeps each group's sections side by side and drops groups that have no sections left.
  App.fixGroups = (c) => {
    c.groups = c.groups || [];
    let changed = false;
    const ids = new Set(c.groups.map((g) => g.id));
    c.sections.forEach((s) => { if (s.group && !ids.has(s.group)) { s.group = null; changed = true; } });
    const used = new Set(c.sections.map((s) => s.group).filter(Boolean));
    if (c.groups.some((g) => !used.has(g.id))) { c.groups = c.groups.filter((g) => used.has(g.id)); changed = true; }
    const out = [], placed = new Set();
    for (const s of c.sections) {
      if (!s.group) { out.push(s); continue; }
      if (placed.has(s.group)) continue;
      placed.add(s.group); out.push(...c.sections.filter((x) => x.group === s.group));
    }
    if (out.some((s, i) => s !== c.sections[i])) { c.sections.splice(0, c.sections.length, ...out); changed = true; }
    if (changed) App.save();
    return changed;
  };
  App.layoutOf = (c) => App.LAYOUTS[App.layoutKey(c)];

  App.isDone = (lid) => !!(App.db.progress[lid] && App.db.progress[lid].done);
  App.setDone = (lid, done) => { const p = (App.db.progress[lid] = App.db.progress[lid] || {}); p.done = done; p.ts = Date.now(); App.save(); };
  App.stats = (c) => {
    let total = 0, done = 0, dur = 0;
    for (const s of c.sections) for (const l of s.lessons) { total++; if (App.isDone(l.id)) done++; dur += (l.video && l.video.duration) || 0; }
    return { total, done, dur, pct: total ? Math.round((done / total) * 100) : 0 };
  };
  App.nextUp = (c) => {
    const f = App.flat(c);
    if (!f.length) return null;
    const last = App.db.ui.last[c.id];
    const li = f.findIndex((x) => x.l.id === last);
    if (li >= 0 && !App.isDone(last)) return { ...f[li], started: true };
    const after = f.slice(li + 1).find((x) => !App.isDone(x.l.id)) || f.find((x) => !App.isDone(x.l.id));
    const started = f.some((x) => App.isDone(x.l.id) || (App.db.progress[x.l.id] && App.db.progress[x.l.id].pos));
    return { ...(after || f[0]), started };
  };
  App.coverBg = (obj, shift = 0) => {
    if (obj.cover && obj.cover.image) return `url(${App.mediaUrl(obj.cover.image)}) center/cover no-repeat`;
    const hue = ((obj.cover && obj.cover.hue != null ? obj.cover.hue : 255) + shift + 360) % 360;
    return `radial-gradient(120% 120% at 0% 0%, hsl(${hue} 85% 62% / .95), transparent 60%), radial-gradient(110% 110% at 100% 100%, hsl(${(hue + 55) % 360} 85% 48% / .95), transparent 58%), hsl(${(hue + 25) % 360} 45% 16%)`;
  };
  App.newCourse = ({ title, description, hue, image, layout }) => {
    const c = { id: App.uid('c_'), title: title || 'Untitled course', description: description || '', cover: { hue: hue != null ? hue : 255, image: image || null }, sections: [], homework: [], layout: App.LAYOUTS[layout] ? layout : App.db.settings.layout || 'circle', createdAt: Date.now() };
    App.db.courses.push(c); App.save(); return c;
  };
  App.newLesson = (title = 'New lesson') => ({ id: App.uid('l_'), title, video: null, thumb: null, blocks: [] });
  App.newSection = (title = 'New section') => ({ id: App.uid('s_'), title, lessons: [] });
  App.removeLessonData = (l) => { delete App.db.progress[l.id]; };

  /* ---------- routing helpers ---------- */
  App.go = (hash) => { if (location.hash === hash) App.refresh(); else location.hash = hash; };
  App.refresh = () => App.render && App.render({ keepScroll: true });

  /* ---------- uploads ---------- */
  App.upload = (file, { name, onProgress, kind } = {}) => {
    const xhr = new XMLHttpRequest();
    const p = new Promise((res, rej) => {
      xhr.open('POST', '/api/upload?name=' + encodeURIComponent(name || file.name) + (kind ? '&kind=' + kind : ''));
      xhr.setRequestHeader('content-type', 'application/octet-stream');
      xhr.upload.onprogress = (e) => { if (e.lengthComputable && onProgress) onProgress(e.loaded / e.total, e.loaded, e.total); };
      xhr.onload = () => { let j = {}; try { j = JSON.parse(xhr.responseText); } catch {} xhr.status < 300 && j.file ? res(j) : rej(new Error(j.error || 'Upload failed')); };
      xhr.onerror = () => rej(new Error('Network error — is the server still running?'));
      xhr.onabort = () => rej(new Error('Cancelled'));
      xhr.send(file);
    });
    p.abort = () => xhr.abort();
    return p;
  };

  // Reads duration + grabs a thumbnail frame, all in the browser.
  App.probeVideo = (file) => new Promise((resolve) => {
    const isUrl = typeof file === 'string';
    const url = isUrl ? file : URL.createObjectURL(file);
    const v = document.createElement('video');
    v.preload = 'metadata'; v.muted = true; v.playsInline = true; v.src = url;
    let done = false;
    const fin = (r) => { if (done) return; done = true; clearTimeout(t); v.removeAttribute('src'); v.load(); if (!isUrl) URL.revokeObjectURL(url); resolve(r); };
    const t = setTimeout(() => fin({ duration: v.duration || 0, thumb: null }), 20000);
    v.onerror = () => fin({ duration: 0, thumb: null, error: true });
    v.onloadedmetadata = () => { const d = v.duration || 0; v.currentTime = d > 2 ? Math.min(Math.max(d * 0.1, 1), d / 2) : 0; };
    v.onseeked = () => {
      try {
        const W = 640, H = 360, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
        const ctx = cv.getContext('2d'); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
        const vw = v.videoWidth || W, vh = v.videoHeight || H, s = Math.max(W / vw, H / vh);
        ctx.drawImage(v, (W - vw * s) / 2, (H - vh * s) / 2, vw * s, vh * s);
        cv.toBlob((b) => fin({ duration: v.duration || 0, thumb: b }), 'image/jpeg', 0.8);
      } catch { fin({ duration: v.duration || 0, thumb: null }); }
    };
  });

  // Upload a video file into a lesson (probe → upload → thumbnail). Progress is exposed on lesson._up.
  App.attachVideo = async (lesson, file) => {
    if (lesson._up) return;
    const up = (lesson._up = { pct: 0, name: file.name });
    const emit = () => document.dispatchEvent(new CustomEvent('campus:upload', { detail: { id: lesson.id } }));
    emit();
    try {
      const meta = await App.probeVideo(file);
      const job = App.upload(file, { onProgress: (p) => { up.pct = p; emit(); } });
      up.abort = job.abort;
      const r = await job;
      lesson.video = { file: r.file, name: file.name, size: r.size, duration: Math.round(meta.duration || 0) };
      if (meta.thumb && !lesson.thumbCustom) {
        try { const t = await App.upload(meta.thumb, { name: 'thumb.jpg' }); lesson.thumb = t.file; } catch {}
      }
      App.save();
      return { ok: true, noPreview: meta.error };
    } finally { delete lesson._up; emit(); }
  };


  /* ---------- linked videos (played from where they already are on this PC) ---------- */
  const linkCache = new Map(); // path -> {id, exists, size, mtime, ...}
  App.registerLink = async (p, fresh) => {
    if (!fresh && linkCache.has(p)) return linkCache.get(p);
    const r = await fetch('/api/link', { method: 'POST', body: JSON.stringify({ path: p }) });
    const j = await r.json();
    if (!r.ok) throw new Error(j.error || 'Could not link that file');
    linkCache.set(p, j); return j;
  };
  App.linkUrl = (info) => `/linked/${info.id}?v=${info.size}-${info.mtime}`;
  // Ask the OS for video files. Returns [{path,name}] ([] if cancelled). Throws if this machine can't show a picker.
  App.pickVideoPaths = async () => {
    const r = await (await fetch('/api/pick-files', { method: 'POST', body: '{}' })).json();
    if (r.unsupported) throw new Error('This computer can’t open a file picker from here. Use “Upload” instead.');
    return (r.paths || []).map((p) => ({ path: p, name: p.split(/[\\/]/).pop() }));
  };
  App.pickFolderPath = async () => {
    const r = await (await fetch('/api/browse-folder', { method: 'POST', body: '{}' })).json();
    if (r.unsupported) throw new Error('This computer can’t open a folder picker from here.');
    return r.path || null;
  };
  App.linkVideo = async (lesson, item) => {
    const info = await App.registerLink(item.path, true);
    if (!info.exists) throw new Error('That file could not be found.');
    const meta = await App.probeVideo(App.linkUrl(info));
    lesson.video = { path: item.path, linked: true, name: item.name || info.name, size: info.size, duration: Math.round(meta.duration || 0) };
    if (meta.thumb && !lesson.thumbCustom) {
      try { const t = await App.upload(meta.thumb, { name: 'thumb.jpg' }); lesson.thumb = t.file; } catch {}
    }
    App.save();
    return { ok: true, noPreview: meta.error };
  };
  // every linked video in the library, with its lesson and course
  App.linkedVideos = () => {
    const out = [];
    for (const c of App.db.courses) for (const s of c.sections) for (const l of s.lessons) if (l.video && l.video.path) out.push({ c, s, l });
    return out;
  };

  /* ---------- modal / confirm / prompt ---------- */
  App.modal = ({ title, subtitle, body, actions = [], wide = false, locked = false, className = '', onClose } = {}) => {
    const prevFocus = document.activeElement;
    const api = {};
    const close = (result) => { back.remove(); App._modals = (App._modals || []).filter((m) => m !== api); App._topModal = App._modals[App._modals.length - 1]; document.removeEventListener('keydown', onKey, true); if (prevFocus && prevFocus.focus) prevFocus.focus(); onClose && onClose(result); };
    const onKey = (e) => { if (e.key === 'Escape' && !locked && back.isConnected && App._topModal === api) { e.stopPropagation(); close(); } };
    const footer = h('div', { class: 'modal-f' });
    const hint = h('span', { class: 'modal-hint' }); footer.append(hint);
    const btns = actions.map((a) => {
      const b = h('button', { class: 'btn ' + (a.primary ? 'primary' : a.danger ? 'danger' : a.ghost ? 'ghost' : ''), type: 'button' }, a.icon && ic(a.icon), a.label);
      b.addEventListener('click', async () => {
        if (b.disabled) return;
        b.disabled = true;
        try { const r = a.onClick ? await a.onClick(api) : undefined; if (r !== false) close(r); } catch (e) { App.toast(e.message || String(e), { type: 'error' }); }
        b.disabled = false;
      });
      if (a.left) b.style.marginRight = 'auto';
      footer.append(b); return b;
    });
    const content = typeof body === 'function' ? body(api) : body;
    const box = h('div', { class: 'modal ' + (wide ? 'wide ' : '') + className, role: 'dialog', 'aria-modal': 'true' },
      h('div', { class: 'modal-h' }, h('div', { class: 'modal-t' }, h('h3', null, title), subtitle && h('p', { class: 'muted' }, subtitle)), !locked && h('button', { class: 'icon-btn', 'aria-label': 'Close', onclick: () => close() }, ic('x'))),
      h('div', { class: 'modal-b' }, content), actions.length ? footer : null);
    const back = h('div', { class: 'modal-back', onmousedown: (e) => { if (e.target === back && !locked) close(); } }, box);
    document.body.append(back);
    document.addEventListener('keydown', onKey, true);
    Object.assign(api, { el: box, close, btns, hint, setLocked: (v) => { locked = v; } });
    (App._modals = App._modals || []).push(api); App._topModal = api;
    const first = box.querySelector('input,textarea,select');
    if (first) setTimeout(() => first.focus(), 30);
    return api;
  };
  App.confirm = (message, { okLabel = 'Confirm', danger = false, title = 'Are you sure?' } = {}) => new Promise((res) => {
    let result = false;
    App.modal({ title, body: h('p', { class: 'muted', style: { margin: 0, whiteSpace: 'pre-line' } }, message), onClose: () => res(result),
      actions: [{ label: 'Cancel', ghost: true }, { label: okLabel, primary: !danger, danger, onClick: () => { result = true; } }] });
  });
  App.prompt = (title, { label = '', value = '', placeholder = '', okLabel = 'Save', multiline = false } = {}) => new Promise((res) => {
    let out = null;
    const input = multiline ? h('textarea', { class: 'input', rows: 4, placeholder, value }) : h('input', { class: 'input', type: 'text', placeholder, value });
    const m = App.modal({ title, body: h('label', { class: 'field' }, label && h('span', null, label), input), onClose: () => res(out),
      actions: [{ label: 'Cancel', ghost: true }, { label: okLabel, primary: true, onClick: () => { out = input.value.trim(); if (!out) return false; } }] });
    if (!multiline) input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { m.btns[1].click(); } });
    setTimeout(() => { input.focus(); input.select && input.select(); }, 40);
  });

  /* ---------- popover menu ---------- */
  let openMenu = null;
  App.closeMenu = () => { if (openMenu) { openMenu.remove(); openMenu = null; } };
  App.menu = (anchor, items) => {
    App.closeMenu();
    const m = h('div', { class: 'menu', role: 'menu' }, items.filter(Boolean).map((it) => it === '-' ? h('div', { class: 'menu-sep' }) :
      h('button', { class: 'menu-item' + (it.danger ? ' danger' : ''), role: 'menuitem', onclick: (e) => { e.stopPropagation(); App.closeMenu(); it.onClick(); } }, it.icon ? ic(it.icon) : null, it.label)));
    document.body.append(m);
    const r = anchor.getBoundingClientRect(), mw = m.offsetWidth, mh = m.offsetHeight;
    let left = Math.min(Math.max(8, r.right - mw), innerWidth - mw - 8), top = r.bottom + 6;
    if (top + mh > innerHeight - 8) top = Math.max(8, r.top - mh - 6);
    m.style.left = left + 'px'; m.style.top = top + 'px';
    openMenu = m;
    const off = (e) => { if (!m.contains(e.target)) { App.closeMenu(); document.removeEventListener('mousedown', off, true); document.removeEventListener('keydown', esc, true); } };
    const esc = (e) => { if (e.key === 'Escape') { App.closeMenu(); document.removeEventListener('mousedown', off, true); document.removeEventListener('keydown', esc, true); } };
    setTimeout(() => { document.addEventListener('mousedown', off, true); document.addEventListener('keydown', esc, true); }, 0);
  };

  /* ---------- toast ---------- */
  App.toast = (msg, { type = 'info', action, ms = 4200 } = {}) => {
    let box = document.getElementById('toasts');
    if (!box) { box = h('div', { id: 'toasts', 'aria-live': 'polite' }); document.body.append(box); }
    const t = h('div', { class: 'toast ' + type }, ic(type === 'error' ? 'alert' : type === 'success' ? 'check-circle' : 'info'), h('span', null, msg),
      action && h('button', { class: 'toast-a', onclick: () => { action.onClick(); t.remove(); } }, action.label));
    box.append(t);
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 250); }, action ? ms + 3000 : ms);
  };

  /* ---------- drag & drop (reorder) ---------- */
  let drag = null, lastY = 0, raf = 0;
  const clearMarks = () => document.querySelectorAll('.drop-before,.drop-after,.drop-into').forEach((e) => e.classList.remove('drop-before', 'drop-after', 'drop-into'));
  const endDrag = () => { drag = null; clearMarks(); document.body.classList.remove('dragging-section', 'dragging-any'); };
  // Scroll the page by itself while you hold a dragged item near the top or bottom edge (faster the closer you get).
  const tick = () => {
    raf = 0; if (!drag) return;
    const H = window.innerHeight, zone = Math.min(170, H * 0.28);
    let dy = 0;
    if (lastY < zone) dy = -Math.ceil(Math.pow((zone - Math.max(lastY, 0)) / zone, 1.6) * 38);
    else if (lastY > H - zone) dy = Math.ceil(Math.pow((zone - Math.max(H - lastY, 0)) / zone, 1.6) * 38);
    if (dy) window.scrollBy(0, dy);
    raf = requestAnimationFrame(tick);
  };
  document.addEventListener('dragover', (e) => { if (!drag) return; lastY = e.clientY; if (!raf) raf = requestAnimationFrame(tick); }, true);
  App.dragSource = (el, data) => {
    el.draggable = true;
    el.addEventListener('dragstart', (e) => {
      drag = data; lastY = e.clientY; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', data.id); e.stopPropagation();
      setTimeout(() => { if (!drag) return; el.classList.add('dragging'); document.body.classList.add('dragging-any'); if (data.kind === 'section') document.body.classList.add('dragging-section'); if (!raf) raf = requestAnimationFrame(tick); }, 0);
    });
    el.addEventListener('dragend', () => { el.classList.remove('dragging'); endDrag(); });
  };
  // axis: 'x' | 'y' decides before/after; 'into' marks the whole element as a target (append)
  App.dropTarget = (el, { accept, axis = 'y', into = false, onDrop }) => {
    const pos = (e) => { if (into) return 'into'; const r = el.getBoundingClientRect(); const f = axis === 'x' ? (e.clientX - r.left) / r.width : (e.clientY - r.top) / r.height; return f < 0.5 ? 'before' : 'after'; };
    el.addEventListener('dragover', (e) => {
      if (!drag || !accept.includes(drag.kind) || drag.id === el.dataset.id) return;
      e.preventDefault(); e.stopPropagation(); e.dataTransfer.dropEffect = 'move';
      clearMarks(); el.classList.add('drop-' + pos(e));
    });
    el.addEventListener('dragleave', (e) => { if (!el.contains(e.relatedTarget)) el.classList.remove('drop-before', 'drop-after', 'drop-into'); });
    el.addEventListener('drop', (e) => {
      if (!drag || !accept.includes(drag.kind) || drag.id === el.dataset.id) return;
      e.preventDefault(); e.stopPropagation();
      const d = drag, p = pos(e); endDrag();
      onDrop(d, p);
    });
  };
  App.moveItem = (arr, from, to) => { const [x] = arr.splice(from, 1); arr.splice(to, 0, x); };

  /* ---------- AI client ---------- */
  const jsonHeaders = { 'content-type': 'application/json' };
  App.ai = {
    cfg: () => App.db.settings.ai,
    ready: () => { const c = App.db.settings.ai; return !!(c.baseUrl && c.model); },
    clean: (t) => String(t || '').replace(/<think>[\s\S]*?(<\/think>|$)/gi, '').replace(/^\s+/, ''),
    async models(cfg = App.db.settings.ai) {
      const r = await fetch('/api/ai/models', { method: 'POST', headers: jsonHeaders, body: JSON.stringify({ baseUrl: cfg.baseUrl, apiKey: cfg.apiKey }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'Could not reach the AI server');
      return j.models || [];
    },
    async chat({ messages, stream = true, onToken, signal, cfg = App.db.settings.ai }) {
      if (!cfg.model) throw new Error('Pick an AI model in Settings first.');
      const r = await fetch('/api/ai/chat', { method: 'POST', headers: jsonHeaders, signal, body: JSON.stringify({ baseUrl: cfg.baseUrl, apiKey: cfg.apiKey, model: cfg.model, temperature: cfg.temperature, messages, stream }) });
      if (!r.ok) { const j = await r.json().catch(() => ({})); throw new Error(j.error || 'The AI server returned an error'); }
      if (!stream) { const j = await r.json(); return (j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || ''; }
      const reader = r.body.getReader(), dec = new TextDecoder();
      let buf = '', full = '';
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let i;
        while ((i = buf.indexOf('\n')) >= 0) {
          const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
          if (!line.startsWith('data:')) continue;
          const d = line.slice(5).trim();
          if (d === '[DONE]') continue;
          try { const j = JSON.parse(d); const tok = j.choices && j.choices[0] && ((j.choices[0].delta && j.choices[0].delta.content) || (j.choices[0].message && j.choices[0].message.content)); if (tok) { full += tok; onToken && onToken(full); } } catch {}
        }
      }
      return full;
    },
  };
  // Ask the model for JSON and parse it forgivingly.
  App.ai.json = async (messages) => {
    const text = App.ai.clean(await App.ai.chat({ messages, stream: false }));
    const m = text.match(/\{[\s\S]*\}/);
    if (!m) throw new Error('The AI did not return structured data. Try again or use a larger model.');
    try { return JSON.parse(m[0]); } catch { throw new Error('The AI returned malformed JSON. Try again.'); }
  };
})();
