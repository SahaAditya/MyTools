import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { ToolImpl } from '../types';
import { CopyButton, ErrorBox, Field } from '../../components/ui';
import { formatBytes } from '../../lib/util';

type SparkMD5 = typeof import('spark-md5');
type DiffLib = typeof import('diff');
let spark: SparkMD5;
let diffLib: DiffLib;

const enc = new TextEncoder();
const dec = new TextDecoder('utf-8', { fatal: true });

function bytesToB64(bytes: Uint8Array) {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

function b64ToBytes(s: string) {
  let t = s.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
  if (/^data:[^,]*;base64,/.test(t)) t = t.slice(t.indexOf(',') + 1);
  while (t.length % 4) t += '=';
  let bin: string;
  try { bin = atob(t); } catch { throw new Error('This is not valid Base64.'); }
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

function utf8(bytes: Uint8Array) {
  try { return dec.decode(bytes); } catch { throw new Error('The decoded bytes are not valid UTF-8 text.'); }
}

function b64urlJson(part: string) {
  return JSON.parse(utf8(b64ToBytes(part)));
}

const toHex = (b: ArrayBuffer | Uint8Array) => Array.from(b instanceof Uint8Array ? b : new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join('');

// ---------------------------------------------------------------- hash

function HashTool() {
  const [text, setText] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [hashes, setHashes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expected, setExpected] = useState('');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setError(null);
      if (!file && !text) { setHashes({}); return; }
      setBusy(true);
      try {
        let bytes: Uint8Array;
        if (file) bytes = new Uint8Array(await file.arrayBuffer());
        else bytes = enc.encode(text);
        const buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
        const out: Record<string, string> = { MD5: spark.ArrayBuffer.hash(buf) };
        for (const alg of ['SHA-1', 'SHA-256', 'SHA-384', 'SHA-512']) out[alg] = toHex(await crypto.subtle.digest(alg, buf));
        if (!cancelled) setHashes(out);
      } catch (e) {
        if (!cancelled) setError((e as Error).message);
      } finally {
        if (!cancelled) setBusy(false);
      }
    })();
    return () => { cancelled = true; };
  }, [text, file]);

  const exp = expected.trim().toLowerCase();
  return (
    <div className="stack">
      <div className="row wrap">
        <label className="btn btn-secondary">
          Hash a file…
          <input type="file" hidden onChange={(e) => { setFile(e.target.files?.[0] ?? null); e.target.value = ''; }} />
        </label>
        {file && (
          <span className="muted">
            File: {formatBytes(file.size)} <button className="link" onClick={() => setFile(null)}>clear</button>
          </span>
        )}
      </div>
      {!file && (
        <Field label="Text">
          <textarea className="code" rows={6} value={text} onChange={(e) => setText(e.target.value)} placeholder="Type or paste text to hash…" />
        </Field>
      )}
      <ErrorBox error={error} />
      {busy && <p className="muted">Hashing…</p>}
      <table className="kv">
        <tbody>
          {Object.entries(hashes).map(([k, v]) => (
            <tr key={k} className={exp && v === exp ? 'match' : ''}>
              <th>{k}</th>
              <td><code className="break">{v}</code></td>
              <td><CopyButton text={v} /></td>
            </tr>
          ))}
        </tbody>
      </table>
      <Field label="Compare with expected checksum (optional)">
        <input className="input code" value={expected} onChange={(e) => setExpected(e.target.value)} placeholder="Paste a checksum to verify" />
      </Field>
      {exp && Object.keys(hashes).length > 0 && (
        Object.values(hashes).includes(exp)
          ? <p className="ok">✓ Match ({Object.entries(hashes).find(([, v]) => v === exp)![0]})</p>
          : <p className="error">✗ No algorithm matches this checksum.</p>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- uuid

function uuidV7() {
  const b = crypto.getRandomValues(new Uint8Array(16));
  const ts = BigInt(Date.now());
  for (let i = 0; i < 6; i++) b[i] = Number((ts >> BigInt(8 * (5 - i))) & 0xffn);
  b[6] = (b[6] & 0x0f) | 0x70;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = toHex(b);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

function UuidTool() {
  const [count, setCount] = useState(5);
  const [version, setVersion] = useState<'v4' | 'v7'>('v4');
  const [upper, setUpper] = useState(false);
  const [noDash, setNoDash] = useState(false);
  const [seed, setSeed] = useState(0);
  const list = useMemo(() => {
    void seed;
    return Array.from({ length: Math.min(Math.max(count, 1), 1000) }, () => {
      let u = version === 'v4' ? crypto.randomUUID() : uuidV7();
      if (noDash) u = u.replace(/-/g, '');
      return upper ? u.toUpperCase() : u;
    });
  }, [count, version, upper, noDash, seed]);
  const text = list.join('\n');
  return (
    <div className="stack">
      <div className="row wrap">
        <Field label="How many"><input className="input" type="number" min={1} max={1000} value={count} onChange={(e) => setCount(+e.target.value || 1)} /></Field>
        <Field label="Version">
          <select className="input" value={version} onChange={(e) => setVersion(e.target.value as 'v4')}>
            <option value="v4">v4 (random)</option>
            <option value="v7">v7 (time-ordered)</option>
          </select>
        </Field>
        <label className="check"><input type="checkbox" checked={upper} onChange={(e) => setUpper(e.target.checked)} /> Uppercase</label>
        <label className="check"><input type="checkbox" checked={noDash} onChange={(e) => setNoDash(e.target.checked)} /> No hyphens</label>
      </div>
      <textarea className="code" rows={Math.min(14, list.length + 1)} readOnly value={text} />
      <div className="row">
        <button className="btn btn-primary" onClick={() => setSeed((s) => s + 1)}>Regenerate</button>
        <CopyButton text={text} label="Copy all" />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- regex

function RegexTool() {
  const [pattern, setPattern] = useState('(\\w+)@(\\w+)\\.com');
  const [flags, setFlags] = useState('g');
  const [text, setText] = useState('Contact ada@example.com or linus@kernel.com for details.');
  const { matches, error } = useMemo(() => {
    if (!pattern) return { matches: [] as RegExpMatchArray[], error: null };
    try {
      const re = new RegExp(pattern, flags.includes('g') ? flags : flags + 'g');
      const out: RegExpMatchArray[] = [];
      let m: RegExpExecArray | null;
      let guard = 0;
      while ((m = re.exec(text)) && guard++ < 5000) {
        out.push(m);
        if (m[0] === '') re.lastIndex++;
        if (!flags.includes('g')) break;
      }
      return { matches: out, error: null };
    } catch (e) {
      return { matches: [] as RegExpMatchArray[], error: (e as Error).message };
    }
  }, [pattern, flags, text]);

  const highlighted = useMemo(() => {
    const parts: ReactNode[] = [];
    let last = 0;
    matches.forEach((m, i) => {
      const s = m.index!;
      if (s < last) return;
      parts.push(text.slice(last, s));
      parts.push(<mark key={i}>{m[0] || '∅'}</mark>);
      last = s + m[0].length;
    });
    parts.push(text.slice(last));
    return parts;
  }, [matches, text]);

  return (
    <div className="stack">
      <div className="row wrap">
        <Field label="Pattern"><input className="input code grow" value={pattern} onChange={(e) => setPattern(e.target.value)} spellCheck={false} /></Field>
        <Field label="Flags"><input className="input code" style={{ width: '6rem' }} value={flags} onChange={(e) => setFlags(e.target.value.replace(/[^dgimsuyv]/g, ''))} /></Field>
      </div>
      <Field label="Test string"><textarea className="code" rows={6} value={text} onChange={(e) => setText(e.target.value)} /></Field>
      <ErrorBox error={error} />
      <div className="panel">
        <strong>{matches.length} match{matches.length === 1 ? '' : 'es'}</strong>
        <pre className="highlight">{highlighted}</pre>
      </div>
      {matches.length > 0 && (
        <table className="kv">
          <thead><tr><th>#</th><th>Match</th><th>Index</th><th>Groups</th></tr></thead>
          <tbody>
            {matches.slice(0, 200).map((m, i) => (
              <tr key={i}>
                <td>{i + 1}</td>
                <td><code>{m[0]}</code></td>
                <td>{m.index}</td>
                <td><code>{m.slice(1).map((g, j) => `$${j + 1}=${g ?? 'undefined'}`).join('  ')}{m.groups ? '  ' + Object.entries(m.groups).map(([k, v]) => `${k}=${v}`).join('  ') : ''}</code></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- diff

function DiffTool() {
  const [a, setA] = useState('The quick brown fox\njumps over\nthe lazy dog.');
  const [b, setB] = useState('The quick red fox\njumps over\nthe very lazy dog!');
  const [mode, setMode] = useState<'lines' | 'words' | 'chars'>('lines');
  const changes = useMemo(() => {
    if (mode === 'lines') return diffLib.diffLines(a, b);
    if (mode === 'words') return diffLib.diffWordsWithSpace(a, b);
    return diffLib.diffChars(a, b);
  }, [a, b, mode]);
  const added = changes.filter((c) => c.added).reduce((n, c) => n + (c.count ?? 0), 0);
  const removed = changes.filter((c) => c.removed).reduce((n, c) => n + (c.count ?? 0), 0);
  const unified = useMemo(() => diffLib.createTwoFilesPatch('original', 'changed', a, b), [a, b]);
  return (
    <div className="stack">
      <div className="grid2">
        <Field label="Original"><textarea className="code" rows={10} value={a} onChange={(e) => setA(e.target.value)} /></Field>
        <Field label="Changed"><textarea className="code" rows={10} value={b} onChange={(e) => setB(e.target.value)} /></Field>
      </div>
      <div className="row wrap">
        <Field label="Compare by">
          <select className="input" value={mode} onChange={(e) => setMode(e.target.value as 'lines')}>
            <option value="lines">Lines</option>
            <option value="words">Words</option>
            <option value="chars">Characters</option>
          </select>
        </Field>
        <span className="muted"><span className="add-badge">+{added}</span> <span className="del-badge">−{removed}</span> {mode}</span>
        <CopyButton text={unified} label="Copy unified diff" />
      </div>
      <pre className={`diff diff-${mode}`}>
        {changes.map((c, i) => (
          <span key={i} className={c.added ? 'd-add' : c.removed ? 'd-del' : ''}>{c.value}</span>
        ))}
      </pre>
    </div>
  );
}

// ---------------------------------------------------------------- timestamp

function TimestampTool() {
  const [nowTs, setNowTs] = useState(() => Date.now());
  const [input, setInput] = useState(() => String(Math.floor(Date.now() / 1000)));
  const [dateInput, setDateInput] = useState(() => new Date().toISOString().slice(0, 19));
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => {
    timer.current = window.setInterval(() => setNowTs(Date.now()), 1000);
    return () => clearInterval(timer.current);
  }, []);

  const parsed = useMemo(() => {
    const t = input.trim();
    if (!/^-?\d+(\.\d+)?$/.test(t)) return null;
    const n = Number(t);
    const ms = Math.abs(n) >= 1e11 ? n : n * 1000; // heuristics: >= 1e11 means milliseconds
    const d = new Date(ms);
    return isNaN(d.getTime()) ? null : { d, unit: Math.abs(n) >= 1e11 ? 'milliseconds' : 'seconds' };
  }, [input]);

  const fromDate = useMemo(() => {
    const d = new Date(dateInput);
    return isNaN(d.getTime()) ? null : d;
  }, [dateInput]);

  const rel = (d: Date) => {
    const diff = (d.getTime() - nowTs) / 1000;
    const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });
    const units: [Intl.RelativeTimeFormatUnit, number][] = [['year', 31536000], ['month', 2592000], ['day', 86400], ['hour', 3600], ['minute', 60], ['second', 1]];
    for (const [u, s] of units) if (Math.abs(diff) >= s || u === 'second') return rtf.format(Math.round(diff / s), u);
    return '';
  };

  return (
    <div className="stack">
      <div className="panel">
        <span className="muted">Current Unix time</span>
        <div className="row wrap"><code className="big">{Math.floor(nowTs / 1000)}</code><CopyButton text={String(Math.floor(nowTs / 1000))} /><code className="muted">{nowTs} ms</code></div>
      </div>
      <Field label="Timestamp → date (seconds or milliseconds)">
        <input className="input code" value={input} onChange={(e) => setInput(e.target.value)} />
      </Field>
      {parsed ? (
        <table className="kv">
          <tbody>
            <tr><th>Interpreted as</th><td>{parsed.unit}</td></tr>
            <tr><th>UTC</th><td><code>{parsed.d.toUTCString()}</code></td></tr>
            <tr><th>ISO 8601</th><td><code>{parsed.d.toISOString()}</code> <CopyButton text={parsed.d.toISOString()} /></td></tr>
            <tr><th>Local</th><td><code>{parsed.d.toLocaleString()}</code> ({Intl.DateTimeFormat().resolvedOptions().timeZone})</td></tr>
            <tr><th>Relative</th><td>{rel(parsed.d)}</td></tr>
          </tbody>
        </table>
      ) : <p className="muted">Enter a number like 1700000000 or 1700000000000.</p>}
      <Field label="Date → timestamp (ISO 8601 or any date your browser understands; no zone = local time)">
        <input className="input code" value={dateInput} onChange={(e) => setDateInput(e.target.value)} />
      </Field>
      {fromDate && (
        <table className="kv">
          <tbody>
            <tr><th>Seconds</th><td><code>{Math.floor(fromDate.getTime() / 1000)}</code> <CopyButton text={String(Math.floor(fromDate.getTime() / 1000))} /></td></tr>
            <tr><th>Milliseconds</th><td><code>{fromDate.getTime()}</code> <CopyButton text={String(fromDate.getTime())} /></td></tr>
            <tr><th>ISO 8601 (UTC)</th><td><code>{fromDate.toISOString()}</code></td></tr>
          </tbody>
        </table>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- tools

const direction = (o: Record<string, unknown>) => (o.direction === 'decode' ? 'decode' : 'encode');

export const tools: Record<string, ToolImpl> = {
  base64: {
    kind: 'text',
    example: 'Hello, world! 👋',
    run(input, opts) {
      if (direction(opts) === 'encode') {
        let s = bytesToB64(enc.encode(input));
        if (opts.urlSafe) s = s.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
        return { text: s, downloadName: 'encoded.txt' };
      }
      return { text: utf8(b64ToBytes(input)), downloadName: 'decoded.txt' };
    },
  },
  'url-encode': {
    kind: 'text',
    example: 'https://example.com/search?q=privacy first&lang=en',
    run(input, opts) {
      const comp = opts.component !== false;
      try {
        if (direction(opts) === 'encode') return { text: comp ? encodeURIComponent(input) : encodeURI(input) };
        return { text: comp ? decodeURIComponent(input.replace(/\+/g, ' ')) : decodeURI(input) };
      } catch {
        throw new Error('Malformed percent-encoding in the input.');
      }
    },
  },
  'hex-encode': {
    kind: 'text',
    example: 'MyTools',
    run(input, opts) {
      if (direction(opts) === 'encode') return { text: Array.from(enc.encode(input), (b) => b.toString(16).padStart(2, '0')).join(String(opts.separator ?? ' ')) };
      const clean = input.replace(/0x/gi, '').replace(/[\s,:-]/g, '');
      if (!/^[0-9a-f]*$/i.test(clean) || clean.length % 2) throw new Error('Hex input must contain pairs of 0-9 / a-f characters.');
      return { text: utf8(Uint8Array.from(clean.match(/../g) ?? [], (h) => parseInt(h, 16))) };
    },
  },
  'binary-encode': {
    kind: 'text',
    example: 'Hi',
    run(input, opts) {
      if (direction(opts) === 'encode') return { text: Array.from(enc.encode(input), (b) => b.toString(2).padStart(8, '0')).join(' ') };
      const clean = input.replace(/\s+/g, '');
      if (!/^[01]*$/.test(clean) || clean.length % 8) throw new Error('Binary input must be groups of 8 bits (0/1).');
      return { text: utf8(Uint8Array.from(clean.match(/.{8}/g) ?? [], (b) => parseInt(b, 2))) };
    },
  },
  'jwt-decoder': {
    kind: 'text',
    example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkFkYSBMb3ZlbGFjZSIsImlhdCI6MTcwMDAwMDAwMCwiZXhwIjoxOTAwMDAwMDAwfQ.signature',
    run(input) {
      const parts = input.trim().replace(/^Bearer\s+/i, '').split('.');
      if (parts.length < 2) throw new Error('A JWT has three dot-separated parts: header.payload.signature');
      let header: Record<string, unknown>, payload: Record<string, unknown>;
      try { header = b64urlJson(parts[0]); payload = b64urlJson(parts[1]); } catch { throw new Error('Could not decode the token: header or payload is not Base64URL-encoded JSON.'); }
      const fmt = (v: unknown) => (typeof v === 'number' ? `${new Date(v * 1000).toISOString()}` : String(v));
      const notes: string[] = [];
      for (const k of ['iat', 'nbf', 'exp']) if (k in payload) notes.push(`${k}: ${fmt(payload[k])}`);
      if (typeof payload.exp === 'number') notes.push(payload.exp * 1000 < Date.now() ? 'Status: EXPIRED' : 'Status: not expired');
      const text = `// Header\n${JSON.stringify(header, null, 2)}\n\n// Payload\n${JSON.stringify(payload, null, 2)}\n${notes.length ? '\n// ' + notes.join('\n// ') + '\n' : ''}\n// Signature is not verified.`;
      return { text, downloadName: 'jwt.json' };
    },
  },
  'hash-generator': {
    kind: 'custom',
    prepare: async () => {
      const m = await import('spark-md5');
      spark ??= ((m as unknown as { default?: SparkMD5 }).default ?? m) as SparkMD5;
    },
    Component: HashTool,
  },
  'uuid-generator': { kind: 'custom', Component: UuidTool },
  'regex-tester': { kind: 'custom', Component: RegexTool },
  'diff-checker': {
    kind: 'custom',
    prepare: async () => { diffLib ??= await import('diff'); },
    Component: DiffTool,
  },
  'timestamp-converter': { kind: 'custom', Component: TimestampTool },
};
