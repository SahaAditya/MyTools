import { useMemo, useState } from 'react';
import { CATEGORIES, TOOLS, type Category } from '../tools/registry';
import { ToolGrid } from '../components/ToolCard';
import { searchTools } from '../lib/match';
import { usePageMeta } from './meta';

export function ToolsList() {
  usePageMeta(`All ${TOOLS.length} Tools — MyTools`, 'Every MyTools converter and utility in one list. All run locally in your browser.');
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<Category | 'all'>('all');
  const list = useMemo(() => searchTools(q, cat === 'all' ? TOOLS : TOOLS.filter((t) => t.category === cat)), [q, cat]);
  return (
    <div>
      <h1>All tools</h1>
      <div className="row wrap filters">
        <input className="input grow" type="search" placeholder="Filter tools…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Filter tools" />
        <div className="chips" role="group" aria-label="Category filter">
          <button className={`chip ${cat === 'all' ? 'on' : ''}`} onClick={() => setCat('all')}>All ({TOOLS.length})</button>
          {CATEGORIES.map((c) => (
            <button key={c.slug} className={`chip ${cat === c.slug ? 'on' : ''}`} onClick={() => setCat(c.slug)}>
              {c.icon} {c.name} ({TOOLS.filter((t) => t.category === c.slug).length})
            </button>
          ))}
        </div>
      </div>
      {list.length ? <ToolGrid tools={list} /> : <p className="muted">No tools match your filter.</p>}
    </div>
  );
}
