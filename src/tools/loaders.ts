import type { Category } from './registry';
import type { CategoryModule, ToolImpl } from './types';

/** One lazily-loaded implementation module per category. */
const loaders: Record<Category, () => Promise<CategoryModule>> = {
  images: () => import('./impl/images'),
  pdf: () => import('./impl/pdf'),
  data: () => import('./impl/data'),
  developer: () => import('./impl/developer'),
  text: () => import('./impl/text'),
  archives: () => import('./impl/archives'),
  ebooks: () => import('./impl/ebooks'),
  fonts: () => import('./impl/fonts'),
  'audio-video': () => import('./impl/audio'),
};

export async function loadToolImpl(category: Category, slug: string): Promise<ToolImpl> {
  const mod = await loaders[category]();
  const impl = mod.tools[slug];
  if (!impl) throw new Error(`Tool "${slug}" has no implementation.`);
  return impl;
}

export const preloadCategory = (c: Category) => loaders[c]().catch(() => undefined);
