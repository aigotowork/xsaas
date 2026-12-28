/** @aiPurpose Keep object presence and rich native values across the actual JSON and multipart RPC codecs. */
import { STANDARD_RPC_JSON_SERIALIZER_BUILT_IN_TYPES, StandardRPCJsonSerializer, StandardRPCSerializer } from "@orpc/client/standard";
import { expect, test } from "vitest";
import { browserRpcSerialization } from "./browser-rpc-serialization";
import { z } from "./validation";

test("explicit undefined object keys survive JSON while absent keys remain absent", () => {
  const encoder = new StandardRPCSerializer(new StandardRPCJsonSerializer(browserRpcSerialization));
  const nativeDecoder = new StandardRPCSerializer(new StandardRPCJsonSerializer());
  const input = { present: undefined, nested: { present: undefined, items: [undefined, { present: undefined }] } };
  const result = nativeDecoder.deserialize(JSON.parse(JSON.stringify(encoder.serialize(input))));

  expect(result).toStrictEqual(input);
  expect(result).toHaveProperty("present", undefined);
  expect(result).not.toHaveProperty("absent");
  expect(result).toHaveProperty(["nested", "present"], undefined);
  expect(result).not.toHaveProperty(["nested", "absent"]);
  expect(result).toHaveProperty(["nested", "items", 0], undefined);
  expect(result).toHaveProperty(["nested", "items", 1, "present"], undefined);
});

test("native multipart retains nested undefined objects and arrays with File, Map, Set and Date", async () => {
  const codec = new StandardRPCSerializer(new StandardRPCJsonSerializer(browserRpcSerialization));
  const bytes = new Uint8Array([0xff, 0x00, 0x80, 0xd8]);
  const file = new File([bytes], "opaque.bin", { type: "application/octet-stream" });
  const input = {
    present: undefined,
    date: new Date("2026-01-02T03:04:05.000Z"),
    items: [undefined, { present: undefined, file }],
    values: new Map([["one", { present: undefined, set: new Set([undefined, { present: undefined }]) }]]),
    file,
  };
  const serialized = codec.serialize(input);
  if (!(serialized instanceof FormData)) {
    throw new Error("Native file values must use multipart.");
  }
  const request = new Request("https://transport.example.test/codec", { method: "POST", body: serialized });
  const multipart = await request.formData();
  const result = codec.deserialize(multipart);
  const decodedFiles = z.object({
    file: z.file(),
    items: z.tuple([z.undefined(), z.object({ file: z.file() })]),
  }).parse(result);

  // Multipart reconstructs File timestamps; compare their material wire values separately below.
  expect(result).toStrictEqual({
    ...input,
    file: decodedFiles.file,
    items: [undefined, { present: undefined, file: decodedFiles.items[1].file }],
  });
  expect(result).toHaveProperty("present", undefined);
  expect(result).not.toHaveProperty("absent");
  expect(result).toHaveProperty(["items", 1, "present"], undefined);
  const files = [decodedFiles.file, decodedFiles.items[1].file];
  expect(Array.from(multipart.values()).filter((part) => part instanceof File)).toHaveLength(2);
  for (const part of files) {
    expect(part.name).toBe(file.name);
    expect(part.type).toBe(file.type);
    expect(part.size).toBe(file.size);
    expect(await part.arrayBuffer()).toEqual(bytes.buffer);
    expect(Number.isFinite(part.lastModified)).toBe(true);
  }
});

test.each([false, 1, "private-invalid-undefined", {}, []])("undefined metadata rejects non-null wire values: %j", (value) => {
  const codec = new StandardRPCSerializer(new StandardRPCJsonSerializer(browserRpcSerialization));
  expect(() => codec.deserialize({ json: { present: value }, meta: [[STANDARD_RPC_JSON_SERIALIZER_BUILT_IN_TYPES.UNDEFINED, "present"]] })).toThrow(TypeError);
});
