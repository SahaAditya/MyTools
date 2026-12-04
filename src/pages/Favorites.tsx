import { Link } from 'react-router-dom';
import { TOOLS } from '../tools/registry';
import { ToolGrid } from '../components/ToolCard';
import { clearRecents, useFavorites, useRecents } from '../lib/storage';
import { usePageMeta } from './meta';

export function Favorites() {
  usePageMeta('Favorite tools — MyTools');
  const { favorites } = useFavorites();
  const tools = favorites.map((s) => TOOLS.find((t) => t.slug === s)).filter((t): t is (typeof TOOLS)[number] => !!t);
  return (
    <div>
      <h1>Favorites</h1>
      <p className="muted">Star any tool with ☆ to pin it here. Favorites are stored only in this browser (localStorage).</p>
      {tools.length ? <ToolGrid tools={tools} /> : <p>No favorites yet. <Link to="/tools/">Browse all tools</Link>.</p>}
    </div>
  );
}

export function Recent() {
  usePageMeta('Recently used tools — MyTools');
  const recents = useRecents();
  const tools = recents.map((s) => TOOLS.find((t) => t.slug === s)).filter((t): t is (typeof TOOLS)[number] => !!t);
  return (
    <div>
      <h1>Recently used</h1>
      <p className="muted">Only the names of tools you opened are remembered — never your files or file names.</p>
      {tools.length ? (
        <>
          <ToolGrid tools={tools} />
          <button className="btn btn-ghost" onClick={clearRecents}>Clear history</button>
        </>
      ) : <p>Nothing here yet. <Link to="/tools/">Pick a tool</Link>.</p>}
    </div>
  );
}
