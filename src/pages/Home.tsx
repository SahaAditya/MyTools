import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CATEGORIES, TOOLS, toolsInCategory } from '../tools/registry';
import { DropZone } from '../components/DropZone';
import { ToolGrid } from '../components/ToolCard';
import { describeFile, searchTools, toolsForFile } from '../lib/match';
import { setPendingFiles } from '../lib/pendingFiles';
import { categoryPath, toolPath } from '../lib/paths';
import { useRecents } from '../lib/storage';
import { sniffType } from '../lib/util';
import { usePageMeta } from './meta';

export function Home() {
  usePageMeta('MyTools — Private File Converter That Works Offline (No Uploads)', 'Convert images, PDFs, documents and data files 100% in your browser. No uploads, no accounts, works offline.');
  const [q, setQ] = useState('');
  const [dropped, setDropped] = useState<File[] | null>(null);
  const [detected, setDetected] = useState<string>('');
  const navigate = useNavigate();
  const recents = useRecents();
  const results = useMemo(() => (q ? searchTools(q) : []), [q]);
  const suggestions = useMemo(() => {
    if (!dropped?.length) return [];
    const f = dropped[0];
    return toolsForFile({ name: f.name, type: f.type || detected });
  }, [dropped, detected]);

  const onFiles = async (files: File[]) => {
    setDropped(files);
    const head = new Uint8Array(await files[0].slice(0, 32).arrayBuffer());
    setDetected(sniffType(head) ?? '');
  };

  const pick = (slug: string) => {
    if (dropped) setPendingFiles(dropped);
    navigate(toolPath(slug));
  };

  const popular = TOOLS.filter((t) => t.popular);
  const recentTools = recents.map((s) => TOOLS.find((t) => t.slug === s)).filter((t): t is (typeof TOOLS)[number] => !!t).slice(0, 6);

  return (
    <div className="home">
      <section className="hero">
        <h1>File tools that never upload your files</h1>
        <p className="lead">
          {TOOLS.length} converters and utilities for images, PDFs, documents, data and code — running 100% in your browser.
          Open DevTools → Network and watch: 0 requests while converting. Works offline, too.
        </p>
        <input
          className="input hero-search"
          type="search"
          placeholder="Search tools — try “heic to jpg”, “merge pdf”, “json”…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          aria-label="Search tools"
        />
      </section>

      {q ? (
        <section>
          <h2>{results.length} result{results.length === 1 ? '' : 's'} for “{q}”</h2>
          <ToolGrid tools={results} />
        </section>
      ) : (
        <>
          <section className="universal">
            <DropZone
              onFiles={onFiles}
              label="Drop any file to see what you can do with it"
              hint="We detect the type locally and suggest matching tools"
            />
            {dropped && (
              <div className="suggest card" data-testid="suggestions">
                <p>
                  <strong>{dropped.length === 1 ? dropped[0].name : `${dropped.length} files`}</strong>{' '}
                  <span className="muted">({describeFile({ name: dropped[0].name, type: dropped[0].type || detected })})</span>
                </p>
                {suggestions.length ? (
                  <div className="chips">
                    {suggestions.slice(0, 12).map((t) => (
                      <button key={t.slug} className="chip" onClick={() => pick(t.slug)}>{t.name}</button>
                    ))}
                  </div>
                ) : (
                  <p className="muted">No tool handles this file type yet. <Link to="/changelog/">See what’s coming</Link>.</p>
                )}
              </div>
            )}
          </section>

          {recentTools.length > 0 && (
            <section>
              <h2>Recently used</h2>
              <ToolGrid tools={recentTools} />
            </section>
          )}

          <section>
            <h2>Categories</h2>
            <div className="cat-grid">
              {CATEGORIES.map((c) => (
                <Link key={c.slug} to={categoryPath(c.slug)} className="card cat-card">
                  <span className="cat-icon" aria-hidden>{c.icon}</span>
                  <span className="cat-name">{c.name}</span>
                  <span className="muted small">{toolsInCategory(c.slug).length} tools</span>
                </Link>
              ))}
            </div>
          </section>

          <section>
            <h2>Popular tools</h2>
            <ToolGrid tools={popular} />
          </section>

          <section className="why grid3">
            <div className="card"><h3>🔒 Zero uploads</h3><p>There is no server to upload to. Files are read and converted inside your browser tab, then saved straight to your device.</p></div>
            <div className="card"><h3>✈️ Works offline</h3><p>Install MyTools as an app (or just visit once) and every tool keeps working without an internet connection.</p></div>
            <div className="card"><h3>🔍 Verifiable</h3><p>Every tool shows the number of network requests made during your conversion, and the network log lists every request the page ever made.</p></div>
          </section>
        </>
      )}
    </div>
  );
}
