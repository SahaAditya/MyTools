import { gunzipSync, gzip } from 'fflate';
import type { OutputFile, ToolImpl } from '../types';
import { fileBytes, mimeFromName } from '../../lib/util';
import { unzipBytes, untar, zipFiles } from '../../lib/archive';

const asBlob = (name: string, data: Uint8Array) => new Blob([data as BlobPart], { type: mimeFromName(name) });

function entriesToOutputs(entries: { name: string; data: Uint8Array }[]): OutputFile[] {
  const files = entries.filter((e) => !e.name.endsWith('/') && !/(^|\/)__MACOSX\//.test(e.name));
  if (!files.length) throw new Error('The archive contains no files.');
  return files.map((e) => ({ name: e.name, blob: asBlob(e.name, e.data) }));
}

function gunzipBytes(bytes: Uint8Array): Uint8Array {
  try {
    return gunzipSync(bytes);
  } catch {
    throw new Error('This is not a valid GZIP file.');
  }
}

export const tools: Record<string, ToolImpl> = {
  'create-zip': {
    kind: 'file',
    async runAll(files, opts, ctx) {
      ctx.progress(0.1, 'Reading files…');
      const data = await Promise.all(files.map(async (f) => ({ name: (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name, data: await fileBytes(f) })));
      ctx.progress(0.3, 'Compressing…');
      const level = Math.min(9, Math.max(0, Number(opts.level ?? 6))) as 6;
      const zipped = await zipFiles(data, level);
      return [{ name: files.length === 1 ? `${files[0].name}.zip` : 'archive.zip', blob: new Blob([zipped as BlobPart], { type: 'application/zip' }) }];
    },
  },
  'extract-zip': {
    kind: 'file',
    async run(file) {
      const entries = await unzipBytes(await fileBytes(file));
      return entriesToOutputs(Object.entries(entries).map(([name, data]) => ({ name, data })));
    },
  },
  'gzip-compress': {
    kind: 'file',
    async run(file, opts) {
      const level = Math.min(9, Math.max(1, Number(opts.level ?? 6))) as 6;
      const data = await fileBytes(file);
      const out = await new Promise<Uint8Array>((res, rej) =>
        gzip(data, { level, filename: file.name, mtime: file.lastModified || Date.now() }, (err, d) => (err ? rej(err) : res(d))),
      );
      return [{ name: `${file.name}.gz`, blob: new Blob([out as BlobPart], { type: 'application/gzip' }) }];
    },
  },
  gunzip: {
    kind: 'file',
    async run(file) {
      const out = gunzipBytes(await fileBytes(file));
      let name = file.name.replace(/\.(gz|gzip)$/i, '');
      if (/\.tgz$/i.test(file.name)) name = file.name.replace(/\.tgz$/i, '.tar');
      if (name === file.name) name = `${file.name}.out`;
      return [{ name, blob: asBlob(name, out) }];
    },
  },
  'extract-tar': {
    kind: 'file',
    async run(file) {
      let bytes = await fileBytes(file);
      if (bytes[0] === 0x1f && bytes[1] === 0x8b) bytes = gunzipBytes(bytes) as Uint8Array<ArrayBuffer>;
      return entriesToOutputs(untar(bytes));
    },
  },
};
