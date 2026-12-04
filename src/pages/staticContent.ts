/**
 * Static page content as trusted HTML strings (authored here, never user input).
 * Shared between the React pages and the build-time prerenderer.
 */
import { COMING_SOON, TOOLS, CATEGORIES } from '../tools/registry';

export interface StaticPage {
  path: string;
  title: string;
  description: string;
  h1: string;
  html: string;
}

const soonList = COMING_SOON.map((c) => `<li><strong>${c.name}</strong> (${CATEGORIES.find((k) => k.slug === c.category)!.name}) — ${c.reason}</li>`).join('');

export const STATIC_PAGES: Record<'about' | 'privacy' | 'changelog', StaticPage> = {
  about: {
    path: '/about/',
    title: 'About MyTools — Private, Offline File Conversion',
    description: 'Why MyTools exists, how it works, and the open-source libraries that power it — all running in your browser.',
    h1: 'About MyTools',
    html: `
<p>MyTools is a collection of ${TOOLS.length} file converters and utilities that run <strong>entirely in your browser</strong>. Most online converters upload your files to a server you cannot inspect. MyTools does the opposite: it is a static website with no backend at all, so there is nowhere for your files to go.</p>
<h2>How it works</h2>
<ul>
<li><strong>Static hosting only.</strong> The site is plain HTML, JavaScript and WebAssembly served from GitHub Pages. There is no API, no database, no upload endpoint, no analytics and no cookies.</li>
<li><strong>Local processing.</strong> Images are decoded with <code>createImageBitmap</code> and encoded with <code>OffscreenCanvas</code> in a Web Worker. PDFs are built with pdf-lib in a worker and rendered with pdf.js. Data and text tools are plain JavaScript.</li>
<li><strong>Load first, convert later.</strong> Each tool loads its code, workers and WebAssembly when you open its page. The Convert button never triggers a download, so a conversion makes zero network requests — and the tool page shows you that count.</li>
<li><strong>Offline.</strong> A service worker caches every tool on your first visit. Install MyTools as an app or just come back without a connection.</li>
<li><strong>Locked down.</strong> A Content Security Policy restricts the page to its own origin (<code>connect-src 'self'</code>), so even a compromised dependency could not send your data to another server.</li>
</ul>
<h2>Built with</h2>
<p>React, Vite, Workbox, Comlink, pdf-lib, pdf.js, fflate, PapaParse, js-yaml, SheetJS, mammoth.js, marked, sql-formatter, jsdiff, spark-md5, libheif-js, UTIF.js and jSquash. Thank you to their authors.</p>
<p>MyTools is open source under the MIT license: <a href="https://github.com/SahaAditya/MyTools">github.com/SahaAditya/MyTools</a>.</p>`,
  },
  privacy: {
    path: '/privacy/',
    title: 'Privacy — MyTools Uploads Nothing',
    description: 'MyTools processes every file locally in your browser. No uploads, no analytics, no cookies. Here is exactly what is and is not stored.',
    h1: 'Privacy',
    html: `
<p class="lead"><strong>Your files never leave your device.</strong> This is not a policy promise; it is how the software is built, and you can verify it.</p>
<h2>What we collect</h2>
<p>Nothing. MyTools has no server-side code, no analytics, no tracking pixels, no fonts or scripts from third-party CDNs, no cookies and no accounts. GitHub Pages, which hosts the static files, may keep standard web-server logs (IP address, requested URL) as described in GitHub’s privacy statement; those requests are for the app’s own files, never your documents.</p>
<h2>What is stored on your device</h2>
<p>Only three small preferences in <code>localStorage</code>:</p>
<ul>
<li>your theme (light or dark),</li>
<li>the slugs of your favorite tools (e.g. <code>jpg-to-png</code>),</li>
<li>the slugs of tools you recently opened.</li>
</ul>
<p>File names, file contents and conversion results are never written to storage or logged to the console. The service worker cache contains only the app’s own code.</p>
<h2>How to verify</h2>
<ol>
<li>Open a tool, then open your browser’s DevTools → <strong>Network</strong> tab and clear it.</li>
<li>Add a file and click Convert.</li>
<li>The Network tab stays empty. The tool page also shows “Network requests during conversion: 0”, and the 📡 network log in the header lists every request the page has made.</li>
<li>For a stronger test, turn on airplane mode (or DevTools → Network → Offline) after the page loads: every tool keeps working.</li>
</ol>
<h2>Content Security Policy</h2>
<p>Every page ships a CSP that only allows connections to MyTools’ own origin, blocks plugins and remote scripts, and renders HTML/Markdown previews inside sandboxed iframes with scripts disabled.</p>`,
  },
  changelog: {
    path: '/changelog/',
    title: 'Changelog & Roadmap — MyTools',
    description: 'What is new in MyTools and which tools are coming soon.',
    h1: 'Changelog',
    html: `
<h2>1.0.0 — first release</h2>
<ul>
<li>${TOOLS.length} tools across ${CATEGORIES.length} categories: ${CATEGORIES.map((c) => `${c.name} (${TOOLS.filter((t) => t.category === c.slug).length})`).join(', ')}.</li>
<li>Installable Progressive Web App with full offline support.</li>
<li>Per-conversion network request counter and a network activity log.</li>
<li>Batch queues with “Download all as ZIP”, favorites, recents, command palette (Ctrl/⌘ + K), dark mode.</li>
</ul>
<h2>Coming soon</h2>
<p>These are <strong>not available yet</strong>:</p>
<ul>${soonList}</ul>`,
  },
};
