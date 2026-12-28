/** @aiPurpose Regress localized submit names across idle, loading and restored scenario form states. */
import { Children, Component, isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test, vi } from "vitest";

import { ENABLED_LOCALES } from "@xsaas/app/config/i18n/config.ts";
import { loadCatalog } from "@xsaas/i18n/message-catalogs.ts";
import type { DatabaseScenario } from "@xsaas/saas-server/modules/administration/database-inspector/index.ts";

import { DatabaseScenarios } from "./database-scenarios";

const runtime = vi.hoisted(() => ({ pending: false, renderingForm: false, copy: {} as Record<string, string> }));

vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  return {
    ...actual,
    useState: (initial: unknown) => runtime.renderingForm
      ? [typeof initial === "boolean" ? runtime.pending : initial, vi.fn()]
      : actual.useState(initial),
  };
});
vi.mock("nuqs", () => ({ useQueryState: () => ["scheduled-jobs", vi.fn()] }));
vi.mock("@xsaas/saas-client/runtime/browser-http-client.ts", () => ({ browserHttpClient: { runDatabaseScenario: vi.fn() } }));
vi.mock("@xsaas/i18n/client.ts", () => ({
  useMessages: () => ({ ...Object.fromEntries(Object.entries(runtime.copy).map(([key, value]) => [key, () => value])), format: (key: string) => runtime.copy[key] ?? key }),
  useLocale: () => ENABLED_LOCALES[0],
}));
vi.mock("antd", async (importOriginal) => ({
  ...await importOriginal<typeof import("antd")>(),
  App: { useApp: () => ({ message: { error: vi.fn() } }) },
}));

test.each(ENABLED_LOCALES)("submit name follows visible text despite a loading icon in %s", async (locale) => {
  runtime.copy = (await loadCatalog(locale)).Client.Admin.Database;
  const form = findScenarioForm(DatabaseScenarios({ scenarios: [scenario] }));
  if (!form) {
    throw new Error("Expected the scenario parameter form");
  }

  for (const pending of [false, true, false]) {
    runtime.pending = pending;
    runtime.renderingForm = true;
    let tree: ReactNode;
    try {
      tree = form.type(form.props);
    } finally {
      runtime.renderingForm = false;
    }
    // Only the form's state is controlled; AntD renders its real button and loading icon.
    const markup = renderToStaticMarkup(tree);
    const button = markup.match(/<button\b(?=[^>]*\btype="submit")[^>]*>[\s\S]*?<\/button>/)?.[0];
    const label = runtime.copy[pending ? "running" : "run"];
    expect(button).toBeDefined();
    expect(button).toContain(`aria-label="${label}"`);
    expect(button).toContain(renderToStaticMarkup(<span>{label}</span>));
    if (pending) {
      expect(button).toContain('aria-label="loading"');
      expect(button).toContain('disabled=""');
    } else {
      expect(button).not.toContain('disabled=""');
    }
  }
});

function findScenarioForm(node: ReactNode): ReactElement<ScenarioFormProps, ScenarioFormFunction> | undefined {
  if (!isValidElement<ScenarioElementProps>(node)) {
    return undefined;
  }
  if (isScenarioForm(node)) {
    return node;
  }
  for (const child of Children.toArray(node.props.children)) {
    const form = findScenarioForm(child);
    if (form) {
      return form;
    }
  }
  return undefined;
}

function isScenarioForm(node: ReactElement<ScenarioElementProps>): node is ReactElement<ScenarioFormProps, ScenarioFormFunction> {
  return node.props.scenario !== undefined && typeof node.type === "function" && !(node.type.prototype instanceof Component);
}

const scenario: DatabaseScenario = {
  id: "scheduled-jobs", title: "Scenario fixture", description: "", whenToUse: "", resultDescription: "",
  emptyDescription: "", source: "fixture", tables: [], parameters: [],
};

interface ScenarioElementProps {
  children?: ReactNode;
  scenario?: DatabaseScenario;
}

interface ScenarioFormProps {
  scenario: DatabaseScenario;
}

interface ScenarioFormFunction {
  (props: ScenarioFormProps): ReactNode;
}
