export function formatBytes(n: number): string {
  if (!Number.isFinite(n)) return '–';
  if (n < 1024) return `${n} B`;
  const u = ['KB', 'MB', 'GB'];
  let i = -1;
  do { n /= 1024; i++; } while (n >= 1024 && i < u.length - 1);
  return `${n.toFixed(n < 10 ? 2 : n < 100 ? 1 : 0)} ${u[i]}`;
}

export const baseName = (name: string) => name.replace(/\.[^./\\]+$/, '') || 'file';
export const withExt = (name: string, ext: string) => `${baseName(name)}.${ext}`;

export const EXT_BY_MIME: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
  'image/bmp': 'bmp',
};

export function mimeFromName(name: string): string {
  const e = name.split('.').pop()?.toLowerCase() ?? '';
  const map: Record<string, string> = {
    jpg: 'image/jpeg', jpeg: 'image/jpeg', jfif: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif',
    avif: 'image/avif', bmp: 'image/bmp', svg: 'image/svg+xml', pdf: 'application/pdf', txt: 'text/plain',
    json: 'application/json', csv: 'text/csv', html: 'text/html', htm: 'text/html', xml: 'application/xml', md: 'text/markdown',
  };
  return map[e] ?? 'application/octet-stream';
}

/**
 * Parse "1-3,5,8-" style page ranges into groups of zero-based indices.
 * Returns one group per comma-separated part.
 */
export function parseRanges(spec: string, total: number): number[][] {
  const groups: number[][] = [];
  for (const raw of spec.split(',')) {
    const part = raw.trim();
    if (!part) continue;
    const m = part.match(/^(\d*)\s*-\s*(\d*)$/);
    let a: number, b: number;
    if (m) {
      a = m[1] ? parseInt(m[1], 10) : 1;
      b = m[2] ? parseInt(m[2], 10) : total;
    } else if (/^\d+$/.test(part)) {
      a = b = parseInt(part, 10);
    } else {
      throw new Error(`Invalid page range “${part}”. Use something like 1-3,5.`);
    }
    if (a < 1 || b < 1 || a > total) throw new Error(`Page ${a > total ? a : Math.min(a, b)} is out of range (document has ${total} pages).`);
    b = Math.min(b, total);
    const g: number[] = [];
    if (a <= b) for (let i = a; i <= b; i++) g.push(i - 1);
    else for (let i = a; i >= b; i--) g.push(i - 1);
    groups.push(g);
  }
  if (!groups.length) throw new Error('Please enter at least one page or range.');
  return groups;
}

export function pageList(spec: string, total: number): number[] | null {
  if (!spec.trim()) return null;
  return [...new Set(parseRanges(spec, total).flat())];
}

export async function fileBytes(f: Blob): Promise<Uint8Array> {
  return new Uint8Array(await f.arrayBuffer());
}

export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

/** EXIF orientation of a JPEG (1 = normal), or 1 if absent. */
export function jpegOrientation(bytes: Uint8Array): number {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (dv.byteLength < 4 || dv.getUint16(0) !== 0xffd8) return 1;
  let off = 2;
  while (off + 4 < dv.byteLength) {
    const marker = dv.getUint16(off);
    const len = dv.getUint16(off + 2);
    if (marker === 0xffe1 && dv.getUint32(off + 4) === 0x45786966) {
      const tiff = off + 10;
      const le = dv.getUint16(tiff) === 0x4949;
      const ifd = tiff + dv.getUint32(tiff + 4, le);
      const n = dv.getUint16(ifd, le);
      for (let i = 0; i < n; i++) {
        const e = ifd + 2 + i * 12;
        if (e + 10 > dv.byteLength) break;
        if (dv.getUint16(e, le) === 0x0112) return dv.getUint16(e + 8, le);
      }
      return 1;
    }
    if ((marker & 0xff00) !== 0xff00 || marker === 0xffda) break;
    off += 2 + len;
  }
  return 1;
}

/** Natural sort for file names (page2 < page10). */
export const naturalCompare = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });

export function sniffType(head: Uint8Array): string | undefined {
  const s = (o: number, sig: number[]) => sig.every((b, i) => head[o + i] === b);
  if (s(0, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (s(0, [0x89, 0x50, 0x4e, 0x47])) return 'image/png';
  if (s(0, [0x47, 0x49, 0x46, 0x38])) return 'image/gif';
  if (s(0, [0x42, 0x4d])) return 'image/bmp';
  if (s(0, [0x52, 0x49, 0x46, 0x46]) && s(8, [0x57, 0x45, 0x42, 0x50])) return 'image/webp';
  if (s(4, [0x66, 0x74, 0x79, 0x70])) {
    const brand = String.fromCharCode(...head.slice(8, 12));
    if (/avi[fs]/.test(brand)) return 'image/avif';
    if (/hei[cx]|mif1|msf1|heim|heis|hevc/.test(brand)) return 'image/heic';
    return 'video/mp4';
  }
  if (s(0, [0x25, 0x50, 0x44, 0x46])) return 'application/pdf';
  if (s(0, [0x50, 0x4b, 0x03, 0x04])) return 'application/zip';
  if (s(0, [0x1f, 0x8b])) return 'application/gzip';
  if (s(0, [0x49, 0x49, 0x2a, 0x00]) || s(0, [0x4d, 0x4d, 0x00, 0x2a])) return 'image/tiff';
  if (s(0, [0xff, 0x0a]) || s(4, [0x4a, 0x58, 0x4c, 0x20])) return 'image/jxl';
  if (s(0, [0x77, 0x4f, 0x46, 0x46])) return 'font/woff';
  if (s(0, [0x77, 0x4f, 0x46, 0x32])) return 'font/woff2';
  return undefined;
}
