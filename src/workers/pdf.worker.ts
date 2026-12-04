/// <reference lib="webworker" />
/**
 * PDF worker built on pdf-lib: merge, split, rotate, optimize, images→PDF, text→PDF.
 * Pure computation on ArrayBuffers; no network access.
 */
import * as Comlink from 'comlink';
import { PDFDocument, StandardFonts, degrees, type PDFFont } from 'pdf-lib';

export interface PdfImage {
  bytes: Uint8Array;
  kind: 'jpg' | 'png';
  width: number;
  height: number;
}

const PAGE_SIZES: Record<string, [number, number]> = {
  a4: [595.28, 841.89],
  letter: [612, 792],
};

async function load(buf: Uint8Array) {
  try {
    return await PDFDocument.load(buf, { updateMetadata: false });
  } catch (e) {
    const msg = String((e as Error)?.message || e);
    if (/encrypt/i.test(msg)) throw new Error('This PDF is encrypted (password-protected) and cannot be processed.');
    throw new Error('This file does not look like a valid PDF.');
  }
}

const save = (doc: PDFDocument) => doc.save({ useObjectStreams: true });

const xfer = (u: Uint8Array) => Comlink.transfer(u, [u.buffer as ArrayBuffer]);

/** Replace characters the standard (WinAnsi) fonts cannot encode. */
function sanitize(text: string, font: PDFFont): string {
  let out = '';
  for (const ch of text.replace(/\t/g, '    ')) {
    try {
      font.encodeText(ch);
      out += ch;
    } catch {
      out += '?';
    }
  }
  return out;
}

const api = {
  ping: () => 'pong',

  async pageCount(buf: Uint8Array) {
    return (await load(buf)).getPageCount();
  },

  async merge(bufs: Uint8Array[]) {
    const out = await PDFDocument.create();
    for (const b of bufs) {
      const src = await load(b);
      const pages = await out.copyPages(src, src.getPageIndices());
      pages.forEach((p) => out.addPage(p));
    }
    return xfer(await save(out));
  },

  /** groups: arrays of zero-based page indices; one output PDF per group. */
  async split(buf: Uint8Array, groups: number[][]) {
    const src = await load(buf);
    const outs: Uint8Array[] = [];
    for (const g of groups) {
      const doc = await PDFDocument.create();
      const pages = await doc.copyPages(src, g);
      pages.forEach((p) => doc.addPage(p));
      outs.push(await save(doc));
    }
    return Comlink.transfer(outs, outs.map((o) => o.buffer as ArrayBuffer));
  },

  async rotate(buf: Uint8Array, angle: number, pages: number[] | null) {
    const doc = await load(buf);
    const all = doc.getPages();
    (pages ?? all.map((_, i) => i)).forEach((i) => {
      const p = all[i];
      if (p) p.setRotation(degrees((p.getRotation().angle + angle) % 360));
    });
    return xfer(await save(doc));
  },

  async optimize(buf: Uint8Array, stripMetadata: boolean) {
    const src = await load(buf);
    // Copying pages into a fresh document drops unreferenced objects.
    const doc = await PDFDocument.create();
    const pages = await doc.copyPages(src, src.getPageIndices());
    pages.forEach((p) => doc.addPage(p));
    if (!stripMetadata) {
      const t = src.getTitle(); if (t) doc.setTitle(t);
      const a = src.getAuthor(); if (a) doc.setAuthor(a);
      const s = src.getSubject(); if (s) doc.setSubject(s);
      const k = src.getKeywords(); if (k) doc.setKeywords([k]);
    } else {
      doc.setProducer('');
      doc.setCreator('');
    }
    return xfer(await save(doc));
  },

  async imagesToPdf(images: PdfImage[], opts: { pageSize: string; margin: number }) {
    const doc = await PDFDocument.create();
    for (const img of images) {
      const embedded = img.kind === 'jpg' ? await doc.embedJpg(img.bytes) : await doc.embedPng(img.bytes);
      const m = opts.margin || 0;
      let pw: number, ph: number;
      if (opts.pageSize === 'fit') {
        pw = img.width + 2 * m; ph = img.height + 2 * m;
      } else {
        [pw, ph] = PAGE_SIZES[opts.pageSize] ?? PAGE_SIZES.a4;
        if (img.width > img.height) [pw, ph] = [ph, pw]; // landscape page for landscape images
      }
      const page = doc.addPage([pw, ph]);
      const s = Math.min((pw - 2 * m) / img.width, (ph - 2 * m) / img.height, opts.pageSize === 'fit' ? 1 : Infinity);
      const w = img.width * s, h = img.height * s;
      page.drawImage(embedded, { x: (pw - w) / 2, y: (ph - h) / 2, width: w, height: h });
    }
    return xfer(await save(doc));
  },

  async textToPdf(text: string, opts: { fontSize: number; font: string; pageSize: string }) {
    const doc = await PDFDocument.create();
    const fontName = (StandardFonts as Record<string, StandardFonts>)[opts.font] ?? StandardFonts.Helvetica;
    const font = await doc.embedFont(fontName);
    const size = Math.max(4, Math.min(72, opts.fontSize || 11));
    const [pw, ph] = PAGE_SIZES[opts.pageSize] ?? PAGE_SIZES.a4;
    const margin = 56;
    const maxW = pw - 2 * margin;
    const lineH = size * 1.35;
    const lines: string[] = [];
    for (const para of sanitize(text.replace(/\r\n?/g, '\n'), font).split('\n')) {
      if (para === '') { lines.push(''); continue; }
      let line = '';
      for (const word of para.split(/(\s+)/)) {
        const cand = line + word;
        if (font.widthOfTextAtSize(cand, size) <= maxW) { line = cand; continue; }
        if (line.trim()) lines.push(line.trimEnd());
        line = word.trimStart();
        // hard-break very long words
        while (font.widthOfTextAtSize(line, size) > maxW) {
          let i = line.length;
          while (i > 1 && font.widthOfTextAtSize(line.slice(0, i), size) > maxW) i--;
          lines.push(line.slice(0, i));
          line = line.slice(i);
        }
      }
      lines.push(line.trimEnd());
    }
    const perPage = Math.max(1, Math.floor((ph - 2 * margin) / lineH));
    for (let i = 0; i < Math.max(1, lines.length); i += perPage) {
      const page = doc.addPage([pw, ph]);
      lines.slice(i, i + perPage).forEach((l, j) => {
        if (l) page.drawText(l, { x: margin, y: ph - margin - size - j * lineH, size, font });
      });
    }
    return xfer(await save(doc));
  },
};

export type PdfWorkerApi = typeof api;
Comlink.expose(api);
