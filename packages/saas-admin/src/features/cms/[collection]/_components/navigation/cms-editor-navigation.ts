/** @aiPurpose Keep CMS editor return navigation inside the current collection while retaining filters. */
const CMS_EDITOR_RETURN_MAX_LENGTH = 8_192;

export function cmsEditorReturnTo({ collection, value }: { collection: string; value?: string | string[] }): string {
  const fallback = `/admin/cms/${collection}`;
  return typeof value === "string" && value.length <= CMS_EDITOR_RETURN_MAX_LENGTH &&
    (value === fallback || value.startsWith(`${fallback}?`)) && !/[#\\\p{Cc}]/u.test(value)
    ? value
    : fallback;
}
