import { randomBytes, createHash, timingSafeEqual } from "node:crypto";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { authError, usageError } from "./errors.mjs";
import { readSession, writeSession, withFileLock } from "./config.mjs";

const TOKEN_EXPIRY_SKEW_MS = 30_000;
const LOGIN_TIMEOUT_MS = 180_000;

export async function accessToken(context) {
  if (context.options.tokenStdin) {
    const token = (await readStdin()).trim();
    if (!token || /\s/.test(token)) {
      throw usageError("--token-stdin requires one nonempty token.");
    }
    return token;
  }
  if (context.environmentToken) {
    return context.environmentToken;
  }
  const session = await readSession(context);
  if (!session) {
    throw authError("No credential for this profile and endpoint. Use auth login or provide an API key through the token environment variable/--token-stdin.");
  }
  if (session.expiresAt && session.expiresAt <= Date.now() + TOKEN_EXPIRY_SKEW_MS) {
    return (await refreshSession({ context })).accessToken;
  }
  return session.accessToken;
}

export async function login(context) {
  if (!context.config.allowOAuth) {
    throw usageError("Browser login is unavailable for this package; use a scoped API key.");
  }
  const state = randomBytes(32).toString("base64url");
  const verifier = randomBytes(48).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const controller = new AbortController();
  const interrupted = () => controller.abort(authError("Login interrupted."));
  process.once("SIGINT", interrupted);
  const callback = await listenForCallback({ state, issuer: context.endpoint, signal: controller.signal });
  try {
    const metadata = await discover(context);
    let clientId = context.clientId ?? (await readSession(context))?.clientId;
    if (!clientId) {
      if (!metadata.registration_endpoint) {
        throw usageError("This server does not advertise registration. Set --client-id to a registered public PKCE client or CIMD URL.");
      }
      const registration = await postJson({ context, url: metadata.registration_endpoint, body: { client_name: `${context.config.product} CLI`, redirect_uris: [callback.redirectUri], grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], token_endpoint_auth_method: "none" } });
      clientId = registration.client_id;
      if (typeof clientId !== "string" || !clientId) {
        throw authError("Registration did not return a client_id.");
      }
    }
    const authorizationUrl = new URL(metadata.authorization_endpoint);
    const scope = context.options.scopes ?? process.env[`${context.config.envPrefix}_SCOPES`] ?? context.config.oauth?.scopes?.join(" ") ?? "";
    authorizationUrl.search = new URLSearchParams({ response_type: "code", client_id: clientId, redirect_uri: callback.redirectUri, code_challenge: challenge, code_challenge_method: "S256", state, ...(scope ? { scope } : {}) }).toString();
    process.stderr.write(`Open this URL to authorize this endpoint:\n${authorizationUrl.href}\n`);
    if (context.browser) {
      await openBrowser(authorizationUrl.href).catch(() => process.stderr.write("Could not open the browser. Open the URL above manually.\n"));
    }
    const code = await callback.code;
    const tokens = await tokenRequest({ context, url: metadata.token_endpoint, form: { grant_type: "authorization_code", code, client_id: clientId, redirect_uri: callback.redirectUri, code_verifier: verifier } });
    const session = toSession({ tokens, previous: { clientId, issuer: metadata.issuer, tokenEndpoint: metadata.token_endpoint, revocationEndpoint: metadata.revocation_endpoint } });
    await withFileLock({ filename: context.credentialsFilename, run: () => writeSession({ context, session }) });
    return sessionSummary({ context, session });
  } finally {
    process.removeListener("SIGINT", interrupted);
    await callback.close();
  }
}

export async function refreshSession({ context, force = false }) {
  return withFileLock({ filename: context.credentialsFilename, run: async () => {
    const previous = await readSession(context);
    if (!previous?.refreshToken) {
      throw authError("No refresh token for this endpoint. Run auth login again.");
    }
    if (!force && (!previous.expiresAt || previous.expiresAt > Date.now() + TOKEN_EXPIRY_SKEW_MS)) {
      return previous;
    }
    const url = boundEndpoint({ context, value: previous.tokenEndpoint });
    const tokens = await tokenRequest({ context, url, form: { grant_type: "refresh_token", refresh_token: previous.refreshToken, client_id: previous.clientId } });
    const session = toSession({ tokens, previous });
    await writeSession({ context, session });
    return session;
  } });
}

export async function logout(context) {
  const previous = await withFileLock({ filename: context.credentialsFilename, run: async () => {
    const session = await readSession(context);
    await writeSession({ context, session: null });
    return session;
  } });
  let remote = previous ? "unavailable" : "no-session";
  if (previous?.revocationEndpoint) {
    try {
      await formRequest({ context, url: boundEndpoint({ context, value: previous.revocationEndpoint }), form: { token: previous.refreshToken ?? previous.accessToken, client_id: previous.clientId, token_type_hint: previous.refreshToken ? "refresh_token" : "access_token" } });
      remote = "revoked";
    } catch {
      remote = "failed";
    }
  }
  if (remote === "failed" || remote === "unavailable") {
    process.stderr.write("Local credential removed. Remote revocation was not confirmed; revoke the connected app in account settings.\n");
  }
  return { profile: context.profileName, endpoint: context.endpoint, local: "removed", remote, environmentTokenPresent: Boolean(context.environmentToken) };
}

export function sessionSummary({ context, session }) {
  return { profile: context.profileName, endpoint: context.endpoint, kind: session ? "oauth" : "none", scope: session?.scope ?? null, expiresAt: session?.expiresAt ? new Date(session.expiresAt).toISOString() : null };
}

export async function readStdin() {
  if (process.stdin.isTTY) {
    throw usageError("This input requires piped stdin.");
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of process.stdin) {
    size += chunk.length;
    if (size > 16 * 1024 * 1024) {
      throw usageError("stdin exceeds the 16 MiB input limit.");
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks.map((chunk) => Buffer.from(chunk))).toString("utf8");
}

async function listenForCallback({ state, issuer, signal, timeoutMs = LOGIN_TIMEOUT_MS }) {
  let resolveCode;
  let rejectCode;
  let settled = false;
  const code = new Promise((resolve, reject) => { resolveCode = resolve; rejectCode = reject; });
  void code.catch(() => {});
  const server = createServer((request, response) => {
    const address = server.address();
    const expectedHost = `127.0.0.1:${address.port}`;
    const url = new URL(request.url, `http://${expectedHost}`);
    if (request.method !== "GET" || url.pathname !== "/callback" || request.headers.host !== expectedHost) {
      response.writeHead(404).end();
      return;
    }
    const returnedState = url.searchParams.get("state") ?? "";
    const returnedStateBuffer = Buffer.from(returnedState);
    const stateBuffer = Buffer.from(state);
    const validState = returnedStateBuffer.length === stateBuffer.length && timingSafeEqual(returnedStateBuffer, stateBuffer);
    const returnedIssuer = url.searchParams.get("iss");
    const validIssuer = !returnedIssuer || returnedIssuer.replace(/\/$/, "") === issuer;
    if (settled || !validState || !validIssuer || url.searchParams.getAll("state").length !== 1 || url.searchParams.getAll("code").length > 1) {
      response.writeHead(400).end("Invalid authorization callback.");
      return;
    }
    if (url.searchParams.has("error") || !url.searchParams.get("code")) {
      settled = true;
      response.writeHead(400).end("Authorization denied. Return to the terminal.");
      rejectCode(authError("Authorization was denied or no code was returned."));
      return;
    }
    settled = true;
    response.writeHead(200, { "Content-Type": "text/plain", "Cache-Control": "no-store" }).end("Authorization received. You can close this window.");
    resolveCode(url.searchParams.get("code"));
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const abort = () => rejectCode(signal?.reason ?? authError("Login interrupted."));
  signal?.addEventListener("abort", abort, { once: true });
  if (signal?.aborted) {
    abort();
  }
  const timer = setTimeout(() => rejectCode(authError("Login timed out. Run auth login again.")), timeoutMs);
  return { code, redirectUri: `http://127.0.0.1:${server.address().port}/callback`, close: async () => {
    clearTimeout(timer);
    signal?.removeEventListener("abort", abort);
    server.closeAllConnections();
    await new Promise((resolve) => { server.close(resolve); });
  } };
}

async function discover(context) {
  const response = await fetch(`${context.endpoint}/.well-known/oauth-authorization-server`, { redirect: "error", signal: AbortSignal.timeout(context.timeoutMs) });
  if (!response.ok) {
    throw authError(`OAuth discovery failed (HTTP ${response.status}). Set up OAuth on this endpoint or use an API key.`);
  }
  const metadata = await response.json();
  if (typeof metadata.issuer !== "string" || metadata.issuer.replace(/\/$/, "") !== context.endpoint) {
    throw authError("OAuth issuer does not match the selected endpoint.");
  }
  for (const name of ["authorization_endpoint", "token_endpoint", "registration_endpoint", "revocation_endpoint"]) {
    if (metadata[name]) {
      metadata[name] = boundEndpoint({ context, value: metadata[name] });
    } else if (["authorization_endpoint", "token_endpoint"].includes(name)) {
      throw authError(`OAuth discovery is missing ${name}.`);
    }
  }
  if (metadata.code_challenge_methods_supported && !metadata.code_challenge_methods_supported.includes("S256")) {
    throw authError("OAuth server does not advertise S256 PKCE.");
  }
  return metadata;
}

function boundEndpoint({ context, value }) {
  const url = new URL(value);
  if (url.origin !== context.endpoint || url.username || url.password || url.hash) {
    throw authError("OAuth endpoint is outside the selected issuer.");
  }
  return url.href;
}

async function tokenRequest(options) {
  const tokens = await formRequest(options);
  if (!tokens || typeof tokens.access_token !== "string" || !tokens.access_token || String(tokens.token_type).toLowerCase() !== "bearer" || (tokens.expires_in !== undefined && (!Number.isFinite(Number(tokens.expires_in)) || Number(tokens.expires_in) <= 0))) {
    throw authError("OAuth server returned an invalid bearer token response.");
  }
  return tokens;
}

async function formRequest({ context, url, form }) {
  const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" }, body: new URLSearchParams(form), redirect: "error", signal: AbortSignal.timeout(context.timeoutMs) });
  if (!response.ok) {
    throw authError(`OAuth request failed (HTTP ${response.status}). Run auth login again if the grant expired or was revoked.`);
  }
  const text = await response.text();
  return text ? JSON.parse(text) : null;
}

async function postJson({ context, url, body }) {
  const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(body), redirect: "error", signal: AbortSignal.timeout(context.timeoutMs) });
  if (!response.ok) {
    throw authError(`Client registration failed (HTTP ${response.status}). Use --client-id for a registered public client.`);
  }
  return response.json();
}

function toSession({ tokens, previous }) {
  return { ...previous, accessToken: tokens.access_token, refreshToken: tokens.refresh_token ?? previous.refreshToken, scope: tokens.scope ?? previous.scope, expiresAt: tokens.expires_in ? Date.now() + Number(tokens.expires_in) * 1000 : null };
}

async function openBrowser(url) {
  const [command, args] = process.platform === "darwin" ? ["open", [url]] : process.platform === "win32" ? ["rundll32", ["url.dll,FileProtocolHandler", url]] : ["xdg-open", [url]];
  await new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: "ignore" });
    child.once("error", reject);
    child.once("close", (code) => code === 0 ? resolve() : reject(new Error("Browser launch failed.")));
  });
}
