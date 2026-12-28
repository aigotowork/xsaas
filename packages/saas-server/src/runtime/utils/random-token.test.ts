import { describe, expect, test, vi } from "vitest";

import { createBase64UrlToken, createHexId, createRandomId, createRandomUuid, hashToken } from "@xsaas/saas-server/runtime/utils/random-token.ts";

describe("random token utilities", () => {
  test("creates URL-safe tokens with Web Crypto", () => {
    const getRandomValues = vi.spyOn(globalThis.crypto, "getRandomValues");

    const token = createBase64UrlToken(32);

    expect(getRandomValues).toHaveBeenCalled();
    expect(token).toHaveLength(43);
    expect(token).toMatch(/^[A-Za-z0-9_-]+$/);
  });

  test("creates 144-bit opaque IDs", () => {
    const id = createRandomId();

    expect(id).toHaveLength(24);
    expect(id).toMatch(/^[A-Za-z0-9_-]+$/);
  });

  test("creates command IDs where HTTP browsers expose getRandomValues without randomUUID", () => {
    const cryptoWithUuid = globalThis.crypto;
    vi.stubGlobal("crypto", { getRandomValues: cryptoWithUuid.getRandomValues.bind(cryptoWithUuid) });
    try {
      const first = createRandomId();
      const second = createRandomId();

      expect(first).toMatch(/^[A-Za-z0-9_-]{24}$/);
      expect(second).not.toBe(first);
      const firstUuid = createRandomUuid();
      expect(firstUuid).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
      expect(createRandomUuid()).not.toBe(firstUuid);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  test("sets UUID version and variant bits without changing other random bits", () => {
    const random = vi.spyOn(globalThis.crypto, "getRandomValues").mockImplementationOnce((bytes) => {
      (bytes as Uint8Array).fill(0xff);
      return bytes;
    });
    try {
      expect(createRandomUuid()).toBe("ffffffff-ffff-4fff-bfff-ffffffffffff");
    } finally {
      random.mockRestore();
    }
  });

  test("creates lowercase-hex IDs of the requested byte length", () => {
    const getRandomValues = vi.spyOn(globalThis.crypto, "getRandomValues");

    const id = createHexId(3);

    expect(getRandomValues).toHaveBeenCalled();
    expect(id).toHaveLength(6);
    expect(id).toMatch(/^[a-f0-9]+$/);
  });

  test("hashes bearer tokens to stable SHA-256 digests", async () => {
    await expect(hashToken("raw-bearer-token")).resolves.toBe(
      "bd835450997dfc19d3b9a9c19e971dd15d951285acef0f7dd452916e26c8a863",
    );
  });
});
