import { useMemo, useState } from 'react';
import type { ToolImpl } from '../types';
import { CopyButton, DownloadTextButton, HtmlPreview } from '../../components/ui';
import { getPdfWorker } from '../../workers/client';

let pdfW: Awaited<ReturnType<typeof getPdfWorker>>;
let markedParse: (md: string) => string;

const num = (v: unknown, d: number) => (Number.isFinite(+(v as number)) && String(v).trim() !== '' ? +(v as number) : d);

// ---------------------------------------------------------------- word counter

function WordCounter() {
  const [text, setText] = useState('');
  const s = useMemo(() => {
    const words = text.match(/[\p{L}\p{N}][\p{L}\p{N}'’_-]*/gu) ?? [];
    const sentences = text.split(/[.!?…]+(?:\s|$)/).filter((x) => x.trim()).length;
    const paragraphs = text.split(/\n\s*\n/).filter((x) => x.trim()).length;
    const freq = new Map<string, number>();
    for (const w of words) {
      const k = w.toLowerCase();
      if (k.length > 3) freq.set(k, (freq.get(k) ?? 0) + 1);
    }
    return {
      words: words.length,
      chars: [...text].length,
      charsNoSpace: [...text.replace(/\s/g, '')].length,
      sentences,
      paragraphs,
      lines: text ? text.split('\n').length : 0,
      reading: Math.ceil(words.length / 238),
      speaking: Math.ceil(words.length / 140),
      top: [...freq.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8),
    };
  }, [text]);
  return (
    <div className="stack">
      <div className="stats">
        {([
          ['Words', s.words], ['Characters', s.chars], ['Without spaces', s.charsNoSpace], ['Sentences', s.sentences],
          ['Paragraphs', s.paragraphs], ['Lines', s.lines], ['Reading time', `${s.reading} min`], ['Speaking time', `${s.speaking} min`],
        ] as const).map(([k, v]) => (
          <div className="stat" key={k}><span className="stat-v">{v}</span><span className="stat-k">{k}</span></div>
        ))}
      </div>
      <div className="row wrap">
        <label className="btn btn-secondary btn-sm">
          Open text file…
          <input type="file" accept=".txt,.md,text/plain" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (f) setText(await f.text()); e.target.value = ''; }} />
        </label>
        <button className="btn btn-secondary btn-sm" onClick={() => setText('')} disabled={!text}>Clear</button>
      </div>
      <textarea className="big-text" rows={14} value={text} onChange={(e) => setText(e.target.value)} placeholder="Start typing or paste your text here…" aria-label="Text to count" />
      {s.top.length > 0 && (
        <p className="muted">Top words: {s.top.map(([w, n]) => `${w} (${n})`).join(', ')}</p>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- case converter

function words(s: string) {
  return s
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_\-.]+/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

const cap = (w: string) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
const SMALL = new Set(['a', 'an', 'and', 'as', 'at', 'but', 'by', 'for', 'in', 'of', 'on', 'or', 'the', 'to', 'vs', 'via']);

function convertCase(input: string, mode: string): string {
  switch (mode) {
    case 'upper': return input.toUpperCase();
    case 'lower': return input.toLowerCase();
    case 'title':
      return input.split('\n').map((line) => line.replace(/\S+/g, (w, i: number) => (i > 0 && SMALL.has(w.toLowerCase()) ? w.toLowerCase() : cap(w)))).join('\n');
    case 'sentence':
      return input.toLowerCase().replace(/(^\s*|[.!?]\s+)(\p{L})/gu, (_m, p: string, c: string) => p + c.toUpperCase());
    default: {
      return input.split('\n').map((line) => {
        const ws = words(line);
        if (!ws.length) return line;
        switch (mode) {
          case 'camel': return ws.map((w, i) => (i ? cap(w) : w.toLowerCase())).join('');
          case 'pascal': return ws.map(cap).join('');
          case 'snake': return ws.map((w) => w.toLowerCase()).join('_');
          case 'kebab': return ws.map((w) => w.toLowerCase()).join('-');
          case 'constant': return ws.map((w) => w.toUpperCase()).join('_');
          default: return line;
        }
      }).join('\n');
    }
  }
}

// ---------------------------------------------------------------- markdown editor

const MD_SAMPLE = `# Markdown preview

Write on the left, see the result on the right. **Bold**, *italic*, \`code\` and [links](https://example.com).

- Lists
- [x] Task lists
- Tables:

| Tool | Uploads |
|------|---------|
| MyTools | 0 |

\`\`\`js
console.log('rendered in a sandboxed iframe');
\`\`\`
`;

function MarkdownEditor() {
  const [md, setMd] = useState(MD_SAMPLE);
  const html = useMemo(() => markedParse(md), [md]);
  const full = `<!DOCTYPE html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>Document</title>\n</head>\n<body>\n${html}</body>\n</html>\n`;
  return (
    <div className="stack">
      <div className="row wrap">
        <label className="btn btn-secondary btn-sm">
          Open .md file…
          <input type="file" accept=".md,.markdown,.txt,text/plain" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (f) setMd(await f.text()); e.target.value = ''; }} />
        </label>
        <DownloadTextButton text={md} name="document.md" mime="text/markdown" label="Download .md" />
        <DownloadTextButton text={full} name="document.html" mime="text/html" label="Download .html" />
        <CopyButton text={html} label="Copy HTML" />
      </div>
      <div className="grid2 md-editor">
        <textarea className="code" value={md} onChange={(e) => setMd(e.target.value)} aria-label="Markdown source" spellCheck />
        <HtmlPreview html={html} title="Markdown preview" />
      </div>
      <p className="muted small">The preview runs in a sandboxed iframe with scripts disabled; remote images are blocked by the app’s Content Security Policy, so rendering can’t leak your text.</p>
    </div>
  );
}

// ---------------------------------------------------------------- tools

export const tools: Record<string, ToolImpl> = {
  'word-counter': { kind: 'custom', Component: WordCounter },
  'case-converter': {
    kind: 'text',
    example: 'the quick brown fox jumps over the lazy dog',
    run: (input, opts) => ({ text: convertCase(input, String(opts.case || 'title')) }),
  },
  'markdown-editor': {
    kind: 'custom',
    prepare: async () => {
      const { marked } = await import('marked');
      markedParse = (md) => marked.parse(md, { async: false, gfm: true }) as string;
    },
    Component: MarkdownEditor,
  },
  'text-to-pdf': {
    kind: 'text',
    prepare: async () => { pdfW = await getPdfWorker(); },
    example: 'Hello from MyTools!\n\nThis PDF was generated entirely in your browser — the text never left your device.',
    async run(input, opts) {
      if (!input.trim()) throw new Error('Enter some text first.');
      const out = await pdfW.textToPdf(input, { fontSize: num(opts.fontSize, 11), font: String(opts.font || 'Helvetica'), pageSize: String(opts.pageSize || 'a4') });
      return { file: { name: 'document.pdf', blob: new Blob([out as BlobPart], { type: 'application/pdf' }) } };
    },
  },
};

