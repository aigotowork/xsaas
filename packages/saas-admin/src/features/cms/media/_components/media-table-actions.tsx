/** @aiPurpose Delete unused media with themed confirmation and retained failure feedback. */
"use client";
import { clientAdminCmsToolsMediaMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { useState } from "react";
import { App, Alert, Button, Modal, Tooltip } from "antd";
import { DeleteIcon as Trash2 } from "@xsaas/ui/assets/families/icons/actions.ts";
import { useAction } from "@xsaas/saas-client/runtime/action.ts";
import { deleteCmsMediaAction } from "@xsaas/app/generated/browser/cms.ts";
import { useWarnAfterCmsWrite } from "../../_components/zone-purge-warning";
import { CMS_PURGE_STATUS } from "@xsaas/saas-server/runtime/policy/cache/cache-purge.ts";
import { useMessages } from "@xsaas/i18n/client.ts";

/** @aiPurpose Preserve usage guards and delete confirmation around the original action. @aiUsage Supply the usage count and optionally retain purge failure in the owning list. */
export function MediaTableActions({ mediaId, usageCount, onDeleted }: MediaTableActionsProps) {
  const t = useMessages(clientAdminCmsToolsMediaMessages);
  const { message } = App.useApp();
  const warnAfterCmsWrite = useWarnAfterCmsWrite();
  const [open, setOpen] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string>();
  const { execute, isExecuting } = useAction(deleteCmsMediaAction, {
    onError: ({ error }) => {
      const text = error.serverError?.message || t.deleteError();
      setErrorMessage(text);
      void message.error(text);
    },
    onSuccess: ({ data }) => {
      warnAfterCmsWrite(data);
      const edgePurgeFailed = data?.cachePurge.workersCache === CMS_PURGE_STATUS.FAILED;
      void message.success(t.deleteSuccess());
      setOpen(false);
      onDeleted({ edgePurgeFailed });
    },
  });

  return <>
    <Tooltip title={usageCount > 0 ? t.deleteUsedTooltip( { count: usageCount }) : t.deleteTooltip()}>
      <span><Button type="text" danger aria-label={t.deleteTooltip()} icon={<Trash2 size={16} />}
        disabled={usageCount > 0 || isExecuting} onClick={() => {
          setErrorMessage(undefined);
          setOpen(true);
        }} /></span>
    </Tooltip>
    <Modal title={t.deleteTitle()} open={open} onCancel={() => setOpen(false)}
      closable={!isExecuting} maskClosable={!isExecuting} keyboard={!isExecuting}
      okText={isExecuting ? t.deleting() : t.delete()} cancelText={t.cancel()}
      okButtonProps={{ danger: true, disabled: usageCount > 0 }} cancelButtonProps={{ disabled: isExecuting }}
      confirmLoading={isExecuting} onOk={() => {
        if (usageCount === 0 && !isExecuting) {
          setErrorMessage(undefined);
          execute({ mediaId });
        }
      }}>
      <p>{usageCount > 0 ? t.deleteUsedDescription( { count: usageCount }) : t.deleteDescription()}</p>
      {errorMessage && <Alert type="error" showIcon message={errorMessage} />}
    </Modal>
  </>;
}

interface MediaTableActionsProps {
  mediaId: string;
  usageCount: number;
  onDeleted: (result: { edgePurgeFailed: boolean }) => void;
}
