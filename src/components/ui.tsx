import { useState, type ReactNode } from 'react';
import { downloadBlob } from '../lib/util';

export function CopyButton({ text, label = 'Copy' }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="btn btn-secondary btn-sm"
      disabled={!text}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
        } catch {
          const ta = document.createElement('textarea');
          ta.value = text;
          document.body.appendChild(ta);
          ta.select();
          document.execCommand('copy');
          ta.remove();
        }
        setDone(true);
        setTimeout(() => setDone(false), 1200);
      }}
    >
      {done ? 'Copied ✓' : label}
    </button>
  );
}

export function DownloadTextButton({ text, name, mime = 'text/plain', label = 'Download' }: { text: string; name: string; mime?: string; label?: string }) {
  return (
    <button type="button" className="btn btn-secondary btn-sm" disabled={!text} onClick={() => downloadBlob(new Blob([text], { type: `${mime};charset=utf-8` }), name)}>
      {label}
    </button>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  );
}

export function ErrorBox({ error }: { error?: string | null }) {
  if (!error) return null;
  return <div className="error" role="alert">{error}</div>;
}

/** Sandboxed preview: no scripts, no same-origin access; CSP is inherited from the app. */
export function HtmlPreview({ html, title = 'Preview' }: { html: string; title?: string }) {
  const doc = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>body{font:15px/1.6 system-ui,sans-serif;max-width:46rem;margin:1rem auto;padding:0 1rem;color:#1d2433}img{max-width:100%}pre{background:#f3f4f6;padding:.75rem;overflow:auto;border-radius:6px}code{font-family:ui-monospace,monospace}table{border-collapse:collapse}td,th{border:1px solid #d0d5dd;padding:.3rem .6rem}blockquote{border-left:4px solid #d0d5dd;margin:0;padding-left:1rem;color:#555}</style></head><body>${html}</body></html>`;
  return <iframe className="html-preview" title={title} sandbox="" srcDoc={doc} />;
}
