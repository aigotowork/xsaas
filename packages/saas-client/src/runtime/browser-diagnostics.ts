import { ORPCError } from "@orpc/client";
import { browserErrorDataSchema } from "@xsaas/saas-server/contracts/browser-error.ts";

/** Browser logs contain transport metadata and code locations, never errors' arbitrary data or request URLs. */
export function reportBrowserFault({ error, source }: { error: unknown; source: "transport" | "action" | "route" }): void {
  if (error instanceof Error && error.name === "AbortError") {
    return;
  }
  if (error instanceof ORPCError) {
    if (source !== "transport" && error.data && typeof error.data === "object" && "diagnosticReported" in error.data && error.data.diagnosticReported === true) {
      return;
    }
    if (error.status < 500) {
      return;
    }
  }
  const parsed = error instanceof ORPCError ? browserErrorDataSchema.safeParse(error.data) : undefined;
  console.error("app.browser.fault", JSON.stringify({
    source,
    code: error instanceof ORPCError ? error.code : "CLIENT_ERROR",
    ...(parsed?.success ? { requestId: parsed.data.requestId, phase: parsed.data.phase } : {}),
    // Keep code locations for swallowed loader/render errors, excluding their potentially private message.
    ...(source === "route" && error instanceof Error ? { stack: browserDiagnosticStack(error.stack) } : {}),
  }));
}

/** Retain only code-resource locations; dev absolute worktree prefixes and all URL data are omitted. */
export function browserDiagnosticStack(stack: string | undefined): string | undefined {
  const frames = (stack ?? "").split("\n").slice(0, 17).flatMap((line) => {
    const location = line.match(/(?:https?:\/\/[^\s)]+|\/(?:_next\/static\/|@fs\/|packages\/|apps\/|node_modules\/\.vite\/|src\/)[^\s)]+):\d+:\d+/)?.[0];
    const match = location?.match(/^(.*):(\d+):(\d+)$/);
    if (!match) {
      return [];
    }
    let pathname: string;
    try {
      pathname = new URL(match[1], "https://diagnostic.invalid").pathname;
    } catch {
      return [];
    }
    if (pathname.startsWith("/@fs/")) {
      pathname = pathname.match(/\/(?:packages\/[^/]+\/src|apps\/[^/]+\/(?:client\/src|\.cache\/client-vite\/deps))\/.*$/)?.[0] ?? "";
    }
    const codeResource = /^\/(?:_next\/static\/chunks|packages\/[\w-]+\/src|apps\/[\w-]+\/(?:client\/src|\.cache\/client-vite\/deps)|node_modules\/\.vite\/deps|src)\/[\w@./~-]+\.(?:[cm]?js|[jt]sx?)$/.test(pathname);
    return codeResource && !pathname.split("/").includes("..") ? [`    at ${pathname}:${match[2]}:${match[3]}`] : [];
  });
  return frames.length > 0 ? frames.join("\n") : undefined;
}
