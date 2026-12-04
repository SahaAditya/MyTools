import { useParams } from 'react-router-dom';
import { getTool } from '../tools/registry';
import { ToolShell } from '../components/ToolShell';
import { NotFound } from './NotFound';

export function ToolPage() {
  const { slug } = useParams();
  const tool = getTool(slug);
  if (!tool) return <NotFound />;
  return <ToolShell key={tool.slug} tool={tool} />;
}
