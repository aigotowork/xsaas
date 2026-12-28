/** @aiPurpose Cover localized admin browsing and client controls without saving product changes. */
import { test } from "vitest";

import { cmsConfig, cmsNavigationKeys } from "@xsaas/app/config/cms-collections.ts";
import { ADMIN_TEAMS_PATH, ADMIN_USERS_PATH } from "@xsaas/app/config/constants.ts";
import { ENABLED_LOCALES } from "@xsaas/app/config/i18n/config.ts";
import { localizedPathname } from "@xsaas/i18n/localized-pathname.ts";
import { loadCatalog } from "@xsaas/i18n/message-catalogs.ts";
import { getTranslator } from "@xsaas/i18n/translator.ts";
import { BLOG_COLLECTION_SLUG } from "@xsaas/saas-server/modules/content/blog-base-path.ts";
import { localizedCmsLabel } from "@xsaas/saas-server/modules/cms/configuration/localized-label.ts";
import { clickAppRole, expectAppLabelValue, expectAppPathname, expectAppPathnameStartsWith, expectAppRole, expectAppSelectLabel, expectAppText, expectAppTextOneOf, fillAppPlaceholder, navigateAppFrame, setAppTableColumnVisibility } from "./app-frame";
import { SEEDED_ADMIN_EMAIL, SEEDED_USER_PASSWORD, signInWithPassword } from "./auth-helpers";
import { scaleE2ETimeout } from "./e2e-environment.mjs";
import { SEEDED_BLOG_ENTRY, SEEDED_BLOG_TAG } from "./seed-fixtures";

const browseTimeoutMs = scaleE2ETimeout(60_000);

test.each(ENABLED_LOCALES)("localizes user and team administration in %s", async (locale) => {
  const messages = await loadCatalog(locale);
  const { Users: users, Teams: teams } = messages.Client.Admin;
  const table = messages.Client.DataTable;
  const usersPath = localizedPathname({ pathname: "/admin", locale });

  await signInWithPassword({
    email: SEEDED_ADMIN_EMAIL,
    password: SEEDED_USER_PASSWORD,
    redirectPath: "/admin",
  });

  await navigateAppFrame(usersPath);
  await expectAppPathname(usersPath);
  await expectAppRole("heading", users.title, { exact: true });
  await expectAppRole("columnheader", users.email, { exact: true });
  await expectAppRole("columnheader", users.columnRole, { exact: true });
  await expectAppRole("columnheader", users.status, { exact: true });
  await expectAppRole("columnheader", users.lastActive, { exact: true });
  await expectAppRole("checkbox", users.bannedOnly, { exact: true });

  await clickAppRole("button", table.columns, { exact: true });
  await expectAppRole("treeitem", users.lastActive);
  await expectAppRole("treeitem", users.listActions);
  await setAppTableColumnVisibility({ column: users.lastActive, visible: false });
  await clickAppRole("button", table.columns, { exact: true });

  await clickAppRole("button", table.columns, { exact: true });
  await setAppTableColumnVisibility({ column: users.lastActive, visible: true });
  await clickAppRole("button", table.columns, { exact: true });
  await expectAppRole("columnheader", users.lastActive, { exact: true });

  await fillAppPlaceholder(users.filterEmails, SEEDED_ADMIN_EMAIL);
  await expectAppRole("link", SEEDED_ADMIN_EMAIL, { exact: true });
  await clickAppRole("link", SEEDED_ADMIN_EMAIL, { exact: true });
  await expectAppPathnameStartsWith(localizedPathname({ pathname: `${ADMIN_USERS_PATH}/`, locale }));
  await expectAppText(users.contactInformation, { exact: true });
  await expectAppText(users.accountDetails, { exact: true });
  await expectAppText(users.firstName, { exact: true });
  await expectAppText(users.lastName, { exact: true });
  await expectAppText(users.suspensionTitle, { exact: true });
  await expectAppText(SEEDED_ADMIN_EMAIL, { exact: true });

  const teamsPath = localizedPathname({ pathname: ADMIN_TEAMS_PATH, locale });
  await navigateAppFrame(teamsPath);
  await expectAppPathname(teamsPath);
  await expectAppRole("heading", teams.title, { exact: true });
  await expectAppText(teams.description, { exact: true });
  await expectAppRole("columnheader", teams.columnTeam, { exact: true });
  await expectAppRole("columnheader", teams.columnMembers, { exact: true });
  await expectAppRole("columnheader", teams.columnPlan, { exact: true });
  await expectAppRole("columnheader", teams.columnCreated, { exact: true });
  await clickAppRole("button", table.columns, { exact: true });
  await expectAppRole("treeitem", teams.columnMembers);
  await expectAppRole("treeitem", teams.columnAction);
  await setAppTableColumnVisibility({ column: teams.columnMembers, visible: false });
  await setAppTableColumnVisibility({ column: teams.columnMembers, visible: true });
  await clickAppRole("button", table.columns, { exact: true });
}, browseTimeoutMs);

test.each(ENABLED_LOCALES)("localizes CMS tools, editor dialogs, and empty-form errors in %s", async (locale) => {
  const [messages, cmsT, labelsT] = await Promise.all([
    loadCatalog(locale),
    getTranslator({ locale, namespace: "Client.Admin.Cms" }),
    getTranslator({ locale, namespace: "Client.Admin.CmsLabels" }),
  ]);
  const { Cms: cms, CmsTools: tools, Editor: editor } = messages.Client.Admin;
  const blog = cmsConfig.collections[BLOG_COLLECTION_SLUG];
  const blogSingular = localizedCmsLabel({ label: blog.labels.singular, translate: labelsT });
  const blogPlural = localizedCmsLabel({ label: blog.labels.plural, translate: labelsT });
  const cmsPath = localizedPathname({ pathname: "/admin/cms", locale });

  await signInWithPassword({
    email: SEEDED_ADMIN_EMAIL,
    password: SEEDED_USER_PASSWORD,
    redirectPath: "/admin/cms",
  });

  await navigateAppFrame(cmsPath);
  await expectAppPathname(cmsPath);
  await expectAppRole("heading", cms.homeTitle, { exact: true });
  await expectAppText(blogPlural, { exact: true });
  await expectAppText(cms.mediaDescription, { exact: true });
  await expectAppRole("link", cms.manageTags, { exact: true });

  const blogPath = localizedPathname({ pathname: `/admin/cms/${BLOG_COLLECTION_SLUG}`, locale });
  await navigateAppFrame(blogPath);
  await expectAppPathname(blogPath);
  await expectAppRole("heading", blogPlural, { exact: true });
  await expectAppSelectLabel({ name: cms.filterStatus, label: cms.all });
  await expectAppRole("link", cmsT("createItem", { name: blogSingular }), { exact: true });
  await expectAppText(SEEDED_BLOG_ENTRY.title, { exact: true });

  const tagsPath = localizedPathname({ pathname: "/admin/cms/tags", locale });
  await navigateAppFrame(tagsPath);
  await expectAppPathname(tagsPath);
  await expectAppRole("heading", cms.tags, { exact: true });
  await expectAppRole("link", cms.createTag, { exact: true });
  await expectAppRole("columnheader", cms.name, { exact: true });
  await expectAppRole("columnheader", cms.slug, { exact: true });
  await expectAppText(SEEDED_BLOG_TAG.name, { exact: true });

  const mediaPath = localizedPathname({ pathname: "/admin/cms/media", locale });
  await navigateAppFrame(mediaPath);
  await expectAppPathname(mediaPath);
  await expectAppRole("heading", tools.Media.title, { exact: true });
  await expectAppText(tools.Media.uploadedMedia, { exact: true });
  await expectAppText(tools.Media.uploadedDescription, { exact: true });
  // Other specs can temporarily add media, so accept either successfully loaded presentation.
  await expectAppTextOneOf([tools.Media.emptyTitle, tools.Media.fileName]);

  const navigationKey = cmsNavigationKeys[0];
  const navigation = cmsConfig.navigations[navigationKey];
  const navigationLabel = localizedCmsLabel({ label: navigation.label, translate: labelsT });
  const navigationPath = localizedPathname({ pathname: `/admin/cms/navigation/${navigationKey}`, locale });
  await navigateAppFrame(navigationPath);
  await expectAppPathname(navigationPath);
  await expectAppRole("heading", navigationLabel, { exact: true });
  await expectAppRole("button", tools.Navigation.addGroup, { exact: true });
  await expectAppRole("button", tools.Navigation.addPage, { exact: true });
  await expectAppRole("button", tools.Navigation.save, { exact: true });
  await clickAppRole("tab", tools.Panel.style, { exact: true });
  await expectAppText(tools.Panel.iconColor, { exact: true });
  await clickAppRole("button", tools.Panel.changeIcon, { exact: true });
  await expectAppRole("dialog", tools.IconPicker.title, { exact: true });
  await expectAppText(tools.IconPicker.searchHint, { exact: true });
  await expectAppRole("button", tools.IconPicker.uploadSvg, { exact: true });

  const newEntryPath = localizedPathname({ pathname: `/admin/cms/${BLOG_COLLECTION_SLUG}/new`, locale });
  await navigateAppFrame(newEntryPath);
  await expectAppPathname(newEntryPath);
  await expectAppRole("heading", cmsT("createItem", { name: blogSingular }), { exact: true });
  await expectAppLabelValue({ label: cms.titleRequiredLabel, value: "" });
  await clickAppRole("button", cms.saveDraft, { exact: true });
  await expectAppText(messages.Client.Validation.titleRequired, { exact: true });
  await expectAppText(messages.Client.Validation.slugRequired, { exact: true });
  await expectAppLabelValue({ label: cms.urlSlugRequired, value: "" });
  await expectAppPathname(newEntryPath);

  await expectAppRole("button", editor.bold, { exact: true });
  await expectAppRole("button", editor.italic, { exact: true });
  await expectAppRole("button", editor.formatHeading, { exact: true });
  await expectAppRole("button", editor.addImage, { exact: true });
  await clickAppRole("button", editor.link, { exact: true });
  await expectAppText(editor.link, { exact: true });
  await fillAppPlaceholder(editor.pasteLink, "");
  await expectAppRole("button", editor.applyLink, { exact: true });
  await expectAppRole("button", editor.removeLink, { exact: true });
}, browseTimeoutMs);
