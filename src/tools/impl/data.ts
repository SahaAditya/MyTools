import type { Options, ToolImpl } from '../types';
import { baseName } from '../../lib/util';

type Papa = typeof import('papaparse');
type Yaml = typeof import('js-yaml');
type SqlFmt = typeof import('sql-formatter');
type Xlsx = typeof import('xlsx');

let papa: Papa;
let yaml: Yaml;
let sqlFmt: SqlFmt;
let XLSX: Xlsx;

const prepPapa = async () => {
  if (papa) return;
  const m = await import('papaparse');
  papa = ((m as unknown as { default?: Papa }).default ?? m) as Papa;
};
const prepYaml = async () => { yaml ??= await import('js-yaml'); };

function indentOf(v: unknown): string | number {
  if (v === 'tab') return '\t';
  const n = Number(v);
  return Number.isFinite(n) ? n : 2;
}

/** JSON.parse with a helpful line/column in the error. */
export function parseJson(input: string): unknown {
  try {
    return JSON.parse(input);
  } catch (e) {
    const msg = (e as Error).message;
    const pos = msg.match(/position (\d+)/);
    if (pos && !/line \d+/.test(msg)) {
      const p = +pos[1];
      const before = input.slice(0, p);
      const line = before.split('\n').length;
      const col = p - before.lastIndexOf('\n');
      throw new Error(`Invalid JSON at line ${line}, column ${col}: ${msg}`);
    }
    throw new Error(`Invalid JSON: ${msg}`);
  }
}

function sortKeys(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(sortKeys);
  if (v && typeof v === 'object') {
    return Object.fromEntries(Object.keys(v as object).sort().map((k) => [k, sortKeys((v as Record<string, unknown>)[k])]));
  }
  return v;
}

// ---------------------------------------------------------------- XML

const escText = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escAttr = (s: string) => escText(s).replace(/"/g, '&quot;');

function formatXml(input: string, indentUnit: string): string {
  const doc = new DOMParser().parseFromString(input, 'application/xml');
  const err = doc.getElementsByTagName('parsererror')[0];
  if (err) {
    const text = (err.textContent || 'Unknown error').replace(/\s+/g, ' ').trim();
    throw new Error(`Invalid XML: ${text}`);
  }
  const decl = input.match(/^\s*(<\?xml[^?]*\?>)/)?.[1];
  const nl = indentUnit ? '\n' : '';
  const out: string[] = [];
  const walk = (node: Node, depth: number) => {
    const pad = indentUnit.repeat(depth);
    switch (node.nodeType) {
      case Node.ELEMENT_NODE: {
        const el = node as Element;
        const attrs = Array.from(el.attributes).map((a) => ` ${a.name}="${escAttr(a.value)}"`).join('');
        const kids = Array.from(el.childNodes).filter((c) => !(c.nodeType === Node.TEXT_NODE && !c.nodeValue!.trim()));
        if (!kids.length) { out.push(`${pad}<${el.tagName}${attrs}/>`); return; }
        if (kids.length === 1 && kids[0].nodeType === Node.TEXT_NODE) {
          out.push(`${pad}<${el.tagName}${attrs}>${escText(kids[0].nodeValue!.trim())}</${el.tagName}>`);
          return;
        }
        out.push(`${pad}<${el.tagName}${attrs}>`);
        kids.forEach((k) => walk(k, depth + 1));
        out.push(`${pad}</${el.tagName}>`);
        return;
      }
      case Node.TEXT_NODE: out.push(pad + escText(node.nodeValue!.trim())); return;
      case Node.CDATA_SECTION_NODE: out.push(`${pad}<![CDATA[${node.nodeValue}]]>`); return;
      case Node.COMMENT_NODE: out.push(`${pad}<!--${node.nodeValue}-->`); return;
      case Node.PROCESSING_INSTRUCTION_NODE: {
        const pi = node as ProcessingInstruction;
        out.push(`${pad}<?${pi.target} ${pi.data}?>`);
        return;
      }
      case Node.DOCUMENT_TYPE_NODE: {
        const dt = node as DocumentType;
        out.push(`<!DOCTYPE ${dt.name}${dt.publicId ? ` PUBLIC "${dt.publicId}"` : ''}${dt.systemId ? ` "${dt.systemId}"` : ''}>`);
        return;
      }
    }
  };
  if (decl) out.push(decl);
  Array.from(doc.childNodes).forEach((n) => walk(n, 0));
  return out.join(nl) + nl;
}

// ---------------------------------------------------------------- xlsx

function readWorkbook(buf: ArrayBuffer) {
  try {
    return XLSX.read(buf, { type: 'array', cellDates: true });
  } catch {
    throw new Error('This file could not be read as a spreadsheet.');
  }
}

const safeSheet = (s: string) => s.replace(/[\\/:*?"<>|]+/g, '_').trim() || 'sheet';

// ---------------------------------------------------------------- tools

export const tools: Record<string, ToolImpl> = {
  'csv-to-json': {
    kind: 'text',
    prepare: prepPapa,
    example: 'name,age,city\nAda,36,London\nLinus,28,"Helsinki, FI"',
    run(input, opts: Options) {
      const r = papa.parse<unknown>(input.trim(), { header: !!opts.header, dynamicTyping: !!opts.dynamicTyping, skipEmptyLines: true });
      const fatal = r.errors.find((e) => e.type !== 'Delimiter');
      if (fatal && !r.data.length) throw new Error(`Row ${(fatal.row ?? 0) + 1}: ${fatal.message}`);
      const ind = indentOf(opts.indent);
      return { text: JSON.stringify(r.data, null, ind === 0 ? undefined : ind), downloadName: 'data.json', mime: 'application/json' };
    },
  },

  'json-to-csv': {
    kind: 'text',
    prepare: prepPapa,
    example: '[{"name":"Ada","age":36},{"name":"Linus","age":28,"city":"Helsinki"}]',
    run(input, opts) {
      let data = parseJson(input);
      if (!Array.isArray(data)) {
        if (data && typeof data === 'object') {
          // {"rows":[...]} -> use the first array property; otherwise a single row
          const arr = Object.values(data).find(Array.isArray);
          data = arr ?? [data];
        } else throw new Error('JSON must be an array of objects (or an object containing one).');
      }
      const rows = (data as unknown[]).map((r) =>
        r && typeof r === 'object' && !Array.isArray(r)
          ? Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v !== null && typeof v === 'object' ? JSON.stringify(v) : v]))
          : r,
      );
      const fields = [...new Set(rows.flatMap((r) => (r && typeof r === 'object' && !Array.isArray(r) ? Object.keys(r) : [])))];
      const csv = fields.length
        ? papa.unparse({ fields, data: rows.map((r) => fields.map((f) => (r as Record<string, unknown>)[f] ?? '')) }, { delimiter: String(opts.delimiter ?? ',') })
        : papa.unparse(rows as unknown[][], { delimiter: String(opts.delimiter ?? ',') });
      return { text: csv, downloadName: 'data.csv', mime: 'text/csv' };
    },
  },

  'yaml-to-json': {
    kind: 'text',
    prepare: prepYaml,
    example: 'name: MyTools\nprivate: true\nfeatures:\n  - offline\n  - no uploads\n',
    run(input, opts) {
      let data: unknown;
      try {
        const docs = yaml.loadAll(input);
        data = docs.length === 1 ? docs[0] : docs;
      } catch (e) {
        throw new Error(`Invalid YAML: ${(e as Error).message}`);
      }
      const ind = indentOf(opts.indent);
      return { text: JSON.stringify(data, null, ind === 0 ? undefined : ind) ?? 'null', downloadName: 'data.json', mime: 'application/json' };
    },
  },

  'json-to-yaml': {
    kind: 'text',
    prepare: prepYaml,
    example: '{"name":"MyTools","private":true,"features":["offline","no uploads"]}',
    run(input) {
      return { text: yaml.dump(parseJson(input), { lineWidth: 120, noRefs: true }), downloadName: 'data.yaml', mime: 'text/yaml' };
    },
  },

  'json-formatter': {
    kind: 'text',
    example: '{"b":[1,2,{"c":null}],"a":"text","valid":true}',
    run(input, opts) {
      let data = parseJson(input);
      if (opts.sortKeys) data = sortKeys(data);
      const ind = indentOf(opts.indent);
      return { text: JSON.stringify(data, null, ind === 0 ? undefined : ind), downloadName: 'formatted.json', mime: 'application/json' };
    },
  },

  'xml-formatter': {
    kind: 'text',
    example: '<?xml version="1.0"?><catalog><book id="1"><title>Offline First</title><price>0</price></book><!-- more --></catalog>',
    run(input, opts) {
      const n = Number(opts.indent ?? 2);
      return { text: formatXml(input, ' '.repeat(Number.isFinite(n) ? n : 2)), downloadName: 'formatted.xml', mime: 'application/xml' };
    },
  },

  'sql-formatter': {
    kind: 'text',
    prepare: async () => { sqlFmt ??= await import('sql-formatter'); },
    example: "select u.id, u.name, count(o.id) as orders from users u left join orders o on o.user_id = u.id where u.active = true group by u.id, u.name order by orders desc limit 10;",
    run(input, opts) {
      try {
        const text = sqlFmt.format(input, {
          language: String(opts.language || 'sql') as 'sql',
          keywordCase: String(opts.keywordCase || 'upper') as 'upper',
        });
        return { text, downloadName: 'query.sql', mime: 'application/sql' };
      } catch (e) {
        throw new Error(`Could not format SQL: ${(e as Error).message.split('\n')[0]}`);
      }
    },
  },

  'xlsx-to-csv': {
    kind: 'file',
    prepare: async () => { XLSX ??= await import('xlsx'); },
    async run(file) {
      const wb = readWorkbook(await file.arrayBuffer());
      const many = wb.SheetNames.length > 1;
      return wb.SheetNames.map((s) => {
        const csv = XLSX.utils.sheet_to_csv(wb.Sheets[s]);
        return { name: `${baseName(file.name)}${many ? '-' + safeSheet(s) : ''}.csv`, blob: new Blob([csv], { type: 'text/csv' }), text: csv };
      });
    },
  },

  'xlsx-to-json': {
    kind: 'file',
    prepare: async () => { XLSX ??= await import('xlsx'); },
    async run(file) {
      const wb = readWorkbook(await file.arrayBuffer());
      const obj = Object.fromEntries(wb.SheetNames.map((s) => [s, XLSX.utils.sheet_to_json(wb.Sheets[s], { defval: null })]));
      const json = JSON.stringify(wb.SheetNames.length === 1 ? obj[wb.SheetNames[0]] : obj, null, 2);
      return [{ name: `${baseName(file.name)}.json`, blob: new Blob([json], { type: 'application/json' }), text: json }];
    },
  },
};
