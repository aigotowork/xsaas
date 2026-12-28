/** @aiPurpose Verify lint diagnostic routing preserves native streams and failure status. */
import { Writable } from "node:stream";
import { describe, expect, it } from "vitest";
import { runDiagnosticCommand } from "./diagnostics.mjs";

describe("diagnostic guidance wrapper", () => {
  it("preserves native output and exit status while adding guidance only to stderr", async () => {
    const stdout = captureStream();
    const stderr = captureStream();
    const routes = new Map([[
      "project/example",
      { path: "docs/engineering-governance/rules.md#projectexample", principle: "Keep behavior clear.", fix: "Use its named owner." },
    ]]);
    const result = await runDiagnosticCommand({
      command: process.execPath,
      args: ["-e", "process.stdout.write('native position 4:2 project(example): found; typescript(no-explicit-any)\\n'); process.stderr.write('native warning\\n'); process.exitCode = 7"],
      tool: "oxlint",
      routes,
      stdout: stdout.stream,
      stderr: stderr.stream,
    });

    expect(stdout.text()).toBe("native position 4:2 project(example): found; typescript(no-explicit-any)\n");
    expect(stderr.text()).toBe("native warning\n\n[guidance] project/example — Keep behavior clear.\n修复：Use its named owner.\ndocs/engineering-governance/rules.md#projectexample\n\n[guidance] typescript/no-explicit-any — Apply the native rule's constraint in the configured scope and judge the code against its actual contract.\n修复：Use the official rule behavior and the local code-quality guidance; preserve domain semantics and narrow justified exceptions.\nhttps://oxc.rs/docs/guide/usage/linter/rules/typescript/no-explicit-any.html; .oxlintrc.json; docs/engineering-governance/code-quality.md#代码质量与既有规则\n");
    expect(result).toEqual({ code: 7, signal: null });
  });

  it("keeps diagnostics without a project route native-only", async () => {
    const stdout = captureStream();
    const stderr = captureStream();
    const result = await runDiagnosticCommand({
      command: process.execPath,
      args: ["-e", "process.stdout.write('native warning\\n')"],
      tool: "oxlint",
      routes: new Map(),
      stdout: stdout.stream,
      stderr: stderr.stream,
    });

    expect(stdout.text()).toBe("native warning\n");
    expect(stderr.text()).toBe("");
    expect(result).toEqual({ code: 0, signal: null });
  });

  it.each(["stdout", "stderr"] as const)("leaves successful native rule timings on %s unchanged across chunks", async (stream) => {
    const stdout = captureStream();
    const stderr = captureStream();
    const chunks = [
      "Found 0 warnings and 0 errors.\nFinished in 32.9s on 11 files with 119 rules using 2 threads.\n\nRule tim",
      "ings:\nRule                                                   Time (ms)  Relative  Calls  Source\n",
      "----------------------------------------------------  ----------  --------  -----  ---------\nproject/no-server-capabilities-in-client",
      "                 676.771     63.4%     66  js-plugin\nanti-slop/no-object-",
      "parameters                            44.168      4.1%    190  js-plugin\n",
      "project/require-component-stories                        132.266     12.4%     15  js-plugin\neslint/complexity                                         18.329      1.7%    177  native",
    ];
    const result = await runDiagnosticCommand({
      command: process.execPath,
      args: chunkedOutput({ chunks: chunks.map((text) => ({ stream, text })) }),
      tool: "oxlint", routes: new Map(), stdout: stdout.stream, stderr: stderr.stream,
    });

    expect(stdout.text()).toBe(stream === "stdout" ? chunks.join("") : "");
    expect(stderr.text()).toBe(stream === "stderr" ? chunks.join("") : "");
    expect(result).toEqual({ code: 0, signal: null });
  });

  it("routes actual diagnostics on both streams alongside timings even when the command succeeds", async () => {
    const stdout = captureStream();
    const stderr = captureStream();
    const chunks: { stream: "stdout" | "stderr"; text: string }[] = [
      { stream: "stdout", text: "fixture.ts:4:2: warning project(exam" },
      { stream: "stdout", text: "ple): native finding\nRule timings:\nproject/require-component-stories    132.266  12.4%  15  js-plugin\n" },
      { stream: "stderr", text: "\u001b[33m⚠ typescript(no-explicit-" },
      { stream: "stderr", text: "any): native warning\u001b[0m\n" },
      { stream: "stdout", text: "fixture.ts:5:2: warning project/example: repeated finding\n  6:2  warning  native finding  \u001b[33mproject/" },
      { stream: "stdout", text: "example\u001b[0m" },
    ];
    const result = await runDiagnosticCommand({
      command: process.execPath,
      args: chunkedOutput({ chunks }),
      tool: "oxlint", routes: new Map(), stdout: stdout.stream, stderr: stderr.stream,
    });

    expect(stdout.text()).toBe(chunks.filter((chunk) => chunk.stream === "stdout").map((chunk) => chunk.text).join(""));
    expect(stderr.text().startsWith(chunks.filter((chunk) => chunk.stream === "stderr").map((chunk) => chunk.text).join(""))).toBe(true);
    expect(stderr.text().match(/\[guidance\] project\/example —/g)).toHaveLength(1);
    expect(stderr.text().match(/\[guidance\] typescript\/no-explicit-any —/g)).toHaveLength(1);
    expect(stderr.text()).not.toContain("[guidance] project/require-component-stories");
    expect(result).toEqual({ code: 0, signal: null });
  });

  it.each(["project(example)", "project/example"])("preserves chunked Oxlint JSON with diagnostic code %s", async (code) => {
    const stdout = captureStream();
    const stderr = captureStream();
    const chunks = [
      '{"diagnostics":[{"message":"' + "long diagnostic context ".repeat(30) + '","co',
      'de":"' + code.slice(0, 10),
      code.slice(10) + '","severity":"warning","filename":"fixture.ts","labels":[]}],"numberOfWarnings":1,"numberOfErrors":0}',
    ];
    const result = await runDiagnosticCommand({
      command: process.execPath,
      args: chunkedOutput({ chunks: chunks.map((text) => ({ stream: "stdout", text })), code: 3 }),
      tool: "oxlint", routes: new Map(), stdout: stdout.stream, stderr: stderr.stream,
    });

    expect(stdout.text()).toBe(chunks.join(""));
    expect(JSON.parse(stdout.text()).diagnostics[0].code).toBe(code);
    expect(stderr.text().match(/\[guidance\] project\/example —/g)).toHaveLength(1);
    expect(result).toEqual({ code: 3, signal: null });
  });

  it("routes a final slash-form diagnostic without a trailing newline", async () => {
    const stdout = captureStream();
    const stderr = captureStream();
    const payload = "  4:2  warning  native finding  project/example";
    const result = await runDiagnosticCommand({
      command: process.execPath,
      args: chunkedOutput({ chunks: [{ stream: "stdout", text: payload }] }),
      tool: "oxlint", routes: new Map(), stdout: stdout.stream, stderr: stderr.stream,
    });

    expect(stdout.text()).toBe(payload);
    expect(stderr.text().match(/\[guidance\] project\/example —/g)).toHaveLength(1);
    expect(result).toEqual({ code: 0, signal: null });
  });

  it("makes a missing project design route actionable instead of silently omitting guidance", async () => {
    const stdout = captureStream();
    const stderr = captureStream();
    const result = await runDiagnosticCommand({
      command: process.execPath,
      args: ["-e", "process.stdout.write('project(new-rule): rejected\\n'); process.exitCode = 1"],
      tool: "oxlint", routes: new Map(), stdout: stdout.stream, stderr: stderr.stream,
    });
    expect(stdout.text()).toBe("project(new-rule): rejected\n");
    expect(stderr.text()).toContain("no owning design guidance");
    expect(stderr.text()).toContain("docs/engineering-governance/rules.md#governancerule-documentation");
    expect(result).toEqual({ code: 1, signal: null });
  });

  it("routes a native Stylelint rule to its official reference and project scope", async () => {
    const stdout = captureStream();
    const stderr = captureStream();
    const result = await runDiagnosticCommand({
      command: process.execPath,
      args: ["-e", "process.stdout.write('  1:5  ✖ Disallowed named color \\\"red\\\" color-named\\n')"],
      tool: "stylelint",
      routes: new Map(),
      stdout: stdout.stream,
      stderr: stderr.stream,
    });

    expect(stdout.text()).toBe("  1:5  ✖ Disallowed named color \"red\" color-named\n");
    expect(stderr.text()).toContain("https://stylelint.io/user-guide/rules/color-named/");
    expect(stderr.text()).toContain("stylelint.config.mjs; docs/engineering-governance/code-quality.md#代码质量与既有规则");
    expect(result).toEqual({ code: 0, signal: null });
  });

  it("leaves Stylelint JSON intact while routing its rule field", async () => {
    const stdout = captureStream();
    const stderr = captureStream();
    const payload = '[{"warnings":[{"rule":"color-named","text":"Do not use named colors"}]}]';
    const result = await runDiagnosticCommand({
      command: process.execPath,
      args: ["-e", "process.stdout.write(" + JSON.stringify(payload) + ")"],
      tool: "stylelint",
      routes: new Map(),
      stdout: stdout.stream,
      stderr: stderr.stream,
    });

    expect(JSON.parse(stdout.text())[0].warnings[0].rule).toBe("color-named");
    expect(stderr.text()).toContain("https://stylelint.io/user-guide/rules/color-named/");
    expect(result).toEqual({ code: 0, signal: null });
  });

  it("preserves Stylelint JSON and guidance when its rule field spans chunks", async () => {
    const stdout = captureStream();
    const stderr = captureStream();
    const chunks = ['[{"warnings":[{"ru', 'le":"color-', 'named","text":"Do not use named colors"}]}]'];
    const result = await runDiagnosticCommand({
      command: process.execPath,
      args: chunkedOutput({ chunks: chunks.map((text) => ({ stream: "stdout", text })), code: 2 }),
      tool: "stylelint", routes: new Map(), stdout: stdout.stream, stderr: stderr.stream,
    });

    expect(stdout.text()).toBe(chunks.join(""));
    expect(stderr.text()).toContain("https://stylelint.io/user-guide/rules/color-named/");
    expect(result).toEqual({ code: 2, signal: null });
  });
});

function chunkedOutput({ chunks, code = 0 }: { chunks: { stream: "stdout" | "stderr"; text: string }[]; code?: number }) {
  return ["-e", `const chunks = ${JSON.stringify(chunks)};
function writeNext() {
  const chunk = chunks.shift();
  if (!chunk) {
    process.exitCode = ${code};
    return;
  }
  process[chunk.stream].write(chunk.text, () => setTimeout(writeNext, 10));
}
writeNext();`];
}

function captureStream() {
  const chunks: Buffer[] = [];
  return {
    stream: new Writable({ write(chunk, _encoding, callback) { chunks.push(Buffer.from(chunk)); callback(); } }),
    text: () => Buffer.concat(chunks).toString("utf8"),
  };
}
