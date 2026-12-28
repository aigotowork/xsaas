import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { verifyArchive } from "./build.mjs";

it("rejects altered source before extraction or build", () => {
  const archive = Buffer.from("pinned source archive");
  const expected = createHash("sha256").update(archive).digest("hex");
  expect(() => verifyArchive({ archive, expected })).not.toThrow();
  expect(() => verifyArchive({ archive: Buffer.from("altered source archive"), expected })).toThrow("pinned SHA256");
});
