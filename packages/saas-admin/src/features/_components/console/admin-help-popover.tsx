/** @aiPurpose Disclose supporting console guidance without displacing results or changing the working context. */
"use client";

import { useId, useRef, useState, type ReactNode } from "react";
import { Button, Popover } from "antd";
import { HelpIcon } from "@xsaas/ui/assets/families/icons/feedback.ts";

/** @aiPurpose Keep supporting guidance beside its subject. @aiUsage Supply a localized title and non-interactive help; click, touch and keyboard share the same disclosure. */
export function AdminHelpPopover({ title, children }: { title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const contentId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  return <span onKeyDown={(event) => {
    if (event.key === "Escape" && open) {
      event.stopPropagation();
      setOpen(false);
      trigger.current?.focus();
    }
  }}>
    <Popover title={title} trigger={["hover", "focus", "click"]} placement="bottomRight" open={open} onOpenChange={setOpen}
      content={<div id={contentId} className="max-w-xs whitespace-normal break-words max-sm:max-w-64">{children}</div>}>
      <Button ref={trigger} htmlType="button" type="text" size="small" icon={<HelpIcon className="size-4" aria-hidden="true" />}
        aria-label={title} aria-expanded={open} aria-controls={open ? contentId : undefined} />
    </Popover>
  </span>;
}
