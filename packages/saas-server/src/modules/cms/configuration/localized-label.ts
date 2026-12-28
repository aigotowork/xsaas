/** @aiPurpose Localize template CMS labels while retaining labels customized by a fork. */

const LABEL_KEYS = {
  Excerpt: "excerpt",
  Blog: "blogSingular",
  Blogs: "blogPlural",
  Doc: "docSingular",
  Docs: "docPlural",
  "Docs Navigation": "docsNavigation",
  "Articles and updates from the team: product news, engineering notes, and guides published on the marketing site.": "blogDescription",
  "Product documentation for this application: how it works, how to run and deploy it, and how to use its features.": "docsDescription",
  "Manage the docs sidebar structure and canonical public URLs": "docsNavigationDescription",
} as const;

interface LocalizedCmsLabelArgs {
  label: string;
  translate: (key: (typeof LABEL_KEYS)[keyof typeof LABEL_KEYS]) => string;
}

/**
 * @aiPurpose Resolve template CMS labels without replacing user-authored configuration.
 * @aiUsage Pass the configured label and a Client.Admin.CmsLabels translator.
 */
export function localizedCmsLabel({ label, translate }: LocalizedCmsLabelArgs): string {
  for (const [text, key] of Object.entries(LABEL_KEYS)) {
    if (text === label) {
      return translate(key);
    }
  }

  return label;
}
