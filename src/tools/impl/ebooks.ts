import type { ToolImpl } from '../types';
import { baseName, fileBytes, naturalCompare, withExt } from '../../lib/util';
import { unzipBytes } from '../../lib/archive';
import { getImageWorker, getPdfWorker } from '../../workers/client';
import { imagesToPdf } from './pdf';

let pdfW: Awaited<ReturnType<typeof getPdfWorker>>;
let imgW: Awaited<ReturnType<typeof getImageWorker>>;

const IMG_RE = /\.(jpe?g|png|webp|gif|bmp|avif)$/i;

function resolvePath(base: string, rel: string) {
  const parts = (base.includes('/') ? base.slice(0, base.lastIndexOf('/') + 1) : '').concat(rel).split('/');
  const out: string[] = [];
  for (const p of parts) {
    if (p === '..') out.pop();
    else if (p && p !== '.') out.push(p);
  }
  return decodeURIComponent(out.join('/'));
}

function htmlToText(xhtml: string): string {
  const doc = new DOMParser().parseFromString(xhtml, 'application/xhtml+xml');
  let root: Element | null = doc.body ?? doc.querySelector('body');
  if (!root || doc.querySelector('parsererror')) {
    root = new DOMParser().parseFromString(xhtml, 'text/html').body;
  }
  const blocks = new Set(['P', 'DIV', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'LI', 'BR', 'TR', 'BLOCKQUOTE', 'PRE', 'SECTION', 'ARTICLE']);
  let out = '';
  const walk = (n: Node) => {
    if (n.nodeType === Node.TEXT_NODE) { out += n.nodeValue!.replace(/\s+/g, ' '); return; }
    if (n.nodeType !== Node.ELEMENT_NODE) return;
    const tag = (n as Element).tagName.toUpperCase();
    if (tag === 'SCRIPT' || tag === 'STYLE') return;
    n.childNodes.forEach(walk);
    if (blocks.has(tag)) out += '\n\n';
  };
  if (root) walk(root);
  return out.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

export const tools: Record<string, ToolImpl> = {
  'cbz-to-pdf': {
    kind: 'file',
    prepare: async () => { [pdfW, imgW] = await Promise.all([getPdfWorker(), getImageWorker()]); },
    async run(file, _opts, ctx) {
      ctx.progress(0.05, 'Unpacking…');
      const entries = await unzipBytes(await fileBytes(file));
      const pages = Object.keys(entries)
        .filter((n) => IMG_RE.test(n) && !/(^|\/)(__MACOSX|\.)/.test(n))
        .sort(naturalCompare);
      if (!pages.length) throw new Error('No images were found in this CBZ archive.');
      const blobs = pages.map((n) => new Blob([entries[n] as BlobPart]));
      const pdf = await imagesToPdf(blobs, { pageSize: 'fit', margin: 0 }, (f) => ctx.progress(0.1 + f * 0.85, 'Building PDF…'), pdfW, imgW);
      return [{ name: withExt(file.name, 'pdf'), blob: pdf }];
    },
  },
  'epub-to-txt': {
    kind: 'file',
    async run(file) {
      const entries = await unzipBytes(await fileBytes(file));
      const td = new TextDecoder();
      if (entries['META-INF/encryption.xml'] && /EncryptedData/.test(td.decode(entries['META-INF/encryption.xml'])) && /adept|fairplay|kindle/i.test(td.decode(entries['META-INF/encryption.xml']))) {
        throw new Error('This e-book is DRM-protected and cannot be read.');
      }
      const container = entries['META-INF/container.xml'];
      if (!container) throw new Error('This is not a valid EPUB (META-INF/container.xml is missing).');
      const opfPath = new DOMParser().parseFromString(td.decode(container), 'application/xml').querySelector('rootfile')?.getAttribute('full-path');
      if (!opfPath || !entries[opfPath]) throw new Error('This EPUB has no package (OPF) file.');
      const opf = new DOMParser().parseFromString(td.decode(entries[opfPath]), 'application/xml');
      const manifest = new Map<string, string>();
      opf.querySelectorAll('manifest > item').forEach((it) => manifest.set(it.getAttribute('id')!, it.getAttribute('href')!));
      const title = opf.getElementsByTagNameNS('*', 'title')[0]?.textContent?.trim();
      const chapters: string[] = [];
      opf.querySelectorAll('spine > itemref').forEach((ref) => {
        const href = manifest.get(ref.getAttribute('idref')!);
        if (!href) return;
        const data = entries[resolvePath(opfPath, href.split('#')[0])];
        if (data) {
          const t = htmlToText(td.decode(data));
          if (t) chapters.push(t);
        }
      });
      if (!chapters.length) throw new Error('No readable chapters were found in this EPUB.');
      const text = (title ? `${title}\n${'='.repeat(Math.min(title.length, 60))}\n\n` : '') + chapters.join('\n\n* * *\n\n') + '\n';
      return [{ name: `${baseName(file.name)}.txt`, blob: new Blob([text], { type: 'text/plain;charset=utf-8' }), text }];
    },
  },
};
