/** @aiPurpose Keep native AntD overflow controls outside the accessible tab collection. */
"use client";

import { ConfigProvider, Tabs, type TabsProps } from "antd";
import type { TabsRef } from "antd/es/tabs";
import { useContext, useImperativeHandle, useLayoutEffect, useRef, type Ref } from "react";

/** @aiUsage Use for noneditable admin tabs; pass a translated tabListLabel, native selection props and an optional native TabsRef. */
export function AntdTabs({ tabListLabel, prefixCls, locale, ref: forwardedRef, ...props }: AntdTabsProps) {
  const ref = useRef<TabsRef>(null);
  const { getPrefixCls } = useContext(ConfigProvider.ConfigContext);
  const prefix = getPrefixCls("tabs", prefixCls);

  useLayoutEffect(() => {
    const root = ref.current?.nativeElement;
    if (!root) {
      throw new Error("AntdTabs needs the public TabsRef.nativeElement to restore native tab collection semantics");
    }
    return applyTabCollectionSemantics({ root, prefix, label: tabListLabel });
  });

  // Publish the native handle after semantic attributes are attached to its committed DOM.
  useImperativeHandle(forwardedRef, () => {
    const nativeTabs = ref.current;
    if (!nativeTabs) {
      throw new Error("AntdTabs cannot expose a native TabsRef before the underlying Tabs commit");
    }
    return nativeTabs;
  });

  return <Tabs {...props} ref={ref} prefixCls={prefixCls} locale={{ ...locale, dropdownAriaLabel: tabListLabel }} />;
}

function applyTabCollectionSemantics({ root, prefix, label }: TabCollectionSemantics) {
  const nav = [...root.children].find((element) => element.classList.contains(`${prefix}-nav`));
  const wrap = nav && [...nav.children].find((element) => element.classList.contains(`${prefix}-nav-wrap`));
  const list = wrap && [...wrap.children].find((element) => element.classList.contains(`${prefix}-nav-list`));
  const operations = nav && [...nav.children].find((element) => element.classList.contains(`${prefix}-nav-operations`));
  const more = operations?.querySelector("button[aria-haspopup='listbox']");

  // AntD5/rc-tabs15.7 has no public inner-list semantic slot; keep its native interaction DOM intact.
  if (!(nav instanceof HTMLElement) || !(list instanceof HTMLElement) || nav.getAttribute("role") !== "tablist" || list.hasAttribute("role") || !list.querySelector("[role='tab']") || !operations || (more && !(more instanceof HTMLElement))) {
    throw new Error("AntdTabs expected the AntD5/rc-tabs15.7 nav > wrap > list with sibling overflow; review this version-bound semantic adapter");
  }

  const changes: AttributeChange[] = [
    { element: nav, name: "role", value: null },
    { element: nav, name: "aria-orientation", value: null },
    { element: nav, name: "aria-label", value: null },
    { element: list, name: "role", value: "tablist" },
    { element: list, name: "aria-orientation", value: nav.getAttribute("aria-orientation") },
    { element: list, name: "aria-label", value: label },
  ];
  if (more instanceof HTMLElement) {
    changes.push({ element: more, name: "aria-label", value: label });
  }
  const previous = changes.map((change) => ({ ...change, previous: change.element.getAttribute(change.name) }));
  for (const change of changes) {
    setSemanticAttribute(change);
  }
  return () => {
    for (const change of previous) {
      if (change.element.getAttribute(change.name) === change.value) {
        setSemanticAttribute({ ...change, value: change.previous });
      }
    }
  };
}

function setSemanticAttribute({ element, name, value }: AttributeChange) {
  if (value === null) {
    element.removeAttribute(name);
  } else {
    element.setAttribute(name, value);
  }
}

interface AntdTabsProps extends Omit<TabsProps, "renderTabBar" | "type"> {
  tabListLabel: string;
  type?: "line";
  ref?: Ref<TabsRef>;
}

interface TabCollectionSemantics {
  root: HTMLDivElement;
  prefix: string;
  label: string;
}

interface AttributeChange {
  element: HTMLElement;
  name: string;
  value: string | null;
}
