/** @aiPurpose Verify configured CMS browsing, authoring and navigation against seeded entries in the real admin application. */
import { beforeAll, expect, test } from "vitest";
import { cmsConfig } from "@xsaas/app/config/cms-collections.ts";
import { BLOG_COLLECTION_SLUG } from "@xsaas/saas-server/modules/content/blog-routing.ts";
import { CMS_ENABLED } from "@xsaas/app/config/cms.ts";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { getTranslator } from "@xsaas/i18n/translator.ts";
import { localizedCmsLabel } from "@xsaas/saas-server/modules/cms/configuration/localized-label.ts";
import { clickAppRole, expectAppLabelValue, expectAppPathname, expectAppRole, expectAppSelectLabel, expectAppText, expectAppToast, expectNoAppToast, getAppCurrentUrl, fillAppLabel, navigateAppFrame } from "./app-frame";
import { createVerifiedUserInLocalD1, SEEDED_USER_PASSWORD, signInWithPassword } from "./auth-helpers";
import { queryLocalD1, sqlStringLiteral } from "./local-wrangler-state";
import { SEEDED_AUTH_DOCS_ENTRY, SEEDED_BLOG_ENTRY, SEEDED_BLOG_TAG, SEEDED_DOCS_ENTRY } from "./seed-fixtures";

const password = SEEDED_USER_PASSWORD;
const [cmsT, labelsT, mediaT, navigationT, panelT, iconT, shellT] = await Promise.all([
  getTranslator({ locale: DEFAULT_LOCALE, namespace: "Client.Admin.Cms" }),
  getTranslator({ locale: DEFAULT_LOCALE, namespace: "Client.Admin.CmsLabels" }),
  getTranslator({ locale: DEFAULT_LOCALE, namespace: "Client.Admin.CmsTools.Media" }),
  getTranslator({ locale: DEFAULT_LOCALE, namespace: "Client.Admin.CmsTools.Navigation" }),
  getTranslator({ locale: DEFAULT_LOCALE, namespace: "Client.Admin.CmsTools.Panel" }),
  getTranslator({ locale: DEFAULT_LOCALE, namespace: "Client.Admin.CmsTools.IconPicker" }),
  getTranslator({ locale: DEFAULT_LOCALE, namespace: "Client.Admin.Shell" }),
]);
const blogLabels = {
  singular: localizedCmsLabel({ label: cmsConfig.collections.blog.labels.singular, translate: labelsT }),
  plural: localizedCmsLabel({ label: cmsConfig.collections.blog.labels.plural, translate: labelsT }),
};
const docsLabels = {
  singular: localizedCmsLabel({ label: cmsConfig.collections.docs.labels.singular, translate: labelsT }),
  plural: localizedCmsLabel({ label: cmsConfig.collections.docs.labels.plural, translate: labelsT }),
};
const docsNavigationLabel = localizedCmsLabel({ label: cmsConfig.navigations.docs.label, translate: labelsT });

let adminEmail: string;

async function createAdminUser(): Promise<void> {
  const uniqueId = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  adminEmail = `cms-admin-${uniqueId}@example.com`;

  await createVerifiedUserInLocalD1({
    email: adminEmail,
    firstName: "CMS",
    idPrefix: "usr_cms_admin",
    lastName: "Admin",
    role: "admin",
  });
}

beforeAll(async () => {
  if (CMS_ENABLED) {
    await createAdminUser();
  }
});

test.runIf(CMS_ENABLED)("lets admins browse the CMS dashboard and seeded collection lists", async () => {
  const blogPath = `/admin/cms/${cmsConfig.collections.blog.slug}`;
  const docsPath = `/admin/cms/${cmsConfig.collections.docs.slug}`;
  const navigationPath = `/admin/cms/navigation/${cmsConfig.collections.docs.navigationKey}`;
  const manageNavigationLabel = cmsT("manageNavigation", { name: docsNavigationLabel });

  await signInWithPassword({
    email: adminEmail,
    password,
    redirectPath: "/admin/cms",
  });

  await expectAppPathname("/admin/cms");
  await expectAppText(cmsT("homeTitle"), { exact: true });
  await expectAppText(blogLabels.plural, { exact: true });
  await expectAppText(docsLabels.plural, { exact: true });
  await expectAppText(docsNavigationLabel, { exact: true });
  await expectAppText(cmsT("mediaLibrary"), { exact: true });
  await expectAppText(cmsT("tags"), { exact: true });

  await clickAppRole("link", blogLabels.plural, { exact: true });

  await expectAppPathname(blogPath);
  await expectAppText(blogLabels.plural, { exact: true });
  await expectAppText(cmsT("createItem", { name: blogLabels.singular }), { exact: true });
  await expectAppText(cmsT("filterStatus"), { exact: true });
  await expectAppText(SEEDED_BLOG_ENTRY.title, { exact: true });
  await expectAppText(SEEDED_BLOG_ENTRY.slug, { exact: true });
  await expectAppText(SEEDED_BLOG_ENTRY.authorName, { exact: true });

  await navigateAppFrame("/admin/cms");
  await expectAppText(cmsT("homeTitle"), { exact: true });
  await clickAppRole("link", docsLabels.plural, { exact: true });

  await expectAppPathname(docsPath);
  await expectAppText(docsLabels.plural, { exact: true });
  await expectAppText(cmsT("createItem", { name: docsLabels.singular }), { exact: true });
  await expectAppRole("link", manageNavigationLabel, { exact: true });
  await expectAppText(SEEDED_DOCS_ENTRY.title, { exact: true });
  await expectAppText(SEEDED_AUTH_DOCS_ENTRY.title, { exact: true });

  await clickAppRole("link", manageNavigationLabel, { exact: true });

  await expectAppPathname(navigationPath);
  await expectAppText(navigationT("treeTitle", { label: docsNavigationLabel }), { exact: true });
  await expectAppText(SEEDED_DOCS_ENTRY.categoryTitle, { exact: true });
});

test.runIf(CMS_ENABLED)("loads seeded CMS edit forms with existing entry metadata", async () => {
  await signInWithPassword({
    email: adminEmail,
    password,
    redirectPath: `/admin/cms/blog/${SEEDED_BLOG_ENTRY.id}`,
  });

  await expectAppPathname(`/admin/cms/blog/${SEEDED_BLOG_ENTRY.id}`);
  await expectAppText(cmsT("editItem", { name: blogLabels.singular }), { exact: true });
  await expectAppText(SEEDED_BLOG_ENTRY.title, { exact: true });
  await expectAppText(cmsT("basicInformation"), { exact: true });
  await expectAppText(cmsT("customFields"), { exact: true });
  await expectAppText(cmsT("content"), { exact: true });
  await expectAppSelectLabel({ name: cmsT("status"), label: cmsT("statusPublished") });
  await expectAppText(cmsT("tags"), { exact: true });
  await expectAppText(cmsT("entryInformation"), { exact: true });
  await expectAppText(cmsT("versionHistoryButton"));
  await expectAppLabelValue({
    label: cmsT("titleRequiredLabel"),
    value: SEEDED_BLOG_ENTRY.title,
  });
  // AntD's expand icon adds its state to the header button's accessible name.
  await clickAppRole("button", cmsT("basicInformation"), { exact: false });
  await expectAppLabelValue({
    label: cmsT("urlSlugRequired"),
    value: SEEDED_BLOG_ENTRY.slug,
  });

  await navigateAppFrame(`/admin/cms/docs/${SEEDED_DOCS_ENTRY.id}`);

  await expectAppPathname(`/admin/cms/docs/${SEEDED_DOCS_ENTRY.id}`);
  await expectAppText(cmsT("editItem", { name: docsLabels.singular }), { exact: true });
  await expectAppSelectLabel({ name: cmsT("status"), label: cmsT("statusPublished") });
  await expectAppText(cmsT("entryInformation"), { exact: true });
  await expectAppLabelValue({
    label: cmsT("titleRequiredLabel"),
    value: SEEDED_DOCS_ENTRY.title,
  });
  await clickAppRole("button", cmsT("basicInformation"), { exact: false });
  await expectAppLabelValue({
    label: cmsT("entrySlugRequired"),
    value: SEEDED_DOCS_ENTRY.slug,
  });
});

test.runIf(CMS_ENABLED)("saves a draft twice without transient feedback intercepting the action", async () => {
  const uniqueId = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const entryId = `cms_ent_e2e_save_${uniqueId}`;

  // A draft blog row: no public page, no navigation, and the oldest date, so no list shows it first.
  await queryLocalD1({
    sql: `
      insert into cms_entry (
        id, collection, title, content, fields, slug, seoDescription, status, createdBy,
        createdAt, updatedAt, updateCounter, locale
      )
      values (
        ${sqlStringLiteral(entryId)},
        ${sqlStringLiteral(BLOG_COLLECTION_SLUG)},
        'Save toast fixture',
        '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Body"}]}]}',
        '{}',
        ${sqlStringLiteral(`save-toast-${uniqueId}`)},
        'Save toast fixture',
        'draft',
        (select id from user where email = ${sqlStringLiteral(adminEmail)}),
        1,
        1,
        0,
        ${sqlStringLiteral(DEFAULT_LOCALE)}
      );
    `,
  });

  try {
    await signInWithPassword({
      email: adminEmail,
      password,
      redirectPath: `/admin/cms/${BLOG_COLLECTION_SLUG}/${entryId}`,
    });

    await clickAppRole("button", cmsT("saveDraft"), { exact: true });
    await expectAppToast(cmsT("entryUpdated"));
    await expectNoAppToast(cmsT("entryUpdating"));

    await clickAppRole("button", cmsT("saveDraft"), { exact: true });
    await expectAppToast(cmsT("entryUpdated"));
  } finally {
    await queryLocalD1({ sql: `delete from cms_entry where id = ${sqlStringLiteral(entryId)};` });
  }
});

test.runIf(CMS_ENABLED)("restores the collection filter range after opening an entry", async () => {
  const collectionPath = `/admin/cms/${BLOG_COLLECTION_SLUG}`;
  await signInWithPassword({
    email: adminEmail,
    password,
    redirectPath: `${collectionPath}?status=published&page=1&pageSize=20`,
    expectedPathname: collectionPath,
  });

  await expectAppText(SEEDED_BLOG_ENTRY.title, { exact: true });
  await clickAppRole("link", SEEDED_BLOG_ENTRY.title, { exact: true });
  await expectAppPathname(`${collectionPath}/${SEEDED_BLOG_ENTRY.id}`);
  await expectAppLabelValue({ label: cmsT("titleRequiredLabel"), value: SEEDED_BLOG_ENTRY.title });
  await clickAppRole("button", cmsT("cancel"), { exact: true });
  await expectAppPathname(collectionPath);
  const url = new URL(getAppCurrentUrl());
  expect(url.searchParams.get("status")).toBe("published");
  expect(url.searchParams.get("page")).toBe("1");
  expect(url.searchParams.get("pageSize")).toBe("20");
  await expectAppText(SEEDED_BLOG_ENTRY.title, { exact: true });
});

test.runIf(CMS_ENABLED)("keeps dirty input when link navigation is cancelled and continues the original link on confirmation", async () => {
  const entryPath = `/admin/cms/${BLOG_COLLECTION_SLUG}/${SEEDED_BLOG_ENTRY.id}`;
  const editedTitle = `${SEEDED_BLOG_ENTRY.title} ${Date.now()}`;
  await signInWithPassword({ email: adminEmail, password, redirectPath: entryPath });
  await fillAppLabel({ label: cmsT("titleRequiredLabel"), value: editedTitle });
  await clickAppRole("link", shellT("media"), { exact: true });
  await expectAppRole("dialog", cmsT("confirmTitle"), { exact: true });
  await clickAppRole("button", cmsT("cancel"), { exact: true, withinDialog: cmsT("confirmTitle") });
  await expectAppPathname(entryPath);
  await expectAppLabelValue({ label: cmsT("titleRequiredLabel"), value: editedTitle });
  await clickAppRole("link", shellT("media"), { exact: true });
  await clickAppRole("button", cmsT("leaveEditor"), { exact: true, withinDialog: cmsT("confirmTitle") });
  await expectAppPathname("/admin/cms/media");
  await expectAppText(mediaT("uploadedMedia"), { exact: true });
});

test.runIf(CMS_ENABLED)("loads CMS tags, media, and docs navigation admin screens", async () => {
  await signInWithPassword({
    email: adminEmail,
    password,
    redirectPath: "/admin/cms/tags",
  });

  await expectAppPathname("/admin/cms/tags");
  await expectAppText(cmsT("tags"), { exact: true });
  await expectAppText(cmsT("createTag"), { exact: true });
  await expectAppText(SEEDED_BLOG_ENTRY.tagNames[0], { exact: true });
  await expectAppText(SEEDED_BLOG_TAG.name, { exact: true });

  await navigateAppFrame("/admin/cms/media");

  await expectAppPathname("/admin/cms/media");
  await expectAppText(cmsT("mediaLibrary"), { exact: true });
  await expectAppText(mediaT("uploadedMedia"), { exact: true });
  // Other browser journeys can upload media while this list is open.
  await expectAppRole("columnheader", mediaT("fileName"), { exact: true });
  await expectAppRole("columnheader", mediaT("usage"), { exact: true });

  await navigateAppFrame("/admin/cms/navigation/docs");

  await expectAppPathname("/admin/cms/navigation/docs");
  await expectAppText(docsNavigationLabel, { exact: true });
  await expectAppText(navigationT("treeTitle", { label: docsNavigationLabel }), { exact: true });
  await expectAppText(navigationT("addGroup"), { exact: true });
  await expectAppText(navigationT("addPage"), { exact: true });
  await expectAppText(navigationT("save"), { exact: true });
  await expectAppText(SEEDED_DOCS_ENTRY.categoryTitle, { exact: true });
  // The editor selects the first node on load, so the detail panel renders its tabs.
  await expectAppText(panelT("style"), { exact: true });
});

test.runIf(CMS_ENABLED)("lets admins open the navigation icon picker", async () => {
  await signInWithPassword({
    email: adminEmail,
    password,
    redirectPath: "/admin/cms/navigation/docs",
  });

  await expectAppPathname("/admin/cms/navigation/docs");

  // The editor selects the first node on load, so the panel header already offers the icon button.
  await expectAppText(panelT("style"), { exact: true });

  await clickAppRole("button", panelT("changeIcon"), { exact: true });

  // Copy from inside the lazy chunk, so reaching it proves the dynamic import resolved.
  await expectAppText(iconT("title"), { exact: true });
  await expectAppText(iconT("searchHint"), { exact: true });
});
