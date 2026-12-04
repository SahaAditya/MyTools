// Renders public/favicon.svg into the PNG/ICO icons the PWA manifest needs.
// Run once with `node scripts/make-icons.mjs` (uses Playwright's Chromium); outputs are committed.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright'); // pre-installed globally
import { readFileSync, writeFileSync } from 'node:fs';

const svg = readFileSync(new URL('../public/favicon.svg', import.meta.url), 'utf8');
const browser = await chromium.launch();
const page = await browser.newPage();

async function render(size, { maskable = false } = {}) {
  const inner = maskable ? Math.round(size * 0.7) : size;
  const bg = maskable ? '#3355ff' : 'transparent';
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<html><body style="margin:0;background:${bg};display:flex;align-items:center;justify-content:center;width:${size}px;height:${size}px">${svg.replace('<svg ', `<svg width="${inner}" height="${inner}" `)}</body></html>`);
  return page.screenshot({ omitBackground: !maskable, type: 'png' });
}

const out = (name, buf) => writeFileSync(new URL(`../public/${name}`, import.meta.url), buf);
out('pwa-192x192.png', await render(192));
out('pwa-512x512.png', await render(512));
out('maskable-512x512.png', await render(512, { maskable: true }));
out('apple-touch-icon.png', await render(180, { maskable: true }));

// favicon.ico with PNG-encoded 16/32/48 entries
const sizes = [16, 32, 48];
const pngs = [];
for (const s of sizes) pngs.push(await render(s));
const header = Buffer.alloc(6 + 16 * sizes.length);
header.writeUInt16LE(0, 0); header.writeUInt16LE(1, 2); header.writeUInt16LE(sizes.length, 4);
let offset = header.length;
sizes.forEach((s, i) => {
  const p = 6 + i * 16;
  header[p] = s; header[p + 1] = s; header.writeUInt16LE(1, p + 4); header.writeUInt16LE(32, p + 6);
  header.writeUInt32LE(pngs[i].length, p + 8); header.writeUInt32LE(offset, p + 12);
  offset += pngs[i].length;
});
out('favicon.ico', Buffer.concat([header, ...pngs]));
await browser.close();
console.log('icons written');
