/** @aiPurpose Execute the native media search condition against SQLite with complete filenames and literal text. */
import { DatabaseSync } from "node:sqlite";
import { SQLiteDialect } from "drizzle-orm/sqlite-core";
import { afterAll, describe, expect, test, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { getCmsMediaSearchCondition } = await import("./media-search");
const dialect = new SQLiteDialect();
const db = new DatabaseSync(":memory:");
const fullName = "cms-acceptance-good-12345678-1234-1234-1234-123456789012.png";
db.exec('CREATE TABLE cms_media ("fileName" TEXT NOT NULL, alt TEXT)');
const insert = db.prepare("INSERT INTO cms_media VALUES (?, ?)");
insert.run(fullName, null);
insert.run("literal_100%.png", "Editor's cover 图片");
insert.run("literalX100Z.png", "Another cover");
afterAll(() => db.close());

describe("CMS media literal search", () => {
  test.each([
    { search: fullName, expected: [fullName] },
    { search: `  ${fullName.toUpperCase()}  `, expected: [fullName] },
    { search: "_100%", expected: ["literal_100%.png"] },
    { search: "Editor's", expected: ["literal_100%.png"] },
    { search: "图片", expected: ["literal_100%.png"] },
    { search: "COVER", expected: ["literalX100Z.png", "literal_100%.png"] },
    { search: "absent", expected: [] },
    { search: "   ", expected: [fullName, "literalX100Z.png", "literal_100%.png"] },
    { search: undefined, expected: [fullName, "literalX100Z.png", "literal_100%.png"] },
  ])("finds $search using stored names and alt text", ({ search, expected }) => {
    const condition = getCmsMediaSearchCondition({ search });
    const compiled = condition ? dialect.sqlToQuery(condition) : undefined;
    const parameters = (compiled?.params ?? []).map((value) => {
      if (typeof value !== "string") {
        throw new Error("Media search must bind its literal string");
      }
      return value;
    });
    const rows = db.prepare(`SELECT fileName FROM cms_media ${compiled ? `WHERE ${compiled.sql}` : ""} ORDER BY fileName`).all(...parameters);
    expect(rows.map((row) => row.fileName)).toEqual(expected);
  });
});
