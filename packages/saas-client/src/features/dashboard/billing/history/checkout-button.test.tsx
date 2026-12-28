/** @aiPurpose Exercise actual checkout submit/callback wiring with controlled hooks and browser storage, without browser execution. */
import React, { type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readCatalogCheckoutDraft, type CatalogCheckoutCommand, type CatalogCheckoutScope } from "@xsaas/saas-client/features/dashboard/billing/history/checkout-draft.ts";

interface ActionCallbacks {
  onSuccess(input: { data?: { url: string | null; payment: string; purchaseId: string } }): void;
  onError(input: { error: { serverError?: { message: string } } }): void;
}

const runtime = vi.hoisted(() => ({
  hooks: [] as unknown[], cursor: 0, effects: [] as Array<() => void>, code: "", enabled: true, executing: false,
  userId: "owner", callbacks: null as ActionCallbacks | null, execute: vi.fn(), assign: vi.fn(),
  reset: vi.fn(), toast: Object.assign(vi.fn(), { error: vi.fn() }),
}));

vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  return {
    ...actual,
    useState: (initial: unknown) => {
      const index = runtime.cursor++;
      if (!(index in runtime.hooks)) {
        runtime.hooks[index] = typeof initial === "function" ? initial() : initial;
      }
      return [runtime.hooks[index], (value: unknown) => { runtime.hooks[index] = value; }];
    },
    useRef: (initial: unknown) => {
      const index = runtime.cursor++;
      if (!(index in runtime.hooks)) {
        runtime.hooks[index] = { current: initial };
      }
      return runtime.hooks[index];
    },
    useEffect: (effect: () => void, deps: unknown[]) => {
      const index = runtime.cursor++;
      const before = runtime.hooks[index] as unknown[] | undefined;
      if (!before || deps.some((value, offset) => value !== before[offset])) {
        runtime.effects.push(effect);
        runtime.hooks[index] = deps;
      }
    },
  };
});
vi.mock("react-hook-form", () => ({ useForm: () => ({
  control: {}, reset: runtime.reset,
  handleSubmit: (submit: (input: { code: string }) => void) => () => submit({ code: runtime.code }),
}) }));
vi.mock("@xsaas/saas-client/runtime/action.ts", () => ({ useAction: (_action: unknown, callbacks: ActionCallbacks) => {
  runtime.callbacks = callbacks;
  return { execute: runtime.execute, isExecuting: runtime.executing, hasSucceeded: true };
} }));
vi.mock("@xsaas/i18n/client.ts", () => ({ useMessages: ({ namespace }: { namespace: string }) => {
  const format = (key: string) => `${namespace}.${key}`;
  return {
    ...Object.fromEntries(["pendingNotice", "errorProviderUnavailable", "errorPurchaseUnavailable", "purchase", "checkoutDraftSaved", "checkoutUnconfirmed", "checkoutAutomaticDiscount", "discountCode", "checkoutDraftInvalid", "checkoutStorageUnavailable", "checkoutRecoveryOnly", "checkoutRetry", "checkoutRecoveryTitle"].map((key) => [key, () => format(key)])),
    status: ({ status }: { status: string }) => `${namespace}.status:${status}`,
    format,
  };
} }));
vi.mock("@xsaas/saas-client/runtime/state/public-config.ts", () => ({ usePublicConfigStore: (select: (state: unknown) => unknown) => select({ publicConfig: { isBillingCheckoutEnabled: runtime.enabled } }) }));
vi.mock("@xsaas/saas-client/runtime/state/session.ts", () => ({ useSessionStore: (select: (state: unknown) => unknown) => select({ session: { user: { id: runtime.userId } } }) }));
vi.mock("@xsaas/ui/components/forms/form.tsx", () => ({ Form: "form-provider", FormControl: "form-control", FormDescription: "form-description", FormField: "form-field", FormItem: "form-item", FormLabel: "form-label", FormMessage: "form-message" }));
vi.mock("@xsaas/ui/components/actions/button.tsx", () => ({ Button: "button" }));
vi.mock("@xsaas/ui/components/forms/input.tsx", () => ({ Input: "input" }));
vi.mock("sonner", () => ({ toast: runtime.toast }));
vi.mock("@xsaas/app/generated/browser/billing.ts", () => ({ startBillingCheckoutAction: {} }));

interface CheckoutActionInput {
  params: { teamId: string };
  body: Omit<CatalogCheckoutCommand, "workspaceId">;
}

function draftCommand({ params, body }: CheckoutActionInput): CatalogCheckoutCommand {
  return { workspaceId: params.teamId, ...body };
}

const { CatalogCheckoutButton } = await import("./checkout-button");
const scope: CatalogCheckoutScope = { userId: "owner", target: { workspaceId: "personal" }, productRef: { id: "product", revision: 1 } };
const props = { target: scope.target, productRef: scope.productRef, name: "Product", canStart: true };

function mountForm(input = props) {
  const wrapper = CatalogCheckoutButton(input);
  if (!wrapper || typeof wrapper.type !== "function") {
    throw new Error("Expected checkout form component");
  }
  const render = () => {
    runtime.cursor = 0;
    const tree: ReactNode = wrapper.type(wrapper.props);
    if (!React.isValidElement<{ children: ReactElement<{ onSubmit: () => void; children: ReactNode }> }>(tree)) {
      throw new Error("Expected checkout form tree");
    }
    return tree;
  };
  render();
  for (const effect of runtime.effects.splice(0)) {
    effect();
  }
  return render;
}

function findSubmitButton(element: ReactNode): ReactElement<{ disabled: boolean }> | null {
  if (!React.isValidElement<{ children?: ReactNode; type?: string }>(element)) {
    return null;
  }
  if (element.type === "button" && element.props.type === "submit") {
    return element as ReactElement<{ disabled: boolean }>;
  }
  for (const child of React.Children.toArray(element.props.children)) {
    const result = findSubmitButton(child);
    if (result) {
      return result;
    }
  }
  return null;
}

beforeEach(() => {
  vi.clearAllMocks();
  runtime.hooks = [];
  runtime.effects = [];
  runtime.cursor = 0;
  runtime.code = "";
  runtime.enabled = true;
  runtime.executing = false;
  runtime.userId = "owner";
  runtime.reset.mockImplementation(({ code }: { code: string }) => { runtime.code = code; });
  const values = new Map<string, string>();
  vi.stubGlobal("window", { sessionStorage: {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
    key: (index: number) => [...values.keys()][index] ?? null,
    get length() { return values.size; },
  }, location: { assign: runtime.assign } });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("catalog checkout actual form wiring", () => {
  it("coalesces repeated submit events while the original request is in flight and releases only that request after failure", () => {
    const render = mountForm();
    runtime.code = "Original";
    render().props.children.props.onSubmit();
    const command = runtime.execute.mock.calls[0][0];
    runtime.code = "Changed";
    render().props.children.props.onSubmit();
    expect(runtime.execute).toHaveBeenCalledTimes(1);
    runtime.callbacks?.onError({ error: { serverError: { message: "unavailable" } } });
    render().props.children.props.onSubmit();
    expect(runtime.execute).toHaveBeenCalledTimes(2);
    expect(runtime.execute.mock.calls[1][0]).toEqual(command);
  });

  it("submits optional code with the full pinned target/product/key and keeps it after failure", () => {
    const render = mountForm();
    runtime.execute.mockImplementationOnce((input: CheckoutActionInput) => {
      expect(readCatalogCheckoutDraft({ scope, storage: window.sessionStorage })).toEqual({ kind: "saved", command: draftCommand(input) });
    });
    runtime.code = " Offer-AbC ";
    render().props.children.props.onSubmit();
    const first = runtime.execute.mock.calls[0][0];
    expect(first).toMatchObject({ params: { teamId: "personal" }, body: { productRef: scope.productRef, quantity: 1, discount: { code: "Offer-AbC" } } });
    expect(first.body.requestKey).toEqual(expect.any(String));
    runtime.callbacks?.onError({ error: { serverError: { message: "unavailable" } } });
    runtime.code = "New-Wrong-Code";
    render().props.children.props.onSubmit();
    expect(runtime.execute.mock.calls[1][0]).toEqual(first);
  });

  it("passes no discount for blank input and retries a successful pending/no-URL response", () => {
    const render = mountForm();
    runtime.code = "  ";
    render().props.children.props.onSubmit();
    expect(runtime.execute.mock.calls[0][0].body).not.toHaveProperty("discount");
    runtime.callbacks?.onSuccess({ data: { purchaseId: "purchase", payment: "pending", url: null } });
    const tree = render();
    expect(findSubmitButton(tree)?.props.disabled).toBe(false);
    tree.props.children.props.onSubmit();
    expect(runtime.execute.mock.calls[1][0]).toEqual(runtime.execute.mock.calls[0][0]);
    expect(runtime.assign).not.toHaveBeenCalled();
  });

  it.each(["paid", "canceled", "refunded", "disputed"].flatMap((payment) =>
    [null, "https://checkout.example.test/stale"].map((url) => ({ payment, url }))))(
    "shows original $payment state without handing off a completed request (URL $url)", ({ payment, url }) => {
      const render = mountForm();
      runtime.code = "Original";
      render().props.children.props.onSubmit();
      const original = runtime.execute.mock.calls[0][0];
      runtime.callbacks?.onSuccess({ data: { purchaseId: "purchase", payment, url } });
      const markup = renderToStaticMarkup(render());
      expect(markup).toContain(`Client.BillingPlatform.status:${payment}`);
      expect(markup).not.toContain("Client.Promotion.Customer.checkoutUnconfirmed");
      expect(readCatalogCheckoutDraft({ scope, storage: window.sessionStorage })).toEqual({ kind: "saved", command: draftCommand(original) });
      expect(runtime.assign).not.toHaveBeenCalled();
      expect(runtime.toast).not.toHaveBeenCalled();
      render().props.children.props.onSubmit();
      expect(runtime.execute.mock.calls[1][0]).toEqual(original);
    },
  );

  it("does not infer payment from an empty successful action reply", () => {
    const render = mountForm();
    render().props.children.props.onSubmit();
    const original = runtime.execute.mock.calls[0][0];
    runtime.callbacks?.onSuccess({});
    expect(renderToStaticMarkup(render())).toContain("Client.Promotion.Customer.checkoutUnconfirmed");
    expect(runtime.assign).not.toHaveBeenCalled();
    expect(readCatalogCheckoutDraft({ scope, storage: window.sessionStorage })).toEqual({ kind: "saved", command: draftCommand(original) });
  });

  it("recovers the exact saved code/key after refresh with both fresh flags disabled", () => {
    const initial = mountForm();
    runtime.code = "Pinned";
    initial().props.children.props.onSubmit();
    const first = runtime.execute.mock.calls[0][0];
    runtime.hooks = [];
    runtime.effects = [];
    runtime.enabled = false;
    const restored = mountForm({ ...props, canStart: false });
    expect(runtime.code).toBe("Pinned");
    expect(findSubmitButton(restored())?.props.disabled).toBe(false);
    restored().props.children.props.onSubmit();
    expect(runtime.execute.mock.calls[1][0]).toEqual(first);
  });

  it("keeps fresh disabled and storage-failed forms from starting requests", () => {
    runtime.enabled = false;
    const disabled = mountForm({ ...props, canStart: false });
    expect(findSubmitButton(disabled())?.props.disabled).toBe(true);
    disabled().props.children.props.onSubmit();
    expect(runtime.execute).not.toHaveBeenCalled();
    runtime.hooks = [];
    runtime.effects = [];
    runtime.enabled = true;
    const render = mountForm();
    window.sessionStorage.setItem = () => { throw new Error("storage unavailable"); };
    render().props.children.props.onSubmit();
    expect(runtime.execute).not.toHaveBeenCalled();
  });

  it("preserves the saved request through handoff rather than rotating or deleting it", () => {
    const render = mountForm();
    render().props.children.props.onSubmit();
    const first = runtime.execute.mock.calls[0][0];
    runtime.callbacks?.onSuccess({ data: { purchaseId: "purchase", payment: "pending", url: "https://checkout.example.test/saved" } });
    expect(runtime.assign).toHaveBeenCalledWith("https://checkout.example.test/saved");
    render().props.children.props.onSubmit();
    expect(runtime.execute.mock.calls[1][0]).toEqual(first);
  });
});
