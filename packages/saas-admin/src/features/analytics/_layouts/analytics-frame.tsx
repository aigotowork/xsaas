/** @aiPurpose Arrange analysis navigation and the selected working view within the shared administration page. */
"use client";

import type { ReactNode } from "react";
import { theme } from "antd";

import "./analytics-frame.scss";

/** @aiPurpose Keep filters, scenario selection and analysis together with a compact mobile selector. @aiUsage Supply named business regions; the frame owns spatial arrangement only. */
export function AnalyticsFrame({ status, controls, navigation, children }: AnalyticsFrameProps) {
  const { token } = theme.useToken();
  return (
    <div className="analytics-frame" style={{ gap: token.marginLG }}>
      {status}
      {controls}
      <div className={navigation ? "analytics-workspace" : undefined} style={{ gap: token.marginLG }}>
        {navigation && <aside className="analytics-navigation">{navigation}</aside>}
        <div className="analytics-content">{children}</div>
      </div>
    </div>
  );
}

interface AnalyticsFrameProps {
  status: ReactNode;
  controls: ReactNode;
  navigation?: ReactNode;
  children: ReactNode;
}
