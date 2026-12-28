"use client";
import { clientAdminTeamsMessages, clientDashboardTeamsMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { Alert, Button, Modal, Tooltip } from "antd";
import { useMessages } from "@xsaas/i18n/client.ts";
import { useState, type ReactNode } from "react";
import { SYSTEM_ROLES_ENUM } from "@xsaas/saas-server/modules/teams/policy/team-roles.ts";
import type { WorkspaceKind } from "@xsaas/app/config/constants/workspaces.ts";

/** @aiPurpose Confirm removal of the selected membership through the existing operation. @aiUsage Use inside the owning management screen under AdminConsoleProvider and locale messages. */
export function RemoveTeamMemberControl({ member, kind, removeLabel, pendingLabel, title, description, onRemove }: RemoveTeamMemberControlProps) {
  const tTeams = useMessages(clientDashboardTeamsMessages);
  const t = useMessages(clientAdminTeamsMessages);
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const confirmationLabel = pending ? pendingLabel : removeLabel;
  const isOwner = member.isSystemRole && member.roleId === SYSTEM_ROLES_ENUM.OWNER;
  if (kind === "personal" || isOwner) {
    return <Tooltip title={kind === "personal" ? t.personalConstraints() : tTeams.ownerCannotBeRemoved()}>
      <span><Button danger size="small" disabled>{removeLabel}</Button></span>
    </Tooltip>;
  }
  async function confirmRemoval() {
    if (pending) {
      return;
    }
    setPending(true);
    setFailed(false);
    try {
      if (await onRemove()) {
        setOpen(false);
      } else {
        setFailed(true);
      }
    } catch {
      setFailed(true);
    } finally {
      setPending(false);
    }
  }
  return <>
    <Button danger size="small" onClick={() => { setFailed(false); setOpen(true); }}>{removeLabel}</Button>
    <Modal open={open} title={title} okText={confirmationLabel} cancelText={t.cancel()}
      okButtonProps={{ danger: true, "aria-label": confirmationLabel }} confirmLoading={pending} cancelButtonProps={{ disabled: pending }} closable={!pending} maskClosable={!pending} keyboard={!pending}
      onCancel={() => setOpen(false)} onOk={() => void confirmRemoval()}>
      <p>{description}</p>
      {failed ? <Alert type="error" showIcon message={t.toastRemoveMemberError()} /> : null}
    </Modal>
  </>;
}

interface RemoveTeamMemberControlProps {
  member: { roleId: string; isSystemRole: boolean };
  kind: WorkspaceKind;
  removeLabel: string;
  pendingLabel: string;
  title: string;
  description: ReactNode;
  onRemove: () => Promise<boolean>;
}
