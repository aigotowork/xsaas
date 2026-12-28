import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

interface CopyCase {
  name: string;
  source: string;
  warnings: number;
  file?: string;
}

interface Diagnostic {
  filename: string;
  severity: string;
  code: string;
  message: string;
  labels: { span: { offset: number; length: number } }[];
}

const TOAST_IMPORT = 'import { toast } from "sonner"; ';
const CASES: CopyCase[] = [
  { name: "jsx-text", source: 'const ui = <button>Save changes</button>;', warnings: 1 },
  { name: "jsx-chinese", source: 'const ui = <button>保存</button>;', warnings: 1 },
  { name: "jsx-spanish", source: 'const ui = <button>Continuar</button>;', warnings: 1 },
  { name: "jsx-entity", source: 'const ui = <button>&#x53;ave</button>;', warnings: 1 },
  { name: "jsx-numeric-entities", source: 'const ui = <button>&#83;&#x61;&#x76;&#x65;</button>;', warnings: 1 },
  { name: "jsx-named-letter-entity", source: 'const ui = <button>&eacute;</button>;', warnings: 1 },
  { name: "jsx-invalid-entity", source: 'const ui = <span>&#x110000;</span>;', warnings: 1 },
  { name: "jsx-expression", source: 'const ui = <div>{"Save"}</div>;', warnings: 1 },
  { name: "jsx-fragment", source: 'const ui = <>{"Save"}</>;', warnings: 1 },
  { name: "jsx-template", source: 'const ui = <div>{`Saved ${count} items`}</div>;', warnings: 1 },
  { name: "jsx-template-interpolation", source: 'const ui = <div>{`${"Save"}`}</div>;', warnings: 1 },
  { name: "jsx-conditional", source: 'const ui = <div>{ok ? "Saved" : "Failed"}</div>;', warnings: 2 },
  { name: "jsx-and", source: 'const ui = <div>{status === "ready" && "Saved"}</div>;', warnings: 1 },
  { name: "jsx-or", source: 'const ui = <div>{value || "Unknown"}</div>;', warnings: 1 },
  { name: "jsx-nullish", source: 'const ui = <div>{value ?? "Unknown"}</div>;', warnings: 1 },
  { name: "jsx-concatenation", source: 'const ui = <div>{"Hello " + name}</div>;', warnings: 1 },
  { name: "jsx-array", source: 'const ui = <div>{["Save", "Cancel"]}</div>;', warnings: 2 },
  { name: "jsx-ts-cast", source: 'const ui = <div>{("Save" as string)!}</div>;', warnings: 1 },
  { name: "jsx-ts-satisfies", source: 'const ui = <div>{"Save" satisfies string}</div>;', warnings: 1 },
  { name: "jsx-sequence", source: 'const ui = <div>{(log("machine"), "Save")}</div>;', warnings: 1 },
  { name: "jsx-attributes", source: 'const ui = <input placeholder="Email address" title={"Enter email"} aria-label="Email" />;', warnings: 3 },
  { name: "jsx-attribute-fallback", source: 'const ui = <Input placeholder={value || "Email"} />;', warnings: 1 },
  { name: "jsx-attribute-template", source: 'const ui = <div aria-label={`Open ${name}`} />;', warnings: 1 },
  { name: "jsx-alt", source: 'const ui = <img alt="Workspace logo" src="/logo.svg" />;', warnings: 1 },
  { name: "jsx-component-props", source: 'const ui = <Field label="Email" description="Required" helperText="Use your work email" />;', warnings: 3 },
  { name: "jsx-component-children", source: 'const ui = <Button children="Save" />;', warnings: 1 },
  { name: "jsx-submit-value", source: 'const ui = <input type="submit" value="Save" />;', warnings: 1 },
  { name: "jsx-reset-value", source: 'const ui = <input type={"reset"} value={"Reset"} />;', warnings: 1 },
  { name: "jsx-button-value", source: 'const ui = <input type="button" value="Open" />;', warnings: 1 },
  { name: "custom-code-is-ui", source: 'const ui = <Code>Copy</Code>;', warnings: 1 },
  { name: "antd-code", source: 'import { Typography } from "antd"; const ui = <Typography.Text code>NULL</Typography.Text>;', warnings: 0 },
  { name: "antd-code-alias", source: 'import { Typography as Type } from "antd"; const ui = <Type.Text code={true}>NULL</Type.Text>;', warnings: 0 },
  { name: "antd-code-nested", source: 'import { Typography } from "antd"; const ui = <Typography.Text code><span>{"GET /v1"}</span></Typography.Text>;', warnings: 0 },
  { name: "antd-code-title-is-ui", source: 'import { Typography } from "antd"; const ui = <Typography.Text code title="Copy">NULL</Typography.Text>;', warnings: 1 },
  { name: "antd-code-false", source: 'import { Typography } from "antd"; const ui = <Typography.Text code={false}>Save</Typography.Text>;', warnings: 1 },
  { name: "antd-code-dynamic", source: 'import { Typography } from "antd"; const ui = <Typography.Text code={enabled}>Save</Typography.Text>;', warnings: 1 },
  { name: "antd-code-overridden", source: 'import { Typography } from "antd"; const ui = <Typography.Text code {...props}>Save</Typography.Text>;', warnings: 1 },
  { name: "antd-code-final", source: 'import { Typography } from "antd"; const ui = <Typography.Text {...props} code>NULL</Typography.Text>;', warnings: 0 },
  { name: "antd-no-code", source: 'import { Typography } from "antd"; const ui = <Typography.Text>Save</Typography.Text>;', warnings: 1 },
  { name: "antd-code-shadowed", source: 'import { Typography } from "antd"; function work(Typography) { return <Typography.Text code>Save</Typography.Text>; }', warnings: 1 },
  { name: "unrelated-typography-code", source: 'import { Typography } from "./ui"; const ui = <Typography.Text code>Save</Typography.Text>;', warnings: 1 },
  { name: "unimported-typography-code", source: 'const ui = <Typography.Text code>Save</Typography.Text>;', warnings: 1 },
  { name: "code-title-is-ui", source: 'const ui = <code title="Copy command">curl /api</code>;', warnings: 1 },
  { name: "toast-message", source: TOAST_IMPORT + 'toast("Saved");', warnings: 1 },
  { name: "toast-message-callback", source: TOAST_IMPORT + 'toast(() => "Saved");', warnings: 1 },
  { name: "toast-method", source: TOAST_IMPORT + 'toast.success("Saved");', warnings: 1 },
  { name: "toast-fallback", source: TOAST_IMPORT + 'toast.error(error.message ?? "Something failed");', warnings: 1 },
  { name: "toast-import-alias", source: 'import { toast as notify } from "sonner"; notify.warning("Expired");', warnings: 1 },
  { name: "toast-namespace", source: 'import * as notifications from "sonner"; notifications.toast.info("Saved");', warnings: 1 },
  { name: "toast-namespace-call", source: 'import * as notifications from "sonner"; notifications.toast("Saved");', warnings: 1 },
  { name: "toast-computed-method", source: TOAST_IMPORT + 'toast["success"]("Saved");', warnings: 1 },
  { name: "toast-optional", source: TOAST_IMPORT + 'toast?.success("Saved");', warnings: 1 },
  { name: "toast-hoisted-import", source: 'toast.info("Saved"); import { toast } from "sonner";', warnings: 1 },
  { name: "toast-description", source: TOAST_IMPORT + 'toast(t("saved"), { description: "Changes applied" });', warnings: 1 },
  { name: "toast-action", source: TOAST_IMPORT + 'toast(t("saved"), { action: { label: "Undo", onClick() {} }, cancel: { label: "Dismiss" } });', warnings: 2 },
  { name: "toast-action-node", source: TOAST_IMPORT + 'toast(t("saved"), { action: "Undo", cancel: "Dismiss" });', warnings: 2 },
  { name: "toast-promise", source: TOAST_IMPORT + 'toast.promise(request, { loading: "Saving", success: () => "Saved", error: () => "Failed" });', warnings: 3 },
  { name: "toast-promise-description", source: TOAST_IMPORT + 'toast.promise(request, { description: "Please wait" });', warnings: 1 },
  { name: "jsx-translated", source: 'const ui = <button aria-label={t("save")}>{t("save")}</button>;', warnings: 0 },
  { name: "jsx-rich-translated", source: 'const ui = <div>{t.rich("message", { strong: (chunk) => <strong>{chunk}</strong> })}</div>;', warnings: 0 },
  { name: "jsx-user-content", source: 'const ui = <div title={post.title}>{post.content}{user.name}</div>;', warnings: 0 },
  { name: "jsx-guard-string", source: 'const ui = <div>{"ready" && t("save")}</div>;', warnings: 0 },
  { name: "jsx-condition-identifier", source: 'const ui = <div>{status === "ready" ? t("save") : t("wait")}</div>;', warnings: 0 },
  { name: "jsx-machine-attributes", source: 'const ui = <div className="layout" id="sidebar" data-state="open"><a href="/settings" /><input name="email" type="email" value="user@example.com" /><Button value="delete" variant="danger" /></div>;', warnings: 0 },
  { name: "jsx-punctuation", source: 'const ui = <div> · → 42 {" "}{"…"}{123}<img alt="" /></div>;', warnings: 0 },
  { name: "jsx-space-and-symbol-entities", source: 'const ui = <div>&nbsp;· &nbsp;&amp;&copy;&quot;&#x2192;</div>;', warnings: 0 },
  { name: "jsx-attribute-space-entity", source: 'const ui = <div title="&nbsp;" />;', warnings: 0 },
  { name: "jsx-expression-entity-is-text", source: 'const ui = <div>{"&nbsp;"}</div>;', warnings: 1 },
  { name: "jsx-code", source: 'const ui = <pre><code>curl /api {"GET /v1"}</code></pre>;', warnings: 0 },
  { name: "jsx-other-machine-elements", source: 'const ui = <><kbd>Ctrl K</kbd><samp>HTTP 200</samp><script>{"console.log(1)"}</script><style>{".x { color: red; }"}</style></>;', warnings: 0 },
  { name: "machine-code-outside-sinks", source: 'const url = "/api/v1"; const code = "NOT_FOUND"; console.error("failed"); throw new Error("diagnostic");', warnings: 0 },
  { name: "toast-translated", source: TOAST_IMPORT + 'toast(t("saved"), { description: t("detail"), action: { label: t("undo") } });', warnings: 0 },
  { name: "toast-user-content", source: TOAST_IMPORT + 'toast(user.message); toast.error(error.message);', warnings: 0 },
  { name: "toast-dismiss-id", source: TOAST_IMPORT + 'toast.dismiss("loading-job");', warnings: 0 },
  { name: "toast-options-machine", source: TOAST_IMPORT + 'toast(t("saved"), { id: "save-id", position: "bottom-right", className: "notice" });', warnings: 0 },
  { name: "toast-promise-task-id", source: TOAST_IMPORT + 'toast.promise("task-id", { loading: t("saving"), success: () => t("saved") });', warnings: 0 },
  { name: "toast-unrelated-binding", source: 'function toast(value) { return value; } toast("machine");', warnings: 0 },
  { name: "toast-unrelated-import", source: 'import { toast } from "./machine"; toast.error("machine");', warnings: 0 },
  { name: "toast-shadowed", source: TOAST_IMPORT + 'function work(toast) { toast.error("machine"); }', warnings: 0 },
  { name: "toast-shadowed-namespace", source: 'import * as notifications from "sonner"; function work(notifications) { notifications.toast.error("machine"); }', warnings: 0 },
  { name: "toast-shadowed-alias", source: 'import { toast as notify } from "sonner"; function work(notify) { notify("machine"); }', warnings: 0 },
  { name: "toast-destructured-shadow", source: TOAST_IMPORT + 'function work({ toast }) { toast.error("machine"); }', warnings: 0 },
  { name: "toast-unused-import", source: TOAST_IMPORT + 'log("machine");', warnings: 0 },
  { name: "blind-forwarded-variable", source: 'const label = "Save"; const ui = <button>{label}</button>;', warnings: 0 },
  { name: "blind-forwarded-function", source: 'function label() { return "Save"; } const ui = <button>{label()}</button>;', warnings: 0 },
  { name: "blind-prop-spread", source: 'const props = { label: "Save" }; const ui = <Button {...props} />;', warnings: 0 },
  { name: "blind-toast-forwarding", source: TOAST_IMPORT + 'const notify = toast; notify("Save");', warnings: 0 },
  { name: "blind-toast-option-variable", source: TOAST_IMPORT + 'const options = { description: "Saved" }; toast(t("saved"), options);', warnings: 0 },
  { name: "blind-toast-block-callback", source: TOAST_IMPORT + 'toast.promise(request, { success: () => { return "Saved"; } });', warnings: 0 },
  { name: "test-file", file: "screen.test.tsx", source: 'const ui = <button>Fixture text</button>;', warnings: 0 },
  { name: "spec-file", file: "screen.spec.tsx", source: 'const ui = <button>Fixture text</button>;', warnings: 0 },
  { name: "browser-test-file", file: "screen.browser.tsx", source: 'const ui = <button>Fixture text</button>;', warnings: 0 },
  { name: "browser-product-file", file: "screen.browser-page.tsx", source: 'const ui = <button>Fixture text</button>;', warnings: 1 },
  { name: "story-file", file: "screen.stories.tsx", source: 'const ui = <button>Fixture text</button>;', warnings: 0 },
  { name: "fixture-file", file: "screen.fixture.tsx", source: 'const ui = <button>Fixture text</button>;', warnings: 0 },
  { name: "fixture-directory", file: "__fixtures__/screen.tsx", source: 'const ui = <button>Fixture text</button>;', warnings: 0 },
  { name: "test-directory", file: "tests/screen.tsx", source: 'const ui = <button>Fixture text</button>;', warnings: 0 },
  { name: "local-exception", source: '// oxlint-disable-next-line project/no-hardcoded-ui-copy -- Published product identifier.\nconst ui = <span>ProductName</span>;', warnings: 0 },
  ...["alt", "title", "placeholder", "aria-label", "aria-description", "aria-placeholder", "aria-roledescription", "aria-valuetext", "label", "description", "helperText", "emptyText", "tooltip", "errorMessage", "loadingText", "submitLabel", "cancelLabel", "confirmLabel", "closeLabel", "children"].map((name) => ({
    name: "attribute-" + name,
    source: 'const ui = <Control ' + name + '="Visible copy" />;',
    warnings: 1,
  })),
  ...["success", "error", "warning", "info", "loading", "message"].map((name) => ({
    name: "toast-method-" + name,
    source: TOAST_IMPORT + 'toast.' + name + '("Visible copy");',
    warnings: 1,
  })),
];

describe("no-hardcoded-ui-copy against the real Oxlint TSX parser", () => {
  let directory: string;
  let diagnostics: Diagnostic[];
  let exitCode: number | null;

  beforeAll(() => {
    directory = mkdtempSync(join(tmpdir(), "i18n-rule-"));
    for (const item of CASES) {
      const filename = join(directory, item.name, item.file ?? "screen.tsx");
      mkdirSync(dirname(filename), { recursive: true });
      writeFileSync(filename, item.source);
    }
    const plugin = join(directory, "plugin.mjs");
    writeFileSync(plugin,
      'import { noHardcodedUiCopyRule } from ' + JSON.stringify(resolve("tools/lint/oxlint/i18n/no-hardcoded-ui-copy.js")) +
      '; export default { meta: { name: "project" }, rules: { "no-hardcoded-ui-copy": noHardcodedUiCopyRule } };');
    const config = join(directory, "oxlint.json");
    writeFileSync(config, JSON.stringify({
      categories: { correctness: "off" },
      jsPlugins: [{ name: "project", specifier: plugin }],
      rules: { "project/no-hardcoded-ui-copy": "warn" },
    }));
    const run = spawnSync(resolve("node_modules/.bin/oxlint"), ["--config", config, "--no-ignore", "--threads", "1", "--format", "json", directory], { encoding: "utf8", timeout: 30_000 });
    if (run.error) {
      throw run.error;
    }
    exitCode = run.status;
    diagnostics = JSON.parse(run.stdout).diagnostics;
    if (exitCode !== 0) {
      throw new Error(run.stderr + run.stdout);
    }
  });

  afterAll(() => {
    if (directory) {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it("emits warnings without failing a staged rollout", () => {
    expect(exitCode).toBe(0);
    expect(diagnostics.length).toBeGreaterThan(0);
    expect(diagnostics.every((item) => item.severity === "warning")).toBe(true);
  });

  it.each(CASES)("$name", ({ name, file, warnings }) => {
    const filename = join(directory, name, file ?? "screen.tsx");
    const reported = diagnostics.filter((item) => resolve(item.filename) === filename);
    expect(reported).toHaveLength(warnings);
    expect(reported.every((item) => item.code.includes("no-hardcoded-ui-copy"))).toBe(true);
  });

  it("reports the copy location with an actionable translation diagnostic", () => {
    const filename = join(directory, "jsx-text", "screen.tsx");
    const diagnostic = diagnostics.find((item) => resolve(item.filename) === filename)!;
    const span = diagnostic.labels[0].span;
    expect(readFileSync(filename, "utf8").slice(span.offset, span.offset + span.length)).toBe("Save changes");
    expect(diagnostic.message).toContain("every locale catalog");
    expect(diagnostic.message).toContain("@xsaas/i18n/client.ts");
  });
});
