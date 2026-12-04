import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CATEGORIES, TOOLS } from '../tools/registry';
import { searchTools } from '../lib/match';
import { categoryPath, toolPath } from '../lib/paths';
import { useRecents } from '../lib/storage';

export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);
  const navigate = useNavigate();
  const input = useRef<HTMLInputElement>(null);
  const recents = useRecents();

  const items = useMemo(() => {
    const tools = q
      ? searchTools(q)
      : [...recents.map((s) => TOOLS.find((t) => t.slug === s)!).filter(Boolean), ...TOOLS.filter((t) => t.popular && !recents.includes(t.slug))];
    const cats = q ? CATEGORIES.filter((c) => c.name.toLowerCase().includes(q.toLowerCase())) : [];
    return [
      ...tools.slice(0, 12).map((t) => ({ key: t.slug, label: t.name, hint: CATEGORIES.find((c) => c.slug === t.category)!.name, to: toolPath(t.slug) })),
      ...cats.map((c) => ({ key: 'c:' + c.slug, label: `${c.icon} ${c.name}`, hint: 'Category', to: categoryPath(c.slug) })),
    ];
  }, [q, recents]);

  useEffect(() => {
    if (open) { setQ(''); setSel(0); setTimeout(() => input.current?.focus(), 0); }
  }, [open]);
  useEffect(() => setSel(0), [q]);

  if (!open) return null;
  const go = (to: string) => { onClose(); navigate(to); };
  return (
    <div className="overlay" onMouseDown={onClose}>
      <div className="palette" role="dialog" aria-label="Search tools" onMouseDown={(e) => e.stopPropagation()}>
        <input
          ref={input}
          className="palette-input"
          placeholder="Search tools… (e.g. “heic”, “merge pdf”, “json”)"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') onClose();
            else if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(s + 1, items.length - 1)); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(s - 1, 0)); }
            else if (e.key === 'Enter' && items[sel]) go(items[sel].to);
          }}
          aria-label="Search tools"
        />
        <ul className="palette-list" role="listbox">
          {items.length === 0 && <li className="muted palette-empty">No tools match “{q}”.</li>}
          {items.map((it, i) => (
            <li key={it.key} role="option" aria-selected={i === sel} className={i === sel ? 'sel' : ''} onMouseEnter={() => setSel(i)} onClick={() => go(it.to)}>
              <span>{it.label}</span>
              <span className="muted small">{it.hint}</span>
            </li>
          ))}
        </ul>
        <div className="palette-foot muted small">↑↓ to navigate · Enter to open · Esc to close</div>
      </div>
    </div>
  );
}
