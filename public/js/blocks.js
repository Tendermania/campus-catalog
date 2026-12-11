/* Content blocks: rendering (read mode) + editor (edit mode).
 * A block is { id, type:'text', text } or { id, type:'link', url, title, embed }.
 */
(function () {
  'use strict';
  const { h, ic } = App;
  const IFRAME_ALLOW = 'accelerometer; autoplay; clipboard-write; encrypted-media; fullscreen; gyroscope; picture-in-picture; web-share';
  const IFRAME_SANDBOX = 'allow-scripts allow-same-origin allow-popups allow-presentation allow-forms';
  const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };
  const pathOf = (u) => { try { const x = new URL(u); return (x.pathname + x.search).replace(/\/$/, '') || ''; } catch { return ''; } };

  /* ---------- read mode ---------- */
  function linkView(b) {
    if (!b.url) return null;
    const title = b.title || host(b.url);
    if (b.embed) {
      const e = Fmt.embedFor(b.url);
      let media;
      if (e.kind === 'iframe') media = h('div', { class: 'embed' }, h('iframe', { src: e.src, loading: 'lazy', allow: IFRAME_ALLOW, allowfullscreen: true, referrerpolicy: 'strict-origin-when-cross-origin', sandbox: IFRAME_SANDBOX, title }));
      else if (e.kind === 'video') media = h('video', { class: 'embed-media', src: e.src, controls: true, preload: 'metadata' });
      else if (e.kind === 'audio') media = h('audio', { class: 'embed-audio', src: e.src, controls: true });
      else media = h('img', { class: 'embed-media', src: e.src, alt: title, loading: 'lazy' });
      return h('figure', { class: 'embed-wrap' }, media,
        h('figcaption', null, h('span', { class: 'embed-title' }, b.title || e.label), h('a', { href: b.url, target: '_blank', rel: 'noopener noreferrer' }, 'Open in new tab', ic('external'))));
    }
    return h('a', { class: 'link-card', href: b.url, target: '_blank', rel: 'noopener noreferrer' },
      h('span', { class: 'link-ico' }, ic('link')),
      h('span', { class: 'link-txt' }, h('strong', null, title), h('small', null, host(b.url) + pathOf(b.url))),
      ic('external', 'link-go'));
  }
  App.linkView = linkView;

  const fileUrl = (b) => '/media/' + b.file + '?name=' + encodeURIComponent(b.name || b.file);
  const ftype = (n) => { const e = (String(n).split('.').pop() || '').toLowerCase(); return e && e.length <= 5 && e !== String(n).toLowerCase() ? e.toUpperCase() : 'FILE'; };
  function fileView(b) {
    if (!b.file) return null;
    return h('a', { class: 'link-card file-card', href: fileUrl(b), download: b.name || '' },
      h('span', { class: 'link-ico' }, ic('paperclip')),
      h('span', { class: 'link-txt' }, h('strong', null, b.title || b.name || 'Download'), h('small', null, [ftype(b.name), b.size ? App.fmtBytes(b.size) : ''].filter(Boolean).join(' · ') + (b.title && b.name ? ' · ' + b.name : ''))),
      h('span', { class: 'file-dl' }, ic('download'), 'Download'));
  }
  App.fileView = fileView;

  App.renderBlocks = (blocks) => {
    const parts = (blocks || []).map((b) => b.type === 'text' ? (b.text && b.text.trim() ? h('div', { class: 'prose', html: Fmt.render(b.text) }) : null) : b.type === 'file' ? fileView(b) : linkView(b)).filter(Boolean);
    return h('div', { class: 'blocks' }, parts);
  };
  App.blocksHaveContent = (blocks) => (blocks || []).some((b) => (b.type === 'text' ? b.text && b.text.trim() : b.type === 'file' ? b.file : b.url));
  App.blocksToPlain = (blocks) => (blocks || []).map((b) => (b.type === 'text' ? b.text : b.type === 'file' ? '' : [b.title, b.url].filter(Boolean).join(': '))).filter(Boolean).join('\n\n');

  /* ---------- edit mode ---------- */
  function wrapSel(ta, a, b = a) {
    const { selectionStart: s, selectionEnd: e, value: v } = ta;
    const sel = v.slice(s, e) || 'text';
    ta.value = v.slice(0, s) + a + sel + b + v.slice(e);
    ta.focus(); ta.setSelectionRange(s + a.length, s + a.length + sel.length);
    ta.dispatchEvent(new Event('input'));
  }
  function prefixLines(ta, p) {
    const { selectionStart: s, selectionEnd: e, value: v } = ta;
    const ls = v.lastIndexOf('\n', s - 1) + 1; let le = v.indexOf('\n', e); if (le < 0) le = v.length;
    const seg = v.slice(ls, le).split('\n').map((l) => (l.startsWith(p) ? l.slice(p.length) : p + l)).join('\n');
    ta.value = v.slice(0, ls) + seg + v.slice(le);
    ta.focus(); ta.setSelectionRange(ls, ls + seg.length);
    ta.dispatchEvent(new Event('input'));
  }

  // Small formatting toolbar for any textarea (bold, italic, heading, bullets, numbers, quote).
  App.mdTools = (ta) => h('div', { class: 'bed-tools md-tools', role: 'toolbar', 'aria-label': 'Formatting' },
    ...[['B', 'Bold', () => wrapSel(ta, '**')], ['I', 'Italic', () => wrapSel(ta, '*')], ['H', 'Heading', () => prefixLines(ta, '## ')], ['•', 'Bulleted list', () => prefixLines(ta, '- ')], ['1.', 'Numbered list', () => prefixLines(ta, '1. ')], ['“', 'Quote', () => prefixLines(ta, '> ')]]
      .map(([t, title, fn]) => h('button', { class: 'tool-btn', type: 'button', title, 'aria-label': title, onclick: fn }, t)));

  // owner.blocks is edited in place. onChange fires on every edit.
  App.blocksEditor = (owner, { onChange = () => {}, label = 'Content' } = {}) => {
    owner.blocks = owner.blocks || [];
    const root = h('div', { class: 'bed' });

    const change = () => onChange();
    const move = (i, d) => { const j = i + d; if (j < 0 || j >= owner.blocks.length) return; App.moveItem(owner.blocks, i, j); change(); render(); };
    const del = (i) => { owner.blocks.splice(i, 1); change(); render(); };

    // A URL alone on a line becomes its own link block (with the line above as its label).
    function splitOutUrls(i) {
      const b = owner.blocks[i];
      if (!b || b.type !== 'text' || !b.text.split('\n').some((l) => Fmt.URL_LINE.test(l))) return false;
      const parts = Fmt.splitUrls(b.text);
      if (parts.length === 1 && parts[0].type === 'text') return false;
      owner.blocks.splice(i, 1, ...parts);
      change(); render();
      App.toast('Turned a URL into a link block — flip “Embed” on to show it inline.', { type: 'success' });
      return true;
    }

    function textBlock(b, i) {
      let mode = 'write';
      const ta = h('textarea', { class: 'input bed-ta', rows: 3, placeholder: 'Write here… use **bold**, ## headings, - lists. Put a URL on its own line to make a link.', value: b.text || '' });
      const fit = App.autosize(ta);
      ta.addEventListener('input', () => { b.text = ta.value; change(); });
      ta.addEventListener('blur', () => { splitOutUrls(i); });
      const prev = h('div', { class: 'prose bed-prev' });
      const body = h('div', { class: 'bed-body' }, ta);
      const tools = h('div', { class: 'bed-tools' },
        ...[['B', 'Bold', () => wrapSel(ta, '**')], ['I', 'Italic', () => wrapSel(ta, '*')], ['H', 'Heading', () => prefixLines(ta, '## ')], ['•', 'Bulleted list', () => prefixLines(ta, '- ')], ['“', 'Quote', () => prefixLines(ta, '> ')]]
          .map(([t, title, fn]) => h('button', { class: 'tool-btn', type: 'button', title, 'aria-label': title, onclick: fn }, t)),
        h('button', { class: 'tool-btn', type: 'button', title: 'Link', 'aria-label': 'Link', onclick: () => wrapSel(ta, '[', '](https://)') }, ic('link')));
      const seg = h('div', { class: 'seg' },
        ...['write', 'preview'].map((m) => h('button', { type: 'button', class: m === mode ? 'on' : '', onclick: (e) => {
          mode = m; seg.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === e.currentTarget));
          if (m === 'preview') { prev.innerHTML = Fmt.render(ta.value) || '<p class="muted">Nothing to preview yet.</p>'; body.replaceChildren(prev); tools.style.visibility = 'hidden'; }
          else { body.replaceChildren(ta); tools.style.visibility = ''; fit(); ta.focus(); }
        } }, m === 'write' ? 'Write' : 'Preview')));
      return h('div', { class: 'bblock', 'data-id': b.id }, head('Text', 'file-text', i, h('div', { class: 'bed-headmid' }, seg, tools)), body);
    }

    function linkBlock(b, i) {
      const previewHolder = h('div', { class: 'bed-linkprev' });
      const hint = h('small', { class: 'muted' });
      const paint = () => {
        previewHolder.replaceChildren(); hint.textContent = '';
        if (!b.url) return;
        const e = Fmt.embedFor(b.url);
        hint.textContent = b.embed ? (e.generic ? 'Embedding as a web page — some sites refuse to be embedded; if it stays blank, turn embed off.' : `Detected: ${e.label}`) : (e.generic ? 'Shows as a link card.' : `${e.label} detected — turn on “Embed” to play it right in the lesson.`);
        const v = linkView(b); if (v) previewHolder.append(v);
      };
      const url = h('input', { class: 'input', type: 'url', placeholder: 'https://…', value: b.url || '', 'aria-label': 'URL' });
      const title = h('input', { class: 'input', type: 'text', placeholder: 'Label (optional)', value: b.title || '', 'aria-label': 'Label' });
      url.addEventListener('input', () => { b.url = url.value.trim(); change(); });
      url.addEventListener('change', paint);
      title.addEventListener('input', () => { b.title = title.value; change(); });
      title.addEventListener('change', paint);
      const sw = h('label', { class: 'switch', title: 'Show this link as an embedded player/page inside the lesson' },
        h('input', { type: 'checkbox', checked: !!b.embed, onchange: (e) => { b.embed = e.target.checked; change(); paint(); } }), h('i'), h('span', null, 'Embed'));
      paint();
      return h('div', { class: 'bblock', 'data-id': b.id }, head('Link', 'link', i, null),
        h('div', { class: 'bed-linkrow' }, url, title, sw), hint, previewHolder);
    }

    function fileBlock(b, i) {
      const status = h('div', { class: 'file-status' });
      const bar = h('i');
      const title = h('input', { class: 'input', type: 'text', placeholder: 'Label (optional), e.g. Worksheet', value: b.title || '', 'aria-label': 'Label' });
      title.addEventListener('input', () => { b.title = title.value; change(); });
      const picker = h('input', { type: 'file', hidden: true });
      const info = h('div', { class: 'file-info' });
      const paint = () => {
        info.replaceChildren();
        if (b.file) info.append(fileView(b));
        else if (b._up) info.append(h('div', { class: 'bar thin' }, bar), h('small', { class: 'muted' }, 'Uploading ' + (b.name || '') + '…'));
        else info.append(h('div', { class: 'file-drop', tabindex: '0', role: 'button', onclick: () => picker.click(), onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); picker.click(); } } }, ic('upload'), h('div', null, h('strong', null, 'Choose a file to attach'), h('small', { class: 'muted' }, 'A .zip works best for several files. Any size, any type except web pages & scripts.'))));
        replace.hidden = !b.file;
      };
      const replace = h('button', { class: 'btn sm', type: 'button', onclick: () => picker.click() }, ic('refresh'), 'Replace file');
      async function go(f) {
        if (!f) return;
        b.name = f.name; b.size = f.size; b.file = ''; b._up = true; paint();
        try {
          const r = await App.upload(f, { name: f.name, kind: 'file', onProgress: (p) => { bar.style.width = Math.round(p * 100) + '%'; } });
          b.file = r.file; b.name = f.name; b.size = f.size;
        } catch (e) { if (e.message !== 'Cancelled') App.toast(e.message, { type: 'error' }); b.name = ''; b.size = 0; }
        b._up = false; paint(); change();
      }
      picker.addEventListener('change', () => { go(picker.files[0]); picker.value = ''; });
      paint();
      return h('div', { class: 'bblock', 'data-id': b.id }, head('Download', 'paperclip', i, null), h('div', { class: 'bed-linkrow file-row' }, title, replace), info, picker);
    }

    function head(name, icon, i, mid) {
      const n = owner.blocks.length;
      return h('div', { class: 'bed-head' },
        h('span', { class: 'bed-type' }, ic(icon), name), mid,
        h('span', { class: 'bed-actions' },
          h('button', { class: 'icon-btn sm', type: 'button', title: 'Move up', 'aria-label': 'Move up', disabled: i === 0, onclick: () => move(i, -1) }, ic('arrow-up')),
          h('button', { class: 'icon-btn sm', type: 'button', title: 'Move down', 'aria-label': 'Move down', disabled: i === n - 1, onclick: () => move(i, 1) }, ic('arrow-down')),
          h('button', { class: 'icon-btn sm danger', type: 'button', title: 'Delete block', 'aria-label': 'Delete block', onclick: () => del(i) }, ic('trash'))));
    }

    function render() {
      root.replaceChildren();
      root.append(h('div', { class: 'bed-label' }, label));
      if (!owner.blocks.length) root.append(h('p', { class: 'muted bed-empty' }, 'Nothing here yet. Add text, a link, or a downloadable file below.'));
      owner.blocks.forEach((b, i) => root.append(b.type === 'text' ? textBlock(b, i) : b.type === 'file' ? fileBlock(b, i) : linkBlock(b, i)));
      root.append(h('div', { class: 'bed-add' },
        h('button', { class: 'btn sm', type: 'button', onclick: () => { owner.blocks.push({ id: App.uid('b_'), type: 'text', text: '' }); change(); render(); const t = root.querySelectorAll('.bed-ta'); t[t.length - 1].focus(); } }, ic('plus'), 'Text'),
        h('button', { class: 'btn sm', type: 'button', onclick: () => { owner.blocks.push({ id: App.uid('b_'), type: 'link', url: '', title: '', embed: false }); change(); render(); const t = root.querySelectorAll('.bed-linkrow input[type=url]'); t[t.length - 1].focus(); } }, ic('link'), 'Link / embed'),
        h('button', { class: 'btn sm', type: 'button', onclick: () => { owner.blocks.push({ id: App.uid('b_'), type: 'file', file: '', name: '', size: 0, title: '' }); change(); render(); const t = root.querySelectorAll('.file-drop'); t.length && t[t.length - 1].focus(); } }, ic('paperclip'), 'Download / file')));
    }
    render();
    return root;
  };
})();
