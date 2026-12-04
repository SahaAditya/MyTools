# MyTools

**Private file tools that never upload your files.** 73 converters and utilities for images, PDFs, documents, data, code and text that run 100% in your browser — and keep working offline.

🔗 **Live site:** https://sahaaditya.github.io/MyTools/

- 🔒 **Zero uploads.** No backend, no upload endpoint, no database, no accounts, no analytics, no cookies.
- 🔍 **Verifiable.** Every tool shows “Network requests during conversion: 0”, and a network log in the header lists every request the page has ever made.
- ✈️ **Offline.** An installable PWA; every tool, worker and WebAssembly module is precached on the first visit.
- ⚡ **Fast.** The first-load JavaScript is about 121 KB gzipped; tool code and libraries load only when you open a tool.

## How the zero-upload architecture works

```
GitHub Pages (static files only)
        │  HTML / JS / CSS / WASM — the app itself, never your data
        ▼
Browser tab ──────────────────────────────────────────────────────────┐
  React SPA (main thread)                                             │
   ├─ Tool registry (metadata only)                                   │
   ├─ ToolShell: drop zone → options → Convert → preview/download     │
   ├─ Image worker (Comlink): createImageBitmap + OffscreenCanvas     │
   ├─ PDF worker  (Comlink): pdf-lib (merge/split/rotate/build)       │
   ├─ pdf.js + its worker: render pages / extract text                │
   └─ Lazy libs: fflate, PapaParse, js-yaml, SheetJS, mammoth,        │
      marked, sql-formatter, jsdiff, spark-md5, libheif, UTIF, jSquash│
  Service worker (Workbox): precaches everything for offline use      │
└──────────────────────────────────────────────────────────────────────┘
```

Design rules that make the “0 requests” claim hold:

1. **No server.** The site is a static build on GitHub Pages; there is nothing to upload to.
2. **Load on mount, never on Convert.** Opening `/tools/<slug>/` loads that category’s implementation module and calls the tool’s `prepare()`, which imports its libraries, starts its Web Workers and compiles its WebAssembly. `run()` contains no dynamic imports, so a conversion makes zero network requests.
3. **Content Security Policy.** Every page has a CSP meta tag with `connect-src 'self'`, `object-src 'none'`, no remote scripts, and only the inline theme script (allowed by its SHA-256 hash). Even a compromised dependency can’t send data to another origin.
4. **Sandboxed previews.** HTML/Markdown output is rendered in `<iframe sandbox>` with scripts disabled; under the CSP, remote images can’t load either.
5. **Minimal storage.** Only `localStorage` keys `mytools:theme`, `mytools:favorites` and `mytools:recents` (tool slugs). File names and contents are never stored or logged.
6. **Measured, not just claimed.** A `PerformanceObserver` on `resource` entries powers the network log and the per-conversion counter.

## Verify it yourself

**Network tab check**

1. Open any tool, e.g. https://sahaaditya.github.io/MyTools/tools/merge-pdf/
2. Open DevTools → **Network**, clear it.
3. Add files and click **Convert**.
4. The Network tab stays empty, and the page shows **“Network requests during conversion: 0”**.

> On your **very first visit only**, the service worker downloads the app’s own files in the background to make the site work offline. Those requests (HTML, JS, CSS, WASM from the same origin) may appear while you convert. They carry no file data. Reload once, or wait for “✓ Offline ready”, for a clean test.

**Offline check**

1. Visit the site once and wait for the **✓ Offline ready** badge (or install it with **Install app**).
2. DevTools → Network → **Offline** (or airplane mode).
3. Reload and use any tool: it still works.

## Tools

### Images (29)

| Tool | Status |
|---|---|
| [JPG to PNG](https://sahaaditya.github.io/MyTools/tools/jpg-to-png/) | ✅ Working |
| [PNG to JPG](https://sahaaditya.github.io/MyTools/tools/png-to-jpg/) | ✅ Working |
| [JPG to WebP](https://sahaaditya.github.io/MyTools/tools/jpg-to-webp/) | ✅ Working (same code path as `png-to-webp`) |
| [WebP to JPG](https://sahaaditya.github.io/MyTools/tools/webp-to-jpg/) | ✅ Working |
| [PNG to WebP](https://sahaaditya.github.io/MyTools/tools/png-to-webp/) | ✅ Working |
| [WebP to PNG](https://sahaaditya.github.io/MyTools/tools/webp-to-png/) | ✅ Working (same code path as `jpg-to-png`) |
| [AVIF to JPG](https://sahaaditya.github.io/MyTools/tools/avif-to-jpg/) | ✅ Working |
| [AVIF to PNG](https://sahaaditya.github.io/MyTools/tools/avif-to-png/) | ✅ Working |
| [AVIF to WebP](https://sahaaditya.github.io/MyTools/tools/avif-to-webp/) | ✅ Working |
| [BMP to PNG](https://sahaaditya.github.io/MyTools/tools/bmp-to-png/) | ✅ Working |
| [BMP to JPG](https://sahaaditya.github.io/MyTools/tools/bmp-to-jpg/) | ✅ Working (same code path as `bmp-to-png`) |
| [GIF to PNG](https://sahaaditya.github.io/MyTools/tools/gif-to-png/) | ✅ Working |
| [GIF to WebP](https://sahaaditya.github.io/MyTools/tools/gif-to-webp/) | ✅ Working (same code path as `gif-to-png`) |
| [SVG to PNG](https://sahaaditya.github.io/MyTools/tools/svg-to-png/) | ✅ Working |
| [SVG to JPG](https://sahaaditya.github.io/MyTools/tools/svg-to-jpg/) | ✅ Working |
| [HEIC to JPG](https://sahaaditya.github.io/MyTools/tools/heic-to-jpg/) | ✅ Working |
| [HEIC to PNG](https://sahaaditya.github.io/MyTools/tools/heic-to-png/) | ✅ Working |
| [TIFF to PNG](https://sahaaditya.github.io/MyTools/tools/tiff-to-png/) | ✅ Working |
| [TIFF to JPG](https://sahaaditya.github.io/MyTools/tools/tiff-to-jpg/) | ✅ Working (same code path as `tiff-to-png`) |
| [JPEG XL to PNG](https://sahaaditya.github.io/MyTools/tools/jxl-to-png/) | ✅ Working |
| [JPEG XL to JPG](https://sahaaditya.github.io/MyTools/tools/jxl-to-jpg/) | ✅ Working |
| [Image Converter](https://sahaaditya.github.io/MyTools/tools/image-converter/) | ✅ Working |
| [Image to ICO (Favicon)](https://sahaaditya.github.io/MyTools/tools/image-to-ico/) | ✅ Working |
| [Image to Base64](https://sahaaditya.github.io/MyTools/tools/image-to-base64/) | ✅ Working |
| [Image Compressor](https://sahaaditya.github.io/MyTools/tools/image-compressor/) | ✅ Working |
| [Image Resizer](https://sahaaditya.github.io/MyTools/tools/image-resizer/) | ✅ Working |
| [Image Cropper](https://sahaaditya.github.io/MyTools/tools/image-cropper/) | ✅ Working |
| [Rotate & Flip Image](https://sahaaditya.github.io/MyTools/tools/image-rotate/) | ✅ Working |
| [EXIF / Metadata Remover](https://sahaaditya.github.io/MyTools/tools/exif-remover/) | ✅ Working |

### PDF & Documents (11)

| Tool | Status |
|---|---|
| [Images to PDF](https://sahaaditya.github.io/MyTools/tools/images-to-pdf/) | ✅ Working |
| [Merge PDF](https://sahaaditya.github.io/MyTools/tools/merge-pdf/) | ✅ Working |
| [Split PDF](https://sahaaditya.github.io/MyTools/tools/split-pdf/) | ✅ Working |
| [Rotate PDF](https://sahaaditya.github.io/MyTools/tools/rotate-pdf/) | ✅ Working |
| [Optimize PDF (lossless)](https://sahaaditya.github.io/MyTools/tools/optimize-pdf/) | ✅ Working |
| [PDF to JPG](https://sahaaditya.github.io/MyTools/tools/pdf-to-jpg/) | ✅ Working |
| [PDF to PNG](https://sahaaditya.github.io/MyTools/tools/pdf-to-png/) | ✅ Working |
| [PDF to WebP](https://sahaaditya.github.io/MyTools/tools/pdf-to-webp/) | ✅ Working (same code path as `pdf-to-jpg`) |
| [PDF to Text](https://sahaaditya.github.io/MyTools/tools/pdf-to-text/) | ✅ Working |
| [Markdown to HTML](https://sahaaditya.github.io/MyTools/tools/markdown-to-html/) | ✅ Working |
| [DOCX to HTML](https://sahaaditya.github.io/MyTools/tools/docx-to-html/) | ✅ Working |

### Data (9)

| Tool | Status |
|---|---|
| [CSV to JSON](https://sahaaditya.github.io/MyTools/tools/csv-to-json/) | ✅ Working |
| [JSON to CSV](https://sahaaditya.github.io/MyTools/tools/json-to-csv/) | ✅ Working |
| [YAML to JSON](https://sahaaditya.github.io/MyTools/tools/yaml-to-json/) | ✅ Working |
| [JSON to YAML](https://sahaaditya.github.io/MyTools/tools/json-to-yaml/) | ✅ Working |
| [JSON Formatter & Validator](https://sahaaditya.github.io/MyTools/tools/json-formatter/) | ✅ Working |
| [XML Formatter & Validator](https://sahaaditya.github.io/MyTools/tools/xml-formatter/) | ✅ Working |
| [SQL Formatter](https://sahaaditya.github.io/MyTools/tools/sql-formatter/) | ✅ Working |
| [Excel (XLSX) to CSV](https://sahaaditya.github.io/MyTools/tools/xlsx-to-csv/) | ✅ Working |
| [Excel (XLSX) to JSON](https://sahaaditya.github.io/MyTools/tools/xlsx-to-json/) | ✅ Working |

### Developer (10)

| Tool | Status |
|---|---|
| [Base64 Encode / Decode](https://sahaaditya.github.io/MyTools/tools/base64/) | ✅ Working |
| [URL Encode / Decode](https://sahaaditya.github.io/MyTools/tools/url-encode/) | ✅ Working |
| [Text ↔ Hex](https://sahaaditya.github.io/MyTools/tools/hex-encode/) | ✅ Working |
| [Text ↔ Binary](https://sahaaditya.github.io/MyTools/tools/binary-encode/) | ✅ Working |
| [Hash Generator (MD5, SHA)](https://sahaaditya.github.io/MyTools/tools/hash-generator/) | ✅ Working |
| [JWT Decoder](https://sahaaditya.github.io/MyTools/tools/jwt-decoder/) | ✅ Working |
| [UUID Generator](https://sahaaditya.github.io/MyTools/tools/uuid-generator/) | ✅ Working |
| [Regex Tester](https://sahaaditya.github.io/MyTools/tools/regex-tester/) | ✅ Working |
| [Diff Checker](https://sahaaditya.github.io/MyTools/tools/diff-checker/) | ✅ Working |
| [Unix Timestamp Converter](https://sahaaditya.github.io/MyTools/tools/timestamp-converter/) | ✅ Working |

### Text (4)

| Tool | Status |
|---|---|
| [Text to PDF](https://sahaaditya.github.io/MyTools/tools/text-to-pdf/) | ✅ Working |
| [Word Counter](https://sahaaditya.github.io/MyTools/tools/word-counter/) | ✅ Working |
| [Case Converter](https://sahaaditya.github.io/MyTools/tools/case-converter/) | ✅ Working |
| [Markdown Editor & Preview](https://sahaaditya.github.io/MyTools/tools/markdown-editor/) | ✅ Working |

### Archives (5)

| Tool | Status |
|---|---|
| [Create ZIP](https://sahaaditya.github.io/MyTools/tools/create-zip/) | ✅ Working |
| [Extract ZIP](https://sahaaditya.github.io/MyTools/tools/extract-zip/) | ✅ Working |
| [GZIP Compress](https://sahaaditya.github.io/MyTools/tools/gzip-compress/) | ✅ Working |
| [GUNZIP (Extract .gz)](https://sahaaditya.github.io/MyTools/tools/gunzip/) | ✅ Working |
| [Extract TAR / TAR.GZ](https://sahaaditya.github.io/MyTools/tools/extract-tar/) | ✅ Working |

### Ebooks & Comics (2)

| Tool | Status |
|---|---|
| [CBZ to PDF](https://sahaaditya.github.io/MyTools/tools/cbz-to-pdf/) | ✅ Working |
| [EPUB to Text](https://sahaaditya.github.io/MyTools/tools/epub-to-txt/) | ✅ Working |

### Fonts (2)

| Tool | Status |
|---|---|
| [TTF/OTF to WOFF](https://sahaaditya.github.io/MyTools/tools/ttf-to-woff/) | ✅ Working |
| [WOFF to TTF/OTF](https://sahaaditya.github.io/MyTools/tools/woff-to-ttf/) | ✅ Working |

### Audio & Video (1)

| Tool | Status |
|---|---|
| [Audio to WAV](https://sahaaditya.github.io/MyTools/tools/audio-to-wav/) | ✅ Working |

### Coming soon (not available yet)

| Planned | Category | Why it is not shipped yet |
|---|---|---|
| Video & audio conversion (MP4, MOV, MP3 encoding) via ffmpeg.wasm | Audio & Video | The ffmpeg core is ~30 MB and multi-threading needs cross-origin isolation headers GitHub Pages cannot send. |
| WOFF2 fonts | Fonts | Needs a Brotli/WOFF2 WebAssembly encoder. |
| EPUB ↔ MOBI / AZW3 | Ebooks & Comics | No reliable client-side MOBI writer yet. |
| RAR / 7z extraction (incl. CBR) | Archives | Requires a libarchive WebAssembly build. |
| PPTX conversion | PDF & Documents | No faithful client-side PowerPoint renderer. |
| Unlock / redact PDF | PDF & Documents | Needs decryption and true content removal, not just covering text. |
| AVIF / JPEG XL encoding | Images | Browsers can decode these but not encode them; needs WebAssembly encoders. |
| OCR for scanned PDFs | PDF & Documents | Tesseract language data is large; planned as an optional download. |

All tools marked ✅ were converted end-to-end in headless Chromium against the production build (see [Testing](#testing)); the few marked “same code path” share their implementation with a tested sibling.

## Run locally

Requires Node.js 20+.

```bash
npm ci
```

```bash
npm run dev
```

```bash
npm run build
```

```bash
npm run preview
```

`npm run build` type-checks (`tsc -b`), bundles with Vite, prerenders every route and generates the service worker. To build exactly what GitHub Pages serves:

```bash
BASE_PATH=/MyTools/ SITE_URL=https://sahaaditya.github.io/MyTools npm run build
```

| Env var | Default | Purpose |
|---|---|---|
| `BASE_PATH` | `/` | Vite `base` and the React Router `basename` (the site lives at `/MyTools/` on Pages). |
| `SITE_URL` | `http://localhost:4173` | Absolute URL used for canonical links, Open Graph tags and `sitemap.xml`. |

> SheetJS is installed from its official CDN tarball (`https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz`), not from the outdated npm `xlsx@0.18.5`. `npm ci` needs access to `cdn.sheetjs.com`.

## Project layout

```
src/tools/registry.ts     tool metadata (slug, formats, accept, options, notes) — no implementations
src/tools/content.ts      how-to + FAQ text generated from metadata (shared by app and prerenderer)
src/tools/loaders.ts      one lazy import() per category
src/tools/impl/*.ts(x)    implementations: images, pdf, data, developer, text, archives, ebooks, fonts, audio
src/workers/*.worker.ts   image and pdf-lib Web Workers (Comlink)
src/components/ToolShell  shared tool page: drop zone, options, queue, previews, ZIP download, FAQ
src/lib/network.ts        PerformanceObserver-based network monitor
plugins/prerender.ts      build-time SEO pages, sitemap.xml, robots.txt, 404.html, CSP
scripts/e2e.mjs           headless end-to-end test of the built site
```

### SEO

At build time `plugins/prerender.ts` writes `index.html` for every route (`/`, `/tools/`, `/tools/<slug>/`, `/category/<slug>/`, `/about/`, `/privacy/`, `/changelog/`…), each with a unique title, meta description, canonical URL, Open Graph and Twitter tags, JSON-LD (`FAQPage` + `BreadcrumbList` for tools, `WebApplication` for the home page) and static body content (h1, how-to steps, FAQ, related links) that crawlers can read without JavaScript. It also writes `sitemap.xml`, `robots.txt` and `404.html` (the SPA fallback for GitHub Pages).

## Deploy (GitHub Pages)

`.github/workflows/deploy.yml` runs on every push to `main`: a SHA-256-aware `git fetch` checkout (this repo uses Git’s SHA-256 object format, which `actions/checkout` can’t fetch) → `npm ci` → `npm run build` with `BASE_PATH=/MyTools/` and `SITE_URL=https://sahaaditya.github.io/MyTools` → `actions/upload-pages-artifact` → `actions/deploy-pages`. It also writes the entry-chunk size to the job summary.

**One-time manual step:** in the repository, open **Settings → Pages** and set **Source** to **GitHub Actions**. The workflow’s `GITHUB_TOKEN` cannot enable Pages itself. After that, re-run the workflow (Actions → Deploy to GitHub Pages → Run workflow) or push to `main`.

## Testing

```bash
BASE_PATH=/MyTools/ npm run build
```

```bash
npx vite preview --port 4173 --base /MyTools/
```

```bash
npm run test:e2e
```

`scripts/e2e.mjs` uses Playwright (it expects the `playwright` package to be resolvable, e.g. installed globally or with `npm i -D playwright`). It generates fixtures (PNG/JPG/WebP/BMP/GIF/SVG/TIFF, PDF, DOCX, XLSX, EPUB, CBZ, ZIP, TAR, GZ, TTF, WAV; plus HEIC/AVIF/JXL/MP3 when Pillow, pillow-heif or ffmpeg are installed), then for tools in every category it uploads a file, clicks Convert and checks that:

- the conversion produced the expected outputs,
- Playwright saw **0 requests** (page + workers) between Convert and the result, and the app’s own counter says 0,
- no `fetch`/XHR/`sendBeacon` call happened during the conversion,
- the test file name never appears in the console, localStorage/sessionStorage or the Cache Storage,
- after switching the browser **offline**, tools still load and convert.

Latest run: 68/68 checks passed. Lighthouse (v12, tool page): Performance 96, Accessibility 100, Best Practices 100, SEO 100; Chrome reports no installability errors for the manifest + service worker.

## Known limitations

- **Memory-bound.** Everything happens in your tab, so very large files (hundreds of MB) depend on your device’s RAM.
- **First visit.** Each tool’s engine downloads the first time you open it (e.g. HEIC ≈ 2 MB of WebAssembly, pdf.js ≈ 1.7 MB); the service worker caches everything for later and offline use.
- **Images.** Animated GIFs and multi-page TIFFs convert their first frame/page only. AVIF and JPEG XL can be decoded but not encoded. PNG output can be larger than a JPG input (PNG is lossless).
- **PDF.** “Optimize PDF” is a lossless re-save (object streams, unused objects dropped); it does not downsample images, so savings are modest and some files don’t shrink. Encrypted PDFs aren’t supported. PDF → Text needs a text layer (no OCR). Text → PDF uses the standard Latin-1 fonts; other characters become “?”.
- **Documents.** DOCX → HTML keeps structure (headings, lists, tables, images), not exact layout. Legacy `.doc` isn’t supported.
- **Fonts.** WOFF 1.0 only (no WOFF2 yet).
- **Audio.** Audio → WAV relies on your browser’s codecs.
- **Archives.** No encrypted ZIPs, RAR or 7z.
- **Not shipped yet:** video conversion (ffmpeg.wasm), WOFF2, EPUB ↔ MOBI/AZW3, RAR/7z/CBR, PPTX, PDF unlock/redact, AVIF/JXL encoding, OCR — see the table above and [/changelog](https://sahaaditya.github.io/MyTools/changelog/).

## License

MIT — see [LICENSE](LICENSE). Bundled libraries keep their own licenses (notably libheif-js is LGPL-3.0 and SheetJS Community Edition is Apache-2.0).
