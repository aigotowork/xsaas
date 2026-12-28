import { mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseEnv } from "node:util";

import { afterEach, describe, expect, test, vi } from "vitest";

import { upsertEnvVars } from "./env-file.mjs";

vi.mock("node:fs", async (importOriginal) => {
  const original = await importOriginal();
  return { ...original, renameSync: vi.fn(original.renameSync) };
});

const directories = [];

function fixture() {
  const directory = mkdtempSync(join(tmpdir(), "setup-env-test-"));
  directories.push(directory);
  return { directory, filePath: join(directory, ".env") };
}

afterEach(() => {
  for (const directory of directories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

describe("private env-file updates", () => {
  test("preserves unrelated values/comments and replaces duplicate assigned keys once", () => {
    const { filePath, directory } = fixture();
    writeFileSync(filePath, '# before\r\nexport TOKEN = old # keep note\r\nUNRELATED="a#b"\r\nTOKEN=stale # duplicate note\r\n# after\r\n');
    const result = upsertEnvVars({ filePath, entries: [["TOKEN", "new # value"], ["NEW", "added"]] });
    const content = readFileSync(filePath, "utf8");

    expect(parseEnv(content)).toEqual({ TOKEN: "new # value", UNRELATED: "a#b", NEW: "added" });
    expect(content).toContain('# before\r\nexport TOKEN = \'new # value\' # keep note\r\nUNRELATED="a#b"\r\n');
    expect(content).toContain("# duplicate note\r\n# after\r\n");
    expect(content.match(/^(?:export )?TOKEN\s*=/gm)).toHaveLength(1);
    expect(result).toEqual({ updated: ["TOKEN"], appended: ["NEW"] });
    expect(statSync(filePath).mode & 0o777).toBe(0o600);
    expect(readdirSync(directory)).toEqual([".env"]);
  });

  test("roundtrips whitespace, quotes, literal backslashes, hashes, and multiline secrets", () => {
    const { filePath } = fixture();
    const values = {
      EMPTY: "",
      SPACES: "  a b  ",
      HASH: "value#not a comment",
      SINGLE: "it's a secret",
      DOUBLE: 'a"b',
      BOTH: `both'"quotes`,
      BACKSLASH: String.raw`literal\ntext\end`,
      MULTILINE: "private\nTOKEN=embedded\nmaterial",
      MIXED: "first' line\nsecond\" line",
      TICKS: "some `text`\nmore text",
    };
    upsertEnvVars({ filePath, entries: Object.entries(values) });
    expect(parseEnv(readFileSync(filePath, "utf8"))).toEqual(values);
    upsertEnvVars({ filePath, entries: [["MULTILINE", "replaced\nvalue"]] });
    expect(parseEnv(readFileSync(filePath, "utf8"))).toEqual({ ...values, MULTILINE: "replaced\nvalue" });
  });

  test("repeated updates are stable, including duplicate input entries", () => {
    const { filePath } = fixture();
    const entries = [["KEY", "first"], ["KEY", "last"], ["OTHER", "value"]];
    expect(upsertEnvVars({ filePath, entries })).toEqual({ updated: [], appended: ["KEY", "OTHER"] });
    const content = readFileSync(filePath, "utf8");
    expect(upsertEnvVars({ filePath, entries })).toEqual({ updated: ["KEY", "OTHER"], appended: [] });
    expect(readFileSync(filePath, "utf8")).toBe(content);
    expect(parseEnv(content)).toEqual({ KEY: "last", OTHER: "value" });
  });

  test("rejects unsupported multiline quoting before replacing the existing file", () => {
    const { filePath, directory } = fixture();
    writeFileSync(filePath, "KEEP=unchanged\n");
    expect(() => upsertEnvVars({ filePath, entries: [["SECRET", "'\"`\n#secret"]] })).toThrow("cannot roundtrip");
    expect(readFileSync(filePath, "utf8")).toBe("KEEP=unchanged\n");
    expect(readdirSync(directory)).toEqual([".env"]);
  });

  test("cleans the temporary file when atomic replacement fails", () => {
    const { filePath, directory } = fixture();
    writeFileSync(filePath, "KEEP=unchanged\n");
    vi.mocked(renameSync).mockImplementationOnce(() => {
      throw new Error("Injected replacement failure");
    });
    expect(() => upsertEnvVars({ filePath, entries: [["KEY", "value"]] })).toThrow("Injected replacement failure");
    expect(readdirSync(directory)).toEqual([".env"]);
    expect(readFileSync(filePath, "utf8")).toBe("KEEP=unchanged\n");
  });

  test("rejects assignment injection without changing existing contents", () => {
    const { filePath } = fixture();
    writeFileSync(filePath, "KEEP=unchanged\n");
    expect(() => upsertEnvVars({ filePath, entries: [["BAD\nINJECTED", "value"]] })).toThrow("valid variable names");
    expect(readFileSync(filePath, "utf8")).toBe("KEEP=unchanged\n");
  });
});
