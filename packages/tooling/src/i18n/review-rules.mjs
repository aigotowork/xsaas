const FORMAT_VERSION = 1;

/** Import existing catalogs once; this records provenance, not human translation approval. */
export function createImportedBaseline({ catalogs, sourceLocale = "en", reason }) {
  requireReason(reason);
  const { leaves, problems } = inspectCatalogs({ catalogs, sourceLocale });
  requireNoProblems(problems);
  const locales = Object.keys(leaves).filter((locale) => locale !== sourceLocale);
  const entries = Object.fromEntries(Object.entries(leaves[sourceLocale]).map(([key, source]) => [key, {
    source,
    revision: 1,
    accepted: Object.fromEntries(locales.map((locale) => [locale, 1])),
  }]));
  return { version: FORMAT_VERSION, sourceLocale, baseline: { kind: "imported", reason: reason.trim() }, entries };
}

/** Deterministic, read-only check. No git metadata, generated state or semantic inference. */
export function checkReview({ catalogs, ledger }) {
  if (!ledger) {
    return [{ code: "missing-ledger", message: "Review ledger missing; explicitly import the existing baseline with baseline --reason TEXT." }];
  }
  validateLedger(ledger);
  const { leaves, problems } = inspectCatalogs({ catalogs, sourceLocale: ledger.sourceLocale });
  const source = leaves[ledger.sourceLocale];
  if (!source) {
    return problems;
  }
  const locales = Object.keys(leaves).filter((locale) => locale !== ledger.sourceLocale);
  for (const [key, text] of Object.entries(source)) {
    const entry = Object.hasOwn(ledger.entries, key) ? ledger.entries[key] : undefined;
    inspectSourceReview({ key, text, entry, locales, problems });
  }
  for (const key of Object.keys(ledger.entries).sort()) {
    if (!Object.hasOwn(source, key)) {
      problems.push({ code: "removed-key", key, message: `${key}: source key removed; remove translations and explicitly run cleanup --key ${key}.` });
    }
  }
  return problems;
}

/** A selected locale acknowledges current source after explicit translation review. */
export function acceptReview({ catalogs, ledger, keys, locales }) {
  const leaves = requireCatalogs({ catalogs, ledger });
  requireSelection({ values: keys, label: "key" });
  requireSelection({ values: locales, label: "locale" });
  for (const locale of locales) {
    if (!Object.hasOwn(leaves, locale)) {
      throw new Error(`Unknown authored locale: ${locale}.`);
    }
  }
  const next = structuredClone(ledger);
  for (const key of keys) {
    const source = requireSource({ leaves, sourceLocale: ledger.sourceLocale, key });
    const entry = Object.hasOwn(next.entries, key) ? next.entries[key] : { source, revision: 1, accepted: {} };
    if (entry.source !== source) {
      entry.source = source;
      entry.revision += 1;
    }
    for (const locale of locales) {
      if (locale !== ledger.sourceLocale) {
        entry.accepted[locale] = entry.revision;
      }
    }
    next.entries[key] = entry;
  }
  return next;
}

/** Reviewer attestation only: a reasoned correction carries already-current acknowledgments. */
export function acknowledgeCorrection({ catalogs, ledger, keys, reason }) {
  requireReason(reason);
  const leaves = requireCatalogs({ catalogs, ledger });
  requireSelection({ values: keys, label: "key" });
  const next = structuredClone(ledger);
  for (const key of keys) {
    const source = requireSource({ leaves, sourceLocale: ledger.sourceLocale, key });
    const entry = Object.hasOwn(next.entries, key) ? next.entries[key] : undefined;
    if (!entry || entry.source === source) {
      throw new Error(`${key}: correction requires an existing key with changed source text.`);
    }
    const revision = entry.revision + 1;
    for (const locale of Object.keys(leaves)) {
      if (entry.accepted[locale] === entry.revision) {
        entry.accepted[locale] = revision;
      }
    }
    entry.corrections ??= [];
    entry.corrections.push({ revision, from: entry.source, to: source, reason: reason.trim() });
    entry.source = source;
    entry.revision = revision;
  }
  return next;
}

/** Deletion and rename do not implicitly discard the old review record. */
export function cleanupReview({ catalogs, ledger, keys }) {
  const leaves = requireCatalogs({ catalogs, ledger });
  requireSelection({ values: keys, label: "key" });
  const next = structuredClone(ledger);
  for (const key of keys) {
    if (!Object.hasOwn(next.entries, key)) {
      throw new Error(`${key}: no review record to clean up.`);
    }
    if (Object.hasOwn(leaves[ledger.sourceLocale], key)) {
      throw new Error(`${key}: source still exists; cleanup only removes deleted keys.`);
    }
    delete next.entries[key];
  }
  return next;
}

function inspectSourceReview({ key, text, entry, locales, problems }) {
  if (!entry) {
    problems.push({ code: "unreviewed-key", key, message: `${key}: new source key; review with accept --key ${key} --locale LOCALE for each authored locale.` });
    return;
  }
  if (entry.source !== text) {
    problems.push({ code: "source-changed", key, message: `${key}: source differs from reviewed revision ${entry.revision}; review translations with accept, or acknowledge a meaning-preserving correction with correction --key ${key} --reason TEXT.` });
    return;
  }
  for (const locale of locales) {
    if (entry.accepted[locale] !== entry.revision) {
      problems.push({ code: "stale-locale", key, locale, message: `${key} (${locale}): review required for source revision ${entry.revision}; use accept --key ${key} --locale ${locale}.` });
    }
  }
}

function inspectCatalogs({ catalogs, sourceLocale }) {
  const leaves = {};
  const containers = {};
  const problems = [];
  if (!isRecord(catalogs) || !Object.hasOwn(catalogs, sourceLocale)) {
    problems.push({ code: "missing-source-locale", locale: sourceLocale, message: `Source locale ${sourceLocale} is missing from authored catalogs.` });
    return { leaves, problems };
  }
  for (const locale of Object.keys(catalogs).sort()) {
    const entries = [];
    containers[locale] = new Map();
    visitCatalogValue({ value: catalogs[locale], key: "", locale, entries, containers: containers[locale], problems });
    leaves[locale] = Object.fromEntries(entries);
  }
  const source = leaves[sourceLocale];
  for (const [locale, messages] of Object.entries(leaves)) {
    if (locale === sourceLocale) {
      continue;
    }
    compareCatalogLocale({ locale, messages, source, sourceContainers: containers[sourceLocale], containers: containers[locale], problems });
  }
  return { leaves, problems };
}

function visitCatalogValue({ value, key, locale, entries, containers, problems }) {
  if (typeof value === "string" && key && value.trim()) {
    entries.push([key, value]);
    return;
  }
  if ((isRecord(value) || Array.isArray(value)) && Object.keys(value).length > 0) {
    containers.set(key, Array.isArray(value) ? "array" : "object");
    visitCatalogChildren({ value, key, locale, entries, containers, problems });
    return;
  }
  problems.push({ code: "invalid-message", locale, key, message: `${locale}:${key || "(root)"}: expected a nonempty message string, message object or message array.` });
}

function visitCatalogChildren({ value, key, locale, entries, containers, problems }) {
  for (const name of Object.keys(value).sort()) {
    if (!name || name.includes(".")) {
      problems.push({ code: "invalid-key", locale, key, message: `${locale}: catalog property ${JSON.stringify(name)} must be nonempty and contain no dots.` });
      continue;
    }
    visitCatalogValue({ value: value[name], key: key ? `${key}.${name}` : name, locale, entries, containers, problems });
  }
}

function compareCatalogLocale({ locale, messages, source, sourceContainers, containers, problems }) {
  for (const [key, kind] of sourceContainers) {
    const actual = containers.get(key);
    if (actual && actual !== kind) {
      problems.push({ code: "different-shape", locale, key, message: `${locale}:${key}: expected source ${kind}, found ${actual}.` });
    }
  }
  for (const key of Object.keys(source)) {
    if (!Object.hasOwn(messages, key)) {
      problems.push({ code: "missing-translation", locale, key, message: `${locale}:${key}: missing translation; complete the authored catalog before reviewing.` });
    }
  }
  for (const key of Object.keys(messages)) {
    if (!Object.hasOwn(source, key)) {
      problems.push({ code: "extra-translation", locale, key, message: `${locale}:${key}: translation has no source key; remove or rename it with the source.` });
    }
  }
}

function requireCatalogs({ catalogs, ledger }) {
  validateLedger(ledger);
  const { leaves, problems } = inspectCatalogs({ catalogs, sourceLocale: ledger.sourceLocale });
  requireNoProblems(problems);
  return leaves;
}

function validateLedger(ledger) {
  if (!isRecord(ledger) || ledger.version !== FORMAT_VERSION || typeof ledger.sourceLocale !== "string" || !ledger.sourceLocale.trim() || ledger.baseline?.kind !== "imported" || !isRecord(ledger.entries)) {
    throw new Error("Invalid review ledger; expected version 1, sourceLocale, imported baseline and entries. Restore the tracked ledger; do not rebaseline source changes.");
  }
  requireReason(ledger.baseline.reason);
  for (const [key, entry] of Object.entries(ledger.entries)) {
    validateReviewEntry({ key, entry });
  }
}

function validateReviewEntry({ key, entry }) {
  if (!isRecord(entry) || typeof entry.source !== "string" || !entry.source.trim() || !Number.isSafeInteger(entry.revision) || entry.revision < 1 || !isRecord(entry.accepted)) {
    throw new Error(`${key}: invalid source review entry.`);
  }
  validateAcceptedRevisions({ key, entry });
  validateCorrectionRecords({ key, entry });
}

function validateAcceptedRevisions({ key, entry }) {
  for (const revision of Object.values(entry.accepted)) {
    if (!Number.isSafeInteger(revision) || revision < 1 || revision > entry.revision) {
      throw new Error(`${key}: invalid accepted revision.`);
    }
  }
}

function validateCorrectionRecords({ key, entry }) {
  if (entry.corrections !== undefined && !Array.isArray(entry.corrections)) {
    throw new Error(`${key}: invalid correction records.`);
  }
  for (const correction of entry.corrections ?? []) {
    validateCorrectionRecord({ key, correction, revision: entry.revision });
  }
}

function validateCorrectionRecord({ key, correction, revision }) {
  if (!isRecord(correction) || !Number.isSafeInteger(correction.revision) || correction.revision < 2 || correction.revision > revision || typeof correction.from !== "string" || typeof correction.to !== "string" || correction.from === correction.to) {
    throw new Error(`${key}: invalid correction record.`);
  }
  requireReason(correction.reason);
}

function requireSource({ leaves, sourceLocale, key }) {
  if (!Object.hasOwn(leaves[sourceLocale], key)) {
    throw new Error(`Unknown source key: ${key}. Use the exact dotted key.`);
  }
  return leaves[sourceLocale][key];
}

function requireSelection({ values, label }) {
  if (!Array.isArray(values) || values.length === 0 || values.some((value) => typeof value !== "string" || !value.trim()) || new Set(values).size !== values.length) {
    throw new Error(`Select at least one distinct --${label} explicitly.`);
  }
}

function requireReason(reason) {
  if (typeof reason !== "string" || !reason.trim()) {
    throw new Error("An explicit nonempty --reason is required; explain why meaning is unchanged for a correction, or identify the imported baseline.");
  }
}

function requireNoProblems(problems) {
  if (problems.length > 0) {
    throw new Error(problems.map((problem) => problem.message).join("\n"));
  }
}

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
