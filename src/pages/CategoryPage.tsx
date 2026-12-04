import { useParams } from 'react-router-dom';
import { COMING_SOON, getCategory, toolsInCategory } from '../tools/registry';
import { ToolGrid } from '../components/ToolCard';
import { NotFound } from './NotFound';
import { usePageMeta } from './meta';
import { preloadCategory } from '../tools/loaders';
import { useEffect } from 'react';

export function CategoryPage() {
  const { slug } = useParams();
  const cat = getCategory(slug);
  usePageMeta(cat ? `${cat.name} Tools — Private & Offline | MyTools` : 'Not found — MyTools', cat?.description);
  useEffect(() => { if (cat) preloadCategory(cat.slug); }, [cat]);
  if (!cat) return <NotFound />;
  const soon = COMING_SOON.filter((c) => c.category === cat.slug);
  return (
    <div>
      <h1>{cat.icon} {cat.name}</h1>
      <p className="lead">{cat.description}</p>
      <ToolGrid tools={toolsInCategory(cat.slug)} />
      {soon.length > 0 && (
        <section>
          <h2>Coming soon</h2>
          <ul className="muted">{soon.map((s) => <li key={s.name}>{s.name} — {s.reason}</li>)}</ul>
        </section>
      )}
    </div>
  );
}
