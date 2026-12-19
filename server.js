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
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { Readable } = require('stream');
const { execFile } = require('child_process');

// When packaged as a single .exe (Node "single executable"), the web app is embedded as assets.
const sea = (() => { try { const m = require('node:sea'); return m.isSea() ? m : null; } catch { return null; } })();
const APP_NAME = 'Campus Catalog';
const PORT_FIXED = !!process.env.PORT;
// An unusual default port, so Campus Catalog never collides with other local tools (many use 3000/5173/8080).
const PORT0 = +process.env.PORT || 47821;
const HOST = process.env.HOST || '127.0.0.1';
const ROOT = __dirname;
const PUB = path.join(ROOT, 'public');

// Settings that live outside the data folder (so the data folder can be moved): %APPDATA%\Campus Catalog\config.json
function configDir() {
  if (process.env.CAMPUS_CONFIG_DIR) return path.resolve(process.env.CAMPUS_CONFIG_DIR);
  if (process.platform === 'win32') return path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), APP_NAME);
  if (process.platform === 'darwin') return path.join(os.homedir(), 'Library', 'Application Support', APP_NAME);
  return path.join(process.env.XDG_DATA_HOME || path.join(os.homedir(), '.local', 'share'), 'campus-catalog');
}
const CONFIG = path.join(configDir(), 'config.json');
const readConfig = () => { try { return JSON.parse(fs.readFileSync(CONFIG, 'utf8')); } catch { return {}; } };
const writeConfig = (c) => { fs.mkdirSync(path.dirname(CONFIG), { recursive: true }); fs.writeFileSync(CONFIG, JSON.stringify(c, null, 2)); };
const defaultData = () => (sea ? path.join(configDir(), 'data') : path.join(ROOT, 'data'));

let DATA, MEDIA, DB;
function setData(dir) {
  fs.mkdirSync(path.join(dir, 'media'), { recursive: true });
  DATA = dir; MEDIA = path.join(dir, 'media'); DB = path.join(dir, 'db.json');
}
try { setData(process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : (readConfig().dataDir || defaultData())); }
catch (e) { console.error(`Couldn't open the saved data folder (${e.message}). Using the default location instead.`); setData(defaultData()); }

const MIME = {
  html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8',
  json: 'application/json; charset=utf-8', svg: 'image/svg+xml', ico: 'image/x-icon',
  mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', mkv: 'video/x-matroska', ogv: 'video/ogg',
  mp3: 'audio/mpeg', m4a: 'audio/mp4', wav: 'audio/wav', ogg: 'audio/ogg',
  otf: 'font/otf', woff2: 'font/woff2', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', avif: 'image/avif',
};
const UPLOADABLE = new Set(['mp4', 'm4v', 'mov', 'webm', 'mkv', 'ogv', 'mp3', 'm4a', 'wav', 'ogg', 'jpg', 'jpeg', 'png', 'webp', 'gif', 'avif']);
const MEDIA_RE = /^[a-f0-9]{16}\.[a-z0-9]{1,8}$/;
// Anything below can run script when opened in a browser, so attachments with these extensions are refused.
const NEVER_ATTACH = new Set(['html', 'htm', 'xhtml', 'svg', 'js', 'mjs', 'css', 'xml', 'php', 'swf']);
const INLINE = new Set(['mp4', 'm4v', 'mov', 'webm', 'mkv', 'ogv', 'mp3', 'm4a', 'wav', 'ogg', 'jpg', 'jpeg', 'png', 'webp', 'gif', 'avif']);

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
  if (sea) {
    if (rel.includes('..')) return send(res, 403, 'Forbidden');
    let buf;
    try { buf = Buffer.from(sea.getAsset('public' + rel)); } catch { return send(res, 404, 'Not found'); }
    const ext = path.extname(rel).slice(1).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': ext === 'otf' ? 'public, max-age=31536000, immutable' : 'no-cache', 'Content-Length': buf.length });
    return req.method === 'HEAD' ? res.end() : res.end(buf);
  }
  const full = path.normalize(path.join(PUB, rel));
  if (!full.startsWith(PUB + path.sep)) return send(res, 403, 'Forbidden');
  fs.stat(full, (err, st) => {
    if (err || !st.isFile()) return send(res, 404, 'Not found');
    const ext = path.extname(full).slice(1).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': ext === 'otf' ? 'public, max-age=31536000, immutable' : 'no-cache', 'Content-Length': st.size });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(full).pipe(res);
  });
}

function streamFile(req, res, full, st, base) {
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
}

function serveMedia(req, res, file, url) {
  if (!MEDIA_RE.test(file)) return send(res, 404, 'Not found');
  const full = path.join(MEDIA, file);
  fs.stat(full, (err, st) => {
    if (err || !st.isFile()) return send(res, 404, 'Not found');
    const ext = path.extname(file).slice(1);
    const download = !INLINE.has(ext) || url.searchParams.has('dl');
    const type = download && !INLINE.has(ext) ? 'application/octet-stream' : MIME[ext] || 'application/octet-stream';
    const base = { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Cache-Control': 'private, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' };
    if (download) {
      const nice = String(url.searchParams.get('name') || file).replace(/[\u0000-\u001f"\\/:*?<>|]+/g, '_').slice(0, 150) || file;
      base['Content-Disposition'] = `attachment; filename="${nice.replace(/[^\x20-\x7e]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(nice)}`;
    }
    streamFile(req, res, full, st, base);
  });
}


/* ---------- linked videos: played from where they already live on this PC ---------- */
const LINK_EXT = new Set(['mp4', 'm4v', 'mov', 'webm', 'mkv', 'ogv']);
const TEXT_EXT = new Set(['txt', 'md']);
const LINKS = new Map(); // id -> absolute path (rebuilt by the app each time it opens a linked lesson)
const linkId = (p) => crypto.createHash('sha1').update(process.platform === 'win32' ? p.toLowerCase() : p).digest('hex').slice(0, 16);

function registerLink(p) {
  p = String(p || '').trim();
  if (!path.isAbsolute(p)) throw new Error('Choose the file with the file picker so its full location is known.');
  p = path.normalize(p);
  const ext = path.extname(p).slice(1).toLowerCase();
  if (!LINK_EXT.has(ext)) throw new Error(ext ? `".${ext}" isn't a video type the app can play.` : 'That isn’t a video file.');
  const id = linkId(p);
  LINKS.set(id, p);
  let st = null; try { st = fs.statSync(p); if (!st.isFile()) st = null; } catch {}
  return { id, ext, name: path.basename(p), exists: !!st, size: st ? st.size : 0, mtime: st ? Math.round(st.mtimeMs) : 0 };
}

function serveLinked(req, res, id) {
  const full = LINKS.get(id);
  if (!full) return json(res, 404, { error: 'Unknown link' });
  fs.stat(full, (err, st) => {
    if (err || !st.isFile()) return json(res, 404, { error: 'missing', path: full });
    const ext = path.extname(full).slice(1).toLowerCase();
    // no long caching and an ETag from size+mtime: a compressed replacement at the same path loads fresh
    const base = { 'Content-Type': MIME[ext] || 'video/mp4', 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-cache', 'ETag': `"${st.size}-${Math.round(st.mtimeMs)}"`, 'Last-Modified': st.mtime.toUTCString(), 'X-Content-Type-Options': 'nosniff' };
    streamFile(req, res, full, st, base);
  });
}

function pickFiles() {
  if (process.env.CAMPUS_TEST_PICK) return Promise.resolve({ paths: JSON.parse(process.env.CAMPUS_TEST_PICK) });
  return new Promise((resolve) => {
    let cmd, args;
    if (process.platform === 'win32') {
      cmd = 'powershell.exe';
      args = ['-NoProfile', '-STA', '-Command', "Add-Type -AssemblyName System.Windows.Forms; $f = New-Object System.Windows.Forms.OpenFileDialog; $f.Multiselect = $true; $f.Title = 'Choose videos'; $f.Filter = 'Videos|*.mp4;*.m4v;*.mov;*.webm;*.mkv;*.ogv|All files|*.*'; if ($f.ShowDialog() -eq 'OK') { [Console]::OutputEncoding = [Text.Encoding]::UTF8; $f.FileNames -join \"`n\" }"];
    } else if (process.platform === 'darwin') {
      cmd = 'osascript'; args = ['-e', 'set fs to choose file with multiple selections allowed', '-e', 'set o to ""', '-e', 'repeat with f in fs', '-e', 'set o to o & POSIX path of f & linefeed', '-e', 'end repeat', '-e', 'o'];
    } else { cmd = 'zenity'; args = ['--file-selection', '--multiple', '--separator=\n']; }
    execFile(cmd, args, { timeout: 10 * 60 * 1000, maxBuffer: 8e6 }, (err, out) => {
      if (err && err.code === 'ENOENT') return resolve({ unsupported: true });
      const paths = String(out || '').split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
      resolve(paths.length ? { paths } : { cancelled: true });
    });
  });
}

// Recursively list videos and .txt/.md notes in a folder the user picked.
function scanFolder(root) {
  root = path.normalize(String(root || '').trim());
  if (!path.isAbsolute(root) || !fs.existsSync(root) || !fs.statSync(root).isDirectory()) throw new Error('That folder could not be opened.');
  const out = []; let truncated = false;
  (function walk(dir, depth) {
    if (depth > 8) return;
    let ents; try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    ents.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));
    for (const e of ents) {
      if (e.name.startsWith('.') || e.name === 'node_modules') continue;
      const full = path.join(dir, e.name);
      if (e.isDirectory()) { walk(full, depth + 1); continue; }
      if (!e.isFile()) continue;
      if (out.length >= 3000) { truncated = true; return; }
      const ext = path.extname(e.name).slice(1).toLowerCase();
      const rel = path.relative(path.dirname(root), full).split(path.sep).join('/');
      if (LINK_EXT.has(ext)) { let size = 0; try { size = fs.statSync(full).size; } catch {} out.push({ kind: 'video', path: full, name: e.name, rel, size }); }
      else if (TEXT_EXT.has(ext)) {
        let size = 0, content = ''; try { size = fs.statSync(full).size; if (size <= 300 * 1024) content = fs.readFileSync(full, 'utf8'); } catch {}
        out.push({ kind: 'text', path: full, name: e.name, rel, size, content });
      }
    }
  })(root, 0);
  return { root: path.basename(root), files: out, truncated };
}

// Look for files with these names anywhere inside a folder (to repair links after moving things).
function findByName(root, names) {
  root = path.normalize(String(root || '').trim());
  if (!path.isAbsolute(root) || !fs.existsSync(root)) throw new Error('That folder could not be opened.');
  const want = new Map(names.map((n) => [String(n).toLowerCase(), n]));
  const found = {}; let seen = 0;
  (function walk(dir, depth) {
    if (depth > 10 || seen > 60000) return;
    let ents; try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of ents) {
      if (e.name.startsWith('.') ) continue;
      const full = path.join(dir, e.name);
      if (e.isDirectory()) { walk(full, depth + 1); continue; }
      seen++;
      const k = e.name.toLowerCase();
      if (want.has(k) && !found[want.get(k)]) found[want.get(k)] = full;
    }
  })(root, 0);
  return { found };
}


/* ---------- quit when the last browser tab closes ---------- */
// The app page holds an open event stream. When every stream is gone (tab or browser closed) and nobody
// reconnects within a few seconds (a reload reconnects at once), the server exits so the console window closes.
const AUTO_EXIT = process.env.CAMPUS_KEEP_ALIVE === '1' ? false : (sea ? true : process.env.CAMPUS_AUTOEXIT === '1');
const EXIT_GRACE_MS = Number(process.env.CAMPUS_EXIT_GRACE_MS) || 8000;
let liveTabs = 0, exitTimer = null;
function keepAlive(req, res) {
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', 'Connection': 'keep-alive', 'X-Accel-Buffering': 'no' });
  res.write('retry: 1000\n\n');
  liveTabs++; clearTimeout(exitTimer); exitTimer = null;
  const beat = setInterval(() => res.write(': keep-alive\n\n'), 15000);
  res.on('close', () => {
    clearInterval(beat);
    liveTabs = Math.max(0, liveTabs - 1);
    if (AUTO_EXIT && liveTabs === 0) {
      clearTimeout(exitTimer);
      exitTimer = setTimeout(() => { if (liveTabs === 0) { console.log(`\n  ${APP_NAME} closed. Bye!`); process.exit(0); } }, EXIT_GRACE_MS);
    }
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
  const attachment = url.searchParams.get('kind') === 'file';
  let ext = path.extname(name).slice(1).toLowerCase();
  if (attachment) {
    if (!/^[a-z0-9]{1,8}$/.test(ext)) ext = 'bin';
    if (NEVER_ATTACH.has(ext)) return json(res, 400, { error: `“.${ext}” files can’t be attached. Put them in a .zip first.` });
  } else if (!UPLOADABLE.has(ext)) return json(res, 400, { error: `Unsupported file type ".${ext}"` });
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

/* ---------- data folder location ---------- */
function browseFolder() {
  if (process.env.CAMPUS_TEST_FOLDER) return Promise.resolve({ path: process.env.CAMPUS_TEST_FOLDER });
  return new Promise((resolve) => {
    let cmd, args;
    if (process.platform === 'win32') {
      cmd = 'powershell.exe';
      args = ['-NoProfile', '-STA', '-Command', "Add-Type -AssemblyName System.Windows.Forms; $f = New-Object System.Windows.Forms.FolderBrowserDialog; $f.Description = 'Choose a folder'; $f.ShowNewFolderButton = $true; if ($f.ShowDialog() -eq 'OK') { [Console]::Out.Write($f.SelectedPath) }"];
    } else if (process.platform === 'darwin') {
      cmd = 'osascript'; args = ['-e', 'POSIX path of (choose folder)'];
    } else { cmd = 'zenity'; args = ['--file-selection', '--directory']; }
    execFile(cmd, args, { timeout: 5 * 60 * 1000 }, (err, out) => {
      if (err && err.code === 'ENOENT') return resolve({ unsupported: true });
      const p = String(out || '').trim();
      resolve(p ? { path: p } : { cancelled: true });
    });
  });
}

const inside = (child, parent) => { const r = path.relative(parent, child); return r === '' || (!r.startsWith('..') && !path.isAbsolute(r)); };

async function changeDataLocation(req, res) {
  const body = JSON.parse((await readBody(req, 1e6)).toString() || '{}');
  const picked = String(body.path || '').trim();
  if (!picked || !path.isAbsolute(picked)) return json(res, 400, { error: 'Please choose a full folder path, like D:\\Campus Catalog.' });
  const old = DATA;
  if (body.mode === 'use') {
    let dir = [picked, path.join(picked, 'data')].find((d) => fs.existsSync(path.join(d, 'db.json')));
    if (!dir) return json(res, 400, { error: 'No Campus Catalog data (db.json) found in that folder.' });
    if (path.resolve(dir) === path.resolve(old)) return json(res, 200, { dir });
    setData(dir); writeConfig({ ...readConfig(), dataDir: dir });
    return json(res, 200, { dir });
  }
  // move: copy everything into "<picked>/Campus Catalog Data", then switch
  const target = path.basename(picked) === 'Campus Catalog Data' ? picked : path.join(picked, 'Campus Catalog Data');
  if (inside(target, old) || inside(old, target)) return json(res, 400, { error: 'Pick a folder that isn’t inside the current data folder.' });
  if (fs.existsSync(path.join(target, 'db.json'))) return json(res, 400, { error: 'That folder already contains Campus Catalog data. Use “Use existing data folder” instead.' });
  await fs.promises.mkdir(path.join(target, 'media'), { recursive: true });
  for (const name of fs.readdirSync(old)) {
    if (name.endsWith('.tmp') || name.endsWith('.part')) continue;
    await fs.promises.cp(path.join(old, name), path.join(target, name), { recursive: true });
  }
  if (!fs.existsSync(path.join(target, 'db.json')) && fs.existsSync(path.join(old, 'db.json'))) throw new Error('Copy failed — your data was not moved.');
  setData(target); writeConfig({ ...readConfig(), dataDir: target });
  if (body.deleteOld) {
    for (const name of fs.readdirSync(old)) { try { fs.rmSync(path.join(old, name), { recursive: true, force: true }); } catch {} }
    try { fs.rmdirSync(old); } catch {}
  }
  json(res, 200, { dir: target });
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
    if (p === '/api/alive' && req.method === 'GET') return keepAlive(req, res);
    if (p === '/api/ping') return json(res, 200, { app: 'campus-catalog' });
    if (p === '/api/data-location' && req.method === 'GET') return json(res, 200, { dir: DATA, defaultDir: defaultData(), custom: !!readConfig().dataDir });
    if (p === '/api/data-location' && req.method === 'POST') return changeDataLocation(req, res).catch((e) => json(res, 500, { error: e.message }));
    if (p === '/api/browse-folder' && req.method === 'POST') return json(res, 200, await browseFolder());
    if (p === '/api/pick-files' && req.method === 'POST') return json(res, 200, await pickFiles());
    if (p === '/api/link' && req.method === 'POST') {
      const b = JSON.parse((await readBody(req, 1e6)).toString() || '{}');
      try { return json(res, 200, registerLink(b.path)); } catch (e) { return json(res, 400, { error: e.message }); }
    }
    if (p === '/api/link-check' && req.method === 'POST') {
      const b = JSON.parse((await readBody(req, 5e6)).toString() || '{}');
      const out = {};
      for (const q of (Array.isArray(b.paths) ? b.paths : []).slice(0, 5000)) { try { out[q] = registerLink(q); } catch (e) { out[q] = { exists: false, error: e.message }; } }
      return json(res, 200, { results: out });
    }
    if (p === '/api/scan-folder' && req.method === 'POST') {
      const b = JSON.parse((await readBody(req, 1e6)).toString() || '{}');
      try { return json(res, 200, scanFolder(b.path)); } catch (e) { return json(res, 400, { error: e.message }); }
    }
    if (p === '/api/find-files' && req.method === 'POST') {
      const b = JSON.parse((await readBody(req, 5e6)).toString() || '{}');
      try { return json(res, 200, findByName(b.path, Array.isArray(b.names) ? b.names : [])); } catch (e) { return json(res, 400, { error: e.message }); }
    }
    if (p.startsWith('/linked/') && (req.method === 'GET' || req.method === 'HEAD')) return serveLinked(req, res, p.slice(8));
    if (p === '/api/upload' && req.method === 'POST') return handleUpload(req, res, url);
    if (p === '/api/storage' && req.method === 'GET') { const s = storageInfo(); return json(res, 200, { total: s.total, count: s.count, unusedBytes: s.unusedBytes, unusedCount: s.unused.length }); }
    if (p === '/api/cleanup' && req.method === 'POST') {
      const s = storageInfo();
      s.unused.forEach((f) => fs.unlink(path.join(MEDIA, f), () => {}));
      return json(res, 200, { removed: s.unused.length, bytes: s.unusedBytes });
    }
    if (p === '/api/ai/models' && req.method === 'POST') return aiModels(req, res);
    if (p === '/api/ai/chat' && req.method === 'POST') return aiChat(req, res);
    if (p.startsWith('/media/') && (req.method === 'GET' || req.method === 'HEAD')) return serveMedia(req, res, p.slice(7), url);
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

function openBrowser(url) {
  const [cmd, args] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '""', url]] : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]];
  try { execFile(cmd, args, { windowsHide: true }, () => {}); } catch {}
}
async function isCampus(port) {
  try { const r = await fetch(`http://127.0.0.1:${port}/api/ping`, { signal: AbortSignal.timeout(1500) }); return (await r.json()).app === 'campus-catalog'; } catch { return false; }
}
function start(port, tries = 0) {
  const onError = async (e) => {
    server.off('error', onError);
    if (e.code === 'EADDRINUSE') {
      if (await isCampus(port)) { // already open: just bring the app up in the browser
        console.log(`${APP_NAME} is already running — opening it.`);
        if (sea || process.env.OPEN_BROWSER) openBrowser(`http://localhost:${port}`);
        return setTimeout(() => process.exit(0), 600);
      }
      if (!PORT_FIXED && tries < 15) return start(port + 1, tries + 1);
    }
    console.error(`Couldn't start: ${e.message}`);
    setTimeout(() => process.exit(1), 4000);
  };
  server.once('error', onError);
  server.listen(port, HOST, () => {
    server.off('error', onError);
    const shown = HOST === '0.0.0.0' ? 'localhost' : HOST === '127.0.0.1' ? 'localhost' : HOST;
    const url = `http://${shown}:${port}`;
    process.title = APP_NAME;
    console.log(`\n  ${APP_NAME} is running →  ${url}\n  Data folder: ${DATA}\n\n  Close the browser tab and this window closes by itself.\n`);
    if (sea || process.env.OPEN_BROWSER) openBrowser(url);
  });
}
start(PORT0);
