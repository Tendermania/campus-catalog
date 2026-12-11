#!/usr/bin/env node
/* Campus Catalog — tiny zero-dependency server.
 * - serves the app from /public
 * - stores everything in ./data (db.json + media/)
 * - streams uploads straight to disk, serves video with Range support
 * - proxies requests to any OpenAI-compatible AI server (Ollama, LM Studio, ...)
 */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { Readable } = require('stream');

const PORT = +process.env.PORT || 3000;
const HOST = process.env.HOST || '127.0.0.1';
const ROOT = __dirname;
const PUB = path.join(ROOT, 'public');
const DATA = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(ROOT, 'data');
const MEDIA = path.join(DATA, 'media');
const DB = path.join(DATA, 'db.json');
fs.mkdirSync(MEDIA, { recursive: true });

const MIME = {
  html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8',
  json: 'application/json; charset=utf-8', svg: 'image/svg+xml', ico: 'image/x-icon',
  mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', mkv: 'video/x-matroska', ogv: 'video/ogg',
  mp3: 'audio/mpeg', m4a: 'audio/mp4', wav: 'audio/wav', ogg: 'audio/ogg',
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', avif: 'image/avif',
};
const UPLOADABLE = new Set(['mp4', 'm4v', 'mov', 'webm', 'mkv', 'ogv', 'mp3', 'm4a', 'wav', 'ogg', 'jpg', 'jpeg', 'png', 'webp', 'gif', 'avif']);
const MEDIA_RE = /^[a-f0-9]{16}\.[a-z0-9]{2,5}$/;

const LOOPBACK = new Set(['127.0.0.1', '::1', 'localhost']);
const bindsLoopback = LOOPBACK.has(HOST);

function send(res, code, body, headers = {}) {
  res.writeHead(code, { 'Cache-Control': 'no-store', ...headers });
  res.end(body);
}
const json = (res, code, obj) => send(res, code, JSON.stringify(obj), { 'Content-Type': MIME.json });

// Block DNS-rebinding and cross-site writes to a locally running server.
function guard(req, res) {
  const host = (req.headers.host || '').replace(/:\d+$/, '').replace(/^\[|\]$/g, '');
  if (bindsLoopback && !LOOPBACK.has(host)) { json(res, 403, { error: 'Forbidden host' }); return false; }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    const origin = req.headers.origin;
    if (origin) {
      let ok = false;
      try { ok = new URL(origin).host === req.headers.host; } catch {}
      if (!ok) { json(res, 403, { error: 'Cross-origin request blocked' }); return false; }
    }
  }
  return true;
}

function readBody(req, limit = 60 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = []; let size = 0;
    req.on('data', (c) => { size += c.length; if (size > limit) { reject(new Error('Body too large')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

/* ---------- static + media ---------- */
function serveStatic(req, res, pathname) {
  let rel = decodeURIComponent(pathname);
  if (rel === '/' || rel === '') rel = '/index.html';
  const full = path.normalize(path.join(PUB, rel));
  if (!full.startsWith(PUB + path.sep)) return send(res, 403, 'Forbidden');
  fs.stat(full, (err, st) => {
    if (err || !st.isFile()) return send(res, 404, 'Not found');
    const ext = path.extname(full).slice(1).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': 'no-cache', 'Content-Length': st.size });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(full).pipe(res);
  });
}

function serveMedia(req, res, file) {
  if (!MEDIA_RE.test(file)) return send(res, 404, 'Not found');
  const full = path.join(MEDIA, file);
  fs.stat(full, (err, st) => {
    if (err || !st.isFile()) return send(res, 404, 'Not found');
    const type = MIME[path.extname(file).slice(1)] || 'application/octet-stream';
    const base = { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Cache-Control': 'private, max-age=31536000, immutable' };
    const range = req.headers.range;
    let start = 0, end = st.size - 1, code = 200;
    if (range) {
      const m = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (m && (m[1] || m[2])) {
        if (m[1]) { start = parseInt(m[1], 10); if (m[2]) end = Math.min(parseInt(m[2], 10), st.size - 1); }
        else { start = Math.max(0, st.size - parseInt(m[2], 10)); }
        if (start > end || start >= st.size) return send(res, 416, '', { 'Content-Range': `bytes */${st.size}` });
        code = 206;
      }
    }
    const headers = { ...base, 'Content-Length': end - start + 1 };
    if (code === 206) headers['Content-Range'] = `bytes ${start}-${end}/${st.size}`;
    res.writeHead(code, headers);
    if (req.method === 'HEAD') return res.end();
    const stream = fs.createReadStream(full, { start, end });
    stream.on('error', () => res.destroy());
    res.on('close', () => stream.destroy());
    stream.pipe(res);
  });
}

/* ---------- database ---------- */
let lastBackup = 0;
function writeDb(buf) {
  const tmp = DB + '.tmp';
  fs.writeFileSync(tmp, buf);
  if (fs.existsSync(DB) && Date.now() - lastBackup > 60_000) {
    try { fs.copyFileSync(DB, DB.replace(/\.json$/, '.bak.json')); lastBackup = Date.now(); } catch {}
  }
  fs.renameSync(tmp, DB);
}

function referencedFiles() {
  let text = '';
  try { text = fs.readFileSync(DB, 'utf8'); } catch {}
  return (file) => text.includes(file);
}

function storageInfo() {
  const used = referencedFiles();
  let total = 0, count = 0, unusedBytes = 0, unused = [];
  for (const f of fs.readdirSync(MEDIA)) {
    if (!MEDIA_RE.test(f)) continue;
    const size = fs.statSync(path.join(MEDIA, f)).size;
    total += size; count++;
    if (!used(f)) { unusedBytes += size; unused.push(f); }
  }
  return { total, count, unusedBytes, unused };
}

/* ---------- upload ---------- */
function handleUpload(req, res, url) {
  const name = url.searchParams.get('name') || 'file';
  const ext = path.extname(name).slice(1).toLowerCase();
  if (!UPLOADABLE.has(ext)) return json(res, 400, { error: `Unsupported file type ".${ext}"` });
  const file = crypto.randomBytes(8).toString('hex') + '.' + ext;
  const dest = path.join(MEDIA, file);
  const tmp = dest + '.part';
  const ws = fs.createWriteStream(tmp);
  let size = 0, failed = false;
  const drop = () => { failed = true; ws.destroy(); fs.unlink(tmp, () => {}); };
  req.on('data', (c) => { size += c.length; });
  req.on('close', () => { if (!req.complete) drop(); });
  ws.on('error', (e) => { drop(); if (!res.headersSent) json(res, 500, { error: e.message }); });
  ws.on('finish', () => {
    if (failed) return;
    fs.rename(tmp, dest, (err) => err ? json(res, 500, { error: err.message }) : json(res, 200, { file, size }));
  });
  req.pipe(ws);
}

/* ---------- AI proxy (OpenAI-compatible) ---------- */
function aiTarget(baseUrl, suffix) {
  let u;
  try { u = new URL(String(baseUrl || '').trim().replace(/\/+$/, '') + suffix); } catch { throw new Error('That AI server URL is not valid'); }
  if (!/^https?:$/.test(u.protocol)) throw new Error('AI server URL must start with http:// or https://');
  return u;
}
function aiHeaders(apiKey) {
  const h = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' };
  if (apiKey) h.Authorization = 'Bearer ' + apiKey;
  return h;
}
// On some systems "localhost" resolves to ::1 while local AI servers only listen on 127.0.0.1.
async function fetchLocalFriendly(url, opts) {
  try { return await fetch(url, opts); }
  catch (e) {
    if (url.hostname === 'localhost' && !(opts.signal && opts.signal.aborted)) {
      const alt = new URL(url); alt.hostname = '127.0.0.1';
      return await fetch(alt, opts);
    }
    throw e;
  }
}
function netError(e, url) {
  const code = e && e.cause && e.cause.code;
  if (code === 'ECONNREFUSED') return `Couldn't connect to ${url.origin}. Is your AI server running?`;
  if (code === 'ENOTFOUND') return `Couldn't find the host ${url.hostname}.`;
  return (e && e.message) || 'Request failed';
}

async function aiModels(req, res) {
  let url;
  try {
    const body = JSON.parse((await readBody(req, 1e6)).toString() || '{}');
    url = aiTarget(body.baseUrl, '/models');
    const r = await fetchLocalFriendly(url, { headers: aiHeaders(body.apiKey), signal: AbortSignal.timeout(15000) });
    const text = await r.text();
    if (!r.ok) return json(res, 502, { error: `AI server answered ${r.status}: ${text.slice(0, 300)}` });
    const j = JSON.parse(text);
    const list = (j.data || j.models || []).map((m) => m.id || m.name || m.model).filter(Boolean);
    json(res, 200, { models: list });
  } catch (e) { json(res, 502, { error: netError(e, url || { origin: 'the AI server', hostname: '' }) }); }
}

async function aiChat(req, res) {
  let url;
  const ac = new AbortController();
  res.on('close', () => ac.abort());
  try {
    const body = JSON.parse((await readBody(req, 8e6)).toString() || '{}');
    url = aiTarget(body.baseUrl, '/chat/completions');
    const payload = { model: body.model, messages: body.messages, stream: !!body.stream };
    if (typeof body.temperature === 'number') payload.temperature = body.temperature;
    const r = await fetchLocalFriendly(url, { method: 'POST', headers: aiHeaders(body.apiKey), body: JSON.stringify(payload), signal: ac.signal });
    if (!r.ok) {
      const text = await r.text();
      let msg = text.slice(0, 500);
      try { const j = JSON.parse(text); msg = (j.error && (j.error.message || j.error)) || j.message || msg; } catch {}
      return json(res, 502, { error: `AI server answered ${r.status}: ${msg}` });
    }
    if (body.stream) {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' });
      Readable.fromWeb(r.body).on('error', () => res.end()).pipe(res);
    } else {
      send(res, 200, await r.text(), { 'Content-Type': MIME.json });
    }
  } catch (e) {
    if (ac.signal.aborted) return;
    if (!res.headersSent) json(res, 502, { error: netError(e, url || { origin: 'the AI server', hostname: '' }) });
    else res.end();
  }
}

/* ---------- router ---------- */
const server = http.createServer(async (req, res) => {
  try {
    if (!guard(req, res)) return;
    const url = new URL(req.url, 'http://x');
    const p = url.pathname;

    if (p === '/api/db') {
      if (req.method === 'GET') {
        if (!fs.existsSync(DB)) return json(res, 200, {});
        return send(res, 200, fs.readFileSync(DB), { 'Content-Type': MIME.json });
      }
      if (req.method === 'PUT') {
        const buf = await readBody(req);
        let parsed; try { parsed = JSON.parse(buf.toString()); } catch { return json(res, 400, { error: 'Invalid JSON' }); }
        if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.courses)) return json(res, 400, { error: 'Not a Campus Catalog database' });
        writeDb(buf);
        return json(res, 200, { ok: true });
      }
    }
    if (p === '/api/upload' && req.method === 'POST') return handleUpload(req, res, url);
    if (p === '/api/storage' && req.method === 'GET') { const s = storageInfo(); return json(res, 200, { total: s.total, count: s.count, unusedBytes: s.unusedBytes, unusedCount: s.unused.length }); }
    if (p === '/api/cleanup' && req.method === 'POST') {
      const s = storageInfo();
      s.unused.forEach((f) => fs.unlink(path.join(MEDIA, f), () => {}));
      return json(res, 200, { removed: s.unused.length, bytes: s.unusedBytes });
    }
    if (p === '/api/ai/models' && req.method === 'POST') return aiModels(req, res);
    if (p === '/api/ai/chat' && req.method === 'POST') return aiChat(req, res);
    if (p.startsWith('/media/') && (req.method === 'GET' || req.method === 'HEAD')) return serveMedia(req, res, p.slice(7));
    if (p.startsWith('/api/')) return json(res, 404, { error: 'Not found' });
    if (req.method === 'GET' || req.method === 'HEAD') return serveStatic(req, res, p);
    send(res, 405, 'Method not allowed');
  } catch (e) {
    if (!res.headersSent) json(res, 500, { error: e.message });
    else res.end();
  }
});

// big uploads and slow local models must never be cut off by default timeouts
server.requestTimeout = 0;
server.timeout = 0;
server.keepAliveTimeout = 30_000;

server.listen(PORT, HOST, () => {
  const shown = HOST === '0.0.0.0' ? 'localhost' : HOST;
  console.log(`\n  Campus Catalog is running →  http://${shown}:${PORT}\n  Data folder:        ${DATA}\n`);
});
