/** @aiPurpose Preserve table measurement geometry while keeping hidden headings inert and empty scroll regions keyboard accessible. */
"use client";

import type { ComponentPropsWithoutRef } from "react";

/** @aiPurpose Isolate interactive header copies from real table controls. @aiUsage Supply as components.body.wrapper for non-virtual Ant Design tables with interactive headings. */
export function AdminTableBody(props: ComponentPropsWithoutRef<"tbody">) {
  return <tbody {...props} ref={(body) => {
    // rc-table 7.54 copies interactive headings into this hidden row; inert preserves measurement geometry.
    const measureRow = body?.querySelector<HTMLTableRowElement>("tr.ant-table-measure-row[aria-hidden='true']");
    if (measureRow) {
      measureRow.inert = true;
    }
    const scrollRegion = body?.closest<HTMLElement>(".ant-table-content");
    if (scrollRegion) {
      if (body?.querySelector("tr.ant-table-placeholder")) {
        scrollRegion.tabIndex = 0;
      } else {
        scrollRegion.removeAttribute("tabindex");
      }
    }
  }} />;
}
