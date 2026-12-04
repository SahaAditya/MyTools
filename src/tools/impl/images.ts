import type { FileImpl, Options, OutputFile, ToolImpl } from '../types';
import { getImageWorker } from '../../workers/client';
import type { ConvertOptions } from '../../workers/image.worker';
import { EXT_BY_MIME, baseName, fileBytes, withExt } from '../../lib/util';

type Worker = Awaited<ReturnType<typeof getImageWorker>>;
let worker: Worker;
const prepWorker = async () => { worker = await getImageWorker(); };

const MIME: Record<string, string> = { JPG: 'image/jpeg', PNG: 'image/png', WEBP: 'image/webp' };

const num = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() !== '' && !isNaN(+v) ? +v : d);

// ---------------------------------------------------------------- SVG (main thread)

/** SVG must be rasterized on the main thread (no DOM/Image in workers). */
async function rasterizeSvg(file: Blob, scale: number): Promise<ImageBitmap> {
  const text = await file.text();
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
  const svg = doc.documentElement;
  if (!svg || svg.nodeName.toLowerCase() !== 'svg' || doc.querySelector('parsererror')) throw new Error('This is not a valid SVG file.');
  let w = parseFloat(svg.getAttribute('width') || '');
  let h = parseFloat(svg.getAttribute('height') || '');
  const vb = (svg.getAttribute('viewBox') || '').split(/[\s,]+/).map(Number);
  if ((!w || !h) && vb.length === 4 && vb[2] > 0 && vb[3] > 0) {
    if (!w && !h) { w = vb[2]; h = vb[3]; }
    else if (!w) w = (h * vb[2]) / vb[3];
    else h = (w * vb[3]) / vb[2];
  }
  if (!w || !h || /%/.test(svg.getAttribute('width') || '')) { w = w || 512; h = h || 512; }
  const W = Math.max(1, Math.round(w * scale));
  const H = Math.max(1, Math.round(h * scale));
  svg.setAttribute('width', String(W));
  svg.setAttribute('height', String(H));
  if (!svg.getAttribute('viewBox')) svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  const blob = new Blob([new XMLSerializer().serializeToString(doc)], { type: 'image/svg+xml' });
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode().catch(() => { throw new Error('Your browser could not render this SVG.'); });
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    canvas.getContext('2d')!.drawImage(img, 0, 0, W, H);
    return await createImageBitmap(canvas);
  } finally {
    URL.revokeObjectURL(url);
  }
}

const isSvg = (f: File) => f.type === 'image/svg+xml' || /\.svg$/i.test(f.name);

/** Decode anything we support into something the worker accepts. */
async function source(file: File, opts: Options): Promise<Blob | ImageBitmap> {
  if (isSvg(file)) return rasterizeSvg(file, num(opts.scale, 2));
  return file;
}

function outputMime(file: File, choice: unknown): string {
  if (typeof choice === 'string' && choice !== 'same') return choice;
  const t = file.type;
  return t === 'image/jpeg' || t === 'image/png' || t === 'image/webp' ? t : 'image/png';
}

async function convertOne(file: File, opts: Options, co: ConvertOptions, nameSuffix = ''): Promise<OutputFile[]> {
  const src = await source(file, opts);
  const r = await worker.convert(src, co);
  const ext = EXT_BY_MIME[co.type] ?? 'img';
  return [{ name: `${baseName(file.name)}${nameSuffix}.${ext}`, blob: r.blob }];
}

function simple(to: 'JPG' | 'PNG' | 'WEBP'): FileImpl {
  return {
    kind: 'file',
    prepare: prepWorker,
    run: (file, opts) =>
      convertOne(file, opts, {
        type: MIME[to],
        quality: num(opts.quality, 0.92),
        background: to === 'JPG' ? String(opts.background || '#ffffff') : undefined,
      }),
  };
}

// ---------------------------------------------------------------- HEIC / TIFF / JXL decoders

type HeifLib = { HeifDecoder: new () => { decode(buf: Uint8Array): HeifImage[] } };
type HeifImage = { get_width(): number; get_height(): number; display(img: { data: Uint8ClampedArray; width: number; height: number }, cb: (r: unknown) => void): void; free?(): void };
let heif: HeifLib | undefined;
async function decodeHeic(file: File) {
  const bytes = await fileBytes(file);
  const decoder = new heif!.HeifDecoder();
  const images = decoder.decode(bytes);
  if (!images?.length) throw new Error('No image found in this HEIC file.');
  const img = images[0];
  const width = img.get_width(), height = img.get_height();
  const data = new Uint8ClampedArray(width * height * 4);
  await new Promise<void>((res, rej) => img.display({ data, width, height }, (r) => (r ? res() : rej(new Error('HEIC decoding failed.')))));
  images.forEach((i) => i.free?.());
  return { data, width, height };
}

type UTIF = (typeof import('utif'))['default'];
let utif: UTIF | undefined;
async function decodeTiff(file: File) {
  const buf = await file.arrayBuffer();
  const ifds = utif!.decode(buf);
  if (!ifds.length) throw new Error('No image found in this TIFF file.');
  utif!.decodeImage(buf, ifds[0]);
  const rgba = utif!.toRGBA8(ifds[0]);
  const width = ifds[0].width as number, height = ifds[0].height as number;
  return { data: new Uint8ClampedArray(rgba.buffer, rgba.byteOffset, rgba.byteLength), width, height };
}

let jxlDecode: ((b: ArrayBuffer) => Promise<ImageData>) | undefined;
async function decodeJxl(file: File) {
  const img = await jxlDecode!(await file.arrayBuffer()).catch(() => { throw new Error('This JPEG XL file could not be decoded.'); });
  return { data: img.data, width: img.width, height: img.height };
}

function rgbaTool(
  prepareLib: () => Promise<void>,
  decode: (f: File) => Promise<{ data: Uint8ClampedArray; width: number; height: number }>,
  to: 'JPG' | 'PNG',
): FileImpl {
  return {
    kind: 'file',
    prepare: async () => { await Promise.all([prepWorker(), prepareLib()]); },
    async run(file, opts, ctx) {
      ctx.progress(0.1, 'Decoding…');
      const { data, width, height } = await decode(file);
      ctx.progress(0.7, 'Encoding…');
      const r = await worker.encodeRGBA(data, width, height, { type: MIME[to], quality: num(opts.quality, 0.92), background: to === 'JPG' ? String(opts.background || '#fff') : undefined });
      return [{ name: withExt(file.name, to.toLowerCase()), blob: r.blob }];
    },
  };
}

const prepHeic = async () => {
  if (heif) return;
  const mod = await import('libheif-js/libheif-wasm/libheif-bundle.mjs');
  heif = (await (mod.default as () => Promise<HeifLib>)()) as HeifLib;
};
const prepTiff = async () => { utif ??= (await import('utif')).default; };
const prepJxl = async () => {
  if (jxlDecode) return;
  const m = await import('@jsquash/jxl/decode');
  await m.init(); // fetches + compiles the .wasm now, not during conversion
  jxlDecode = m.default;
};

// ---------------------------------------------------------------- crop helpers

function cropRect(opts: Options, w: number, h: number) {
  const aspect = String(opts.aspect ?? '1:1');
  if (aspect === 'custom') {
    const x = Math.min(99, Math.max(0, num(opts.left, 0))) / 100;
    const y = Math.min(99, Math.max(0, num(opts.top, 0))) / 100;
    return { x, y, w: Math.min(1 - x, num(opts.width, 100) / 100), h: Math.min(1 - y, num(opts.height, 100) / 100) };
  }
  const [aw, ah] = aspect.split(':').map(Number);
  const target = aw / ah;
  let cw = w, ch = h;
  if (w / h > target) cw = h * target; else ch = w / target;
  const anchor = String(opts.anchor || 'center');
  const pos = (free: number) => (anchor === 'start' ? 0 : anchor === 'end' ? free : free / 2);
  return { x: pos(w - cw) / w, y: pos(h - ch) / h, w: cw / w, h: ch / h };
}

// ---------------------------------------------------------------- tools

const tools: Record<string, ToolImpl> = {
  'jpg-to-png': simple('PNG'),
  'png-to-jpg': simple('JPG'),
  'jpg-to-webp': simple('WEBP'),
  'webp-to-jpg': simple('JPG'),
  'png-to-webp': simple('WEBP'),
  'webp-to-png': simple('PNG'),
  'avif-to-jpg': simple('JPG'),
  'avif-to-png': simple('PNG'),
  'avif-to-webp': simple('WEBP'),
  'bmp-to-png': simple('PNG'),
  'bmp-to-jpg': simple('JPG'),
  'gif-to-png': simple('PNG'),
  'gif-to-webp': simple('WEBP'),
  'svg-to-png': simple('PNG'),
  'svg-to-jpg': simple('JPG'),
  'heic-to-jpg': rgbaTool(prepHeic, decodeHeic, 'JPG'),
  'heic-to-png': rgbaTool(prepHeic, decodeHeic, 'PNG'),
  'tiff-to-png': rgbaTool(prepTiff, decodeTiff, 'PNG'),
  'tiff-to-jpg': rgbaTool(prepTiff, decodeTiff, 'JPG'),
  'jxl-to-png': rgbaTool(prepJxl, decodeJxl, 'PNG'),
  'jxl-to-jpg': rgbaTool(prepJxl, decodeJxl, 'JPG'),

  'image-converter': {
    kind: 'file',
    prepare: prepWorker,
    run: (file, opts) => {
      const type = String(opts.format || 'image/png');
      return convertOne(file, opts, { type, quality: num(opts.quality, 0.9) });
    },
  },

  'image-to-ico': {
    kind: 'file',
    prepare: prepWorker,
    async run(file, opts) {
      const sizes = String(opts.sizes || '16,32,48').split(',').map(Number);
      const src = isSvg(file) ? await rasterizeSvg(file, 512 / 64) : file;
      const blob = await worker.toIco(src, sizes);
      return [{ name: withExt(file.name, 'ico'), blob }];
    },
  },

  'image-to-base64': {
    kind: 'file',
    async run(file, opts) {
      const bytes = await fileBytes(file);
      let bin = '';
      for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      const b64 = btoa(bin);
      const mime = file.type || (isSvg(file) ? 'image/svg+xml' : 'application/octet-stream');
      const text = opts.dataUri ? `data:${mime};base64,${b64}` : b64;
      return [{ name: `${baseName(file.name)}.base64.txt`, blob: new Blob([text], { type: 'text/plain' }), text }];
    },
  },

  'image-compressor': {
    kind: 'file',
    prepare: prepWorker,
    async run(file, opts) {
      const type = outputMime(file, opts.format);
      const maxDim = num(opts.maxDim, 0) || undefined;
      const r = await worker.convert(file, { type, quality: num(opts.quality, 0.75), maxDim });
      const ext = EXT_BY_MIME[type];
      // Never hand back something bigger than the original (same format, no resize).
      if (r.blob.size >= file.size && type === file.type && !maxDim) {
        return [{ name: `${baseName(file.name)}-compressed.${ext}`, blob: file }];
      }
      return [{ name: `${baseName(file.name)}-compressed.${ext}`, blob: r.blob }];
    },
  },

  'image-resizer': {
    kind: 'file',
    prepare: prepWorker,
    async run(file, opts) {
      const type = outputMime(file, opts.format);
      let co: ConvertOptions = { type, quality: 0.92 };
      if (opts.by === 'pixels') {
        const w = num(opts.width, 0), h = num(opts.height, 0);
        co = { ...co, width: w || undefined, height: h || undefined };
      } else {
        const info = await worker.info(file);
        const p = Math.max(1, num(opts.percent, 50)) / 100;
        co = { ...co, width: Math.round(info.width * p), height: Math.round(info.height * p) };
      }
      const r = await worker.convert(file, co);
      return [{ name: `${baseName(file.name)}-${r.width}x${r.height}.${EXT_BY_MIME[type]}`, blob: r.blob }];
    },
  },

  'image-cropper': {
    kind: 'file',
    prepare: prepWorker,
    async run(file, opts) {
      const info = await worker.info(file);
      const type = outputMime(file, 'same');
      const r = await worker.convert(file, { type, quality: 0.92, crop: cropRect(opts, info.width, info.height) });
      return [{ name: `${baseName(file.name)}-cropped.${EXT_BY_MIME[type]}`, blob: r.blob }];
    },
  },

  'image-rotate': {
    kind: 'file',
    prepare: prepWorker,
    async run(file, opts) {
      const type = outputMime(file, 'same');
      const rotate = (num(opts.rotate, 0) % 360) as 0 | 90 | 180 | 270;
      const r = await worker.convert(file, { type, quality: 0.95, rotate, flipH: !!opts.flipH, flipV: !!opts.flipV });
      return [{ name: `${baseName(file.name)}-rotated.${EXT_BY_MIME[type]}`, blob: r.blob }];
    },
  },

  'exif-remover': {
    kind: 'file',
    prepare: prepWorker,
    async run(file, opts) {
      const type = outputMime(file, 'same');
      const r = await worker.convert(file, { type, quality: num(opts.quality, 0.95) });
      return [{ name: `${baseName(file.name)}-clean.${EXT_BY_MIME[type]}`, blob: r.blob }];
    },
  },
};

export { rasterizeSvg };
export { tools };
