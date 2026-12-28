/** @aiPurpose Define registration restriction columns and single-entry removal confirmation. */
"use client";
import { clientAdminBlockedEmailsMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { Alert, Button, Modal, Tag } from "antd";
import type { TableColumnsType } from "antd";
import { useState } from "react";

import { ADMIN_USERS_PATH } from "@xsaas/app/config/constants.ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import { Link } from "@xsaas/saas-client/runtime/navigation.tsx";
import { BLOCKED_EMAIL_KINDS } from "@xsaas/saas-server/modules/identity/auth/registration-pattern.ts";
import type { getBlockedEmailsAction } from "@xsaas/app/generated/browser/administration.ts";
import { RelativeDateCell } from "../relative-date-cell";

const KIND_LABEL_KEY = {
  [BLOCKED_EMAIL_KINDS.EMAIL]: "oneAddress",
  [BLOCKED_EMAIL_KINDS.DOMAIN]: "wholeDomain",
  [BLOCKED_EMAIL_KINDS.DOMAIN_SUFFIX]: "domainAndSubdomains",
} as const;

/** @aiPurpose Derive the table row from its server action. @aiUsage Keep columns aligned with the real page DTO. */
export type BlockedEmailRow =
  NonNullable<Awaited<ReturnType<typeof getBlockedEmailsAction>>["data"]>["entries"][number];

type DeleteBlockedEmailHandler = (entry: BlockedEmailRow) => Promise<boolean>;

/** @aiPurpose Supply AntD columns without introducing bulk deletion. @aiUsage Let the table own deletion, feedback and reload. */
export function createBlockedEmailColumns({ onDelete, labels }: {
  onDelete: DeleteBlockedEmailHandler;
  labels: Record<"pattern" | "matches" | "reason" | "addedBy" | "added" | "actions", string>;
}): TableColumnsType<BlockedEmailRow> {
  return [
    { key: "pattern", title: labels.pattern, render: (_, entry) => <code>{entry.pattern}</code> },
    { key: "kind", title: labels.matches, render: (_, entry) => <KindCell kind={entry.kind} /> },
    { key: "reason", title: labels.reason, render: (_, entry) => entry.reason || "—" },
    {
      key: "createdByUserId", title: labels.addedBy,
      render: (_, entry) => entry.createdByUserId ? (
        <Link href={`${ADMIN_USERS_PATH}/${entry.createdByUserId}`} className="font-mono underline">
          {entry.createdByUserId}
        </Link>
      ) : "—",
    },
    { key: "createdAt", title: labels.added, render: (_, entry) => <RelativeDateCell value={entry.createdAt} /> },
    { key: "actions", title: labels.actions, render: (_, entry) => <DeleteBlockedEmailCell entry={entry} onDelete={onDelete} /> },
  ];
}

function DeleteBlockedEmailCell({ entry, onDelete }: { entry: BlockedEmailRow; onDelete: DeleteBlockedEmailHandler }) {
  const t = useMessages(clientAdminBlockedEmailsMessages);
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  async function remove() {
    if (pending) {
      return;
    }
    setPending(true);
    setFailed(false);
    try {
      if (await onDelete(entry)) {
        setOpen(false);
      } else {
        setFailed(true);
      }
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <Button danger htmlType="button" size="small" onClick={() => setOpen(true)}>{t.remove()}</Button>
      <Modal
        open={open}
        title={t.removeTitle()}
        onCancel={() => setOpen(false)}
        closable={!pending}
        maskClosable={!pending}
        keyboard={!pending}
        cancelButtonProps={{ disabled: pending }}
        cancelText={t.cancel()}
        okText={pending ? t.removing() : t.remove()}
        okButtonProps={{ danger: true }}
        confirmLoading={pending}
        onOk={() => { void remove(); }}
      >
        {failed ? <Alert type="error" showIcon message={t.removeError()} /> : null}
        {t.removeDescription.rich( { value: entry.pattern, pattern: (chunks) => <code>{chunks}</code> })}
      </Modal>
    </>
  );
}

function KindCell({ kind }: { kind: BlockedEmailRow["kind"] }) {
  const t = useMessages(clientAdminBlockedEmailsMessages);
  return <Tag>{t.format(KIND_LABEL_KEY[kind])}</Tag>;
}
