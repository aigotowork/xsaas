import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, writeFile, rm, lstat } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import { usageError } from "./errors.mjs";

const LOCK_WAIT_MS = 5000;
const LOCK_POLL_MS = 50;
const SETTINGS_KEYS = new Set(["endpoint", "team", "format", "timeoutSeconds", "browser", "credentialStore", "clientId"]);

export async function resolveContext({ config, options, sdkRuntime, requireEndpoint = true }) {
  const env = (key) => process.env[`${config.envPrefix}_${key}`];
  const { filename, store, profile, profileName } = await readProfileConfig({ config, options, env });
  const endpoint = resolveEndpoint({ value: options.endpoint ?? env("ENDPOINT") ?? profile.endpoint ?? config.endpoint, sdkRuntime, requireEndpoint });
  const settings = resolveRequestSettings({ options, profile, env });
  return { config, options, sdkRuntime, filename, store, profile, profileName, endpoint, ...settings, team: options.team ?? env("TEAM") ?? profile.team, clientId: options.clientId ?? env("CLIENT_ID") ?? profile.clientId ?? config.oauth?.clientId, environmentToken: env("TOKEN"), credentialsFilename: path.join(path.dirname(filename), "credentials.json") };
}

async function readProfileConfig({ config, options, env }) {
  const defaultBase = userConfigDirectory();
  const filename = path.resolve(options.config ?? env("CONFIG") ?? path.join(defaultBase, config.configDirectory, "config.json"));
  const store = await readJson({ filename }) ?? { version: 1, currentProfile: "default", profiles: {} };
  if (store.version !== 1 || !store.profiles || typeof store.profiles !== "object" || Array.isArray(store.profiles)) {
    throw usageError("Invalid profile config file.");
  }
  const profileName = options.profile ?? env("PROFILE") ?? store.currentProfile ?? "default";
  if (!/^[a-zA-Z0-9_-]{1,80}$/.test(profileName)) {
    throw usageError("Profile must contain 1–80 letters, numbers, underscores or dashes.");
  }
  const profile = Object.hasOwn(store.profiles, profileName) ? store.profiles[profileName] : {};
  return { filename, store, profile, profileName };
}

function resolveEndpoint({ value, sdkRuntime, requireEndpoint }) {
  let endpoint;
  try {
    endpoint = value ? sdkRuntime.normalizeEndpoint(value) : null;
  } catch (error) {
    throw usageError(error.message);
  }
  if (!endpoint && requireEndpoint) {
    throw usageError("Set --endpoint, the endpoint environment variable, or a profile endpoint.");
  }
  return endpoint;
}

function userConfigDirectory() {
  if (process.platform === "win32") {
    return process.env.APPDATA ?? path.join(homedir(), "AppData", "Roaming");
  }
  if (process.platform === "darwin") {
    return path.join(homedir(), "Library", "Application Support");
  }
  return process.env.XDG_CONFIG_HOME ?? path.join(homedir(), ".config");
}

function resolveRequestSettings({ options, profile, env }) {
  const format = options.format ?? env("FORMAT") ?? profile.format ?? "json";
  if (!["json", "text"].includes(format)) {
    throw usageError("--format must be json or text.");
  }
  const timeoutSeconds = Number(options.timeoutSeconds ?? env("TIMEOUT_SECONDS") ?? profile.timeoutSeconds ?? 30);
  if (!Number.isFinite(timeoutSeconds) || timeoutSeconds <= 0 || timeoutSeconds > 3600) {
    throw usageError("--timeout-seconds must be a positive number no greater than 3600.");
  }
  const browserValue = options.browser ?? env("BROWSER") ?? profile.browser ?? true;
  if (![true, false, "true", "false"].includes(browserValue)) {
    throw usageError("Browser setting must be true or false.");
  }
  const credentialStore = options.credentialStore ?? env("CREDENTIAL_STORE") ?? profile.credentialStore ?? "file";
  if (credentialStore !== "file") {
    throw usageError("This CLI supports --credential-store file. Use an environment token to avoid credential files.");
  }
  return { format, timeoutMs: timeoutSeconds * 1000, browser: browserValue === true || browserValue === "true", credentialStore };
}

export async function updateProfile({ context, name, settings, select = false, remove = false }) {
  if (!/^[a-zA-Z0-9_-]{1,80}$/.test(name)) {
    throw usageError("Invalid profile name.");
  }
  for (const key of Object.keys(settings ?? {})) {
    if (!SETTINGS_KEYS.has(key)) {
      throw usageError(`Unknown profile setting: ${key}`);
    }
  }
  await withFileLock({ filename: context.filename, run: async () => {
    const store = await readJson({ filename: context.filename }) ?? { version: 1, currentProfile: "default", profiles: {} };
    if (remove) {
      delete store.profiles[name];
      if (store.currentProfile === name) {
        store.currentProfile = "default";
      }
    } else {
      const previous = Object.hasOwn(store.profiles, name) ? store.profiles[name] : {};
      Object.defineProperty(store.profiles, name, { value: { ...previous, ...settings }, enumerable: true, configurable: true, writable: true });
      if (select) {
        store.currentProfile = name;
      }
    }
    await atomicJson({ filename: context.filename, value: store });
  } });
}

export async function readSession(context) {
  const credentials = await readJson({ filename: context.credentialsFilename, secure: true });
  return credentials?.sessions?.[sessionKey(context)];
}

export async function writeSession({ context, session }) {
  const credentials = await readJson({ filename: context.credentialsFilename, secure: true }) ?? { version: 1, sessions: {} };
  const key = sessionKey(context);
  if (session) {
    credentials.sessions[key] = session;
  } else {
    delete credentials.sessions[key];
  }
  await atomicJson({ filename: context.credentialsFilename, value: credentials });
}

export async function withFileLock({ filename, run }) {
  await mkdir(path.dirname(filename), { recursive: true, mode: 0o700 });
  const lock = `${filename}.lock`;
  const deadline = Date.now() + LOCK_WAIT_MS;
  while (true) {
    try {
      await mkdir(lock, { mode: 0o700 });
      break;
    } catch (error) {
      if (error.code !== "EEXIST") {
        throw error;
      }
      if (Date.now() >= deadline) {
        throw usageError(`Credential/config lock is busy: ${lock}. If its process exited, remove this lock directory and retry.`);
      }
      await new Promise((resolve) => { setTimeout(resolve, LOCK_POLL_MS); });
    }
  }
  try {
    return await run();
  } finally {
    await rm(lock, { recursive: true, force: true });
  }
}

async function readJson({ filename, secure = false }) {
  try {
    const stat = await lstat(filename);
    if (!stat.isFile() || stat.isSymbolicLink() || (secure && process.platform !== "win32" && (stat.mode & 0o077) !== 0)) {
      throw usageError(`Unsafe file permissions or type: ${filename}. Credential files require mode 0600.`);
    }
    return JSON.parse(await readFile(filename, "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") {
      return null;
    }
    if (error instanceof SyntaxError) {
      throw usageError(`Invalid JSON in ${filename}.`);
    }
    throw error;
  }
}

async function atomicJson({ filename, value }) {
  await mkdir(path.dirname(filename), { recursive: true, mode: 0o700 });
  const temporary = `${filename}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`, { mode: 0o600, flag: "wx" });
    await rename(temporary, filename);
  } finally {
    await rm(temporary, { force: true });
  }
}

function sessionKey(context) {
  return JSON.stringify([context.config.command, context.profileName, context.endpoint]);
}
