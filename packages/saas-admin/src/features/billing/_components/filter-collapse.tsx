/** @aiPurpose Keep secondary billing filters reachable by keyboard through the native QueryFilter toggle. */
"use client";

import type { IntlType } from "@ant-design/pro-components";
import { Button } from "antd";

/** @aiPurpose Supply a semantic button inside ProComponents' non-focusable collapse anchor. @aiUsage QueryFilter invokes this renderer and owns the collapsed state and click handler. */
export function renderBillingFilterCollapse(collapsed: boolean, _props: unknown, intl: IntlType, hiddenNum?: false | number) {
  return <Button className="billing-filter-disclosure" type="link" size="small" aria-expanded={!collapsed}>
    {intl.getMessage(collapsed ? "tableForm.collapsed" : "tableForm.expand", "")}{collapsed && hiddenNum ? ` (${hiddenNum})` : null}
  </Button>;
}
