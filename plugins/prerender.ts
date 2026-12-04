/**
 * Build-time SEO prerendering for a static SPA on GitHub Pages.
 *
 * For every route it writes <route>/index.html containing a unique <title>,
 * meta description, canonical URL, Open Graph/Twitter tags, JSON-LD
 * (FAQPage for tools) and static body content (h1, how-to, FAQ, links) that
 * crawlers can read without JavaScript. React replaces the static body on load.
 * Also writes sitemap.xml, robots.txt and 404.html (SPA fallback), and adds a
 * Content-Security-Policy meta tag with a hash of the inline theme script.
 */
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Plugin } from 'vite';
import { CATEGORIES, COMING_SOON, TOOLS, relatedTools, toolsInCategory, type ToolMeta } from '../src/tools/registry';
import { PRIVACY_NOTE, howToSteps, metaDescription, pageTitle, toolFaq, toolHeadline } from '../src/tools/content';
import { STATIC_PAGES } from '../src/pages/staticContent';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

interface Page {
  route: string; // e.g. "/tools/jpg-to-png/"
  title: string;
  description: string;
  body: string;
  jsonLd?: object[];
}

export function prerender(opts: { base: string; siteUrl: string }): Plugin {
  const base = opts.base.endsWith('/') ? opts.base : opts.base + '/';
  const site = opts.siteUrl.replace(/\/$/, '');
  const href = (route: string) => base + route.replace(/^\//, '');
  const abs = (route: string) => site + route;
  let outDir = 'dist';

  const nav = () =>
    `<nav aria-label="Main"><a href="${href('/')}">MyTools</a> · <a href="${href('/tools/')}">All tools</a> · ${CATEGORIES.map((c) => `<a href="${href(`/category/${c.slug}/`)}">${esc(c.name)}</a>`).join(' · ')}</nav>`;

  const toolLinks = (tools: ToolMeta[]) =>
    `<ul>${tools.map((t) => `<li><a href="${href(`/tools/${t.slug}/`)}">${esc(t.name)}</a> — ${esc(t.description)}</li>`).join('')}</ul>`;

  function pages(): Page[] {
    const list: Page[] = [];
    list.push({
      route: '/',
      title: 'MyTools — Private File Converter That Works Offline (No Uploads)',
      description: `${TOOLS.length} free file converters and tools that run 100% in your browser: images, PDF, documents, data, developer and text tools. No uploads, works offline.`,
      body: `<h1>File tools that never upload your files</h1><p>${TOOLS.length} converters and utilities for images, PDFs, documents, data and code — running 100% in your browser. Works offline.</p><p>${esc(PRIVACY_NOTE)}</p>${CATEGORIES.map((c) => `<h2><a href="${href(`/category/${c.slug}/`)}">${esc(c.name)}</a></h2>${toolLinks(toolsInCategory(c.slug))}`).join('')}`,
      jsonLd: [{ '@context': 'https://schema.org', '@type': 'WebApplication', name: 'MyTools', url: abs('/'), applicationCategory: 'UtilitiesApplication', operatingSystem: 'Any (web browser)', offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' }, description: 'Privacy-first file conversion that runs entirely in the browser.' }],
    });
    list.push({
      route: '/tools/',
      title: `All ${TOOLS.length} Tools — MyTools`,
      description: 'Every MyTools converter and utility in one list. All tools run locally in your browser — nothing is uploaded.',
      body: `<h1>All tools</h1>${toolLinks(TOOLS)}`,
    });
    for (const c of CATEGORIES) {
      const soon = COMING_SOON.filter((s) => s.category === c.slug);
      list.push({
        route: `/category/${c.slug}/`,
        title: `${c.name} Tools — Private & Offline | MyTools`,
        description: c.description,
        body: `<h1>${esc(c.name)}</h1><p>${esc(c.description)}</p>${toolLinks(toolsInCategory(c.slug))}${soon.length ? `<h2>Coming soon</h2><ul>${soon.map((s) => `<li>${esc(s.name)}</li>`).join('')}</ul>` : ''}`,
      });
    }
    for (const t of TOOLS) {
      const faq = toolFaq(t);
      const cat = CATEGORIES.find((c) => c.slug === t.category)!;
      list.push({
        route: `/tools/${t.slug}/`,
        title: pageTitle(t),
        description: metaDescription(t),
        body:
          `<p><a href="${href('/')}">Home</a> › <a href="${href(`/category/${cat.slug}/`)}">${esc(cat.name)}</a></p>` +
          `<h1>${esc(t.name)}</h1><p>${esc(t.description)}</p>` +
          (t.note ? `<p>${esc(t.note)}</p>` : '') +
          `<h2>${esc(toolHeadline(t))}</h2><ol>${howToSteps(t).map((s) => `<li>${esc(s)}</li>`).join('')}</ol>` +
          `<p>${esc(PRIVACY_NOTE)}</p>` +
          `<h2>Related tools</h2>${toolLinks(relatedTools(t))}` +
          `<h2>Frequently asked questions</h2>${faq.map((f) => `<h3>${esc(f.q)}</h3><p>${esc(f.a)}</p>`).join('')}`,
        jsonLd: [
          { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) },
          { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'MyTools', item: abs('/') },
            { '@type': 'ListItem', position: 2, name: cat.name, item: abs(`/category/${cat.slug}/`) },
            { '@type': 'ListItem', position: 3, name: t.name, item: abs(`/tools/${t.slug}/`) },
          ] },
        ],
      });
    }
    for (const p of Object.values(STATIC_PAGES)) {
      list.push({ route: p.path, title: p.title, description: p.description, body: `<h1>${esc(p.h1)}</h1>${p.html}` });
    }
    list.push({ route: '/favorites/', title: 'Favorite tools — MyTools', description: 'Your favorite MyTools tools, stored only in this browser.', body: '<h1>Favorites</h1><p>Star any tool to pin it here.</p>' });
    list.push({ route: '/recent/', title: 'Recently used tools — MyTools', description: 'Tools you used recently, stored only in this browser.', body: '<h1>Recently used</h1>' });
    return list;
  }

  function render(template: string, p: Page, noindex = false): string {
    const url = abs(p.route);
    const image = abs('/pwa-512x512.png');
    const seo = [
      `<link rel="canonical" href="${esc(url)}" />`,
      noindex ? '<meta name="robots" content="noindex" />' : '',
      `<meta property="og:type" content="website" />`,
      `<meta property="og:site_name" content="MyTools" />`,
      `<meta property="og:title" content="${esc(p.title)}" />`,
      `<meta property="og:description" content="${esc(p.description)}" />`,
      `<meta property="og:url" content="${esc(url)}" />`,
      `<meta property="og:image" content="${esc(image)}" />`,
      `<meta name="twitter:card" content="summary" />`,
      `<meta name="twitter:title" content="${esc(p.title)}" />`,
      `<meta name="twitter:description" content="${esc(p.description)}" />`,
      ...(p.jsonLd ?? []).map((j) => `<script type="application/ld+json">${JSON.stringify(j).replace(/</g, '\\u003c')}</script>`),
    ].filter(Boolean).join('\n    ');
    return template
      .replace(/<title>[\s\S]*?<\/title>/, `<title>${esc(p.title)}</title>`)
      .replace(/<meta name="description" content="[^"]*" \/>/, `<meta name="description" content="${esc(p.description)}" />`)
      .replace('<!--seo-->', seo)
      .replace('<div id="root"></div>', `<div id="root"><div class="prerender container">${nav()}${p.body}</div></div>`);
  }

  return {
    name: 'mytools-prerender',
    apply: 'build',
    configResolved(c) {
      outDir = path.resolve(c.root, c.build.outDir);
    },
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        // CSP: only our own origin; inline theme script allowed by hash.
        const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => `'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`);
        const csp = [
          "default-src 'self'",
          `script-src 'self' ${inline.join(' ')} 'wasm-unsafe-eval'`,
          "style-src 'self' 'unsafe-inline'",
          "img-src 'self' blob: data:",
          "media-src 'self' blob:",
          "font-src 'self' data:",
          "connect-src 'self'",
          "worker-src 'self' blob:",
          "frame-src 'self' blob: data:",
          "object-src 'none'",
          "base-uri 'self'",
          "form-action 'none'",
          "manifest-src 'self'",
        ].join('; ');
        return html.replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${csp}" />`);
      },
    },
    writeBundle: {
      sequential: true,
      async handler() {
        const template = await readFile(path.join(outDir, 'index.html'), 'utf8');
        const all = pages();
        for (const p of all) {
          const dir = path.join(outDir, p.route);
          await mkdir(dir, { recursive: true });
          await writeFile(path.join(dir, 'index.html'), render(template, p));
        }
        await writeFile(
          path.join(outDir, '404.html'),
          render(template, { route: '/404/', title: 'Page not found — MyTools', description: 'This page does not exist.', body: '' }, true).replace('<div id="root"><div class="prerender container">' + nav() + '</div></div>', '<div id="root"></div>'),
        );
        const today = new Date().toISOString().slice(0, 10);
        const sitemap =
          '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
          all.filter((p) => p.route !== '/favorites/' && p.route !== '/recent/')
            .map((p) => `  <url><loc>${esc(abs(p.route))}</loc><lastmod>${today}</lastmod><priority>${p.route === '/' ? '1.0' : p.route.startsWith('/tools/') && p.route !== '/tools/' ? '0.8' : '0.6'}</priority></url>`)
            .join('\n') +
          '\n</urlset>\n';
        await writeFile(path.join(outDir, 'sitemap.xml'), sitemap);
        await writeFile(path.join(outDir, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${abs('/sitemap.xml')}\n`);
        this.info?.(`prerendered ${all.length} routes + 404.html, sitemap.xml, robots.txt`);
      },
    },
  };
}
