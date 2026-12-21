import { CatalogIndex, heroDataUri, type Catalog } from '@curio/content';
import raw from '@curio/content/catalog.json';

export const catalog = raw as unknown as Catalog;
export const index = new CatalogIndex(catalog);

const heroCache = new Map<string, string>();

/** Hero art is generated locally, so lessons render fully offline. */
export function heroSrc(slug: string): string {
  let uri = heroCache.get(slug);
  if (!uri) {
    const article = index.bySlug.get(slug);
    uri = article ? heroDataUri(article.slug, article.domain) : '';
    heroCache.set(slug, uri);
  }
  return uri;
}
