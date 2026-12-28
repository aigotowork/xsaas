/// <reference types="@cloudflare/vitest-plugin/types" />
/** @aiPurpose Verify normal media picker search boundaries against real D1 with owned synthetic rows. */

import { and, eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { CMS_ENABLED } from "@xsaas/app/config/cms.ts";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { cmsMediaTable, userTable } from "@xsaas/app/db/schema.ts";
import { getCmsMediaSearchCondition } from "@xsaas/saas-server/modules/cms/repository/media-search.ts";

const db = getDB();
let authorId: string;
let fullName: string;

describe.skipIf(!CMS_ENABLED)("CMS media search with real D1", () => {
  beforeEach(async () => {
    const [author] = await db.insert(userTable).values({ email: `cms-media-search-${crypto.randomUUID()}@example.com` }).returning();
    authorId = author.id;
    fullName = `cms-acceptance-good-${crypto.randomUUID()}.png`;
    await db.insert(cmsMediaTable).values([
      { fileName: fullName, alt: null, bucketKey: `synthetic-search/${crypto.randomUUID()}`, mimeType: "image/png", sizeInBytes: 1, uploadedBy: authorId },
      { fileName: "literal_100%.png", alt: "Editor's cover 图片", bucketKey: `synthetic-search/${crypto.randomUUID()}`, mimeType: "image/png", sizeInBytes: 1, uploadedBy: authorId },
      { fileName: "literalX100Z.png", alt: null, bucketKey: `synthetic-search/${crypto.randomUUID()}`, mimeType: "image/png", sizeInBytes: 1, uploadedBy: authorId },
    ]);
  });

  afterEach(async () => {
    await db.delete(cmsMediaTable).where(eq(cmsMediaTable.uploadedBy, authorId));
    await db.delete(userTable).where(eq(userTable.id, authorId));
  });

  test("finds a complete uploaded filename and preserves its stored spelling", async () => {
    expect(await findOwnedMedia(`  ${fullName.toUpperCase()}  `)).toEqual([fullName]);
  });

  test("treats percent, underscore, apostrophes and Unicode as literal text", async () => {
    for (const search of ["_100%", "Editor's", "图片"]) {
      expect(await findOwnedMedia(search)).toEqual(["literal_100%.png"]);
    }
    expect(await findOwnedMedia("absent")).toEqual([]);
  });

  test("blank search includes rows with null alt text", async () => {
    expect(await findOwnedMedia("   ")).toEqual([fullName, "literalX100Z.png", "literal_100%.png"]);
  });
});

async function findOwnedMedia(search: string) {
  const rows = await db.select({ fileName: cmsMediaTable.fileName }).from(cmsMediaTable)
    .where(and(eq(cmsMediaTable.uploadedBy, authorId), getCmsMediaSearchCondition({ search })))
    .orderBy(cmsMediaTable.fileName);
  return rows.map((row) => row.fileName);
}
