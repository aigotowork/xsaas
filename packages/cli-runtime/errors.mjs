export function usageError(message) {
  return Object.assign(new Error(message), { exitCode: 2, code: "CLI_INPUT_ERROR" });
}

export function authError(message) {
  return Object.assign(new Error(message), { exitCode: 3, code: "CLI_AUTH_ERROR" });
}

export function writeResult(value) {
  process.stdout.write(`${JSON.stringify(value ?? null)}\n`);
}

export function reportError(error) {
  const status = error.status ?? error.problem?.status;
  const exitCode = error.exitCode ?? ([401, 403].includes(status) ? 3 : 1);
  const problem = error.problem ?? { code: error.code ?? "CLI_REQUEST_ERROR", detail: error.message ?? String(error) };
  process.stderr.write(`${JSON.stringify({ error: problem })}\n`);
  process.exitCode = exitCode;
}
