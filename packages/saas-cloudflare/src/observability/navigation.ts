const REDIRECT_DIGEST_PREFIX = "NEXT_REDIRECT;";
const HTTP_FALLBACK_DIGEST_PREFIX = "NEXT_HTTP_ERROR_FALLBACK;";

// Vinext and Next.js share the redirect prefix, including their different digest formats.
export function isRedirectSignal(error: unknown): boolean {
  return navigationDigest(error)?.startsWith(REDIRECT_DIGEST_PREFIX) ?? false;
}

export function isNavigationSignal(error: unknown): boolean {
  const digest = navigationDigest(error);
  return isRedirectSignal(error) || digest === "NEXT_NOT_FOUND" || Boolean(digest?.startsWith(HTTP_FALLBACK_DIGEST_PREFIX));
}

function navigationDigest(error: unknown): string | undefined {
  return error instanceof Error && "digest" in error && typeof error.digest === "string" ? error.digest : undefined;
}
