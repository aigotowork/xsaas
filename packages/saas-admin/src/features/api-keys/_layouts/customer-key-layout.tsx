"use client";

import { Flex } from "antd";
import type { ReactNode } from "react";

/** @aiPurpose Render customer key layout within its owning administration task. @aiUsage Use inside the owning management screen under AdminConsoleProvider and locale messages. */
export function CustomerKeyLayout({ controls, results, detail }: { controls: ReactNode; results: ReactNode; detail: ReactNode }) {
  return <Flex vertical gap="middle">{controls}{results}{detail}</Flex>;
}
