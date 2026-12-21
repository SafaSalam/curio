import type { Catalog } from '@curio/content';
import { CatalogIndex } from '@curio/content';
import raw from '@curio/content/catalog.json';

export const catalog = raw as unknown as Catalog;
export const index = new CatalogIndex(catalog);

export function heroSrc(slug: string): string {
  return `/heroes/${slug}.svg`;
}
