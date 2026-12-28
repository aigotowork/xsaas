/** @aiPurpose Verify dirty-link confirmation, original destinations and unload consent without a browser. */
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { ModalFuncProps } from "antd/es/modal/interface";

const controls = vi.hoisted(() => ({
  cleanup: undefined as (() => void) | undefined,
  beforeUnload: undefined as (() => boolean) | undefined,
  confirm: vi.fn<(options: ModalFuncProps) => { destroy: () => void; update: () => void }>(),
}));
vi.mock("react", () => ({
  useRef: <T,>(value: T) => ({ current: value }),
  useCallback: <T,>(callback: T) => callback,
  useEffect: (effect: () => () => void) => { controls.cleanup = effect(); },
}));
vi.mock("antd", () => ({ App: { useApp: () => ({ modal: { confirm: controls.confirm } }) } }));
vi.mock("./use-before-unload", () => ({ default: (enabled: () => boolean) => { controls.beforeUnload = enabled; } }));

const { useLeaveGuard } = await import("./use-leave-guard");
const CURRENT_HREF = "https://app.example/admin/cms/articles/current";
let host: EventTarget;
const navigate = vi.fn<(href: string) => void>();
const destroy = vi.fn<() => void>();
let dirty: boolean;

beforeEach(() => {
  dirty = true;
  host = new EventTarget();
  navigate.mockReset();
  destroy.mockReset();
  controls.confirm.mockReset();
  controls.confirm.mockReturnValue({ destroy, update: () => undefined });
  vi.stubGlobal("Element", Object);
  vi.stubGlobal("HTMLAnchorElement", Object);
  vi.stubGlobal("window", {
    location: { href: CURRENT_HREF, assign: navigate },
    addEventListener: host.addEventListener.bind(host),
    removeEventListener: host.removeEventListener.bind(host),
  });
  useLeaveGuard({
    enabled: () => dirty,
    message: "Unsaved input",
    confirmTitle: "Leave?",
    confirmLabel: "Leave editor",
    cancelLabel: "Keep editing",
  });
});
afterEach(() => {
  controls.cleanup?.();
  controls.cleanup = undefined;
  controls.beforeUnload = undefined;
  vi.unstubAllGlobals();
});

function clickLink(href: string) {
  const anchor = {
    href,
    closest: (): object => anchor,
    getAttribute: () => null,
    hasAttribute: () => false,
  };
  const event = Object.assign(new Event("click", { cancelable: true }), { button: 0 });
  Object.defineProperty(event, "target", { value: anchor });
  host.dispatchEvent(event);
  return { event, anchor };
}

function confirmation() {
  const call = controls.confirm.mock.calls.at(-1);
  if (!call) {
    throw new Error("Expected a leave confirmation");
  }
  return call[0];
}

describe("CMS themed link leave confirmation", () => {
  test("intercepts a dirty link and cancelling keeps the original page and its unload protection", () => {
    const { event } = clickLink("https://app.example/admin/cms/tags");
    expect(event.defaultPrevented).toBe(true);
    expect(confirmation()).toMatchObject({ title: "Leave?", content: "Unsaved input", okText: "Leave editor", cancelText: "Keep editing", autoFocusButton: "cancel" });
    confirmation().afterClose?.();
    expect(navigate).not.toHaveBeenCalled();
    expect(controls.beforeUnload?.()).toBe(true);
    clickLink("https://app.example/admin/cms/media");
    expect(controls.confirm).toHaveBeenCalledTimes(2);
  });

  test("confirms the captured original href and consumes one native unload consent", () => {
    const href = "https://app.example/es/admin/cms/tags?page=3#details";
    const { anchor } = clickLink(href);
    anchor.href = "https://app.example/admin/cms/media";
    confirmation().onOk?.();
    expect(navigate).toHaveBeenCalledWith(href);
    expect(controls.beforeUnload?.()).toBe(false);
    expect(controls.beforeUnload?.()).toBe(true);
  });

  test("blocks repeated links while one confirmation is open", () => {
    const first = "https://app.example/admin/cms/tags";
    clickLink(first);
    const second = clickLink("https://app.example/admin/cms/media");
    expect(second.event.defaultPrevented).toBe(true);
    expect(controls.confirm).toHaveBeenCalledTimes(1);
    confirmation().onOk?.();
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledWith(first);
  });

  test("leaves clean drafts, same-page hashes and external links to their native behavior", () => {
    expect(clickLink(`${CURRENT_HREF}#content`).event.defaultPrevented).toBe(false);
    expect(clickLink("https://external.example/").event.defaultPrevented).toBe(false);
    dirty = false;
    expect(clickLink("https://app.example/admin/cms/tags").event.defaultPrevented).toBe(false);
    expect(controls.confirm).not.toHaveBeenCalled();
    expect(controls.beforeUnload?.()).toBe(false);
  });

  test("unmount closes its own confirmation and prevents a late confirmation from navigating", () => {
    clickLink("https://app.example/admin/cms/tags");
    const late = confirmation();
    controls.cleanup?.();
    controls.cleanup = undefined;
    expect(destroy).toHaveBeenCalledOnce();
    late.onOk?.();
    expect(navigate).not.toHaveBeenCalled();
    expect(clickLink("https://app.example/admin/cms/media").event.defaultPrevented).toBe(false);
  });

  test("a rejected browser navigation restores native unload protection", () => {
    const error = new Error("navigation unavailable");
    navigate.mockImplementation(() => { throw error; });
    clickLink("https://app.example/admin/cms/tags");
    expect(() => confirmation().onOk?.()).toThrow(error);
    expect(controls.beforeUnload?.()).toBe(true);
  });
});
