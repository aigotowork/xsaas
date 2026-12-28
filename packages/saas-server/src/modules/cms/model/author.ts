// These are the author fields embedded in published CMS pages and their caches.
export const CMS_AUTHOR_COLUMNS = {
  id: true,
  firstName: true,
  lastName: true,
  email: true,
  avatar: true,
} as const;

export type CmsAuthorFields = Record<Exclude<keyof typeof CMS_AUTHOR_COLUMNS, "id">, string | null>;

export interface CmsAuthor extends CmsAuthorFields {
  id: string;
}
