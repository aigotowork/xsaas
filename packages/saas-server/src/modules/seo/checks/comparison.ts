/** @aiPurpose Compare bounded response evidence without replacing core policy or crawling links. */
import { absoluteLocalizedUrl } from "@xsaas/i18n/absolute-localized-url.ts";
import type { PageFacts } from "../pages/contracts";
import { candidateRefKey } from "../pages/identity";
import type { SeoResolution } from "../policy/contracts";
import type { SeoCheckInput, SeoCheckIssue, SeoCheckLimits, SeoHttpObservation } from "./contracts";
import { SEO_CHECK_USER_AGENTS, type SeoHttpSession } from "./http";
import { readSeoRobots } from "./parsing/robots";
import type { SeoHtmlResult } from "./parsing/html";
import { isSeoCheckPagePublic } from "./input";

/** @aiUsage Compare only complete HTML; an unread body cannot establish missing metadata. */
export function compareSeoPageResponse({ page, seo, observation, robots, canonicalSiteUrl }: {
  page: PageFacts; seo: SeoResolution; observation: SeoHttpObservation;
  robots: { observation: SeoHttpObservation; text: string }; canonicalSiteUrl: string;
}): SeoCheckIssue[] {
  const issues: SeoCheckIssue[] = [];
  const base = { targetId: candidateRefKey(page.candidate), candidate: page.candidate, pageKey: seo.key, observationIds: [observation.observationId] };
  function add({ ruleId, level = "error", expected, actual }: { ruleId: string; level?: SeoCheckIssue["level"]; expected?: string; actual?: string }): void {
    issues.push({ ...base, ruleId, level, expected: expected?.slice(0, 2048), actual: actual?.slice(0, 2048) });
  }
  if (observation.failure || !observation.bodyComplete) {
    add({ ruleId: "http.incomplete", level: "unverified", actual: observation.failure ?? "incomplete-body" });
    return issues;
  }
  if (page.route.state === "redirect") {
    compareDeclaredRedirect({ page, observation, canonicalSiteUrl, add });
    return issues;
  }
  const expectedStatus = page.route.state === "not-found" ? page.route.status : 200;
  if (observation.status !== expectedStatus || observation.redirects.length > 0) {
    add({ ruleId: "http.status", expected: String(expectedStatus), actual: `${observation.status} redirects=${observation.redirects.length}` });
  }
  if (page.route.state !== "served" || observation.status !== 200) {
    return issues;
  }
  compareServedPage({ page, seo, observation, robots, add });
  return issues;
}

function compareDeclaredRedirect({ page, observation, canonicalSiteUrl, add }: {
  page: PageFacts; observation: SeoHttpObservation; canonicalSiteUrl: string; add: (issue: PageIssue) => void;
}): void {
  if (page.route.state !== "redirect") {
    return;
  }
  const target = typeof page.route.target === "string" ? URL.parse(page.route.target, observation.requestUrl)?.href
    : absoluteLocalizedUrl({ ...page.route.target, baseUrl: canonicalSiteUrl });
  const first = observation.redirects[0];
  if (first?.status !== page.route.status || first.location !== target) {
    add({ ruleId: "http.redirect", expected: `${page.route.status} ${target}`, actual: first ? `${first.status} ${first.location}` : String(observation.status) });
  }
}

function compareServedPage({ page, seo, observation, robots, add }: Omit<Parameters<typeof compareSeoPageResponse>[0], "canonicalSiteUrl"> & { add: (issue: PageIssue) => void }): void {
  const html = observation.html;
  if (!html) {
    add({ ruleId: "http.content_type", expected: "text/html", actual: observation.headers["content-type"] });
    return;
  }
  if (html.truncated || html.error) {
    add({ ruleId: "html.incomplete", level: "unverified", actual: html.error ?? "parser-limit" });
    return;
  }
  compareHeadMetadata({ html, seo, observation, add });
  compareRobots({ seo, observation, robots, add });
  if (observation.profile === "html-limited" && [...html.titles, ...html.descriptions, ...html.canonicals, ...html.hreflangs].some((value) => !value.inHead)) {
    add({ ruleId: "html.metadata_outside_head", actual: "Twitterbot response metadata outside head" });
  }
  if (["article", "docs-article"].includes(page.kind) && !html.mainText.trim()) {
    add({ ruleId: "html.main_content_empty", level: "warning", actual: html.mainTextSource });
  }
  compareSocialAndStructured({ html, seo, add });
}

function compareHeadMetadata({ html, seo, observation, add }: {
  html: SeoHtmlResult; seo: SeoResolution; observation: SeoHttpObservation; add: (issue: PageIssue) => void;
}): void {
  if (html.titles.length !== 1 || html.titles[0]?.value !== seo.documentTitle) {
    add({ ruleId: "html.title", expected: seo.documentTitle, actual: html.titles.map((title) => title.value).join(" | ") });
  }
  if (seo.description && (html.descriptions.length !== 1 || html.descriptions[0]?.value !== seo.description)) {
    add({ ruleId: "html.description", expected: seo.description, actual: html.descriptions.map((value) => value.value).join(" | ") });
  }
  const canonicals = [...html.canonicals.map((value) => value.value), ...headerCanonicals(observation.headers.link)];
  const uniqueCanonicals = new Set(canonicals);
  if ((seo.canonical && (uniqueCanonicals.size !== 1 || !uniqueCanonicals.has(seo.canonical))) || (!seo.canonical && canonicals.length > 0)) {
    add({ ruleId: "canonical.mismatch", expected: seo.canonical, actual: canonicals.join(" | ") });
  }
  if (html.canonicals.length > 1) {
    add({ ruleId: "canonical.duplicate", actual: String(html.canonicals.length) });
  }
  const languages = new Map(html.hreflangs.map((value) => [value.language, value.href]));
  if (languages.size !== html.hreflangs.length || languages.size !== Object.keys(seo.languages).length
    || Object.entries(seo.languages).some(([language, url]) => languages.get(language) !== url)) {
    add({ ruleId: "hreflang.mismatch", expected: JSON.stringify(seo.languages), actual: JSON.stringify(Object.fromEntries(languages)) });
  }
}

function compareSocialAndStructured({ html, seo, add }: {
  html: SeoHtmlResult; seo: SeoResolution; add: (issue: PageIssue) => void;
}): void {
  compareStructuredData({ html, seo, add });
  for (const [name, expected] of [["og:title", seo.social.title], ["og:description", seo.social.description], ["og:url", seo.social.url], ["og:image", seo.social.image?.url]] as const) {
    if (expected && !html.openGraph.some((value) => value.name === name && value.value === expected)) {
      add({ ruleId: "social.mismatch", expected: `${name}=${expected}`, actual: html.openGraph.filter((value) => value.name === name).map((value) => value.value).join(" | ") });
    }
  }
  if (seo.markdownAlternate && !html.markdownAlternates.some((value) => value.value === seo.markdownAlternate?.url)) {
    add({ ruleId: "markdown.alternate_missing", expected: seo.markdownAlternate.url });
  }
}

function compareStructuredData({ html, seo, add }: { html: SeoHtmlResult; seo: SeoResolution; add: (issue: PageIssue) => void }): void {
  for (const json of html.jsonLd) {
    if (!json.valid) {
      add({ ruleId: "structured.invalid_json", actual: json.error });
    } else if (json.truncated) {
      add({ ruleId: "structured.incomplete", level: "unverified", actual: json.error });
    }
    const fields = new Map(json.properties.map((property) => [property.path, property.value]));
    const pageTypes = json.properties.filter((property) => /\/@type(?:\/\d+)?$/u.test(property.path)
      && typeof property.value === "string" && ["WebPage", "Article", "BlogPosting", "TechArticle"].includes(property.value));
    for (const pageType of pageTypes) {
      const prefix = pageType.path.replace(/\/@type(?:\/\d+)?$/u, "");
      const url = fields.get(`${prefix}/url`);
      if (seo.canonical && typeof url === "string" && url !== seo.canonical) {
        add({ ruleId: "structured.page_identity", expected: seo.canonical, actual: url });
      }
    }
  }
}

/** @aiUsage Fetch declared Markdown and social images; reuse selected page evidence for internal links. */
export async function compareSeoAssets({ input, pages, session, limits, issues }: {
  input: SeoCheckInput; pages: readonly PageFacts[]; session: SeoHttpSession; limits: Readonly<SeoCheckLimits>; issues: SeoCheckIssue[];
}): Promise<void> {
  const pageById = new Map(pages.map((page) => [candidateRefKey(page.candidate), page]));
  const selectedIds = new Set(pageById.keys());
  for (const seo of input.resolutions) {
    if (!selectedIds.has(candidateRefKey(seo.candidate))) {
      continue;
    }
    const page = pageById.get(candidateRefKey(seo.candidate));
    if (!page || !isSeoCheckPagePublic(page) || page.route.state !== "served") {
      continue;
    }
    await comparePageAssets({ seo, session, limits, issues });
  }
  compareObservedLinks({ session, issues });
}

async function comparePageAssets({ seo, session, limits, issues }: {
  seo: SeoResolution; session: SeoHttpSession; limits: Readonly<SeoCheckLimits>; issues: SeoCheckIssue[];
}): Promise<void> {
  for (const asset of [
    ...(seo.markdownAlternate ? [{ kind: "markdown", url: seo.markdownAlternate.url, accept: "text/markdown", maxBytes: limits.maxBodyBytes }] : []),
    ...(seo.social.image ? [{ kind: "social.image", url: seo.social.image.url, accept: "image/*", maxBytes: limits.maxImageBytes }] : []),
  ]) {
    const result = await session.fetch({ url: asset.url, targetId: asset.url, profile: "standard", maxBytes: asset.maxBytes, accept: asset.accept });
    const type = result.observation.headers["content-type"] ?? "";
    const base = { targetId: candidateRefKey(seo.candidate), candidate: seo.candidate, pageKey: seo.key, observationIds: [result.observation.observationId] };
    if (result.observation.failure || !result.observation.bodyComplete) {
      issues.push({ ...base, ruleId: `${asset.kind}.unverified`, level: "unverified", actual: result.observation.failure });
    } else if (result.observation.status !== 200 || !(asset.kind === "markdown" ? type.includes("text/markdown") : type.startsWith("image/"))) {
      issues.push({ ...base, ruleId: `${asset.kind}.response`, level: "error", actual: `${result.observation.status} ${type}` });
    } else if (asset.kind === "markdown" && !result.text.trim()) {
      issues.push({ ...base, ruleId: "markdown.empty", level: "error" });
    }
  }
}

function compareObservedLinks({ session, issues }: { session: SeoHttpSession; issues: SeoCheckIssue[] }): void {
  const byUrl = new Map(session.observations.filter((value) => value.profile === "standard" && value.status !== undefined).map((value) => [value.requestUrl, value]));
  const pageObservations = session.observations.filter((value) => value.profile === "standard" && value.html);
  for (const observation of pageObservations) {
    comparePageLinks({ observation, byUrl, issues });
  }
}

function comparePageLinks({ observation, byUrl, issues }: {
  observation: SeoHttpObservation; byUrl: ReadonlyMap<string, SeoHttpObservation>; issues: SeoCheckIssue[];
}): void {
  let unchecked = 0;
  for (const link of observation.html?.internalLinks ?? []) {
    const target = URL.parse(link, observation.requestUrl);
    if (!target) {
      continue;
    }
    const fragment = target.hash;
    target.hash = "";
    const known = byUrl.get(target.href);
    if (!known || known.failure || !known.bodyComplete || fragment) {
      unchecked++;
    }
    if (known?.status === 404 || known?.status === 410) {
      issues.push({ ruleId: "links.broken", level: "error", targetId: observation.targetId, actual: target.href.slice(0, 2048), observationIds: [observation.observationId, known.observationId] });
    }
  }
  if (unchecked > 0) {
    issues.push({ ruleId: "links.unsampled", level: "unverified", targetId: observation.targetId, actual: String(unchecked), observationIds: [observation.observationId] });
  }
}

function compareRobots({ seo, observation, robots, add }: {
  seo: SeoResolution; observation: SeoHttpObservation; robots: { observation: SeoHttpObservation; text: string };
  add: (issue: { ruleId: string; level?: SeoCheckIssue["level"]; expected?: string; actual?: string }) => void;
}): void {
  const crawler = observation.profile === "html-limited" ? "twitterbot" : "googlebot";
  const tokens = (observation.html?.robots ?? [])
    .filter((value) => value.name === "robots" || value.name === crawler).map((value) => value.value).join(",");
  const header = observation.headers["x-robots-tag"] ?? "";
  let active = true;
  const headerTokens = header.split(",").flatMap((part) => {
    const scoped = /^\s*([\w-]+)\s*:\s*(.*)$/u.exec(part);
    if (scoped) {
      active = scoped[1].toLowerCase() === crawler;
      return active ? [scoped[2]] : [];
    }
    return active ? [part] : [];
  }).join(",");
  const directives = new Set(`${tokens},${headerTokens}`.toLowerCase().split(/[\s,]+/u));
  const noindex = directives.has("noindex") || directives.has("none");
  const nofollow = directives.has("nofollow") || directives.has("none");
  if (noindex === seo.robots.index || nofollow === seo.robots.follow) {
    add({ ruleId: "robots.directives", expected: JSON.stringify(seo.robots), actual: `${tokens},${headerTokens}` });
  }
  if (robots.observation.status === 404 && robots.observation.bodyComplete) {
    return;
  }
  if (robots.observation.status !== 200 || !robots.observation.bodyComplete || robots.observation.failure) {
    add({ ruleId: "robots.unverified", level: "unverified", actual: robots.observation.failure ?? String(robots.observation.status) });
    return;
  }
  const policy = readSeoRobots({ text: robots.text, url: observation.requestUrl, userAgent: SEO_CHECK_USER_AGENTS[observation.profile] });
  if (policy.allowed === undefined) {
    add({ ruleId: "robots.unverified", level: "unverified", actual: policy.error });
  } else if (!policy.allowed && seo.indexable) {
    add({ ruleId: "robots.disallowed", expected: "crawlable", actual: crawler });
  }
}

function headerCanonicals(header?: string): string[] {
  return [...(header ?? "").matchAll(/<([^>]+)>\s*;\s*rel\s*=\s*"?canonical"?/giu)].map((match) => match[1]);
}

interface PageIssue { ruleId: string; level?: SeoCheckIssue["level"]; expected?: string; actual?: string }
