/** @aiPurpose Load the icon search dialog only after its first open and retain its results across closes. */
"use client";

import { lazyComponent } from "@xsaas/saas-admin/runtime/lazy-component.tsx";
import { useEffect, useState } from "react";

import type { CmsIconPickerProps } from "./cms-icon-picker-dialog";

// The picker holds a search action and a large results grid that most edits never open, so the
// chunk loads on the first open instead of riding in the navigation editor.
const CmsIconPickerDialog = lazyComponent({ load: async () => (await import("./cms-icon-picker-dialog")).CmsIconPickerDialog });

/** @aiPurpose Preserve the icon picker lazy boundary. @aiUsage Control open state and receive the complete icon selection. */
export function CmsIconPicker(props: CmsIconPickerProps) {
  const [wasOpened, setWasOpened] = useState(false);

  useEffect(() => {
    if (props.open) {
      setWasOpened(true);
    }
  }, [props.open]);

  // Stays mounted after the first open so the dialog keeps its close animation and its results.
  if (!wasOpened) {
    return null;
  }

  return <CmsIconPickerDialog {...props} />;
}
