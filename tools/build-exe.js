// Builds dist/Campus Catalog.exe (Windows x64) — one self-contained file, no install needed.
//   npm i --no-save resedit postject (+ the node-win-x64 tarball for your Node version into node_modules)   then   node tools/build-exe.js
// Also: `node tools/build-exe.js --linux-test` builds a Linux binary from the same code (for testing).
const fs = require('fs'), path = require('path'), cp = require('child_process');
const ROOT = path.join(__dirname, '..'), OUT = path.join(ROOT, 'dist'), TMP = path.join(ROOT, 'build');
const linuxTest = process.argv.includes('--linux-test');
const NAME = 'Campus Catalog';
const pkg = require(path.join(ROOT, 'package.json'));
fs.mkdirSync(OUT, { recursive: true }); fs.mkdirSync(TMP, { recursive: true });

// 1) embed the web app as assets
const assets = {};
(function walk(dir, rel) { for (const f of fs.readdirSync(dir)) { const p = path.join(dir, f), r = rel + '/' + f; fs.statSync(p).isDirectory() ? walk(p, r) : (assets['public' + r] = p); } })(path.join(ROOT, 'public'), '');
fs.writeFileSync(path.join(TMP, 'sea-config.json'), JSON.stringify({ main: path.join(ROOT, 'server.js'), output: path.join(TMP, 'sea-prep.blob'), disableExperimentalSEAWarning: true, assets }, null, 1));
cp.execFileSync(process.execPath, ['--experimental-sea-config', path.join(TMP, 'sea-config.json')], { stdio: 'inherit' });
console.log(`embedded ${Object.keys(assets).length} assets`);

const FUSE = 'NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2';
const postject = () => path.join(ROOT, 'node_modules', '.bin', process.platform === 'win32' ? 'postject.cmd' : 'postject');

if (linuxTest) {
  const out = path.join(OUT, 'campus-catalog-linux');
  fs.copyFileSync(process.execPath, out);
  cp.execFileSync(postject(), [out, 'NODE_SEA_BLOB', path.join(TMP, 'sea-prep.blob'), '--sentinel-fuse', FUSE], { stdio: 'inherit' });
  fs.chmodSync(out, 0o755); console.log('built', out); process.exit(0);
}

// 2) Windows node runtime (same version as the one that made the blob) + icon + version info
(async () => {
  const ResEdit = await import('resedit');
  const src = path.join(ROOT, 'node_modules', 'node-win-x64', 'bin', 'node.exe');
  if (!fs.existsSync(src)) throw new Error('node-win-x64 missing: npm i --no-save node-win-x64@' + process.version.slice(1));
  const exePath = path.join(OUT, NAME + '.exe');
  // 2a) inject the app FIRST: postject re-lays-out the PE so .rsrc is last, which is what makes the resource edit below safe
  fs.copyFileSync(src, exePath);
  cp.execFileSync(postject(), [exePath, 'NODE_SEA_BLOB', path.join(TMP, 'sea-prep.blob'), '--sentinel-fuse', FUSE], { stdio: 'inherit' });
  // 2b) icon + version info (drops the now-invalid Node.js code signature)
  const exe = ResEdit.NtExecutable.from(fs.readFileSync(exePath), { ignoreCert: true });
  const res = ResEdit.NtExecutableResource.from(exe);
  const ico = ResEdit.Data.IconFile.from(fs.readFileSync(path.join(TMP, 'icon.ico')));
  ResEdit.Resource.IconGroupEntry.replaceIconsForResource(res.entries, 1, 1033, ico.icons.map((i) => i.data));
  const vi = ResEdit.Resource.VersionInfo.fromEntries(res.entries)[0] || ResEdit.Resource.VersionInfo.createEmpty();
  const [maj, min, pat] = pkg.version.split('.').map(Number);
  vi.setFileVersion(maj, min, pat, 0, 1033); vi.setProductVersion(maj, min, pat, 0, 1033);
  vi.setStringValues({ lang: 1033, codepage: 1200 }, { FileDescription: NAME, ProductName: NAME, InternalName: NAME, OriginalFilename: NAME + '.exe', CompanyName: '', LegalCopyright: '', FileVersion: pkg.version, ProductVersion: pkg.version });
  vi.outputToResourceEntries(res.entries);
  res.outputResource(exe);
  fs.writeFileSync(exePath, Buffer.from(exe.generate()));
  // 3) sanity: the embedded blob must survive byte-for-byte
  const chk = ResEdit.NtExecutableResource.from(ResEdit.NtExecutable.from(fs.readFileSync(exePath)));
  const blob = chk.entries.find((e) => String(e.id).includes('NODE_SEA_BLOB'));
  if (!blob || Buffer.compare(Buffer.from(blob.bin), fs.readFileSync(path.join(TMP, 'sea-prep.blob'))) !== 0) throw new Error('Embedded app blob was damaged');
  console.log('built', exePath, (fs.statSync(exePath).size / 1048576).toFixed(1) + ' MB');
})().catch((e) => { console.error(e); process.exit(1); });
