/** @aiPurpose Exercise the real API reference against a bounded illustrative OpenAPI document. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import type { OpenAPIV3_1 } from "openapi-types";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { getTranslator } from "@xsaas/i18n/translator.ts";
import { buildApiReferenceView } from "@xsaas/saas-server/runtime/operation/reference-model.ts";
import { ApiOperation, ApiMethodBadge, buildApiOperationLabels } from "./api-operation";
import { ApiSchemaFields, ApiParameterFields } from "./api-schema-fields";
import { ApiCodeBlock } from "./api-code-block";
import { ApiJsonPreview } from "./api-json-preview";
import { ApiReferenceFilter } from "./api-reference-filter";
import { ApiReferenceIndex } from "./api-reference-index";
import { EMPTY_STATE_ATTRIBUTES } from "./api-reference-dom";

const document = {
  openapi: "3.1.0", info: { title: "Illustrative records", version: "1" }, servers: [{ url: "https://example.com" }],
  paths: { "/records": {
    get: { operationId: "listExampleRecords", summary: "List example records", tags: ["Records"], parameters: [{ name: "limit", in: "query", schema: { type: "integer", minimum: 1, maximum: 20 } }], responses: { "200": { description: "Records returned", content: { "application/json": { schema: { type: "object", properties: { records: { type: "array", items: { type: "string" } }, cursor: { type: "string" } }, required: ["records"] } } } }, "401": { description: "Credential required" } } },
    post: { operationId: "createExampleRecord", summary: "Create example record", tags: ["Records"], requestBody: { content: { "application/json": { schema: { type: "object", properties: { name: { type: "string", maxLength: 100 }, visibility: { type: "string", enum: ["private", "shared"] } }, required: ["name"] } } } }, responses: { "201": { description: "Record created" }, "400": { description: "Invalid input" } } },
  } },
} satisfies OpenAPIV3_1.Document;
const view = buildApiReferenceView({ document });
const labels = buildApiOperationLabels(await getTranslator({ locale: DEFAULT_LOCALE, namespace: "Client.Docs.ApiReference" }));

const meta = {
  title: "Public site/Docs/API reference",
  component: ApiReferenceFilter,
  subcomponents: { ApiOperation, ApiMethodBadge, ApiSchemaFields, ApiParameterFields, ApiCodeBlock, ApiJsonPreview, ApiReferenceIndex },
  args: { methods: view.methods, total: view.operationCount },
  parameters: { docs: { description: { component: "A small illustrative OpenAPI document drives a searchable directory and a single-operation detail: optional query parameters, bounded request fields, enums, response fields, error disclosure and copy. nuqs uses its native in-memory testing adapter. No request is sent to a real API." } } },
  beforeEach() {
    const descriptor = Object.getOwnPropertyDescriptor(navigator, "clipboard");
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: fn().mockResolvedValue(undefined) } });
    return () => {
      if (descriptor) {
        Object.defineProperty(navigator, "clipboard", descriptor);
      } else {
        Reflect.deleteProperty(navigator, "clipboard");
      }
    };
  },
  render: (args, { parameters }) => (
    <NuqsTestingAdapter hasMemory searchParams={parameters.searchParams ?? ""}>
      <div className="mx-auto flex max-w-5xl flex-col gap-8 p-6">
        <h1>Illustrative API directory</h1>
        <ApiReferenceFilter {...args} />
        <ApiReferenceIndex view={view} />
        <p {...EMPTY_STATE_ATTRIBUTES} hidden>No matching operations.</p>
      </div>
    </NuqsTestingAdapter>
  ),
} satisfies Meta<typeof ApiReferenceFilter>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Reference: Story = {};

export const MethodAndQuery: Story = {
  async play({ canvasElement }) {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "POST" }));
    await waitFor(() => expect(canvas.queryByRole("link", { name: /List example records/ })).not.toBeInTheDocument());
    await expect(canvas.getByRole("link", { name: /Create example record/ })).toBeVisible();
    await userEvent.type(canvas.getByRole("searchbox"), "no-such-operation");
    await expect(await canvas.findByText("No matching operations.")).toBeVisible();
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(canvas.getByRole("link", { name: /List example records/ })).toBeVisible());
    await expect(canvas.getByRole("button", { name: "POST" })).toHaveAttribute("aria-pressed", "false");
  },
};

export const UnknownMethodFallsBack: Story = {
  parameters: { searchParams: "?method=UNKNOWN" },
  async play({ canvasElement }) {
    await expect(within(canvasElement).getAllByRole("link")).toHaveLength(view.operationCount);
  },
};

export const CopyRequestAndExpandErrors: Story = {
  render: () => <div className="mx-auto max-w-5xl p-6"><ApiOperation operation={view.groups[0].operations[0]} labels={labels} /></div>,
  async play({ canvasElement }) {
    const canvas = within(canvasElement);
    const article = canvas.getByRole("article");
    const copy = within(article).getByRole("button", { name: labels.copyRequest });
    await userEvent.click(copy);
    await expect(navigator.clipboard.writeText).toHaveBeenCalledWith(view.groups[0].operations[0].curl);
    const summary = article.querySelector("summary")!;
    await userEvent.click(summary);
    await expect(within(article).getByText("Credential required")).toBeVisible();
  },
};

export const Dark: Story = { globals: { theme: "dark" } };
