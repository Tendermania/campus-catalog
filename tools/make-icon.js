// Renders tools/icon.svg into build/icon.ico (PNG-compressed, 16–256px).
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
(async () => {
  const svg = fs.readFileSync(path.join(__dirname, 'icon.svg'), 'utf8');
  const sizes = [16, 24, 32, 48, 64, 128, 256];
  const b = await chromium.launch(); const pg = await b.newPage({ deviceScaleFactor: 1 });
  const pngs = [];
  for (const s of sizes) {
    await pg.setViewportSize({ width: s, height: s });
    await pg.setContent(`<style>html,body{margin:0;background:transparent}svg{display:block;width:${s}px;height:${s}px}</style>${svg}`);
    pngs.push(await pg.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width: s, height: s } }));
  }
  await b.close();
  fs.mkdirSync(path.join(__dirname, '..', 'build'), { recursive: true });
  fs.writeFileSync(path.join(__dirname, '..', 'build', 'icon-256.png'), pngs[pngs.length - 1]);
  const head = Buffer.alloc(6); head.writeUInt16LE(1, 2); head.writeUInt16LE(sizes.length, 4);
  let offset = 6 + 16 * sizes.length; const dir = [];
  sizes.forEach((s, i) => { const e = Buffer.alloc(16); e[0] = s === 256 ? 0 : s; e[1] = s === 256 ? 0 : s; e.writeUInt16LE(1, 4); e.writeUInt16LE(32, 6); e.writeUInt32LE(pngs[i].length, 8); e.writeUInt32LE(offset, 12); offset += pngs[i].length; dir.push(e); });
  fs.writeFileSync(path.join(__dirname, '..', 'build', 'icon.ico'), Buffer.concat([head, ...dir, ...pngs]));
  console.log('icon.ico written:', sizes.join(','));
})();
