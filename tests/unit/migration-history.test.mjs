import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";

const root = fileURLToPath(new URL("../../", import.meta.url));
const history = JSON.parse(readFileSync(new URL("../fixtures/starter-migration-history.json", import.meta.url), "utf8"));

test("every existing SQL migration and snapshot retains its pre-relocation Git object identity", () => {
  expect(Object.keys(history.blobs).length).toBeGreaterThan(0);
  for (const [filename, expected] of Object.entries(history.blobs)) {
    const bytes = readFileSync(join(root, history.root, filename));
    const actual = createHash("sha1").update(`blob ${bytes.byteLength}\0`).update(bytes).digest("hex");
    expect({ filename, blob: actual }).toEqual({ filename, blob: expected });
  }
});
