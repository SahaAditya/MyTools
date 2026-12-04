/// <reference lib="webworker" />
/**
 * Image worker: decodes with createImageBitmap and encodes with OffscreenCanvas.
 * No network access is used here (no fetch/XHR/importScripts at runtime).
 */
import * as Comlink from 'comlink';

export interface ConvertOptions {
  type: string; // output MIME type
  quality?: number;
  background?: string; // fill color (used for JPEG output)
  /** Target size; if only one is given the aspect ratio is kept. */
  width?: number;
  height?: number;
  /** Downscale so that neither side exceeds this. */
  maxDim?: number;
  /** Crop rectangle as fractions (0..1) of the source. Applied before resize. */
  crop?: { x: number; y: number; w: number; h: number };
  rotate?: 0 | 90 | 180 | 270;
  flipH?: boolean;
  flipV?: boolean;
}

export interface ConvertResult {
  blob: Blob;
  width: number;
  height: number;
}

async function decode(src: Blob | ImageBitmap): Promise<ImageBitmap> {
  if (src instanceof ImageBitmap) return src;
  try {
    return await createImageBitmap(src, { imageOrientation: 'from-image' } as ImageBitmapOptions);
  } catch {
    throw new Error('This image could not be decoded by your browser. The file may be corrupt or in an unsupported format.');
  }
}

function draw(bmp: ImageBitmap, o: ConvertOptions): OffscreenCanvas {
  // crop (in source pixels)
  let sx = 0, sy = 0, sw = bmp.width, sh = bmp.height;
  if (o.crop) {
    sx = Math.round(o.crop.x * bmp.width);
    sy = Math.round(o.crop.y * bmp.height);
    sw = Math.max(1, Math.round(o.crop.w * bmp.width));
    sh = Math.max(1, Math.round(o.crop.h * bmp.height));
    sw = Math.min(sw, bmp.width - sx);
    sh = Math.min(sh, bmp.height - sy);
  }
  // target size before rotation
  let tw = sw, th = sh;
  if (o.width && o.height) { tw = o.width; th = o.height; }
  else if (o.width) { tw = o.width; th = Math.round((sh * o.width) / sw); }
  else if (o.height) { th = o.height; tw = Math.round((sw * o.height) / sh); }
  if (o.maxDim && Math.max(tw, th) > o.maxDim) {
    const s = o.maxDim / Math.max(tw, th);
    tw = Math.round(tw * s); th = Math.round(th * s);
  }
  tw = Math.max(1, tw); th = Math.max(1, th);
  const rot = o.rotate ?? 0;
  const swap = rot === 90 || rot === 270;
  const canvas = new OffscreenCanvas(swap ? th : tw, swap ? tw : th);
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  if (o.type === 'image/jpeg' || o.background) {
    ctx.fillStyle = o.background || '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((rot * Math.PI) / 180);
  ctx.scale(o.flipH ? -1 : 1, o.flipV ? -1 : 1);
  drawScaled(ctx, bmp, sx, sy, sw, sh, -tw / 2, -th / 2, tw, th);
  return canvas;
}

/** Step-down scaling for large reductions gives much better quality than one drawImage call. */
function drawScaled(
  ctx: OffscreenCanvasRenderingContext2D,
  bmp: ImageBitmap,
  sx: number, sy: number, sw: number, sh: number,
  dx: number, dy: number, dw: number, dh: number,
) {
  let src: CanvasImageSource = bmp;
  let cw = sw, ch = sh, cx = sx, cy = sy;
  while (cw / 2 > dw && ch / 2 > dh) {
    const nw = Math.max(Math.round(cw / 2), 1), nh = Math.max(Math.round(ch / 2), 1);
    const tmp = new OffscreenCanvas(nw, nh);
    const tctx = tmp.getContext('2d')!;
    tctx.imageSmoothingQuality = 'high';
    tctx.drawImage(src, cx, cy, cw, ch, 0, 0, nw, nh);
    src = tmp; cx = 0; cy = 0; cw = nw; ch = nh;
  }
  ctx.drawImage(src, cx, cy, cw, ch, dx, dy, dw, dh);
}

async function encode(canvas: OffscreenCanvas, type: string, quality?: number): Promise<Blob> {
  const blob = await canvas.convertToBlob({ type, quality });
  if (blob.type !== type) {
    throw new Error(`Your browser cannot encode ${type.replace('image/', '').toUpperCase()} images.`);
  }
  return blob;
}

const api = {
  ping: () => 'pong',

  async info(src: Blob) {
    const bmp = await decode(src);
    const r = { width: bmp.width, height: bmp.height };
    bmp.close();
    return r;
  },

  async convert(src: Blob | ImageBitmap, o: ConvertOptions): Promise<ConvertResult> {
    const bmp = await decode(src);
    const canvas = draw(bmp, o);
    bmp.close();
    const blob = await encode(canvas, o.type, o.quality);
    return { blob, width: canvas.width, height: canvas.height };
  },

  async encodeRGBA(data: Uint8ClampedArray, width: number, height: number, o: ConvertOptions): Promise<ConvertResult> {
    const img = new ImageData(new Uint8ClampedArray(data.buffer as ArrayBuffer, data.byteOffset, data.byteLength), width, height);
    const bmp = await createImageBitmap(img);
    return api.convert(bmp, o);
  },

  /** Build a .ico file with one PNG-encoded entry per size. */
  async toIco(src: Blob | ImageBitmap, sizes: number[]): Promise<Blob> {
    const bmp = await decode(src);
    const entries: { png: Uint8Array; size: number }[] = [];
    for (const size of sizes) {
      const c = new OffscreenCanvas(size, size);
      const ctx = c.getContext('2d')!;
      ctx.imageSmoothingQuality = 'high';
      const s = Math.min(size / bmp.width, size / bmp.height);
      const w = bmp.width * s, h = bmp.height * s;
      drawScaled(ctx, bmp, 0, 0, bmp.width, bmp.height, (size - w) / 2, (size - h) / 2, w, h);
      const png = new Uint8Array(await (await c.convertToBlob({ type: 'image/png' })).arrayBuffer());
      entries.push({ png, size });
    }
    bmp.close();
    // ICONDIR (6 bytes) + ICONDIRENTRY (16 bytes each) + image data
    const headerSize = 6 + 16 * entries.length;
    const total = headerSize + entries.reduce((n, e) => n + e.png.length, 0);
    const out = new Uint8Array(total);
    const dv = new DataView(out.buffer);
    dv.setUint16(0, 0, true); // reserved
    dv.setUint16(2, 1, true); // type: icon
    dv.setUint16(4, entries.length, true);
    let offset = headerSize;
    entries.forEach((e, i) => {
      const p = 6 + i * 16;
      out[p] = e.size >= 256 ? 0 : e.size; // width (0 = 256)
      out[p + 1] = e.size >= 256 ? 0 : e.size; // height
      out[p + 2] = 0; // palette colors
      out[p + 3] = 0; // reserved
      dv.setUint16(p + 4, 1, true); // color planes
      dv.setUint16(p + 6, 32, true); // bits per pixel
      dv.setUint32(p + 8, e.png.length, true); // size of image data
      dv.setUint32(p + 12, offset, true); // offset
      out.set(e.png, offset);
      offset += e.png.length;
    });
    return new Blob([out], { type: 'image/x-icon' });
  },
};

export type ImageWorkerApi = typeof api;
Comlink.expose(api);
