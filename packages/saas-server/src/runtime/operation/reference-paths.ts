import { API_DOCS_PATH } from "@xsaas/app/config/constants.ts";

const OPERATION_DOCS_PREFIX = `${API_DOCS_PATH}/operations/`;

export function apiOperationPathname(operationId: string): string {
  return `${OPERATION_DOCS_PREFIX}${encodeURIComponent(operationId)}`;
}

/** The page validates the ID against OpenAPI; this only identifies the code-owned route family. */
export function isApiOperationPathname(pathname: string): boolean {
  if (!pathname.startsWith(OPERATION_DOCS_PREFIX)) {
    return false;
  }
  const segment = pathname.slice(OPERATION_DOCS_PREFIX.length);
  return segment.length > 0 && !segment.includes("/");
}
