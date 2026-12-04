/**
 * SFNT (TTF/OTF) <-> WOFF 1.0, implemented per the W3C WOFF spec with fflate's zlib.
 */
import { unzlibSync, zlibSync } from 'fflate';
import type { ToolImpl } from '../types';
import { fileBytes, withExt } from '../../lib/util';

const pad4 = (n: number) => (n + 3) & ~3;

function sfntToWoff(src: Uint8Array): Uint8Array {
  const dv = new DataView(src.buffer, src.byteOffset, src.byteLength);
  const flavor = dv.getUint32(0);
  if (![0x00010000, 0x4f54544f, 0x74727565].includes(flavor)) throw new Error('This is not a TrueType/OpenType font.');
  const numTables = dv.getUint16(4);
  const tables: { tag: number; checksum: number; data: Uint8Array; comp: Uint8Array }[] = [];
  for (let i = 0; i < numTables; i++) {
    const r = 12 + i * 16;
    const offset = dv.getUint32(r + 8), length = dv.getUint32(r + 12);
    if (offset + length > src.length) throw new Error('The font file is truncated or corrupt.');
    const data = src.subarray(offset, offset + length);
    const z = zlibSync(data, { level: 9 });
    tables.push({ tag: dv.getUint32(r), checksum: dv.getUint32(r + 4), data, comp: z.length < data.length ? z : data });
  }
  const headerSize = 44 + 20 * numTables;
  let total = headerSize;
  for (const t of tables) total += pad4(t.comp.length);
  const out = new Uint8Array(total);
  const o = new DataView(out.buffer);
  o.setUint32(0, 0x774f4646); // 'wOFF'
  o.setUint32(4, flavor);
  o.setUint32(8, total);
  o.setUint16(12, numTables);
  o.setUint32(16, 12 + 16 * numTables + tables.reduce((n, t) => n + pad4(t.data.length), 0)); // totalSfntSize
  o.setUint16(20, 1); // majorVersion
  let off = headerSize;
  tables.forEach((t, i) => {
    const r = 44 + i * 20;
    o.setUint32(r, t.tag);
    o.setUint32(r + 4, off);
    o.setUint32(r + 8, t.comp.length);
    o.setUint32(r + 12, t.data.length);
    o.setUint32(r + 16, t.checksum);
    out.set(t.comp, off);
    off += pad4(t.comp.length);
  });
  return out;
}

function woffToSfnt(src: Uint8Array): Uint8Array {
  const dv = new DataView(src.buffer, src.byteOffset, src.byteLength);
  const sig = dv.getUint32(0);
  if (sig === 0x774f4632) throw new Error('This is a WOFF2 font; only WOFF 1.0 is supported for now.');
  if (sig !== 0x774f4646) throw new Error('This is not a WOFF font.');
  const flavor = dv.getUint32(4);
  const numTables = dv.getUint16(12);
  const entries = [];
  for (let i = 0; i < numTables; i++) {
    const r = 44 + i * 20;
    entries.push({ tag: dv.getUint32(r), offset: dv.getUint32(r + 4), compLength: dv.getUint32(r + 8), origLength: dv.getUint32(r + 12), checksum: dv.getUint32(r + 16) });
  }
  const tables = entries.map((e) => {
    const raw = src.subarray(e.offset, e.offset + e.compLength);
    const data = e.compLength < e.origLength ? unzlibSync(raw) : raw;
    if (data.length !== e.origLength) throw new Error('The font file is corrupt (table size mismatch).');
    return { ...e, data };
  });
  tables.sort((a, b) => a.tag - b.tag);
  const headerSize = 12 + 16 * numTables;
  const total = headerSize + tables.reduce((n, t) => n + pad4(t.data.length), 0);
  const out = new Uint8Array(total);
  const o = new DataView(out.buffer);
  let es = 0;
  while (1 << (es + 1) <= numTables) es++;
  const searchRange = (1 << es) * 16;
  o.setUint32(0, flavor);
  o.setUint16(4, numTables);
  o.setUint16(6, searchRange);
  o.setUint16(8, es);
  o.setUint16(10, numTables * 16 - searchRange);
  let off = headerSize;
  tables.forEach((t, i) => {
    const r = 12 + i * 16;
    o.setUint32(r, t.tag);
    o.setUint32(r + 4, t.checksum);
    o.setUint32(r + 8, off);
    o.setUint32(r + 12, t.data.length);
    out.set(t.data, off);
    off += pad4(t.data.length);
  });
  return out;
}

export const tools: Record<string, ToolImpl> = {
  'ttf-to-woff': {
    kind: 'file',
    async run(file) {
      const out = sfntToWoff(await fileBytes(file));
      return [{ name: withExt(file.name, 'woff'), blob: new Blob([out as BlobPart], { type: 'font/woff' }) }];
    },
  },
  'woff-to-ttf': {
    kind: 'file',
    async run(file) {
      const out = woffToSfnt(await fileBytes(file));
      const isOtf = new DataView(out.buffer).getUint32(0) === 0x4f54544f;
      return [{ name: withExt(file.name, isOtf ? 'otf' : 'ttf'), blob: new Blob([out as BlobPart], { type: isOtf ? 'font/otf' : 'font/ttf' }) }];
    },
  },
};
