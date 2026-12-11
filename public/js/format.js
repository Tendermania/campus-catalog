/* Text helpers shared by the browser and the Node seed script:
 * - tiny, safe markdown renderer
 * - URL → embed detection
 * - plain-text → structured blocks (headings, lists, link blocks)
 */
(function (root) {
  'use strict';
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = () => 'b_' + Math.random().toString(36).slice(2, 9);

  /* ---------- inline + block rendering ---------- */
  function inline(src) {
    const codes = [];
    let s = esc(src).replace(/`([^`\n]+)`/g, (_, c) => { codes.push(c); return '\u0001' + (codes.length - 1) + '\u0001'; });
    s = s.replace(/\[([^\]\n]+)\]\(((?:https?:\/\/|mailto:)[^\s)]+)\)/g, (_, t, u) => `<a href="${u}" target="_blank" rel="noopener noreferrer">${t}</a>`);
    s = s.replace(/(^|[\s(])(https?:\/\/[^\s<]+[^\s<.,;:!?)\]'"])/g, (_, pre, u) => `${pre}<a href="${u}" target="_blank" rel="noopener noreferrer">${u}</a>`);
    s = s.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/(^|[^*\w])\*([^*\n]+)\*(?!\w)/g, '$1<em>$2</em>');
    return s.replace(/\u0001(\d+)\u0001/g, (_, i) => `<code>${codes[i]}</code>`);
  }

  function render(src) {
    const out = [];
    let para = [], list = null, quote = [];
    const fP = () => { if (para.length) { out.push('<p>' + para.map(inline).join('<br>') + '</p>'); para = []; } };
    const fL = () => { if (list) { out.push(`<${list.t}>` + list.items.map((i) => `<li${i.lv ? ` class="sub" style="margin-left:${i.lv * 1.5}em"` : ''}>${inline(i.s)}</li>`).join('') + `</${list.t}>`); list = null; } };
    const fQ = () => { if (quote.length) { out.push('<blockquote>' + quote.map(inline).join('<br>') + '</blockquote>'); quote = []; } };
    const flush = () => { fP(); fL(); fQ(); };
    for (const raw of String(src || '').replace(/\r/g, '').split('\n')) {
      const line = raw.trimEnd();
      let m;
      if (!line.trim()) { flush(); continue; }
      if ((m = /^(#{1,3})\s+(.*)$/.exec(line))) { flush(); const lv = m[1].length + 1; out.push(`<h${lv}>${inline(m[2])}</h${lv}>`); }
      else if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) { flush(); out.push('<hr>'); }
      else if ((m = /^(\s*)[-*•]\s+(.*)$/.exec(line))) { fP(); fQ(); if (!list || list.t !== 'ul') { fL(); list = { t: 'ul', items: [] }; } list.items.push({ s: m[2], lv: Math.min(3, Math.floor(m[1].replace(/\t/g, '  ').length / 2)) }); }
      else if ((m = /^(\s*)\d+[.)]\s+(.*)$/.exec(line))) { fP(); fQ(); if (!list || list.t !== 'ol') { fL(); list = { t: 'ol', items: [] }; } list.items.push({ s: m[2], lv: Math.min(3, Math.floor(m[1].replace(/\t/g, '  ').length / 2)) }); }
      else if ((m = /^>\s?(.*)$/.exec(line))) { fP(); fL(); quote.push(m[1]); }
      else { fL(); fQ(); para.push(line); }
    }
    flush();
    return out.join('\n');
  }

  /* ---------- URL → embed ---------- */
  function embedFor(url) {
    let u;
    try { u = new URL(url); } catch { return { kind: 'iframe', src: url, label: 'Web page', generic: true }; }
    const host = u.hostname.replace(/^www\./, '').replace(/^m\./, '');
    const path = u.pathname;
    let m, id;
    const start = (() => { const t = u.searchParams.get('t') || u.searchParams.get('start'); const n = t && parseInt(t, 10); return n > 0 ? n : 0; })();
    if (host === 'youtu.be') id = path.slice(1).split('/')[0];
    else if (host.endsWith('youtube.com') || host.endsWith('youtube-nocookie.com')) {
      if (path === '/watch') id = u.searchParams.get('v');
      else if ((m = /^\/(embed|shorts|live|v)\/([\w-]{6,})/.exec(path))) id = m[2];
    }
    if (id && /^[\w-]{6,}$/.test(id)) return { kind: 'iframe', src: `https://www.youtube-nocookie.com/embed/${id}` + (start ? `?start=${start}` : ''), label: 'YouTube video' };
    if (host === 'vimeo.com' && (m = /^\/(?:video\/)?(\d+)(?:\/([a-z0-9]+))?/i.exec(path))) return { kind: 'iframe', src: `https://player.vimeo.com/video/${m[1]}` + (m[2] ? `?h=${m[2]}` : ''), label: 'Vimeo video' };
    if (host === 'loom.com' && (m = /^\/(?:share|embed)\/([a-f0-9]+)/i.exec(path))) return { kind: 'iframe', src: `https://www.loom.com/embed/${m[1]}`, label: 'Loom video' };
    if (host === 'drive.google.com' && (m = /^\/file\/d\/([\w-]+)/.exec(path))) return { kind: 'iframe', src: `https://drive.google.com/file/d/${m[1]}/preview`, label: 'Google Drive file' };
    if (host === 'docs.google.com' && (m = /^\/(document|spreadsheets|presentation)\/d\/([\w-]+)/.exec(path))) return { kind: 'iframe', src: `https://docs.google.com/${m[1]}/d/${m[2]}/${m[1] === 'presentation' ? 'embed' : 'preview'}`, label: 'Google ' + (m[1] === 'document' ? 'Doc' : m[1] === 'spreadsheets' ? 'Sheet' : 'Slides') };
    const ext = (path.split('.').pop() || '').toLowerCase();
    if (['mp4', 'webm', 'mov', 'm4v'].includes(ext)) return { kind: 'video', src: url, label: 'Video file' };
    if (['mp3', 'wav', 'm4a', 'ogg'].includes(ext)) return { kind: 'audio', src: url, label: 'Audio file' };
    if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'avif'].includes(ext)) return { kind: 'image', src: url, label: 'Image' };
    return { kind: 'iframe', src: url, label: 'Web page', generic: true };
  }

  /* ---------- plain text → blocks ---------- */
  const URL_LINE = /^\s*(?:[-*•→]\s*)?<?(https?:\/\/[^\s<>]+)>?\s*$/;

  // A URL alone on a line becomes a link block. A short line right above it becomes its label.
  function splitUrls(text) {
    const lines = String(text || '').replace(/\r/g, '').split('\n');
    const blocks = [];
    let buf = [];
    const flush = () => { const t = buf.join('\n').replace(/^\n+|\n+$/g, ''); if (t.trim()) blocks.push({ id: uid(), type: 'text', text: t }); buf = []; };
    for (const line of lines) {
      const m = URL_LINE.exec(line);
      if (m) {
        let title = '';
        if (buf.length) {
          const pt = buf[buf.length - 1].trim();
          if (pt && pt.length <= 90 && !/[.!;]$/.test(pt) && !/^([-*•]|\d+[.)]|#|>)/.test(pt)) { buf.pop(); title = pt.replace(/[:：]\s*$/, ''); }
        }
        flush();
        blocks.push({ id: uid(), type: 'link', url: m[1], title, embed: false });
      } else buf.push(line);
    }
    flush();
    return blocks;
  }

  const MARK = /^([-*•→▪‣◦]|\d+[.)])\s+/;
  const isShort = (l) => l.length <= 64 && !/[.!;,…]$/.test(l) && !/, /.test(l) && !/^[–—]/.test(l) && !/^https?:/.test(l);
  const titleish = (t) => { const w = t.split(/\s+/).filter((x) => x.replace(/\W/g, '').length > 3); if (!w.length) return false; return w.filter((x) => /^[^a-z]*[A-Z0-9]/.test(x)).length / w.length >= 0.6; };
  const normT = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

  // Guess structure from flat text (Notion/Docs exports lose their formatting).
  // Works line by line: one line = one thought, blank lines are soft separators, 2+ blank lines = new section.
  function smartFormat(raw, { title = '' } = {}) {
    raw = String(raw || '').replace(/\r/g, '');
    if (/^#{1,3}\s/m.test(raw)) return raw.trim(); // already formatted
    const L = []; let gap = 0;
    for (const line of raw.split('\n')) { const t = line.trim(); if (!t) { gap++; continue; } L.push({ t, gap }); gap = 0; }
    if (L.length && title && normT(L[0].t) === normT(title)) { L.shift(); if (L[0]) L[0].gap = 0; }
    const blocks = [];
    for (const { t, gap: g } of L) {
      const last = blocks[blocks.length - 1];
      if (MARK.test(t)) {
        const item = t.replace(MARK, '');
        if (last && last.type === 'list' && g < 2) last.items.push(item); else blocks.push({ type: 'list', items: [item] });
      } else if (isShort(t)) {
        if (last && last.type === 'run' && g < 2) last.items.push(t); else blocks.push({ type: 'run', items: [t] });
      } else blocks.push({ type: 'p', text: t });
    }
    const out = [];
    const bullets = (a) => a.map((x) => '- ' + x).join('\n');
    blocks.forEach((b, i) => {
      if (b.type === 'p') return out.push(b.text);
      if (b.type === 'list') return out.push(bullets(b.items));
      const nx = blocks[i + 1];
      const items = b.items.slice();
      let tail = null;
      if (nx && nx.type === 'p' && items.length > 1) { const l = items[items.length - 1]; if (titleish(l) && !/[:?]$/.test(l)) tail = items.pop(); }
      if (items.length === 1) {
        const t = items[0];
        if (/[:?]$/.test(t)) out.push(`**${t}**`); else if (nx || tail) out.push(`## ${t}`); else out.push(t);
      } else if (/[:?]$/.test(items[0])) { out.push(`**${items[0]}**`); out.push(bullets(items.slice(1))); }
      else out.push(bullets(items));
      if (tail) out.push(`## ${tail}`);
    });
    return out.join('\n\n');
  }

  function toBlocks(raw, { smart = true, title = '' } = {}) {
    let first = true;
    return splitUrls(raw).map((b) => { const r = b.type === 'text' && smart ? { ...b, text: smartFormat(b.text, { title: first ? title : '' }) } : b; first = false; return r; });
  }

  const api = { esc, inline, render, embedFor, splitUrls, smartFormat, toBlocks, URL_LINE };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Fmt = api;
})(typeof window !== 'undefined' ? window : this);
