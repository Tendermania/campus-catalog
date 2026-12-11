/* Settings: AI connection, appearance, playback, data */
(function () {
  'use strict';
  const { h, ic } = App;

  const PRESETS = {
    ollama: { label: 'Ollama', baseUrl: 'http://localhost:11434/v1', hint: 'Default Ollama port. No key needed.' },
    lmstudio: { label: 'LM Studio', baseUrl: 'http://localhost:1234/v1', hint: 'Start the local server in LM Studio’s Developer tab.' },
    llamacpp: { label: 'llama.cpp / KoboldCpp', baseUrl: 'http://localhost:8080/v1', hint: 'Any server exposing /v1/chat/completions works.' },
    openai: { label: 'OpenAI', baseUrl: 'https://api.openai.com/v1', hint: 'Needs an API key.' },
    openrouter: { label: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1', hint: 'Needs an API key.' },
    custom: { label: 'Custom (OpenAI-compatible)', baseUrl: '', hint: 'Anything that speaks the OpenAI chat API.' },
  };
  const ACCENTS = ['#8b7bff', '#5b9dff', '#2dd4bf', '#4ade80', '#fbbf24', '#fb923c', '#f472b6', '#f87171'];

  App.views.settings = () => {
    const s = App.db.settings, ai = s.ai;
    const save = App.debounce(() => App.save(), 200);

    /* AI */
    const urlIn = h('input', { class: 'input', value: ai.baseUrl, placeholder: 'http://localhost:11434/v1', oninput: (e) => { ai.baseUrl = e.target.value.trim(); ai.preset = Object.keys(PRESETS).find((k) => PRESETS[k].baseUrl === ai.baseUrl) || 'custom'; presetSel.value = ai.preset; hint.textContent = PRESETS[ai.preset].hint; save(); } });
    const keyIn = h('input', { class: 'input', type: 'password', autocomplete: 'off', value: ai.apiKey, placeholder: 'Leave empty for local servers', oninput: (e) => { ai.apiKey = e.target.value.trim(); save(); } });
    const hint = h('small', { class: 'muted' }, PRESETS[ai.preset] ? PRESETS[ai.preset].hint : '');
    const presetSel = h('select', { class: 'input', onchange: (e) => { ai.preset = e.target.value; const p = PRESETS[ai.preset]; if (p.baseUrl) { ai.baseUrl = p.baseUrl; urlIn.value = p.baseUrl; } hint.textContent = p.hint; save(); } },
      ...Object.entries(PRESETS).map(([k, p]) => h('option', { value: k }, p.label)));
    presetSel.value = PRESETS[ai.preset] ? ai.preset : 'custom';
    const modelIn = h('input', { class: 'input', value: ai.model, list: 'model-list', placeholder: 'e.g. llama3.1:8b', oninput: (e) => { ai.model = e.target.value.trim(); save(); } });
    const dl = h('datalist', { id: 'model-list' });
    const result = h('div', { class: 'test-result' });
    const loadModels = async (quiet) => {
      result.className = 'test-result'; result.replaceChildren(h('span', { class: 'spin' }), ' Connecting…');
      try {
        const list = await App.ai.models(ai);
        dl.replaceChildren(...list.map((m) => h('option', { value: m })));
        if (!ai.model && list.length) { ai.model = list[0]; modelIn.value = ai.model; save(); }
        result.className = 'test-result ok'; result.replaceChildren(ic('check-circle'), ` Connected — ${App.plural(list.length, 'model')} available.`);
        if (list.length) result.append(h('div', { class: 'chips-row' }, ...list.slice(0, 14).map((m) => h('button', { class: 'chip btn-chip' + (m === ai.model ? ' on' : ''), onclick: () => { ai.model = m; modelIn.value = m; save(); loadModelsChips(); } }, m))));
      } catch (e) { result.className = 'test-result bad'; result.replaceChildren(ic('alert'), ' ' + e.message); }
    };
    const loadModelsChips = () => result.querySelectorAll('.btn-chip').forEach((b) => b.classList.toggle('on', b.textContent === ai.model));
    const testChat = async (btn) => {
      btn.disabled = true; result.className = 'test-result'; result.replaceChildren(h('span', { class: 'spin' }), ' Asking the model to say hello…');
      try {
        const t = App.ai.clean(await App.ai.chat({ messages: [{ role: 'user', content: 'Reply with exactly: Connected to Campus Catalog.' }], stream: false }));
        result.className = 'test-result ok'; result.replaceChildren(ic('check-circle'), ` Model replied: “${t.trim().slice(0, 120)}”`);
      } catch (e) { result.className = 'test-result bad'; result.replaceChildren(ic('alert'), ' ' + e.message); }
      btn.disabled = false;
    };
    const sys = h('textarea', { class: 'input', rows: 5, value: ai.system || App.DEFAULT_SYSTEM, oninput: (e) => { ai.system = e.target.value; save(); } });
    const temp = h('input', { type: 'range', min: 0, max: 1.2, step: 0.1, value: ai.temperature, oninput: (e) => { ai.temperature = +e.target.value; tv.textContent = ai.temperature.toFixed(1); save(); } });
    const tv = h('span', { class: 'muted' }, Number(ai.temperature).toFixed(1));
    const testBtn = h('button', { class: 'btn', onclick: (e) => testChat(e.currentTarget) }, ic('sparkles'), 'Send test message');

    const aiCard = h('section', { class: 'card' },
      h('div', { class: 'card-h' }, h('h2', null, 'AI connection'), h('span', { class: 'pill ' + (App.ai.ready() ? 'ok' : '') }, App.ai.ready() ? 'Configured' : 'Not set up')),
      h('p', { class: 'muted' }, 'Used to review your homework and to suggest section names when you import. Works with any OpenAI-compatible server — requests go through the Campus Catalog server, so there are no browser CORS problems.'),
      h('div', { class: 'form grid2' },
        h('label', { class: 'field' }, h('span', null, 'Provider'), presetSel, hint),
        h('label', { class: 'field' }, h('span', null, 'Server URL'), urlIn),
        h('label', { class: 'field' }, h('span', null, 'Model'), modelIn, dl),
        h('label', { class: 'field' }, h('span', null, 'API key (optional)'), keyIn)),
      h('div', { class: 'row' }, h('button', { class: 'btn', onclick: () => loadModels() }, ic('refresh'), 'Connect & list models'), testBtn), result,
      h('details', { class: 'adv' }, h('summary', null, 'Advanced: grading prompt & creativity'),
        h('label', { class: 'field' }, h('span', null, 'System prompt used for homework feedback'), sys, h('button', { class: 'btn sm ghost', style: { alignSelf: 'flex-start' }, onclick: () => { ai.system = App.DEFAULT_SYSTEM; sys.value = ai.system; save(); } }, 'Reset to default')),
        h('label', { class: 'field' }, h('span', null, 'Temperature'), h('div', { class: 'row' }, temp, tv))));

    /* appearance */
    const accentRow = h('div', { class: 'swatches big' });
    const paintAccent = () => accentRow.replaceChildren(...ACCENTS.map((c) => h('button', { class: 'swatch solid' + (s.accent.toLowerCase() === c ? ' on' : ''), style: { background: c }, 'aria-label': 'Accent ' + c, onclick: () => { s.accent = c; App.applyAccent(); App.save(); paintAccent(); } })),
      h('label', { class: 'swatch custom', title: 'Custom color' }, h('input', { type: 'color', value: s.accent, oninput: (e) => { s.accent = e.target.value; App.applyAccent(); save(); } }), ic('plus')));
    paintAccent();
    const toggle = (label, desc, key) => h('label', { class: 'switch row-switch' }, h('input', { type: 'checkbox', checked: !!s[key], onchange: (e) => { s[key] = e.target.checked; App.save(); } }), h('i'), h('span', null, h('strong', null, label), h('small', { class: 'muted' }, desc)));
    const lookCard = h('section', { class: 'card' }, h('div', { class: 'card-h' }, h('h2', null, 'Appearance & playback')),
      h('label', { class: 'field' }, h('span', null, 'Default course style (for new courses)'),
        h('select', { class: 'input', onchange: (e) => { s.layout = e.target.value; save(); } }, ...Object.entries(App.LAYOUTS).map(([k, v]) => h('option', { value: k, selected: (s.layout || 'circle') === k || undefined }, v.name))),
        h('small', { class: 'muted' }, 'Each course keeps its own style. Change one from its “Course settings” while editing.')),
      h('div', { class: 'field' }, h('span', null, 'Accent color'), accentRow),
      h('div', { class: 'stack' }, toggle('Autoplay next lesson', 'When a video ends, continue to the next lesson after a short countdown.', 'autoplayNext'), toggle('Mark complete automatically', 'A lesson is checked off once you’ve watched 90% of it.', 'autoComplete')));

    /* data */
    const storage = h('div', { class: 'muted', style: { marginBottom: '14px' } }, 'Calculating…');
    const cleanBtn = h('button', { class: 'btn', style: { display: 'none' } });
    const refreshStorage = async () => {
      try {
        const r = await (await fetch('/api/storage')).json();
        storage.textContent = `${App.plural(r.count, 'file')} · ${App.fmtBytes(r.total)} stored in the data folder.` + (r.unusedCount ? ` ${App.fmtBytes(r.unusedBytes)} (${App.plural(r.unusedCount, 'file')}) isn’t used by any lesson.` : '');
        cleanBtn.style.display = r.unusedCount ? '' : 'none'; cleanBtn.replaceChildren(ic('trash'), `Delete ${App.plural(r.unusedCount, 'unused file')}`);
      } catch { storage.textContent = 'Couldn’t read storage info.'; }
    };
    cleanBtn.onclick = async () => { if (await App.confirm('Permanently delete uploaded files that no lesson, thumbnail or cover uses?', { danger: true, okLabel: 'Delete files' })) { const r = await (await fetch('/api/cleanup', { method: 'POST' })).json(); App.toast(`Freed ${App.fmtBytes(r.bytes)}.`, { type: 'success' }); refreshStorage(); } };
    refreshStorage();
    const imp = h('input', { type: 'file', accept: 'application/json,.json', hidden: true, onchange: async (e) => {
      const f = e.target.files[0]; if (!f) return;
      try {
        const j = JSON.parse(await f.text());
        if (!j || !Array.isArray(j.courses)) throw new Error('That file isn’t a Campus Catalog backup.');
        if (!(await App.confirm(`Replace everything in Campus Catalog with this backup (${App.plural(j.courses.length, 'course')})? Your current data will be overwritten.`, { danger: true, okLabel: 'Restore backup' }))) return;
        const r = await fetch('/api/db', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(j) });
        if (!r.ok) throw new Error('Restore failed');
        location.reload();
      } catch (err) { App.toast(err.message, { type: 'error' }); }
    } });
    /* data location */
    const loc = h('div', { class: 'static loc' }, 'Loading…');
    fetch('/api/data-location').then((r) => r.json()).then((j) => { loc.textContent = j.dir; loc.title = j.dir; }).catch(() => { loc.textContent = 'Unknown'; });
    const pickFolder = async (label) => {
      const r = await (await fetch('/api/browse-folder', { method: 'POST' })).json();
      if (r.path) return r.path;
      if (r.cancelled) return null;
      return App.prompt(label, { label: 'Full path of the folder', placeholder: 'D:\\Campus Catalog' });
    };
    const send = async (body) => {
      const busy = App.modal({ title: body.mode === 'move' ? 'Moving your data…' : 'Switching data folder…', locked: true, body: h('div', { class: 'row' }, h('span', { class: 'spin lg' }), h('span', { class: 'muted' }, 'Copying videos can take a while for big libraries. Please keep this window open.')) });
      try {
        const r = await fetch('/api/data-location', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
        const j = await r.json();
        busy.close();
        if (!r.ok) throw new Error(j.error || 'That didn’t work.');
        App.toast('Data folder updated.', { type: 'success' });
        setTimeout(() => location.reload(), 600);
      } catch (e) { busy.close(); App.toast(e.message, { type: 'error', ms: 8000 }); }
    };
    const moveData = async () => {
      const p = await pickFolder('Move data to…'); if (!p) return;
      let del = false;
      App.modal({ title: 'Move your data here?', body: h('div', { class: 'stack', style: { marginTop: 0 } },
        h('p', { class: 'muted', style: { margin: 0 } }, 'Everything (courses, notes, progress and all videos) will be copied to:'), h('code', { style: { wordBreak: 'break-all' } }, p.replace(/[\\/]+$/, '') + '\\Campus Catalog Data'),
        h('label', { class: 'switch' }, h('input', { type: 'checkbox', onchange: (e) => { del = e.target.checked; } }), h('i'), h('span', null, 'Delete the old copy afterwards'))),
        actions: [{ label: 'Cancel', ghost: true }, { label: 'Move data', primary: true, onClick: () => { send({ mode: 'move', path: p, deleteOld: del }); } }] });
    };
    const useData = async () => { const p = await pickFolder('Use existing data folder'); if (p) send({ mode: 'use', path: p }); };
    const locBox = h('div', { class: 'field' }, h('span', null, 'Data folder location'), loc,
      h('div', { class: 'row wrap', style: { marginTop: '6px' } }, h('button', { class: 'btn', onclick: moveData }, ic('folder'), 'Move data folder…'), h('button', { class: 'btn', onclick: useData }, ic('refresh'), 'Use existing data folder…')),
      h('small', { class: 'muted' }, '“Use existing” switches to a folder that already holds your data (it contains db.json) — handy after reinstalling or moving to a new PC.'));

    const dataCard = h('section', { class: 'card' }, h('div', { class: 'card-h' }, h('h2', null, 'Data & storage')),
      h('p', { class: 'muted' }, 'Everything lives in one data folder: ', h('code', null, 'db.json'), ' (courses, text, progress, settings) and ', h('code', null, 'media/'), ' (videos and images). Copy that folder to back up.'),
      locBox, storage, h('div', { class: 'row wrap' }, h('button', { class: 'btn', onclick: () => App.download(`campus-catalog-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(App.db, (k, v) => (k[0] === '_' ? undefined : v), 2)) }, ic('download'), 'Download backup (no videos)'), h('button', { class: 'btn', onclick: () => imp.click() }, ic('upload'), 'Restore from backup'), imp, cleanBtn));


    /* linked videos: check + repair */
    const linkBox = h('div', { class: 'stack' });
    async function checkLinks(quiet) {
      const items = App.linkedVideos();
      linkBox.replaceChildren();
      if (!items.length) { linkBox.append(h('p', { class: 'muted' }, 'No linked videos yet. In a lesson, use “Link file…” (or “Link videos in place…” when importing) to play videos from where they already are on your PC, without copying them.')); return; }
      let res = {};
      try { res = (await (await fetch('/api/link-check', { method: 'POST', body: JSON.stringify({ paths: [...new Set(items.map((x) => x.l.video.path))] }) })).json()).results || {}; } catch {}
      const bad = items.filter((x) => !(res[x.l.video.path] || {}).exists);
      linkBox.append(h('p', null, h('strong', null, `${items.length} linked video${items.length === 1 ? '' : 's'}`), bad.length ? h('span', { class: 'warn-t' }, ` · ${bad.length} can’t be found`) : h('span', { class: 'muted' }, ' · all found')));
      if (bad.length) {
        linkBox.append(h('div', { class: 'q-list' }, bad.slice(0, 50).map((x) => h('div', { class: 'q-row bad' }, ic('alert'), h('div', { class: 'q-main' }, h('div', { class: 'q-name' }, x.l.title), h('small', { class: 'muted v-path-s' }, x.l.video.path))))),
          h('div', { class: 'row wrap' }, h('button', { class: 'btn', onclick: findMissing }, ic('folder'), 'Find them in a folder…'), h('small', { class: 'muted' }, 'Pick the folder you moved or compressed them into. Files are matched by name.')));
      }
      // after a compression the size on disk differs: keep our record current
      let changed = false;
      for (const x of items) { const r = res[x.l.video.path]; if (r && r.exists && r.size !== x.l.video.size) { x.l.video.size = r.size; changed = true; } }
      if (changed) App.save();
    }
    async function findMissing() {
      try {
        const dirp = await App.pickFolderPath(); if (!dirp) return;
        const items = App.linkedVideos();
        const names = [...new Set(items.map((x) => x.l.video.path.split(/[\\/]/).pop()))];
        const r = await fetch('/api/find-files', { method: 'POST', body: JSON.stringify({ path: dirp, names }) }); const j = await r.json();
        if (!r.ok) throw new Error(j.error || 'Could not search that folder');
        let fixed = 0;
        for (const x of items) {
          const cur = (await App.registerLink(x.l.video.path, true)).exists;
          if (cur) continue;
          const hit = j.found[x.l.video.path.split(/[\\/]/).pop()];
          if (hit) { x.l.video.path = hit; fixed++; }
        }
        App.save();
        App.toast(fixed ? `Re-linked ${fixed} video${fixed === 1 ? '' : 's'}.` : 'None of the missing files were in that folder.', { type: fixed ? 'success' : 'error' });
        checkLinks();
      } catch (e) { App.toast(e.message, { type: 'error' }); }
    }
    checkLinks(true);
    const linkCard = h('section', { class: 'card' }, h('div', { class: 'card-h' }, h('h2', null, 'Linked videos')),
      h('p', { class: 'muted' }, 'Linked videos are not copied into Campus Catalog. They play straight from their location on your PC, so you can compress or replace the file and it keeps working as long as it stays at the same path and name. If you move them, use the button below.'),
      linkBox, h('div', { class: 'row wrap' }, h('button', { class: 'btn', onclick: () => checkLinks() }, ic('refresh'), 'Check now')));

    return h('div', { class: 'page narrow' }, App.pageHead('Settings', 'Connect your AI and tweak how Campus Catalog looks and behaves.'), aiCard, lookCard, dataCard, linkCard);
  };
})();
