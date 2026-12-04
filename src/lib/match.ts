import { TOOLS, type ToolMeta } from '../tools/registry';

export function acceptMatches(accept: string | undefined, file: { name: string; type: string }): boolean {
  if (!accept) return false;
  const name = file.name.toLowerCase();
  const type = (file.type || '').toLowerCase();
  return accept.split(',').some((raw) => {
    const a = raw.trim().toLowerCase();
    if (!a) return false;
    if (a === '*/*') return true;
    if (a.startsWith('.')) return name.endsWith(a);
    if (a.endsWith('/*')) return type.startsWith(a.slice(0, -1));
    return type === a;
  });
}

/** Tools that can take this file, most specific first. */
export function toolsForFile(file: { name: string; type: string }): ToolMeta[] {
  return TOOLS.filter((t) => t.mode === 'file' && acceptMatches(t.accept, file))
    .map((t) => {
      let s = 0;
      if (t.accept === '*/*') s -= 10;
      if (t.input.includes('IMAGE')) s -= 1;
      if (t.popular) s += 1;
      return [t, s] as const;
    })
    .sort((a, b) => b[1] - a[1])
    .map(([t]) => t);
}

export function describeFile(file: { name: string; type: string }): string {
  const ext = file.name.includes('.') ? file.name.split('.').pop()!.toUpperCase() : '';
  return ext || file.type || 'file';
}

export function searchTools(q: string, list: ToolMeta[] = TOOLS): ToolMeta[] {
  const terms = q.toLowerCase().trim().split(/\s+/).filter(Boolean);
  if (!terms.length) return list;
  const scored = list.map((t) => {
    const name = t.name.toLowerCase();
    const hay = `${name} ${t.slug} ${t.keywords.join(' ')} ${t.description.toLowerCase()} ${t.category}`;
    let s = 0;
    for (const term of terms) {
      if (!hay.includes(term)) return [t, -1] as const;
      if (name.includes(term)) s += 3;
      if (t.keywords.some((k) => k.startsWith(term))) s += 2;
      if (name.startsWith(term)) s += 2;
      s += 1;
    }
    return [t, s + (t.popular ? 0.5 : 0)] as const;
  });
  return scored.filter(([, s]) => s >= 0).sort((a, b) => b[1] - a[1]).map(([t]) => t);
}
