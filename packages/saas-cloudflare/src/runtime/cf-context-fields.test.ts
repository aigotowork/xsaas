/** @aiPurpose Preserve the metadata codec and whitelist independently of any framework request runtime. */
import { expect, test } from "vitest";
import { encodeCfHeaderValue, readCloudflareRequestContext } from "./cf-context-fields.ts";

test("round trips non-ASCII metadata and ignores headers outside the trusted field catalog", () => {
  const headers = new Headers({
    __INTERNAL_CF_IPCITY: encodeCfHeaderValue("São Francisco de Assis"),
    __INTERNAL_CF_COUNTRY: "BR",
    __INTERNAL_CF_IPCOUNTRY: "BR",
    "cf-connecting-ip": "198.51.100.4",
  });
  expect(readCloudflareRequestContext(headers)).toEqual({ city: "São Francisco de Assis", country: "BR" });
});

test.each(["true", "1", "yes", " TRUE "])("accepts the forwarded true value %s", (value) => {
  expect(readCloudflareRequestContext(new Headers({ __INTERNAL_CF_IS_EU_COUNTRY: value }))).toEqual({ isEUCountry: true });
});

test.each(["false", "0", "no", " FALSE "])("retains the forwarded false value %s", (value) => {
  expect(readCloudflareRequestContext(new Headers({ __INTERNAL_CF_IS_EU_COUNTRY: value }))).toEqual({ isEUCountry: false });
});

test("missing and invalid boolean metadata stay absent while malformed percent escapes retain their value", () => {
  expect(readCloudflareRequestContext(new Headers())).toBeUndefined();
  expect(readCloudflareRequestContext(new Headers({ __INTERNAL_CF_IS_EU_COUNTRY: "unknown" }))).toBeUndefined();
  expect(readCloudflareRequestContext(new Headers({ __INTERNAL_CF_IPCITY: "%broken" }))).toEqual({ city: "%broken" });
});
