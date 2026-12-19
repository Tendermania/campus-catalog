/* App shell: rail navigation + hash router */
(function () {
  'use strict';
  const { h, ic } = App;
  let leaveFns = [];
  App.onLeave = (fn) => leaveFns.push(fn);

  App.setEdit = (v) => { App.ui.edit = !!v; localStorage.setItem('campus.edit', v ? '1' : '0'); App.refresh(); };

  function parse() {
    const p = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
    if (!p.length) return { name: 'home' };
    if (p[0] === 'settings') return { name: 'settings' };
    if (p[0] === 'c' && p[1]) {
      if (p[2] === 'l' && p[3]) return { name: 'lesson', cid: p[1], id: p[3] };
      if (p[2] === 'hw' && p[3]) return { name: 'homework', cid: p[1], id: p[3] };
      if (p[2] === 'hw') return { name: 'homeworkList', cid: p[1] };
      return { name: 'course', cid: p[1] };
    }
    return { name: 'home' };
  }

  let lastKey = '';
  const app = document.getElementById('app');
  let statusEl;

  function rail(route) {
    const c = route.cid ? App.course(route.cid) : null;
    const mini = route.name === 'lesson';
    const nav = (href, icon, label, active, extra) => h('a', { class: 'nav' + (active ? ' active' : ''), href, title: label, 'aria-current': active ? 'page' : undefined }, ic(icon), h('span', { class: 'lbl' }, label), extra);
    const items = [nav('#/', 'grid', 'All courses', route.name === 'home')];
    if (App.db.courses.length) {
      const cur = c || App.db.courses.find((x) => x.id === App.db.ui.lastCourse) || null;
      items.push(h('div', { class: 'nav-label lbl' }, 'Course'));
      const sw = h('button', { class: 'course-sw', title: cur ? cur.title : 'Choose a course', onclick: () => App.menu(sw, [...App.db.courses.map((x) => ({ label: x.title, icon: x === cur ? 'check' : 'book', onClick: () => App.go('#/c/' + x.id) })), '-', { label: 'New course', icon: 'plus', onClick: () => App.openCourseForm(null) }]) },
        h('span', { class: 'sw-cover', style: { background: cur ? App.coverBg(cur) : 'var(--surface-3)' } }),
        h('span', { class: 'lbl sw-t' }, h('strong', null, cur ? cur.title : 'Choose course'), cur ? (() => { const st = App.stats(cur); return h('small', null, st.total ? `${st.done}/${st.total} lessons · ${st.pct}%` : 'Empty'); })() : null),
        h('span', { class: 'lbl' }, ic('chevrons-up-down')));
      items.push(sw);
      if (cur) {
        const lessonsActive = route.name === 'course' || route.name === 'lesson';
        const hwActive = route.name === 'homeworkList' || route.name === 'homework';
        items.push(nav('#/c/' + cur.id, 'book', 'Lessons', lessonsActive), nav('#/c/' + cur.id + '/hw', 'clipboard', 'Homework', hwActive, cur.homework.length ? h('span', { class: 'count lbl' }, cur.homework.filter((x) => !x.done).length || '') : null));
      }
    }
    statusEl = h('span', { class: 'save-ind', role: 'status' });
    const editSw = h('label', { class: 'edit-sw', title: 'Edit mode: add, rename, reorder and delete things' }, h('input', { type: 'checkbox', checked: App.ui.edit, onchange: (e) => App.setEdit(e.target.checked) }), h('i'), h('span', { class: 'lbl' }, 'Edit mode'));
    const el = h('aside', { class: 'rail' },
      h('a', { class: 'brand', href: '#/', title: 'Campus Catalog' }, h('span', { class: 'logo' }, ic('play')), h('span', { class: 'lbl' }, 'Campus Catalog')),
      h('nav', { class: 'rail-nav', 'aria-label': 'Main' }, items),
      h('div', { class: 'rail-foot' }, editSw, nav('#/settings', 'sliders', 'Settings', route.name === 'settings'), h('div', { class: 'foot-meta lbl' }, statusEl)));
    paintStatus(window.__status || 'saved');
    return { el, mini };
  }
  function paintStatus(s) {
    window.__status = s;
    if (!statusEl) return;
    statusEl.className = 'save-ind ' + s;
    statusEl.textContent = s === 'saving' ? 'Saving…' : s === 'error' ? 'Couldn’t save — retrying' : 'All changes saved';
  }
  App.onStatus(paintStatus);

  App.render = async ({ keepScroll = false } = {}) => {
    App.closeMenu();
    const route = parse();
    leaveFns.forEach((f) => { try { f(); } catch {} }); leaveFns = [];
    if (route.cid && App.course(route.cid)) App.db.ui.lastCourse = route.cid;
    if (route.name !== 'lesson' && route.name !== 'course') delete App.ui.lastLesson;
    const key = location.hash;
    const scroll = keepScroll && key === lastKey ? window.scrollY : 0;
    lastKey = key;
    const view = App.views[route.name](route.cid, route.id);
    const { el, mini } = rail(route);
    const topbar = h('header', { class: 'mtop' }, h('button', { class: 'icon-btn', 'aria-label': 'Open menu', onclick: () => app.classList.add('rail-open') }, ic('menu')), h('span', { class: 'brand-s' }, 'Campus Catalog'));
    const scrim = h('div', { class: 'rail-scrim', onclick: () => app.classList.remove('rail-open') });
    el.addEventListener('click', (e) => { if (e.target.closest('a.nav, a.brand')) app.classList.remove('rail-open'); });
    const open = app.classList.contains('rail-open');
    app.className = 'app' + (mini ? ' rail-mini' : '') + (App.ui.edit ? ' editing' : '') + (open ? ' rail-open' : '');
    const main = h('main', { class: 'main', id: 'view' }, view);
    app.replaceChildren(el, scrim, topbar, main);
    window.scrollTo(0, scroll);
    document.title = (route.name === 'lesson' && App.course(route.cid) ? (App.flat(App.course(route.cid)).find((x) => x.l.id === route.id) || { l: { title: 'Lesson' } }).l.title + ' · ' : '') + 'Campus Catalog';
  };

  window.addEventListener('hashchange', () => App.render());
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') app.classList.remove('rail-open');
  });

  try { new EventSource('/api/alive'); } catch {} // lets the app quit when this tab is closed
  // forget where we came from unless we're heading back to the course page
  (async () => {
    try { await App.load(); }
    catch (e) { app.replaceChildren(h('div', { class: 'page' }, h('div', { class: 'empty big' }, ic('alert'), h('h3', null, 'Can’t reach the Campus Catalog server'), h('p', { class: 'muted' }, 'Start it with “node server.js” and reload this page.')))); return; }
    App.render();
  })();
})();
