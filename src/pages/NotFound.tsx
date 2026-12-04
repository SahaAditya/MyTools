import { Link } from 'react-router-dom';
import { usePageMeta } from './meta';

export function NotFound() {
  usePageMeta('Page not found — MyTools');
  return (
    <div className="prose">
      <h1>Page not found</h1>
      <p>That page doesn’t exist. Try the <Link to="/tools/">tool list</Link> or press Ctrl/⌘ + K to search.</p>
    </div>
  );
}
