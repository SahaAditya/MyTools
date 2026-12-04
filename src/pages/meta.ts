import { useEffect } from 'react';

/** Client-side title/description updates (prerendered HTML already has them for crawlers). */
export function usePageMeta(title: string, description?: string) {
  useEffect(() => {
    document.title = title;
    if (description) document.querySelector('meta[name="description"]')?.setAttribute('content', description);
  }, [title, description]);
}
