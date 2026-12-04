import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { type ToolMeta, getCategory, relatedTools } from '../tools/registry';
import type { FileImpl, Options, OutputFile, TextImpl, TextResult, ToolImpl } from '../tools/types';
import { loadToolImpl } from '../tools/loaders';
import { PRIVACY_NOTE, howToSteps, toolFaq, toolHeadline } from '../tools/content';
import { DropZone } from './DropZone';
import { OptionsPanel, defaultOptions } from './OptionsPanel';
import { CopyButton, ErrorBox, HtmlPreview } from './ui';
import { ToolGrid } from './ToolCard';
import { addRecent, useFavorites } from '../lib/storage';
import { countRequestsSince, getEntries, now } from '../lib/network';
import { downloadBlob, formatBytes } from '../lib/util';
import { takePendingFiles } from '../lib/pendingFiles';
import { categoryPath } from '../lib/paths';
import { zipFiles } from '../lib/archive';
import { useNetworkCount } from './NetworkPanel';

// ---------------------------------------------------------------- shared bits

function NetReadout({ count, urls }: { count: number | null; urls?: string[] }) {
  if (count === null) return null;
  return (
    <div className={`net-readout ${count === 0 ? 'good' : 'warn'}`} data-testid="net-readout">
      {count === 0 ? '✓' : '⚠'} Network requests during conversion: <strong data-testid="net-count">{count}</strong>
      {count > 0 && urls && <span className="small"> ({urls.map((u) => u.split('/').pop()).join(', ')})</span>}
    </div>
  );
}

function ObjectUrlImage({ blob, alt }: { blob: Blob; alt: string }) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    const u = URL.createObjectURL(blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);
  return url ? <img className="thumb" src={url} alt={alt} loading="lazy" /> : null;
}

function OutputPreview({ out }: { out: OutputFile }) {
  const isImage = out.blob.type.startsWith('image/') && out.blob.type !== 'image/x-icon' && !out.name.endsWith('.ico');
  if (isImage) return <ObjectUrlImage blob={out.blob} alt={`Preview of ${out.name}`} />;
  if (out.text !== undefined) {
    if (out.blob.type === 'text/html') return <HtmlPreview html={out.text} title={`Preview of ${out.name}`} />;
    return <pre className="text-preview">{out.text.length > 4000 ? out.text.slice(0, 4000) + '\n…' : out.text}</pre>;
  }
  return null;
}

function OutputRow({ out, inputSize }: { out: OutputFile; inputSize?: number }) {
  const delta = inputSize ? Math.round(((out.blob.size - inputSize) / inputSize) * 100) : null;
  return (
    <div className="output">
      <div className="output-preview"><OutputPreview out={out} /></div>
      <div className="output-meta">
        <span className="output-name" title={out.name}>{out.name}</span>
        <span className="muted small">
          {inputSize !== undefined && <>{formatBytes(inputSize)} → </>}
          {formatBytes(out.blob.size)}
          {delta !== null && Number.isFinite(delta) && <span className={delta <= 0 ? 'good' : 'muted'}> ({delta > 0 ? '+' : ''}{delta}%)</span>}
        </span>
      </div>
      <div className="output-actions">
        {out.text !== undefined && out.text.length < 5_000_000 && <CopyButton text={out.text} />}
        <button className="btn btn-primary btn-sm" onClick={() => downloadBlob(out.blob, out.name.split('/').pop() || out.name)}>Download</button>
      </div>
    </div>
  );
}

async function downloadAllZip(outs: OutputFile[], name = 'mytools-results.zip') {
  const files = await Promise.all(outs.map(async (o) => ({ name: o.name, data: new Uint8Array(await o.blob.arrayBuffer()) })));
  const zipped = await zipFiles(files, 0);
  downloadBlob(new Blob([zipped as BlobPart], { type: 'application/zip' }), name);
}

// ---------------------------------------------------------------- file tools

interface Item {
  id: number;
  file: File;
  status: 'queued' | 'running' | 'done' | 'error';
  progress: number;
  label?: string;
  outputs: OutputFile[];
  error?: string;
}

let nextId = 1;
const oversize = (i: Item) => !!i.error?.startsWith('File is larger');

function FileTool({ tool, impl }: { tool: ToolMeta; impl: FileImpl }) {
  const [items, setItems] = useState<Item[]>([]);
  const [options, setOptions] = useState<Options>(() => defaultOptions(tool.options));
  const [running, setRunning] = useState(false);
  const [combined, setCombined] = useState<OutputFile[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [net, setNet] = useState<{ count: number; urls: string[] } | null>(null);
  const [zipping, setZipping] = useState(false);
  const maxBytes = (tool.maxSizeMB ?? 500) * 1024 * 1024;

  const addFiles = useCallback((files: File[]) => {
    setError(null);
    const fresh: Item[] = files.map((file) => {
      const tooBig = file.size > maxBytes;
      return {
        id: nextId++, file, outputs: [], progress: 0,
        status: tooBig ? 'error' : 'queued',
        error: tooBig ? `File is larger than ${tool.maxSizeMB} MB.` : undefined,
      };
    });
    setItems((prev) => [...prev, ...fresh]);
    setCombined(null);
  }, [maxBytes, tool.maxSizeMB]);

  useEffect(() => {
    const pending = takePendingFiles();
    if (pending.length) addFiles(pending);
  }, [addFiles]);

  const update = (id: number, patch: Partial<Item>) => setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));

  const convert = async () => {
    setRunning(true);
    setError(null);
    setNet(null);
    const start = now();
    try {
      if (tool.combine) {
        const valid = items.filter((i) => !oversize(i));
        const files = valid.map((i) => i.file);
        if (!files.length) throw new Error('Add some files first.');
        setItems((prev) => prev.map((i) => (oversize(i) ? i : { ...i, status: 'running', progress: 0 })));
        const outs = await impl.runAll!(files, options, {
          progress: (p, label) => setItems((prev) => prev.map((i) => (oversize(i) ? i : { ...i, progress: p, label }))),
        });
        setCombined(outs);
        setItems((prev) => prev.map((i) => (oversize(i) ? i : { ...i, status: 'done', progress: 1, label: undefined })));
      } else {
        const todo = items.filter((i) => !oversize(i));
        for (const it of todo) {
          update(it.id, { status: 'running', progress: 0, error: undefined, outputs: [] });
          try {
            const outs = await impl.run!(it.file, options, { progress: (p, label) => update(it.id, { progress: p, label }) });
            update(it.id, { status: 'done', progress: 1, outputs: outs, label: undefined });
          } catch (e) {
            update(it.id, { status: 'error', error: (e as Error).message || String(e) });
          }
        }
      }
    } catch (e) {
      setError((e as Error).message || String(e));
      setItems((prev) => prev.map((i) => (i.status === 'running' ? { ...i, status: 'queued' } : i)));
    } finally {
      setRunning(false);
      setNet(await countRequestsSince(start));
    }
  };

  const move = (idx: number, d: -1 | 1) => setItems((prev) => {
    const next = prev.slice();
    const j = idx + d;
    if (j < 0 || j >= next.length) return prev;
    [next[idx], next[j]] = [next[j], next[idx]];
    return next;
  });

  const allOutputs = tool.combine ? combined ?? [] : items.flatMap((i) => i.outputs);
  const canConvert = !running && items.some((i) => !oversize(i));

  return (
    <div className="tool-work">
      <DropZone
        accept={tool.accept}
        onFiles={addFiles}
        label={items.length ? 'Add more files' : `Drop ${tool.input.join(' / ').replace('IMAGE', 'image').replace('FILE', '')} files here, click to choose, or paste`}
        hint={`Up to ${tool.maxSizeMB ?? 500} MB per file${tool.combine ? ' · files are combined in the order shown' : ' · batch supported'}`}
        compact={items.length > 0}
      />
      <OptionsPanel options={tool.options} values={options} onChange={setOptions} />
      {items.length > 0 && (
        <ul className="queue" aria-label="Files">
          {items.map((it, idx) => (
            <li key={it.id} className={`queue-item ${it.status}`}>
              <div className="queue-head">
                {tool.combine && (
                  <span className="reorder">
                    <button className="icon-btn sm" onClick={() => move(idx, -1)} disabled={idx === 0 || running} aria-label="Move up">↑</button>
                    <button className="icon-btn sm" onClick={() => move(idx, 1)} disabled={idx === items.length - 1 || running} aria-label="Move down">↓</button>
                  </span>
                )}
                <span className="queue-name" title={it.file.name}>{it.file.name}</span>
                <span className="muted small">{formatBytes(it.file.size)}</span>
                <span className={`status status-${it.status}`}>{it.status === 'running' ? it.label || 'Working…' : it.status === 'done' ? 'Done' : it.status === 'error' ? 'Failed' : 'Ready'}</span>
                <button className="icon-btn sm" disabled={running} onClick={() => { setItems((p) => p.filter((x) => x.id !== it.id)); setCombined(null); }} aria-label={`Remove ${it.file.name}`}>✕</button>
              </div>
              {it.status === 'running' && <progress max={1} value={it.progress || undefined} />}
              {it.error && <ErrorBox error={it.error} />}
              {!tool.combine && it.outputs.map((o, i) => <OutputRow key={i} out={o} inputSize={it.outputs.length === 1 ? it.file.size : undefined} />)}
            </li>
          ))}
        </ul>
      )}
      <ErrorBox error={error} />
      <div className="row wrap actions">
        <button className="btn btn-primary btn-lg" onClick={convert} disabled={!canConvert} data-testid="convert">
          {running ? 'Working…' : tool.combine ? `${tool.name.split(' ')[0]} ${items.length} file${items.length === 1 ? '' : 's'}` : items.some((i) => i.status === 'done') ? 'Convert again' : 'Convert'}
        </button>
        {items.length > 0 && <button className="btn btn-ghost" disabled={running} onClick={() => { setItems([]); setCombined(null); setNet(null); }}>Clear all</button>}
        {allOutputs.length > 1 && (
          <button className="btn btn-secondary" disabled={zipping} onClick={async () => { setZipping(true); try { await downloadAllZip(allOutputs); } finally { setZipping(false); } }}>
            {zipping ? 'Zipping…' : `Download all (${allOutputs.length}) as ZIP`}
          </button>
        )}
      </div>
      <NetReadout count={net?.count ?? null} urls={net?.urls} />
      {tool.combine && combined && (
        <div className="results" data-testid="results">
          {combined.map((o, i) => <OutputRow key={i} out={o} inputSize={items.reduce((n, it) => n + it.file.size, 0)} />)}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- text tools

function TextTool({ tool, impl }: { tool: ToolMeta; impl: TextImpl }) {
  const [input, setInput] = useState('');
  const [options, setOptions] = useState<Options>(() => defaultOptions(tool.options));
  const [result, setResult] = useState<TextResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [net, setNet] = useState<{ count: number; urls: string[] } | null>(null);
  const live = tool.output[0] !== 'PDF';
  const runId = useRef(0);

  const run = useCallback(async (text: string, opts: Options) => {
    const id = ++runId.current;
    if (!text) { setResult(null); setError(null); return; }
    setBusy(true);
    const start = now();
    try {
      const r = await impl.run(text, opts);
      if (id === runId.current) { setResult(r); setError(null); }
    } catch (e) {
      if (id === runId.current) { setError((e as Error).message || String(e)); setResult(null); }
    } finally {
      if (id === runId.current) {
        setBusy(false);
        setNet(await countRequestsSince(start));
      }
    }
  }, [impl]);

  useEffect(() => {
    if (!live) return;
    const t = setTimeout(() => run(input, options), 200);
    return () => clearTimeout(t);
  }, [input, options, live, run]);

  const openFile = async (f: File | undefined) => {
    if (!f) return;
    if (f.size > (tool.maxSizeMB ?? 50) * 1024 * 1024) { setError(`File is larger than ${tool.maxSizeMB ?? 50} MB.`); return; }
    setInput(await f.text());
  };

  const out = result?.text ?? '';
  return (
    <div className="tool-work">
      <OptionsPanel options={tool.options} values={options} onChange={setOptions} />
      <div className={result?.html !== undefined || !live ? '' : 'grid2'}>
        <div className="field">
          <div className="row between">
            <span className="field-label">Input</span>
            <span className="row">
              {impl.example && <button className="btn btn-ghost btn-sm" onClick={() => setInput(impl.example!)}>Try example</button>}
              <label className="btn btn-secondary btn-sm">
                Open file…
                <input type="file" accept={tool.accept} hidden onChange={(e) => { openFile(e.target.files?.[0]); e.target.value = ''; }} />
              </label>
            </span>
          </div>
          <textarea
            className="code"
            rows={12}
            value={input}
            placeholder={impl.example ? `e.g. ${impl.example.slice(0, 80)}` : 'Paste or type here…'}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') run(input, options); }}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => { const f = e.dataTransfer.files[0]; if (f) { e.preventDefault(); openFile(f); } }}
            aria-label="Input"
            spellCheck={false}
            data-testid="text-input"
          />
        </div>
        {live && result?.html === undefined && (
          <div className="field">
            <div className="row between">
              <span className="field-label">Output</span>
              <span className="row">
                <CopyButton text={out} />
                <button className="btn btn-secondary btn-sm" disabled={!out} onClick={() => downloadBlob(new Blob([out], { type: `${result?.mime ?? 'text/plain'};charset=utf-8` }), result?.downloadName ?? 'output.txt')}>Download</button>
              </span>
            </div>
            <textarea className="code" rows={12} readOnly value={out} aria-label="Output" data-testid="text-output" />
          </div>
        )}
      </div>
      {!live && (
        <div className="row wrap actions">
          <button className="btn btn-primary btn-lg" disabled={busy || !input} onClick={() => run(input, options)} data-testid="convert">{busy ? 'Working…' : 'Convert'}</button>
        </div>
      )}
      <ErrorBox error={error} />
      {result?.file && <div className="results" data-testid="results"><OutputRow out={result.file} /></div>}
      {result?.html !== undefined && (
        <div className="grid2">
          <div className="field">
            <div className="row between">
              <span className="field-label">HTML</span>
              <span className="row">
                <CopyButton text={out} />
                <button className="btn btn-secondary btn-sm" onClick={() => downloadBlob(new Blob([out], { type: 'text/html;charset=utf-8' }), result.downloadName ?? 'output.html')}>Download</button>
              </span>
            </div>
            <textarea className="code" rows={12} readOnly value={out} data-testid="text-output" aria-label="HTML output" />
          </div>
          <div className="field"><span className="field-label">Preview (sandboxed)</span><HtmlPreview html={result.html} /></div>
        </div>
      )}
      <NetReadout count={net?.count ?? null} urls={net?.urls} />
    </div>
  );
}

// ---------------------------------------------------------------- custom tools

function CustomNet({ since }: { since: number }) {
  useNetworkCount();
  const n = getEntries().filter((e) => e.start >= since).length;
  return (
    <div className={`net-readout ${n === 0 ? 'good' : 'warn'}`} data-testid="net-readout">
      {n === 0 ? '✓' : '⚠'} Network requests while using this tool: <strong data-testid="net-count">{n}</strong>
    </div>
  );
}

// ---------------------------------------------------------------- shell

export function ToolShell({ tool }: { tool: ToolMeta }) {
  const [impl, setImpl] = useState<ToolImpl | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [readyAt, setReadyAt] = useState(0);
  const { isFavorite, toggle } = useFavorites();
  const category = getCategory(tool.category)!;
  const related = useMemo(() => relatedTools(tool), [tool]);
  const faq = useMemo(() => toolFaq(tool), [tool]);

  useEffect(() => {
    let cancelled = false;
    setImpl(null);
    setLoadError(null);
    addRecent(tool.slug);
    document.title = `${tool.name} — Free, Private, No Upload | MyTools`;
    (async () => {
      try {
        // Load the implementation, its libraries, workers and WASM *now*, so the
        // conversion itself never touches the network.
        const i = await loadToolImpl(tool.category, tool.slug);
        await i.prepare?.();
        if (!cancelled) { setImpl(() => i); setReadyAt(now()); }
      } catch (e) {
        console.error(e);
        if (!cancelled) setLoadError(navigator.onLine ? 'This tool failed to load. Please reload the page.' : 'This tool is not cached for offline use yet. Connect to the internet once and reload.');
      }
    })();
    return () => { cancelled = true; };
  }, [tool]);

  const fav = isFavorite(tool.slug);
  return (
    <article className="tool-page" data-tool={tool.slug}>
      <nav className="crumbs small" aria-label="Breadcrumb">
        <Link to="/">Home</Link> › <Link to={categoryPath(category.slug)}>{category.name}</Link> › <span>{tool.name}</span>
      </nav>
      <div className="tool-head">
        <div>
          <h1>{tool.name}</h1>
          <p className="lead">{tool.description}</p>
        </div>
        <button className={`btn btn-ghost fav-big ${fav ? 'on' : ''}`} onClick={() => toggle(tool.slug)} aria-pressed={fav}>
          {fav ? '★ Favorited' : '☆ Favorite'}
        </button>
      </div>
      {tool.note && <p className="note">ℹ️ {tool.note}</p>}

      <section className="card tool-card-main" aria-label="Tool">
        {loadError ? <ErrorBox error={loadError} /> : !impl ? (
          <div className="loading" data-testid="loading"><span className="spinner" /> Loading the {tool.name} engine…</div>
        ) : (
          <div data-testid="tool-ready">
            {impl.kind === 'file' && <FileTool tool={tool} impl={impl} />}
            {impl.kind === 'text' && <TextTool tool={tool} impl={impl} />}
            {impl.kind === 'custom' && (<><impl.Component tool={tool} /><CustomNet since={readyAt} /></>)}
          </div>
        )}
      </section>

      <section className="prose">
        <h2>{toolHeadline(tool)}</h2>
        <ol>{howToSteps(tool).map((s, i) => <li key={i}>{s}</li>)}</ol>
        <p className="privacy-note">🔒 {PRIVACY_NOTE}</p>
      </section>

      {related.length > 0 && (
        <section>
          <h2>Related tools</h2>
          <ToolGrid tools={related} />
        </section>
      )}

      <section className="prose faq">
        <h2>Frequently asked questions</h2>
        {faq.map((f, i) => (
          <details key={i} open={i === 0}>
            <summary>{f.q}</summary>
            <p>{f.a}</p>
          </details>
        ))}
      </section>
    </article>
  );
}
