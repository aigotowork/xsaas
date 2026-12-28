/** Product-neutral SaaS protocol paths and bounded resource policies; safe for every runtime. */
export const API_KEY_SECRET_BYTES = 32;
export const API_KEY_NAME_MAX_LENGTH = 100;
export const API_KEY_MAX_EXPIRY_DAYS = 365;
export const API_KEY_EXPIRY_DAY_OPTIONS = [30, 90, API_KEY_MAX_EXPIRY_DAYS];
export const MAX_API_KEYS_PER_USER = 20;
export const MAX_API_KEYS_PER_TEAM = 20;

/**
 * Live OAuth grants one account may hold. Unlike an API key, a grant is not something the user
 * creates deliberately — every consent adds one, and nothing prompted them to clear the old ones —
 * so the cap evicts the oldest rather than refusing the connection the user is standing in front
 * of. The consent screen names what will go before they approve.
 */
export const MAX_OAUTH_GRANTS_PER_USER = 20;
// Revocation deletes the KV entry, so the worst-case acceptance window is this TTL plus KV's
// cross-PoP propagation (~60s). Keep it short enough that the UI copy stays honest.
export const API_KEY_CACHE_TTL_SECONDS = 300;
// A revoked credential can remain cached for its TTL plus roughly one minute of KV propagation.
export const AUTH_REVOCATION_MAX_DELAY_MINUTES = Math.ceil(API_KEY_CACHE_TTL_SECONDS / 60) + 1;
// Bump for snapshot/permission changes. v2 enforces teamId audience; v3 carries bannedAt.
// v4 refreshes personal provisioning, workspace kinds and personal owner permissions.
export const CURRENT_API_KEY_CACHE_VERSION = 4;

// Public machine API (Hono app in `src/api/`). The base path is edge-routed in
// `worker-entrypoint.ts`, is the OpenAPI `servers` entry, and is what the docs UI reads.
export const API_BASE_PATH = "/api";
export const API_V1_BASE_PATH = `${API_BASE_PATH}/v1`;
export const LLMS_TXT_PATH = "/llms.txt";
// The `.md` twin's media type and URL suffix. They live here, not next to the Markdown code, so
// the `Accept` prefilter in `worker-entrypoint.ts` can compare against the real value: that gate
// runs on every page request, and this module is already on the entry's static graph.
export const MARKDOWN_CONTENT_TYPE = "text/markdown";
export const MARKDOWN_EXTENSION = ".md";
// The other two media types the edge compares against or stamps. They share this home so the HTML
// gate in `worker-entrypoint.ts`, the API catalog, and the OpenAPI document cannot drift apart.
export const HTML_CONTENT_TYPE = "text/html";
export const JSON_CONTENT_TYPE = "application/json";
// Both representations of a Markdown-capable URL send this `Vary` field, so a cache can key them
// apart. It lives here so the 303 and the HTML `Link` stamp read it without importing each other.
// Keep the value lowercase: the append guard compares it against normalized `Vary` tokens.
export const ACCEPT_VARY_FIELD = "accept";
export const API_OPENAPI_SPEC_PATH = `${API_V1_BASE_PATH}/openapi.json`;
// The document is a static read, so only the safe methods serve it. Shared by the Hono route and
// the edge fast path in `worker-entrypoint.ts`: anything else must fall through to the auth chain.
export const API_OPENAPI_SPEC_METHODS = ["GET", "HEAD"] as const;
export const API_DOCS_PATH = "/docs/api";
export const API_SWAGGER_PATH = "/swagger";
// Dereferenceable target of the RFC 9457 `type` member: one anchor per stable error code.
export const API_ERRORS_DOCS_PATH = `${API_DOCS_PATH}/errors`;
export const API_AUTH_DOCS_PATH = "/docs/authentication";
// Remote MCP server (Streamable HTTP). Mounted on the OAuth provider in `worker-entrypoint.ts`, so
// it accepts an API key or an OAuth access token; this is the URL users paste into agent clients.
export const MCP_PATH = "/mcp";
export const MCP_DOCS_PATH = "/docs/mcp";

// ---------------------------------------------------------------------------
// Internal admin surface. No path here appears in the OpenAPI document, the RFC 9727 catalog,
// `llms.txt`, the sitemap, or any `WWW-Authenticate` challenge a public route sends. They are
// documented for staff at `ADMIN_API_DOCS_PATH` and nowhere else.
//
// Not secret paths — a guessed path answers 401/403 like any other — but unadvertised ones: the
// authorization is `assertAdminPrincipal` (an `admin:*` scope AND a live admin role), never the
// obscurity. All are edge-routed in `worker-entrypoint.ts` onto the same OAuth provider funnel as
// the public surface, so an admin API key authenticates through exactly one code path.
// ---------------------------------------------------------------------------
// Every scope name in either catalog is far shorter; this is the ceiling an unvalidated scope
// string is bounded by before it reaches the catalog check that actually decides.
export const API_SCOPE_NAME_MAX_LENGTH = 64;
export const ADMIN_API_BASE_PATH = "/api/admin/v1";
export const ADMIN_MCP_PATH = "/mcp/admin";
// The internal document. Served only to an admin cookie session or an admin bearer credential, and
// refused with no `WWW-Authenticate` challenge, so reading it still needs staff access rather than
// the path. Edge-routed in `worker-entrypoint.ts`; the admin panel's reference page links it.
export const ADMIN_API_OPENAPI_PATH = `${ADMIN_API_BASE_PATH}/openapi.json`;
// Version of the published API contract, not of the app; it is the OpenAPI `info.version`.
export const API_VERSION = "1.0.0";
// RFC 9727. One document naming every API this deployment publishes — the REST API and the MCP
// server — as an RFC 9264 linkset, so an agent that knows only the origin can find both. Built from
// these constants and served at the edge; advertised on HTML the two ways llms.txt is.
export const API_CATALOG_PATH = "/.well-known/api-catalog";
export const API_CATALOG_CONTENT_TYPE = "application/linkset+json";
// The catalog is a static read like the OpenAPI document, so only the safe methods serve it.
// Shared by the edge fast path in `worker-entrypoint.ts` and its test: anything else falls through.
export const API_CATALOG_METHODS = ["GET", "HEAD"] as const;
// OAuth 2.1 endpoints. `/oauth/authorize` is our own consent page; the other two are implemented
// by @cloudflare/workers-oauth-provider, which wraps the Worker in `worker-entrypoint.ts`.
export const OAUTH_AUTHORIZE_PATH = "/oauth/authorize";
export const OAUTH_TOKEN_PATH = "/oauth/token";
export const OAUTH_REGISTER_PATH = "/oauth/register";
// The only methods issuance throttling charges. Shared by the gate that enforces it and the edge
// pre-check in `worker-entrypoint.ts`, so widening it can never silently exempt the entrypoint.
export const OAUTH_ISSUANCE_THROTTLED_METHODS: readonly string[] = ["POST"];
// RFC 9728. Advertised on every 401 so MCP/OAuth clients can discover the authorization server.
export const OAUTH_PROTECTED_RESOURCE_PATH = "/.well-known/oauth-protected-resource";
// `URL.hostname` keeps the brackets on an IPv6 literal.
export const LOCAL_HOSTNAMES: readonly string[] = ["localhost", "127.0.0.1", "[::1]"];

/** Classify configured loopback hosts consistently for local effects, origin trust and deployment. */
export function isLocalHostname(hostname: string): boolean {
  const normalized = hostname.toLowerCase().replace(/\.$/, "");
  return LOCAL_HOSTNAMES.includes(normalized) || normalized.endsWith(".localhost");
}

export const PASSWORD_RESET_TOKEN_EXPIRATION_SECONDS = 24 * 60 * 60 // 24 hours
export const EMAIL_VERIFICATION_TOKEN_EXPIRATION_SECONDS = 24 * 60 * 60 // 24 hours
export const MAX_SESSIONS_PER_USER = 5;
export const MAX_TEAMS_CREATED_PER_USER = 3;
export const MAX_TEAMS_JOINED_PER_USER = 10;
export const TEAM_INVITATION_EXPIRY_DAYS = 7;
export const SESSION_COOKIE_NAME = "session";
export const AUTH_SESSION_PRESENT_COOKIE_NAME = "auth_session_present";

// CMS Image Upload Configuration
export const CMS_IMAGES_BASE_PATH = "cms-images" as const;
export const CMS_IMAGES_API_ROUTE = `/api/${CMS_IMAGES_BASE_PATH}` as const;
export const IMAGE_OPTIMIZATION_PATH = "/_next/image";
export const CMS_IMAGE_MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB
// Allow multipart metadata in addition to the largest supported image.
export const SERVER_ACTION_BODY_SIZE_LIMIT = CMS_IMAGE_MAX_FILE_SIZE + 1024 * 1024;
export const CMS_ALLOWED_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
  "image/svg+xml",
] as const;

/**
 * Versions kept per entry. Every save copies the whole entry body into a new row, so history is the
 * fastest-growing thing in the database — uncapped, one heavily edited post outweighs every other
 * table. The newest N are kept and older ones are dropped as each new one lands.
 */
export const CMS_ENTRY_VERSION_HISTORY_LIMIT = 20;

export const CMS_SEO_DESCRIPTION_MAX_LENGTH = 160;
export const CMS_TITLE_MAX_LENGTH = 255;
export const CMS_TAG_NAME_MAX_LENGTH = 100;
export const CMS_TAG_DESCRIPTION_MAX_LENGTH = 1000;
// One ceiling for every stored CSS colour token (tag badge, navigation icon). A colour is a
// short token like `#3b82f6` or `currentColor`, never free text.
export const CMS_COLOR_MAX_LENGTH = 32;
export const CMS_MEDIA_ALT_MAX_LENGTH = 1000;
export const CMS_NAVIGATION_TITLE_MAX_LENGTH = 255;
// Collection caps: an unbounded array is unbounded work per request, the same problem as an
// unbounded string. Generous enough that no real editor hits them.
export const CMS_MAX_TAGS_PER_ENTRY = 50;
export const CMS_MAX_NAVIGATION_NODES = 500;
export const CMS_MAX_SLUGS_PER_LOOKUP = 200;

// Navigation node icons. The admin picks an Iconify key ("lucide:house") and the server pins the
// SVG body onto the row, so the public render never calls the icon service.
export const CMS_ICON_KEY_MAX_LENGTH = 100;
export const CMS_ICON_BODY_MAX_LENGTH = 16 * 1024; // brand logos run to a few KiB
export const CMS_ICON_SEARCH_QUERY_MAX_LENGTH = 64;
// Kept per icon set, so the picker shows every set that matched instead of the one set the
// upstream ranking happens to favour. Times the set count, this is the whole result payload.
export const CMS_ICON_SEARCH_RESULTS_PER_SET = 12;
// Shorter than the 7-day `immutable` max-age the Iconify API sends, so new icons reach the picker sooner.
export const CMS_ICON_SEARCH_CACHE_TTL_SECONDS = 3 * 24 * 60 * 60;
// Names per document request. They ride in the `icons=` query string, so this times
// `CMS_ICON_KEY_MAX_LENGTH` has to stay under the ~16 KB URL limit common proxies apply.
export const CMS_ICON_NAMES_PER_SET_REQUEST = 64;

// An admin-uploaded SVG, parsed into the same pinned body an Iconify icon stores, so the public
// render path cannot tell the two apart. This bounds the whole `<svg>` document the admin sends,
// before the wrapper is stripped and the file is minified: larger than `CMS_ICON_BODY_MAX_LENGTH`
// because the parser has to hold the file as exported to find out what it draws.
export const CMS_ICON_UPLOAD_MAX_LENGTH = 64 * 1024;
// The readable half of a `custom:{slug}-{hash}` key, before the fingerprint is appended.
export const CMS_CUSTOM_ICON_SLUG_MAX_LENGTH = 48;

// Every free-form string a caller can send states a maximum. Without one a request can spend our
// CPU, D1 row budget, and KV value size for free, so these are the shared ceilings for the kinds
// of string that have no domain limit of their own; anything with a real limit gets its own above.
export const ID_MAX_LENGTH = 255;
export const TOKEN_MAX_LENGTH = 512;
export const EMAIL_MAX_LENGTH = 255;
// Turnstile documents its response token as up to 2048 characters.
export const CAPTCHA_TOKEN_MAX_LENGTH = 2048;
// The whole OAuth authorize query string, round-tripped through the consent form.
export const OAUTH_QUERY_MAX_LENGTH = 4096;
export const SEARCH_QUERY_MAX_LENGTH = 100;
export const SLUG_MAX_LENGTH = 255;

// Shared by every schema that collects a person's name (sign-up, passkey registration, profile
// settings) so the limit and its validation copy stay in one place.
export const NAME_MIN_LENGTH = 2;
export const NAME_MAX_LENGTH = 255;

// Ban and unban each record a staff-only internal reason and an optional external one the
// account holder is sent verbatim. One ceiling for both: they are the same kind of bounded free
// text, and both ride on a queue payload that has to stay small.
export const BAN_REASON_MAX_LENGTH = 1000;
// The most recent ban/unban events the admin card and the internal listing return for one user.
export const USER_BAN_EVENT_PAGE_SIZE = 20;
// What staff type into the blocklist form: `spam@example.com`, `*@example.com`, or
// `*@*.example.com`. Two characters wider than an address so the wildcard prefix always fits.
export const BLOCKED_EMAIL_PATTERN_MAX_LENGTH = 255;
// Why a pattern is on the blocklist. Staff-only free text, never shown to a would-be registrant.
export const BLOCKED_EMAIL_REASON_MAX_LENGTH = 1000;
// Bounds the parent-domain candidate list the blocklist matcher builds for one address, so a
// hostile address with hundreds of labels cannot turn one lookup into hundreds of bound values.
export const MAX_EMAIL_DOMAIN_LABELS = 10;

// Shared by team create and team rename so both paths enforce one limit.
export const TEAM_NAME_MAX_LENGTH = 100;
export const TEAM_DESCRIPTION_MAX_LENGTH = 1000;

// Pagination for every admin table. The default and max are also the server-side API contract,
// declared explicitly so that editing or reordering the presentational dropdown list cannot
// silently change what the server accepts; the application constants regression tests keeps the three in step.
export const DEFAULT_ADMIN_TABLE_PAGE_SIZE = 10;
export const MAX_ADMIN_TABLE_PAGE_SIZE = 500;
export const ADMIN_TABLE_PAGE_SIZE_OPTIONS = [10, 20, 30, 40, 50, 100, 300, 500];

// Cloudflare takes at most 100 purge operations per zone purge request, on every plan.
export const ZONE_PURGE_TAGS_PER_REQUEST = 100;

// Vinext's data cache ignores a longer tag (`MAX_TAG_LENGTH` in `vinext/dist/utils/encode-cache-tag`),
// so the tag builder and the purge use this one bound. Cloudflare allows 1,024.
export const CACHE_TAG_MAX_LENGTH = 256;

export interface ApplicationSiteIdentity {
  siteName: string;
  siteUrl: string;
}

/** The full preset additionally selects repository, key branding and public discovery. */
export interface ApplicationIdentity extends ApplicationSiteIdentity {
  githubRepoUrl: string;
  apiKeyPrefixLive: string;
  apiKeyPrefixTest: string;
}

/** Derive only the site identity; installing keys or discovery is a separate application choice. */
export function createApplicationSiteIdentity<const Identity extends ApplicationSiteIdentity>(identity: Identity) {
  const siteName: Identity["siteName"] = identity.siteName;
  return {
    SITE_NAME: siteName,
    SITE_URL: identity.siteUrl,
    SITE_DOMAIN: new URL(identity.siteUrl).hostname,
  };
}

/** Derive identity-dependent URLs and prefixes independently for each consuming application. */
export function createApplicationConstants<const Identity extends ApplicationIdentity>(identity: Identity) {
  const githubRepoUrl: Identity["githubRepoUrl"] = identity.githubRepoUrl;
  const apiKeyPrefixLive: Identity["apiKeyPrefixLive"] = identity.apiKeyPrefixLive;
  const apiKeyPrefixTest: Identity["apiKeyPrefixTest"] = identity.apiKeyPrefixTest;
  const llmsRelation = { href: `${identity.siteUrl}${LLMS_TXT_PATH}`, rel: "describedby", type: "text/plain" } as const;
  const catalogRelation = { href: `${identity.siteUrl}${API_CATALOG_PATH}`, rel: "api-catalog", type: API_CATALOG_CONTENT_TYPE } as const;

  return {
    ...createApplicationSiteIdentity(identity),
    GITHUB_REPO_URL: githubRepoUrl,
    API_KEY_PREFIX_LIVE: apiKeyPrefixLive,
    API_KEY_PREFIX_TEST: apiKeyPrefixTest,
    API_KEY_PREFIX_ADMIN: `${apiKeyPrefixLive}admin_` as const,
    LLMS_DESCRIBED_BY_RELATION: llmsRelation,
    HTML_DISCOVERY_RELATIONS: [llmsRelation, catalogRelation] as const,
  };
}
