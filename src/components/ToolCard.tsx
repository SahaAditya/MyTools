import { Link } from 'react-router-dom';
import type { ToolMeta } from '../tools/registry';
import { getCategory } from '../tools/registry';
import { toolPath } from '../lib/paths';
import { useFavorites } from '../lib/storage';

export function ToolCard({ tool }: { tool: ToolMeta }) {
  const { isFavorite, toggle } = useFavorites();
  const fav = isFavorite(tool.slug);
  return (
    <div className="card tool-card">
      <Link to={toolPath(tool.slug)} className="tool-card-link">
        <span className="tool-card-icon" aria-hidden>{getCategory(tool.category)?.icon}</span>
        <span className="tool-card-name">{tool.name}</span>
        <span className="tool-card-desc">{tool.description}</span>
      </Link>
      <button
        className={`fav-btn ${fav ? 'on' : ''}`}
        onClick={() => toggle(tool.slug)}
        aria-pressed={fav}
        aria-label={fav ? `Remove ${tool.name} from favorites` : `Add ${tool.name} to favorites`}
        title={fav ? 'Remove from favorites' : 'Add to favorites'}
      >
        {fav ? '★' : '☆'}
      </button>
    </div>
  );
}

export function ToolGrid({ tools }: { tools: ToolMeta[] }) {
  return (
    <div className="tool-grid">
      {tools.map((t) => <ToolCard key={t.slug} tool={t} />)}
    </div>
  );
}
