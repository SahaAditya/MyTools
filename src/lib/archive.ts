/** Archive helpers on top of fflate (async APIs run in fflate's own inline workers). */
import { unzip as unzipAsync, zip as zipAsync, type AsyncZippable, type Unzipped } from 'fflate';

export function unzipBytes(bytes: Uint8Array): Promise<Unzipped> {
  return new Promise((res, rej) => unzipAsync(bytes, (err, data) => (err ? rej(new Error('This file is not a valid ZIP archive (or uses unsupported encryption).')) : res(data))));
}

export function zipFiles(files: { name: string; data: Uint8Array }[], level: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 = 6): Promise<Uint8Array> {
  const used = new Set<string>();
  const input: AsyncZippable = {};
  for (const f of files) {
    let name = f.name.replace(/^\/+/, '') || 'file';
    if (used.has(name)) {
      const m = name.match(/^(.*?)(\.[^.]*)?$/)!;
      let i = 2;
      while (used.has(`${m[1]} (${i})${m[2] ?? ''}`)) i++;
      name = `${m[1]} (${i})${m[2] ?? ''}`;
    }
    used.add(name);
    input[name] = [f.data, { level }];
  }
  return new Promise((res, rej) => zipAsync(input, (err, data) => (err ? rej(err) : res(data))));
}

export interface TarEntry { name: string; data: Uint8Array }

/** Minimal ustar/GNU tar reader (regular files only; supports GNU long names and pax path). */
export function untar(buf: Uint8Array): TarEntry[] {
  const out: TarEntry[] = [];
  const td = new TextDecoder();
  const str = (o: number, n: number) => td.decode(buf.subarray(o, o + n)).replace(/\0.*$/s, '');
  let off = 0;
  let longName: string | null = null;
  let paxPath: string | null = null;
  while (off + 512 <= buf.length) {
    if (buf.subarray(off, off + 512).every((b) => b === 0)) break;
    const name0 = str(off, 100);
    const size = parseInt(str(off + 124, 12).trim() || '0', 8) || 0;
    const type = String.fromCharCode(buf[off + 156] || 48);
    const magic = str(off + 257, 6);
    const prefix = magic.startsWith('ustar') ? str(off + 345, 155) : '';
    const dataStart = off + 512;
    const data = buf.subarray(dataStart, dataStart + size);
    if (dataStart + size > buf.length) throw new Error('This TAR archive is truncated.');
    if (type === 'L') longName = td.decode(data).replace(/\0.*$/s, '');
    else if (type === 'x') {
      const m = td.decode(data).match(/\d+ path=([^\n]*)\n/);
      if (m) paxPath = m[1];
    } else if (type === '0' || type === '\0' || type === '7') {
      const name = paxPath ?? longName ?? (prefix ? `${prefix}/${name0}` : name0);
      out.push({ name, data: data.slice() });
      longName = paxPath = null;
    } else {
      longName = paxPath = null;
    }
    off = dataStart + Math.ceil(size / 512) * 512;
  }
  if (!out.length && off === 0) throw new Error('This file is not a valid TAR archive.');
  return out;
}
