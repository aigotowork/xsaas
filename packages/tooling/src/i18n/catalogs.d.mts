export interface CatalogTree {
  [key: string]: string | string[] | CatalogTree;
}
export function readCatalogs(options?: { root?: string }): Promise<Record<string, CatalogTree>>;
export function writeCatalogs(options: { catalogs: Record<string, CatalogTree>; root?: string }): Promise<void>;
export function splitCatalog(catalog: CatalogTree): Array<{ namespace: string; messages: CatalogTree }>;
export function modulePath(namespace: string): string;
