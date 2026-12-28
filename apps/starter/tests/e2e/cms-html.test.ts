import { randomUUID } from "node:crypto";
import type { JSONContent } from "@tiptap/core";
import { expect, test } from "vitest";
import { CMS_IMAGES_API_ROUTE, CMS_IMAGES_BASE_PATH } from "@xsaas/app/config/constants.ts";
import { CMS_IMAGE_QUALITY, IMAGE_DEVICE_SIZES } from "@xsaas/app/config/constants/images.ts";
import { ALERT_BLOCK_NODE_NAME } from "@xsaas/saas-server/modules/cms/policy/cms-content-nodes.ts";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { CMS_ENABLED } from "@xsaas/app/config/cms.ts";
import { getTranslator } from "@xsaas/i18n/translator.ts";
import { clickAppRole, expectAppToast, fetchAppPath, fillAppLabel } from "./app-frame";
import { createVerifiedUserInLocalD1, SEEDED_USER_PASSWORD, signInWithPassword } from "./auth-helpers";
import { queryLocalD1, sqlStringLiteral } from "./local-wrangler-state";

async function withCmsEntry({ content, run }: {
  content: JSONContent;
  run: (entry: { id: string; slug: string; email: string }) => Promise<void>;
}) {
  const id = randomUUID();
  const slug = `html-${id}`;
  const email = `${id}@example.com`;
  await createVerifiedUserInLocalD1({ email, role: "admin" });
  let runFailed = false;
  let runError: unknown;
  try {
    await queryLocalD1({ sql: `
      insert into cms_entry (id, createdAt, updatedAt, collection, title, content, fields, slug, status, createdBy, locale)
      select ${sqlStringLiteral(id)}, 1, 1, 'blog', 'CMS HTML check', ${sqlStringLiteral(JSON.stringify(content))}, '{}',
        ${sqlStringLiteral(slug)}, 'published', id, ${sqlStringLiteral(DEFAULT_LOCALE)} from user where email = ${sqlStringLiteral(email)};
    ` });
    await run({ id, slug, email });
  } catch (error) {
    runFailed = true;
    runError = error;
    throw error;
  } finally {
    try {
      await queryLocalD1({ sql: `delete from cms_entry where id = ${sqlStringLiteral(id)};` });
      await deleteCmsHtmlFixtureUser(email);
    } catch (cleanupError) {
      if (runFailed) {
        throw new AggregateError([runError, cleanupError], "CMS HTML scenario and fixture cleanup failed", { cause: cleanupError });
      }
      throw cleanupError;
    }
  }
}

async function deleteCmsHtmlFixtureUser(email: string): Promise<void> {
  try {
    // Session reads provision personal teams; keep the exact owned graph deletion in one native request.
    await queryLocalD1({ sql: `
      delete from team_membership where teamId in (
        select id from team where personalOwnerId in (select id from user where email = ${sqlStringLiteral(email)})
      );
      delete from team where personalOwnerId in (select id from user where email = ${sqlStringLiteral(email)});
      delete from user where email = ${sqlStringLiteral(email)};
    ` });
  } catch (error) {
    if (error instanceof Error && error.message.includes("SQLITE_CONSTRAINT_FOREIGNKEY")) {
      try {
        // Count only restrictive user references; cascades and SET NULL cannot explain this refusal.
        const counts = await queryLocalD1({ sql: `
          with fixture_user as (select id from user where email = ${sqlStringLiteral(email)})
          select json_object(
            'cms_entry.createdBy', (select count(*) from cms_entry where createdBy in fixture_user),
            'cms_entry_version.createdBy', (select count(*) from cms_entry_version where createdBy in fixture_user),
            'cms_media.uploadedBy', (select count(*) from cms_media where uploadedBy in fixture_user),
            'cms_tag.createdBy', (select count(*) from cms_tag where createdBy in fixture_user),
            'team_membership.userId', (select count(*) from team_membership where userId in fixture_user),
            'team_membership.invitedBy', (select count(*) from team_membership where invitedBy in fixture_user),
            'team_invitation.invitedBy', (select count(*) from team_invitation where invitedBy in fixture_user),
            'team_invitation.acceptedBy', (select count(*) from team_invitation where acceptedBy in fixture_user),
            'team_trial_reservation.userId', (select count(*) from team_trial_reservation where userId in fixture_user),
            'api_key.userId', (select count(*) from api_key where userId in fixture_user),
            'oauth_app.ownerUserId', (select count(*) from oauth_app where ownerUserId in fixture_user),
            'passkey_credential.userId', (select count(*) from passkey_credential where userId in fixture_user),
            'user_ban_event.userId', (select count(*) from user_ban_event where userId in fixture_user)
          );
        ` });
        console.info("[CMS HTML fixture restrictive FK counts]", counts);
      } catch {
        console.info("[CMS HTML fixture restrictive FK counts] unavailable");
      }
    }
    throw error;
  }
}

test.runIf(CMS_ENABLED)("renders CMS images, alerts, and code on cold and cached requests", async () => {
  const src = `${CMS_IMAGES_API_ROUTE}/${CMS_IMAGES_BASE_PATH}/blog/${randomUUID()}.png`;
  await withCmsEntry({
    content: { type: "doc", content: [
      { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "CMS HTML check" }] },
      { type: "paragraph", content: [{ type: "text", text: "A cached description." }] },
      { type: "image", attrs: { src, alt: "CMS image", width: 800, height: 400 } },
      { type: "codeBlock", attrs: { language: "javascript" }, content: [{ type: "text", text: "const ready = true;" }] },
      { type: ALERT_BLOCK_NODE_NAME, attrs: { title: "Alert check", body: "First line\nSecond line", variant: "warning" } },
    ] },
    run: async ({ slug }) => {
      for (let request = 0; request < 2; request++) {
        const response = await fetchAppPath(`/blog/${slug}`);
        expect(response.status).toBe(200);
        const html = await response.text();
        expect(html).toContain('id="cms-html-check"');
        expect(html).toContain('loading="lazy"');
        expect(html).toContain('decoding="async"');
        expect(html).toContain('srcset="');
        expect(html).toContain(encodeURIComponent(src));
        expect(html).toContain(`q=${CMS_IMAGE_QUALITY}`);
        expect(html).toContain(`${IMAGE_DEVICE_SIZES[0]}w`);
        expect(html).toContain("hljs-keyword");
        expect(html).toContain('data-type="alert-block"');
        expect(html).toContain('data-variant="warning"');
        expect(html).toContain("First line\nSecond line");
        expect(html).not.toContain("contenteditable");
      }
    },
  });
});

test.runIf(CMS_ENABLED)("edits the shared alert view and refreshes the cached public output", async () => {
  await withCmsEntry({
    content: { type: "doc", content: [
      { type: ALERT_BLOCK_NODE_NAME, attrs: { title: "Original title", body: "Original body", variant: "info" } },
    ] },
    run: async ({ id, slug, email }) => {
      expect(await (await fetchAppPath(`/blog/${slug}`)).text()).toContain("Original body");
      await signInWithPassword({ email, password: SEEDED_USER_PASSWORD, redirectPath: `/admin/cms/blog/${id}` });
      await clickAppRole("checkbox", "Auto-translate with AI", { exact: true });
      await fillAppLabel({ label: "Alert title", value: "Updated <title>" });
      await fillAppLabel({ label: "Alert body", value: "Updated first line\nUpdated second line" });
      const cms = await getTranslator({ locale: DEFAULT_LOCALE, namespace: "Client.Admin.Cms" });
      await clickAppRole("button", cms("publishEntry"), { exact: true });
      await expectAppToast("Entry updated successfully");
      const response = await fetchAppPath(`/blog/${slug}`);
      expect(response.status).toBe(200);
      const html = await response.text();
      expect(html).toContain("Updated &lt;title&gt;");
      expect(html).toContain("Updated first line\nUpdated second line");
      expect(html).not.toContain("Original body");
    },
  });
});
