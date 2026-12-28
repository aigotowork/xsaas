import { describe, expect, test } from "vitest";

import { acceptReview, acknowledgeCorrection, checkReview, cleanupReview, createImportedBaseline } from "./review-rules.mjs";

function fixture() {
  const catalogs = {
    en: { Common: { save: "Save changes", seats: "{count, plural, one {# seat} other {# seats}}" } },
    es: { Common: { save: "Guardar cambios", seats: "{count, plural, one {# asiento} other {# asientos}}" } },
    zh: { Common: { save: "保存更改", seats: "{count} 个席位" } },
  };
  const ledger = createImportedBaseline({ catalogs, reason: "Imported existing catalogs; not a human translation approval." });
  return { catalogs, ledger };
}

function codes(input) {
  return checkReview(input).map(({ code, key, locale }) => ({ code, key, locale }));
}

describe("exact-source translation review", () => {
  test("unchanged imported baseline is explicit and needs no git metadata", () => {
    const input = fixture();
    expect(input.ledger.baseline).toEqual({ kind: "imported", reason: "Imported existing catalogs; not a human translation approval." });
    expect(input.ledger.entries["Common.save"].source).toBe(input.catalogs.en.Common.save);
    expect(checkReview(input)).toEqual([]);
    expect(checkReview({ catalogs: input.catalogs })).toMatchObject([{ code: "missing-ledger" }]);
  });

  test("meaningful source edit fails, then translated update plus explicit review passes", () => {
    const { catalogs, ledger } = fixture();
    catalogs.en.Common.save = "Save and publish changes";
    expect(codes({ catalogs, ledger })).toEqual([{ code: "source-changed", key: "Common.save", locale: undefined }]);
    catalogs.es.Common.save = "Guardar y publicar los cambios";
    catalogs.zh.Common.save = "保存并发布更改";
    expect(checkReview({ catalogs, ledger })).toHaveLength(1);
    const next = acceptReview({ catalogs, ledger, keys: ["Common.save"], locales: ["es", "zh"] });
    expect(next.entries["Common.save"]).toMatchObject({ revision: 2, accepted: { es: 2, zh: 2 } });
    expect(checkReview({ catalogs, ledger: next })).toEqual([]);
    expect(ledger.entries["Common.save"].revision).toBe(1);
  });

  test("reviewing one translation leaves the second locale stale", () => {
    const { catalogs, ledger } = fixture();
    catalogs.en.Common.save = "Publish changes";
    catalogs.es.Common.save = "Publicar cambios";
    const partial = acceptReview({ catalogs, ledger, keys: ["Common.save"], locales: ["es"] });
    expect(codes({ catalogs, ledger: partial })).toEqual([{ code: "stale-locale", key: "Common.save", locale: "zh" }]);
    catalogs.zh.Common.save = "发布更改";
    const complete = acceptReview({ catalogs, ledger: partial, keys: ["Common.save"], locales: ["zh"] });
    expect(complete.entries["Common.save"].revision).toBe(2);
    expect(checkReview({ catalogs, ledger: complete })).toEqual([]);
  });

  test("reasoned typo correction preserves translations and stores exact before/after source", () => {
    const { catalogs, ledger } = fixture();
    catalogs.en.Common.save = "Save changes.";
    const translations = structuredClone({ es: catalogs.es, zh: catalogs.zh });
    const next = acknowledgeCorrection({ catalogs, ledger, keys: ["Common.save"], reason: "Punctuation only; the action and meaning are unchanged." });
    expect(next.entries["Common.save"]).toEqual({
      source: "Save changes.", revision: 2, accepted: { es: 2, zh: 2 },
      corrections: [{ revision: 2, from: "Save changes", to: "Save changes.", reason: "Punctuation only; the action and meaning are unchanged." }],
    });
    expect({ es: catalogs.es, zh: catalogs.zh }).toEqual(translations);
    expect(checkReview({ catalogs, ledger: next })).toEqual([]);
    expect(ledger.entries["Common.save"].source).toBe("Save changes");
  });

  test.each([undefined, "", "  \n "])("unexplained correction fails (%s)", (reason) => {
    const { catalogs, ledger } = fixture();
    catalogs.en.Common.save = "Save changes.";
    expect(() => acknowledgeCorrection({ catalogs, ledger, keys: ["Common.save"], reason })).toThrow("--reason");
    expect(ledger.entries["Common.save"].revision).toBe(1);
  });

  test("a later typo correction cannot clear an outstanding translation review", () => {
    const { catalogs, ledger } = fixture();
    catalogs.en.Common.save = "Publish changes";
    const partial = acceptReview({ catalogs, ledger, keys: ["Common.save"], locales: ["es"] });
    catalogs.en.Common.save = "Publish changes.";
    const corrected = acknowledgeCorrection({ catalogs, ledger: partial, keys: ["Common.save"], reason: "Add sentence punctuation; publishing meaning unchanged." });
    expect(corrected.entries["Common.save"].accepted).toEqual({ es: 3, zh: 1 });
    expect(codes({ catalogs, ledger: corrected })).toEqual([{ code: "stale-locale", key: "Common.save", locale: "zh" }]);
  });

  test("new keys require complete shape and deliberate review, never implicit import", () => {
    const { catalogs, ledger } = fixture();
    catalogs.en.Common.cancel = "Cancel";
    expect(codes({ catalogs, ledger })).toContainEqual({ code: "unreviewed-key", key: "Common.cancel", locale: undefined });
    expect(() => acceptReview({ catalogs, ledger, keys: ["Common.cancel"], locales: ["es"] })).toThrow("missing translation");
    catalogs.es.Common.cancel = "Cancelar";
    catalogs.zh.Common.cancel = "取消";
    expect(() => acknowledgeCorrection({ catalogs, ledger, keys: ["Common.cancel"], reason: "New key" })).toThrow("existing key");
    const next = acceptReview({ catalogs, ledger, keys: ["Common.cancel"], locales: ["es", "zh"] });
    expect(next.entries["Common.cancel"].revision).toBe(1);
    expect(checkReview({ catalogs, ledger: next })).toEqual([]);
  });

  test("rename is a new review plus explicit removed-key cleanup", () => {
    const { catalogs, ledger } = fixture();
    for (const catalog of Object.values(catalogs)) {
      catalog.Common.submit = catalog.Common.save;
      delete catalog.Common.save;
    }
    expect(codes({ catalogs, ledger })).toEqual([
      { code: "unreviewed-key", key: "Common.submit", locale: undefined },
      { code: "removed-key", key: "Common.save", locale: undefined },
    ]);
    expect(() => cleanupReview({ catalogs, ledger, keys: ["Common.seats"] })).toThrow("source still exists");
    const reviewed = acceptReview({ catalogs, ledger, keys: ["Common.submit"], locales: ["es", "zh"] });
    expect(codes({ catalogs, ledger: reviewed })).toEqual([{ code: "removed-key", key: "Common.save", locale: undefined }]);
    const cleaned = cleanupReview({ catalogs, ledger: reviewed, keys: ["Common.save"] });
    expect(checkReview({ catalogs, ledger: cleaned })).toEqual([]);
    expect(ledger.entries).toHaveProperty("Common.save");
  });

  test("deleted source with leftover translations cannot be cleaned up", () => {
    const { catalogs, ledger } = fixture();
    delete catalogs.en.Common.save;
    expect(() => cleanupReview({ catalogs, ledger, keys: ["Common.save"] })).toThrow("translation has no source key");
  });

  test("plural and ICU differences are compared as exact text, not normalized across languages", () => {
    const { catalogs, ledger } = fixture();
    expect(checkReview({ catalogs, ledger })).toEqual([]);
    catalogs.en.Common.seats = "{count, plural, =0 {No seats} one {# seat} other {# seats}}";
    expect(codes({ catalogs, ledger })).toEqual([{ code: "source-changed", key: "Common.seats", locale: undefined }]);
    catalogs.es.Common.seats = "{count, plural, =0 {Sin asientos} one {# asiento} other {# asientos}}";
    catalogs.zh.Common.seats = "{count, plural, =0 {无席位} other {# 个席位}}";
    const next = acceptReview({ catalogs, ledger, keys: ["Common.seats"], locales: ["es", "zh"] });
    expect(checkReview({ catalogs, ledger: next })).toEqual([]);
  });

  test("whitespace, punctuation and Unicode changes are never silently normalized", () => {
    const { catalogs, ledger } = fixture();
    for (const source of ["Save changes ", "Save\nchanges", "Save changes!", "Save changés"]) {
      catalogs.en.Common.save = source;
      expect(codes({ catalogs, ledger })).toEqual([{ code: "source-changed", key: "Common.save", locale: undefined }]);
    }
  });

  test("raw message arrays retain indexed string reviews and translated array shape", () => {
    const catalogs = { en: { features: ["Support", "Analytics"] }, es: { features: ["Soporte", "Analítica"] } };
    const ledger = createImportedBaseline({ catalogs, reason: "Imported raw feature lists" });
    expect(ledger.entries["features.1"].source).toBe("Analytics");
    catalogs.en.features[1] = "Advanced analytics";
    expect(codes({ catalogs, ledger })).toEqual([{ code: "source-changed", key: "features.1", locale: undefined }]);
    catalogs.es.features[1] = "Analítica avanzada";
    const next = acceptReview({ catalogs, ledger, keys: ["features.1"], locales: ["es"] });
    expect(checkReview({ catalogs, ledger: next })).toEqual([]);
    catalogs.es.features = { 0: "Soporte", 1: "Analítica avanzada" };
    expect(codes({ catalogs, ledger: next })).toEqual([{ code: "different-shape", key: "features", locale: "es" }]);
  });

  test("authored locales are checked even if a runtime feature disables i18n; forks may remove locales", () => {
    const { catalogs, ledger } = fixture();
    const { en, es } = catalogs;
    expect(checkReview({ catalogs: { en, es }, ledger })).toEqual([]);
    catalogs.fr = { Common: { save: "Enregistrer", seats: "{count} places" } };
    expect(codes({ catalogs, ledger })).toEqual([
      { code: "stale-locale", key: "Common.save", locale: "fr" },
      { code: "stale-locale", key: "Common.seats", locale: "fr" },
    ]);
    const next = acceptReview({ catalogs, ledger, keys: ["Common.save", "Common.seats"], locales: ["fr"] });
    expect(checkReview({ catalogs, ledger: next })).toEqual([]);
  });

  test("source-only and non-English-source forks retain source-change checks", () => {
    const catalogs = { fr: { save: "Enregistrer" } };
    const ledger = createImportedBaseline({ catalogs, sourceLocale: "fr", reason: "Imported fork baseline" });
    catalogs.fr.save = "Publier";
    expect(checkReview({ catalogs, ledger })).toHaveLength(1);
    const next = acceptReview({ catalogs, ledger, keys: ["save"], locales: ["fr"] });
    expect(checkReview({ catalogs, ledger: next })).toEqual([]);
    expect(next.entries.save.accepted).toEqual({});
  });

  test("incomplete, blank or non-string catalog shapes cannot be acknowledged", () => {
    const { catalogs, ledger } = fixture();
    for (const value of ["  ", null, [], 3, {}]) {
      catalogs.es.Common.save = value;
      expect(() => acceptReview({ catalogs, ledger, keys: ["Common.save"], locales: ["es"] })).toThrow("expected a nonempty message");
    }
    expect(() => createImportedBaseline({ catalogs, reason: "Incomplete import" })).toThrow();
  });

  test("unknown selections and corrupt ledgers fail without changing input", () => {
    const { catalogs, ledger } = fixture();
    expect(() => acceptReview({ catalogs, ledger, keys: ["Common.typo"], locales: ["es"] })).toThrow("Unknown source key");
    expect(() => acceptReview({ catalogs, ledger, keys: ["Common.save"], locales: ["xx"] })).toThrow("Unknown authored locale");
    expect(() => acceptReview({ catalogs, ledger, keys: [], locales: ["es"] })).toThrow("--key");
    expect(() => acceptReview({ catalogs, ledger, keys: ["Common.save"], locales: [] })).toThrow("--locale");
    expect(() => acknowledgeCorrection({ catalogs, ledger, keys: ["Common.save"], reason: "No actual correction" })).toThrow("changed source text");
    expect(() => checkReview({ catalogs, ledger: { ...ledger, version: 99 } })).toThrow("Invalid review ledger");
    const future = structuredClone(ledger);
    future.entries["Common.save"].accepted.es = 99;
    expect(() => checkReview({ catalogs, ledger: future })).toThrow("invalid accepted revision");
    expect(checkReview({ catalogs, ledger })).toEqual([]);
  });

  test("catalog diagnostics precede ordered source, stale-locale and removed-key reviews", () => {
    const { catalogs, ledger } = fixture();
    catalogs.en.Common.cancel = "Cancel";
    catalogs.es.Common.cancel = "Cancelar";
    catalogs.zh.Common.cancel = "取消";
    catalogs.en.Common.save = "Publish changes";
    catalogs.es.Common.seats = { first: "Asiento" };
    catalogs.zh["invalid.key"] = "Invalid property";
    ledger.entries["Common.seats"].revision = 2;
    ledger.entries["Common.seats"].accepted.es = 2;
    ledger.entries["Removed.z"] = { source: "Z", revision: 1, accepted: {} };
    ledger.entries["Removed.a"] = { source: "A", revision: 1, accepted: {} };
    const original = structuredClone({ catalogs, ledger });

    expect(codes({ catalogs, ledger })).toEqual([
      { code: "invalid-key", key: "", locale: "zh" },
      { code: "missing-translation", key: "Common.seats", locale: "es" },
      { code: "extra-translation", key: "Common.seats.first", locale: "es" },
      { code: "unreviewed-key", key: "Common.cancel", locale: undefined },
      { code: "source-changed", key: "Common.save", locale: undefined },
      { code: "stale-locale", key: "Common.seats", locale: "zh" },
      { code: "removed-key", key: "Removed.a", locale: undefined },
      { code: "removed-key", key: "Removed.z", locale: undefined },
    ]);
    expect({ catalogs, ledger }).toEqual(original);
    delete catalogs.en;
    expect(codes({ catalogs, ledger })).toEqual([{ code: "missing-source-locale", key: undefined, locale: "en" }]);
  });

  test.each([
    { description: "blank source before broken acknowledgments", entry: { source: " ", revision: 2, accepted: { es: 3 } }, error: "invalid source review entry" },
    { description: "future acknowledgment before broken history", entry: { source: "Save changes", revision: 2, accepted: { es: 3 }, corrections: null }, error: "invalid accepted revision" },
    { description: "fractional acknowledgment", entry: { source: "Save changes", revision: 2, accepted: { es: 1.5 } }, error: "invalid accepted revision" },
    { description: "non-list correction history", entry: { source: "Save changes", revision: 2, accepted: {}, corrections: null }, error: "invalid correction records" },
    { description: "correction before the first source change", entry: { source: "Save changes", revision: 2, accepted: {}, corrections: [{ revision: 1, from: "Save", to: "Save changes", reason: "Wording" }] }, error: "invalid correction record." },
    { description: "correction beyond the current revision", entry: { source: "Save changes", revision: 2, accepted: {}, corrections: [{ revision: 3, from: "Save", to: "Save changes", reason: "Wording" }] }, error: "invalid correction record." },
    { description: "unchanged correction text", entry: { source: "Save changes", revision: 2, accepted: {}, corrections: [{ revision: 2, from: "Save", to: "Save", reason: "Wording" }] }, error: "invalid correction record." },
    { description: "unexplained stored correction", entry: { source: "Save changes", revision: 2, accepted: {}, corrections: [{ revision: 2, from: "Save", to: "Save changes", reason: " " }] }, error: "--reason" },
  ])("rejects $description without mutating the ledger", ({ entry, error }) => {
    const { catalogs, ledger } = fixture();
    ledger.entries["Common.save"] = entry;
    const original = structuredClone(ledger);
    expect(() => checkReview({ catalogs, ledger })).toThrow(error);
    expect(ledger).toEqual(original);
  });

  test("multi-key operations either return complete new state or leave the original untouched", () => {
    const { catalogs, ledger } = fixture();
    const original = structuredClone(ledger);
    catalogs.en.Common.save = "Publish changes";
    expect(() => acceptReview({ catalogs, ledger, keys: ["Common.save", "Common.missing"], locales: ["es"] })).toThrow();
    expect(ledger).toEqual(original);
  });
});
