import type { FileImpl, Options, OutputFile, ToolImpl } from '../types';
import { Comlink, getImageWorker, getPdfWorker } from '../../workers/client';
import type { PdfImage } from '../../workers/pdf.worker';
import { baseName, fileBytes, jpegOrientation, pageList, parseRanges, withExt } from '../../lib/util';
import type { openPdf as OpenPdf } from '../../lib/pdfjs';

let pdfW: Awaited<ReturnType<typeof getPdfWorker>>;
let imgW: Awaited<ReturnType<typeof getImageWorker>>;
let openPdf: typeof OpenPdf | undefined;
let markedParse: (md: string) => string;
let mammothLib: typeof import('mammoth/mammoth.browser').default;

const prepPdfWorker = async () => { pdfW = await getPdfWorker(); };
const prepImageWorker = async () => { imgW = await getImageWorker(); };
const prepPdfjs = async () => {
  if (openPdf) return;
  const m = await import('../../lib/pdfjs');
  m.initPdfjs(); // starts (and downloads) the pdf.js worker now
  openPdf = m.openPdf;
};

const pdfBlob = (u: Uint8Array) => new Blob([u as BlobPart], { type: 'application/pdf' });
const xfer = <T extends Uint8Array>(u: T) => Comlink.transfer(u, [u.buffer as ArrayBuffer]);
const num = (v: unknown, d: number) => (Number.isFinite(+(v as number)) && String(v).trim() !== '' ? +(v as number) : d);

// ---------------------------------------------------------------- images -> pdf (also used by CBZ)

/** Normalize an image into JPEG (passthrough when safe) or PNG bytes for pdf-lib. */
export async function toPdfImage(blob: Blob, worker: typeof imgW): Promise<PdfImage> {
  const bytes = await fileBytes(blob);
  const isJpeg = bytes[0] === 0xff && bytes[1] === 0xd8;
  const info = await worker.info(blob);
  if (isJpeg && jpegOrientation(bytes) === 1) return { bytes, kind: 'jpg', width: info.width, height: info.height };
  const isPng = bytes[0] === 0x89 && bytes[1] === 0x50;
  if (isPng) return { bytes, kind: 'png', width: info.width, height: info.height };
  // Re-encode: JPEG with rotation -> high-quality JPEG; anything else -> lossless PNG.
  const type = isJpeg ? 'image/jpeg' : 'image/png';
  const r = await worker.convert(blob, { type, quality: 0.95 });
  return { bytes: await fileBytes(r.blob), kind: isJpeg ? 'jpg' : 'png', width: r.width, height: r.height };
}

export async function imagesToPdf(blobs: Blob[], opts: Options, progress: (f: number) => void, pw: typeof pdfW, iw: typeof imgW) {
  const images: PdfImage[] = [];
  for (let i = 0; i < blobs.length; i++) {
    images.push(await toPdfImage(blobs[i], iw));
    progress((i + 1) / (blobs.length + 1));
  }
  const out = await pw.imagesToPdf(
    Comlink.transfer(images, images.map((im) => im.bytes.buffer as ArrayBuffer)),
    { pageSize: String(opts.pageSize ?? 'fit'), margin: num(opts.margin, 0) },
  );
  return pdfBlob(out);
}

// ---------------------------------------------------------------- pdf -> images / text

const pdfToImage = (type: string, ext: string): FileImpl => ({
  kind: 'file',
  prepare: prepPdfjs,
  async run(file, opts, ctx) {
    const doc = await openPdf!(await fileBytes(file));
    try {
      const pages = pageList(String(opts.pages ?? ''), doc.numPages) ?? [...Array(doc.numPages).keys()];
      const scale = num(opts.dpi, 150) / 72;
      const outs: OutputFile[] = [];
      const pad = String(doc.numPages).length;
      for (let k = 0; k < pages.length; k++) {
        ctx.progress(k / pages.length, `Rendering page ${pages[k] + 1} of ${doc.numPages}…`);
        const page = await doc.getPage(pages[k] + 1);
        const vp = page.getViewport({ scale });
        const canvas = document.createElement('canvas');
        canvas.width = Math.ceil(vp.width);
        canvas.height = Math.ceil(vp.height);
        const c2d = canvas.getContext('2d')!;
        c2d.fillStyle = '#ffffff';
        c2d.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: c2d, viewport: vp }).promise;
        const blob = await new Promise<Blob>((res, rej) =>
          canvas.toBlob((b) => (b ? res(b) : rej(new Error('Could not encode the page image.'))), type, num(opts.quality, 0.9)),
        );
        page.cleanup();
        canvas.width = canvas.height = 0;
        outs.push({ name: `${baseName(file.name)}-page-${String(pages[k] + 1).padStart(pad, '0')}.${ext}`, blob });
      }
      return outs;
    } finally {
      await doc.destroy();
    }
  },
});

// ---------------------------------------------------------------- tools

const tools: Record<string, ToolImpl> = {
  'merge-pdf': {
    kind: 'file',
    prepare: prepPdfWorker,
    async runAll(files, _opts, ctx) {
      if (files.length < 2) throw new Error('Add at least two PDF files to merge.');
      ctx.progress(0.1, 'Reading files…');
      const bufs = await Promise.all(files.map(fileBytes));
      ctx.progress(0.4, 'Merging…');
      const out = await pdfW.merge(Comlink.transfer(bufs, bufs.map((b) => b.buffer as ArrayBuffer)));
      return [{ name: 'merged.pdf', blob: pdfBlob(out) }];
    },
  },

  'split-pdf': {
    kind: 'file',
    prepare: prepPdfWorker,
    async run(file, opts) {
      const buf = await fileBytes(file);
      const total = await pdfW.pageCount(buf);
      const mode = String(opts.mode || 'each');
      let groups: number[][];
      if (mode === 'each') groups = [...Array(total).keys()].map((i) => [i]);
      else if (mode === 'extract') groups = [parseRanges(String(opts.ranges ?? ''), total).flat()];
      else groups = parseRanges(String(opts.ranges ?? ''), total);
      const outs = await pdfW.split(xfer(buf), groups);
      const label = (g: number[]) => (g.length === 1 ? `page-${g[0] + 1}` : `pages-${g[0] + 1}-${g[g.length - 1] + 1}`);
      return outs.map((o, i) => ({
        name: `${baseName(file.name)}-${mode === 'extract' ? 'extracted' : label(groups[i])}.pdf`,
        blob: pdfBlob(o),
      }));
    },
  },

  'rotate-pdf': {
    kind: 'file',
    prepare: prepPdfWorker,
    async run(file, opts) {
      const buf = await fileBytes(file);
      const spec = String(opts.pages ?? '');
      const pages = spec.trim() ? pageList(spec, await pdfW.pageCount(buf)) : null;
      const out = await pdfW.rotate(xfer(buf), num(opts.angle, 90), pages);
      return [{ name: `${baseName(file.name)}-rotated.pdf`, blob: pdfBlob(out) }];
    },
  },

  'optimize-pdf': {
    kind: 'file',
    prepare: prepPdfWorker,
    async run(file, opts) {
      const out = await pdfW.optimize(xfer(await fileBytes(file)), !!opts.stripMetadata);
      const blob = out.byteLength < file.size ? pdfBlob(out) : file;
      return [{ name: `${baseName(file.name)}-optimized.pdf`, blob }];
    },
  },

  'pdf-to-jpg': pdfToImage('image/jpeg', 'jpg'),
  'pdf-to-png': pdfToImage('image/png', 'png'),
  'pdf-to-webp': pdfToImage('image/webp', 'webp'),

  'pdf-to-text': {
    kind: 'file',
    prepare: prepPdfjs,
    async run(file, opts, ctx) {
      const doc = await openPdf!(await fileBytes(file));
      try {
        const parts: string[] = [];
        for (let p = 1; p <= doc.numPages; p++) {
          ctx.progress((p - 1) / doc.numPages, `Reading page ${p} of ${doc.numPages}…`);
          const page = await doc.getPage(p);
          const tc = await page.getTextContent();
          let line = '';
          const lines: string[] = [];
          for (const item of tc.items) {
            if (!('str' in item)) continue;
            line += item.str;
            if (item.hasEOL) { lines.push(line); line = ''; }
          }
          if (line) lines.push(line);
          parts.push((opts.pageBreaks ? `--- Page ${p} ---\n` : '') + lines.join('\n'));
          page.cleanup();
        }
        const text = parts.join('\n\n');
        if (!text.replace(/--- Page \d+ ---/g, '').trim()) throw new Error('No text layer found. This PDF is probably a scan (images of text); OCR is not supported yet.');
        return [{ name: withExt(file.name, 'txt'), blob: new Blob([text], { type: 'text/plain;charset=utf-8' }), text }];
      } finally {
        await doc.destroy();
      }
    },
  },

  'images-to-pdf': {
    kind: 'file',
    prepare: async () => { await Promise.all([prepPdfWorker(), prepImageWorker()]); },
    async runAll(files, opts, ctx) {
      const blob = await imagesToPdf(files, opts, (f) => ctx.progress(f, 'Embedding images…'), pdfW, imgW);
      return [{ name: files.length === 1 ? withExt(files[0].name, 'pdf') : 'images.pdf', blob }];
    },
  },

  'markdown-to-html': {
    kind: 'text',
    prepare: async () => {
      const { marked } = await import('marked');
      markedParse = (md) => marked.parse(md, { async: false, gfm: true }) as string;
    },
    example: '# Hello\n\nSome **bold** text, a [link](https://example.com) and a list:\n\n- one\n- two\n\n| a | b |\n|---|---|\n| 1 | 2 |',
    run(input, opts) {
      const body = markedParse(input);
      const html = opts.fullDoc
        ? `<!DOCTYPE html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>Document</title>\n</head>\n<body>\n${body}</body>\n</html>\n`
        : body;
      return { text: html, html: body, downloadName: 'document.html', mime: 'text/html' };
    },
  },

  'docx-to-html': {
    kind: 'file',
    prepare: async () => { mammothLib ??= (await import('mammoth/mammoth.browser')).default; },
    async run(file, opts) {
      const r = await mammothLib.convertToHtml({ arrayBuffer: await file.arrayBuffer() }).catch(() => {
        throw new Error('This file could not be read as a .docx document.');
      });
      const html = opts.fullDoc
        ? `<!DOCTYPE html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>${baseName(file.name).replace(/[<&>]/g, '')}</title>\n</head>\n<body>\n${r.value}\n</body>\n</html>\n`
        : r.value;
      return [{ name: withExt(file.name, 'html'), blob: new Blob([html], { type: 'text/html' }), text: html }];
    },
  },
};

export { tools, prepPdfWorker, prepImageWorker };
export const getWorkers = () => ({ pdfW, imgW });
