// End-to-end smoke test of the BUILT site in headless Chromium.
//
//   BASE_PATH=/MyTools/ npm run build
//   npx vite preview --port 4173 --base /MyTools/ &
//   node scripts/e2e.mjs [http://localhost:4173/MyTools/]
//
// For a sample of tools in every category it uploads a generated fixture,
// clicks Convert, waits for a result and checks:
//   - the conversion succeeded,
//   - Playwright saw 0 network requests (page + workers) between Convert and result,
//   - the app's own "Network requests during conversion" readout says 0,
//   - no fetch/XHR/sendBeacon calls and no file names in console or storage,
//   - after going offline, tools still load and convert.
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright'); // pre-installed globally in CI images; or `npm i -D playwright`
const { PDFDocument, StandardFonts } = await import('pdf-lib');
const { zipSync, strToU8 } = await import('fflate');
const XLSX = await import('xlsx');

const BASE = process.argv[2] || 'http://localhost:4173/MyTools/';
const dir = mkdtempSync(path.join(tmpdir(), 'mytools-fixtures-'));
const fx = (name, data) => { const p = path.join(dir, name); writeFileSync(p, data); return p; };
const SECRET = 'secret-holiday-photo'; // file-name marker that must never appear in logs/storage

// ---------------------------------------------------------------- fixtures
function bmp(w, h) {
  const row = Math.ceil((w * 3) / 4) * 4, size = 54 + row * h, b = Buffer.alloc(size);
  b.write('BM'); b.writeUInt32LE(size, 2); b.writeUInt32LE(54, 10); b.writeUInt32LE(40, 14);
  b.writeInt32LE(w, 18); b.writeInt32LE(h, 22); b.writeUInt16LE(1, 26); b.writeUInt16LE(24, 28); b.writeUInt32LE(row * h, 34);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = 54 + y * row + x * 3; b[o] = x * 4; b[o + 1] = y * 4; b[o + 2] = 200; }
  return b;
}
function tiff(w, h) {
  const n = 9, ifdOff = 8, dataOff = ifdOff + 2 + n * 12 + 4 + 6, b = Buffer.alloc(dataOff + w * h * 3);
  b.write('II'); b.writeUInt16LE(42, 2); b.writeUInt32LE(ifdOff, 4); b.writeUInt16LE(n, ifdOff);
  const bpsOff = ifdOff + 2 + n * 12 + 4;
  const tags = [[256, 3, 1, w], [257, 3, 1, h], [258, 3, 3, bpsOff], [259, 3, 1, 1], [262, 3, 1, 2], [273, 4, 1, dataOff], [277, 3, 1, 3], [278, 3, 1, h], [279, 4, 1, w * h * 3]];
  tags.forEach(([tag, type, count, val], i) => { const o = ifdOff + 2 + i * 12; b.writeUInt16LE(tag, o); b.writeUInt16LE(type, o + 2); b.writeUInt32LE(count, o + 4); type === 3 && count === 1 ? b.writeUInt16LE(val, o + 8) : b.writeUInt32LE(val, o + 8); });
  b.writeUInt16LE(8, bpsOff); b.writeUInt16LE(8, bpsOff + 2); b.writeUInt16LE(8, bpsOff + 4);
  for (let i = 0; i < w * h; i++) { b[dataOff + i * 3] = 255; b[dataOff + i * 3 + 1] = (i * 3) & 255; b[dataOff + i * 3 + 2] = 40; }
  return b;
}
function wav(seconds = 0.5, rate = 22050) {
  const n = Math.floor(seconds * rate), b = Buffer.alloc(44 + n * 2);
  b.write('RIFF'); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin((i / rate) * 2 * Math.PI * 440) * 8000), 44 + i * 2);
  return b;
}
const GIF = Buffer.from('R0lGODlhAgACAIABAP8AAP///yH5BAEAAAEALAAAAAACAAIAAAICjAUAOw==', 'base64');
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="30" viewBox="0 0 40 30"><rect width="40" height="30" fill="#3355ff"/><circle cx="20" cy="15" r="10" fill="#fff"/></svg>';

async function makePdf(pages = 3) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= pages; i++) doc.addPage([300, 400]).drawText(`Hello page ${i}`, { x: 40, y: 340, size: 20, font });
  return Buffer.from(await doc.save());
}
const docx = () => Buffer.from(zipSync({
  '[Content_Types].xml': strToU8('<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'),
  '_rels/.rels': strToU8('<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'),
  'word/document.xml': strToU8('<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Hello DOCX world</w:t></w:r></w:p></w:body></w:document>'),
}));
function xlsx() {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['name', 'qty'], ['apple', 3], ['pear', 5]]), 'Fruit');
  return Buffer.from(XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }));
}
const epub = () => Buffer.from(zipSync({
  mimetype: strToU8('application/epub+zip'),
  'META-INF/container.xml': strToU8('<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>'),
  'OEBPS/content.opf': strToU8('<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>Test Book</dc:title></metadata><manifest><item id="c1" href="ch1.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="c1"/></spine></package>'),
  'OEBPS/ch1.xhtml': strToU8('<?xml version="1.0"?><html xmlns="http://www.w3.org/1999/xhtml"><body><h1>Chapter One</h1><p>It was a quiet offline night.</p></body></html>'),
}));

async function imageFixtures(browser) {
  const page = await browser.newPage();
  const out = await page.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 64; c.height = 48;
    const g = c.getContext('2d'); g.fillStyle = '#e33'; g.fillRect(0, 0, 64, 48); g.fillStyle = '#33e'; g.fillRect(16, 12, 32, 24);
    const enc = async (t) => { const b = await new Promise((r) => c.toBlob(r, t, 0.9)); return Array.from(new Uint8Array(await b.arrayBuffer())); };
    return { png: await enc('image/png'), jpg: await enc('image/jpeg'), webp: await enc('image/webp') };
  });
  await page.close();
  return { png: Buffer.from(out.png), jpg: Buffer.from(out.jpg), webp: Buffer.from(out.webp) };
}

// ---------------------------------------------------------------- run
const browser = await chromium.launch();
const img = await imageFixtures(browser);
const F = {
  png: fx(`${SECRET}.png`, img.png),
  jpg: fx(`${SECRET}.jpg`, img.jpg),
  jpg2: fx('second.jpg', img.jpg),
  webp: fx(`${SECRET}.webp`, img.webp),
  bmp: fx(`${SECRET}.bmp`, bmp(32, 24)),
  gif: fx(`${SECRET}.gif`, GIF),
  svg: fx(`${SECRET}.svg`, SVG),
  tiff: fx(`${SECRET}.tiff`, tiff(16, 12)),
  pdf: fx(`${SECRET}.pdf`, await makePdf(3)),
  pdf2: fx('other.pdf', await makePdf(2)),
  docx: fx(`${SECRET}.docx`, docx()),
  xlsx: fx(`${SECRET}.xlsx`, xlsx()),
  epub: fx(`${SECRET}.epub`, epub()),
  cbz: fx(`${SECRET}.cbz`, Buffer.from(zipSync({ 'p2.png': img.png, 'p1.jpg': img.jpg }))),
  zip: fx(`${SECRET}.zip`, Buffer.from(zipSync({ 'a.txt': strToU8('hello'), 'dir/b.txt': strToU8('world') }))),
  wav: fx(`${SECRET}.wav`, wav()),
  txt: fx(`${SECRET}.txt`, 'just some text\n'.repeat(20)),
  ttf: existsSync('/usr/share/fonts/truetype/crosextra/Carlito-Regular.ttf') ? fx(`${SECRET}.ttf`, readFileSync('/usr/share/fonts/truetype/crosextra/Carlito-Regular.ttf')) : null,
};
execSync(`tar -cf ${path.join(dir, SECRET + '.tar')} -C ${dir} ${SECRET}.txt second.jpg`);
F.tar = path.join(dir, SECRET + '.tar');
execSync(`gzip -k -c ${F.txt} > ${path.join(dir, SECRET + '.txt.gz')}`);
F.gz = path.join(dir, SECRET + '.txt.gz');
// Optional fixtures for formats Node can't easily write: generated only if the encoders exist locally.
const tryMake = (name, cmd) => { try { execSync(cmd, { stdio: 'ignore' }); return existsSync(path.join(dir, name)) ? path.join(dir, name) : null; } catch { return null; } };
F.heic = tryMake(`${SECRET}.heic`, `python3 -c "from PIL import Image; import pillow_heif; pillow_heif.register_heif_opener(); Image.new('RGB',(64,48),(40,160,40)).save('${dir}/${SECRET}.heic')"`);
F.avif = tryMake(`${SECRET}.avif`, `python3 -c "from PIL import Image; Image.new('RGB',(64,48),(200,40,40)).save('${dir}/${SECRET}.avif')"`);
F.jxl = tryMake(`${SECRET}.jxl`, `ffmpeg -loglevel error -y -f lavfi -i testsrc=size=64x48:duration=1 -frames:v 1 ${dir}/${SECRET}.jxl`);
F.mp3 = tryMake(`${SECRET}.mp3`, `ffmpeg -loglevel error -y -f lavfi -i sine=frequency=440:duration=1 -c:a libmp3lame ${dir}/${SECRET}.mp3`);

const context = await browser.newContext({ acceptDownloads: true });
const consoleLines = [];
const pageErrors = [];
let netLog = [];
const sniff = (req) => { if (/^https?:/.test(req.url())) netLog.push(req.url()); };
context.on('request', sniff); // includes requests from workers and service worker fetches from pages

// Instrument fetch / XHR / sendBeacon in the page so tool code paths can be audited.
await context.addInitScript(() => {
  const calls = (window.__netCalls = []);
  const of = window.fetch; window.fetch = function (...a) { calls.push(['fetch', String(a[0])]); return of.apply(this, a); };
  const ox = XMLHttpRequest.prototype.open; XMLHttpRequest.prototype.open = function (...a) { calls.push(['xhr', String(a[1])]); return ox.apply(this, a); };
  const ob = navigator.sendBeacon?.bind(navigator); if (ob) navigator.sendBeacon = (...a) => { calls.push(['beacon', String(a[0])]); return ob(...a); };
});

const page = await context.newPage();
page.on('console', (m) => consoleLines.push(`[${m.type()}] ${m.text()}`));
page.on('pageerror', (e) => pageErrors.push(String(e)));

const results = [];
async function runTool(slug, files, { expect = 1, opts } = {}) {
  const t0 = Date.now();
  try {
    await page.goto(`${BASE}tools/${slug}/`, { waitUntil: 'load' });
    await page.waitForSelector('[data-testid=tool-ready]', { timeout: 30000 });
    if (opts) await opts(page);
    await page.locator('[data-testid=file-input]').setInputFiles(files);
    await page.evaluate(() => { window.__netCalls.length = 0; });
    netLog = [];
    await page.click('[data-testid=convert]');
    await page.waitForSelector('[data-testid=net-readout]', { timeout: 60000 });
    const sawRequests = netLog.slice();
    const appCount = Number(await page.textContent('[data-testid=net-count]'));
    const calls = await page.evaluate(() => window.__netCalls.slice());
    const errors = await page.locator('.queue-item .error, .tool-work > .error').allTextContents();
    const downloads = await page.locator('.output .btn-primary').count();
    const ok = errors.length === 0 && downloads >= expect && sawRequests.length === 0 && appCount === 0 && calls.length === 0;
    results.push({ slug, ok, outputs: downloads, requests: sawRequests.length, appCount, calls: calls.length, errors: errors.join(' | '), ms: Date.now() - t0 });
  } catch (e) {
    results.push({ slug, ok: false, errors: String(e).split('\n')[0], ms: Date.now() - t0 });
  }
}

async function runText(slug, input, expectIncludes) {
  try {
    await page.goto(`${BASE}tools/${slug}/`, { waitUntil: 'load' });
    await page.waitForSelector('[data-testid=tool-ready]', { timeout: 30000 });
    netLog = [];
    await page.evaluate(() => { window.__netCalls.length = 0; });
    await page.fill('[data-testid=text-input]', input);
    if (await page.locator('[data-testid=convert]').count()) await page.click('[data-testid=convert]');
    await page.waitForFunction(() => document.querySelector('[data-testid=net-readout]'), null, { timeout: 15000 });
    await page.waitForTimeout(300);
    const out = (await page.locator('[data-testid=text-output]').count()) ? await page.inputValue('[data-testid=text-output]') : await page.locator('.output .output-name').first().textContent();
    const calls = await page.evaluate(() => window.__netCalls.length);
    const ok = out.includes(expectIncludes) && netLog.length === 0 && calls === 0;
    results.push({ slug, ok, requests: netLog.length, calls, errors: ok ? '' : `output: ${out.slice(0, 80)}` });
  } catch (e) {
    results.push({ slug, ok: false, errors: String(e).split('\n')[0] });
  }
}

async function runCustom(slug, act) {
  try {
    await page.goto(`${BASE}tools/${slug}/`, { waitUntil: 'load' });
    await page.waitForSelector('[data-testid=tool-ready]', { timeout: 30000 });
    netLog = [];
    const ok = await act(page);
    results.push({ slug, ok: ok && netLog.length === 0, requests: netLog.length });
  } catch (e) {
    results.push({ slug, ok: false, errors: String(e).split('\n')[0] });
  }
}

// Warm up: first visit installs the service worker and precaches everything.
await page.goto(BASE, { waitUntil: 'load' });
await page.waitForFunction(() => navigator.serviceWorker?.controller || document.querySelector('.badge-ok'), null, { timeout: 60000 });
await page.waitForTimeout(3000);
const csp = await page.locator('meta[http-equiv=Content-Security-Policy]').getAttribute('content');

// --- images
await runTool('jpg-to-png', [F.jpg, F.jpg2], { expect: 2 });
await runTool('png-to-jpg', [F.png]);
await runTool('png-to-webp', [F.png]);
await runTool('webp-to-jpg', [F.webp]);
await runTool('bmp-to-png', [F.bmp]);
await runTool('gif-to-png', [F.gif]);
await runTool('svg-to-png', [F.svg]);
await runTool('svg-to-jpg', [F.svg]);
await runTool('tiff-to-png', [F.tiff]);
await runTool('image-to-ico', [F.png]);
await runTool('image-to-base64', [F.png]);
await runTool('image-compressor', [F.jpg]);
await runTool('image-resizer', [F.png]);
await runTool('image-cropper', [F.png]);
await runTool('image-rotate', [F.jpg]);
await runTool('exif-remover', [F.jpg]);
await runTool('image-converter', [F.webp]);
// --- pdf & docs
await runTool('merge-pdf', [F.pdf, F.pdf2]);
await runTool('split-pdf', [F.pdf], { expect: 3 });
await runTool('rotate-pdf', [F.pdf]);
await runTool('optimize-pdf', [F.pdf]);
await runTool('pdf-to-jpg', [F.pdf], { expect: 3 });
await runTool('pdf-to-png', [F.pdf], { expect: 3 });
await runTool('pdf-to-text', [F.pdf]);
await runTool('images-to-pdf', [F.jpg, F.png, F.webp]);
await runTool('docx-to-html', [F.docx]);
await runText('markdown-to-html', '# Title\n\n**bold**', '<h1>Title</h1>');
await runText('text-to-pdf', 'Hello PDF', 'document.pdf');
// --- data
await runText('csv-to-json', 'a,b\n1,2', '"a": 1');
await runText('json-to-csv', '[{"a":1,"b":2}]', 'a,b');
await runText('yaml-to-json', 'a: 1\nb: [x, y]', '"b"');
await runText('json-to-yaml', '{"a":1}', 'a: 1');
await runText('json-formatter', '{"a":1}', '"a": 1');
await runText('xml-formatter', '<a><b>1</b></a>', '  <b>1</b>');
await runText('sql-formatter', 'select a from b where c=1', 'SELECT');
await runTool('xlsx-to-csv', [F.xlsx]);
await runTool('xlsx-to-json', [F.xlsx]);
// --- developer
await runText('base64', 'hello', 'aGVsbG8=');
await runText('url-encode', 'a b&c', 'a%20b%26c');
await runText('hex-encode', 'Hi', '48 69');
await runText('binary-encode', 'A', '01000001');
await runText('jwt-decoder', 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.x', '"sub": "1"');
await runCustom('hash-generator', async (p) => { await p.fill('textarea', 'abc'); await p.waitForSelector('text=900150983cd24fb0d6963f7d28e17f72'); return true; });
await runCustom('uuid-generator', async (p) => /^[0-9a-f-]{36}/.test(await p.inputValue('textarea')));
await runCustom('regex-tester', async (p) => (await p.textContent('.panel strong')).includes('2 matches'));
await runCustom('diff-checker', async (p) => (await p.locator('.d-add').count()) > 0);
await runCustom('timestamp-converter', async (p) => (await p.locator('.kv').count()) > 0);
// --- text
await runCustom('word-counter', async (p) => { await p.fill('textarea', 'one two three'); return (await p.textContent('.stat-v')) === '3'; });
await runText('case-converter', 'hello world', 'Hello World');
await runCustom('markdown-editor', async (p) => (await p.locator('iframe.html-preview').count()) === 1);
// --- archives
await runTool('create-zip', [F.txt, F.png]);
await runTool('extract-zip', [F.zip], { expect: 2 });
await runTool('gzip-compress', [F.txt]);
await runTool('gunzip', [F.gz]);
await runTool('extract-tar', [F.tar], { expect: 2 });
// --- ebooks / fonts / audio
await runTool('cbz-to-pdf', [F.cbz]);
await runTool('epub-to-txt', [F.epub]);
if (F.ttf) await runTool('ttf-to-woff', [F.ttf]);
await runTool('audio-to-wav', [F.wav]);
// --- formats needing external encoders for fixtures; otherwise only check that the engine loads
if (F.heic) await runTool('heic-to-jpg', [F.heic]);
if (F.jxl) await runTool('jxl-to-png', [F.jxl]);
if (F.avif) await runTool('avif-to-jpg', [F.avif]);
if (F.mp3) await runTool('audio-to-wav', [F.mp3]);
for (const slug of [F.heic ? null : 'heic-to-jpg', F.jxl ? null : 'jxl-to-png'].filter(Boolean)) {
  try {
    await page.goto(`${BASE}tools/${slug}/`);
    await page.waitForSelector('[data-testid=tool-ready]', { timeout: 60000 });
    results.push({ slug: `${slug} (engine loads)`, ok: true });
  } catch (e) { results.push({ slug: `${slug} (engine loads)`, ok: false, errors: String(e).split('\n')[0] }); }
}

// --- offline
await context.setOffline(true);
const offlineStart = results.length;
await runTool('png-to-webp', [F.png]);
await runTool('merge-pdf', [F.pdf, F.pdf2]);
await runTool('pdf-to-png', [F.pdf], { expect: 3 });
await runText('json-formatter', '{"offline":true}', '"offline": true');
await runTool('xlsx-to-csv', [F.xlsx]);
for (let i = offlineStart; i < results.length; i++) results[i].slug += ' (offline)';
await context.setOffline(false);

// --- privacy audits
const storage = await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }));
const cacheKeys = await page.evaluate(async () => { const out = []; for (const n of await caches.keys()) { const c = await caches.open(n); for (const r of await c.keys()) out.push(r.url); } return out; });
const leaks = {
  console: consoleLines.filter((l) => l.includes(SECRET)),
  storage: storage.includes(SECRET),
  cache: cacheKeys.filter((u) => u.includes(SECRET)),
};

await browser.close();

const failed = results.filter((r) => !r.ok);
console.log(JSON.stringify({ base: BASE, csp, total: results.length, passed: results.length - failed.length, failed, leaks, pageErrors, consoleErrors: consoleLines.filter((l) => l.startsWith('[error]')).slice(0, 20) }, null, 2));
console.table(results.map((r) => ({ tool: r.slug, ok: r.ok ? '✓' : '✗', outputs: r.outputs ?? '', reqs: r.requests ?? '', app: r.appCount ?? '', calls: r.calls ?? '' })));
process.exit(failed.length || leaks.console.length || leaks.storage || leaks.cache.length ? 1 : 0);
