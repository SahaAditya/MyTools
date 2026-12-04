import { STATIC_PAGES } from './staticContent';
import { usePageMeta } from './meta';

function StaticPageView({ id }: { id: keyof typeof STATIC_PAGES }) {
  const p = STATIC_PAGES[id];
  usePageMeta(p.title, p.description);
  return (
    <article className="prose">
      <h1>{p.h1}</h1>
      <div dangerouslySetInnerHTML={{ __html: p.html }} />
    </article>
  );
}

export const About = () => <StaticPageView id="about" />;
export const Privacy = () => <StaticPageView id="privacy" />;
export const Changelog = () => <StaticPageView id="changelog" />;
