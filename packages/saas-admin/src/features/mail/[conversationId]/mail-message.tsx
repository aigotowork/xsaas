"use client";

/** @aiPurpose Render private support content, transport facts and eligible reply actions. */

import { clientAdminMailInboxMessages, clientAdminMailOutboundMessages, type ClientAdminMailInboxMessages, type ClientAdminMailOutboundMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { useLocale, useMessages } from "@xsaas/i18n/client.ts";
import { Alert, Button, Card, Descriptions, Flex, Tag } from "antd";
import { Link } from "@xsaas/saas-client/runtime/navigation.tsx";
import { localizedPathname } from "@xsaas/i18n/localized-pathname.ts";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import type { EmailMessageView } from "@xsaas/saas-server/modules/email/index.ts";
import { formatDateTime } from "@xsaas/saas-server/runtime/utils/formatting/format-date.ts";

/** @aiPurpose Display a message without rendering untrusted HTML. @aiUsage Provide an authorized view and optional originating conversation URL. */
export function MailMessage({ message, returnTo }: { message: EmailMessageView; returnTo?: string }) {
  const t = useMessages(clientAdminMailInboxMessages);
  const tOutbound = useMessages(clientAdminMailOutboundMessages);
  const locale = useLocale();
  const contentPath = `/admin/mail/${message.conversationId}/content/${message.messageId}`;
  const byteFormat = new Intl.NumberFormat(locale, { style: "unit", unit: "byte", unitDisplay: "short" });
  const addresses = [
    { label: t.envelopeFrom(), value: message.envelopeFrom },
    { label: t.envelopeTo(), value: message.envelopeTo },
    { label: t.headerFrom(), value: message.headerFrom },
    { label: t.replyAddress(), value: message.replyAddress },
    { label: t.recipient(), value: message.recipientAddress },
  ];
  return (
    <Card title={<h2 className="break-words whitespace-normal">{message.subject ?? t.noSubject()}</h2>} extra={<Tag>{t.format(message.direction)}</Tag>}>
      <Flex vertical gap="middle">
        {message.receivedAt && <time dateTime={message.receivedAt}>{t.received()}: {formatDateTime(message.receivedAt, locale)}</time>}
        <Descriptions column={1} size="small" items={addresses.filter((item) => item.value !== null).map((item) => ({
          key: item.label, label: item.label, children: <span className="break-all">{item.value ?? t.unavailable()}</span>,
        }))} />
        {message.matchedUserId && <Alert type="info" showIcon message={t.matchedUser( { userId: message.matchedUserId })} />}
        {message.headerFrom && message.replyAddress && message.headerFrom.toLowerCase() !== message.replyAddress.toLowerCase() && <Alert type="warning" showIcon message={t.differentReply()} />}
        <MailBody message={message} t={t} />
        {message.attachments.length > 0 && (
          <div className="flex flex-col gap-2">
            <h2 className="font-medium">{t.attachments()}</h2>
            <ul className="flex flex-col gap-2 text-sm">
              {message.attachments.map((part) => <li key={part.id}><Link className="break-all underline underline-offset-4" href={`${contentPath}?attachment=${encodeURIComponent(part.id)}`} prefetch={false} download>{part.filename ?? t.attachment()}</Link><span className="text-muted-foreground"> · {byteFormat.format(part.bytes)}</span></li>)}
            </ul>
          </div>
        )}
        <MailTransportReceipt receipt={message.receipt} t={t} tOutbound={tOutbound} />
        <MailMessageActions message={message} contentPath={contentPath} returnTo={returnTo} locale={locale} t={t} tOutbound={tOutbound} />
      </Flex>
    </Card>
  );
}

function MailBody({ message, t }: { message: EmailMessageView; t: ClientAdminMailInboxMessages }) {
  if (message.bodyState === "ready") {
    return message.text ? <div className="whitespace-pre-wrap break-words text-sm">{message.text}</div> : <Alert type="info" showIcon message={t.noText()} />;
  }
  return <Alert type={message.bodyState === "parse-failed" ? "warning" : "info"} showIcon message={t.format(message.bodyState === "parse-failed" ? "parseFailed" : message.bodyState)} />;
}

function MailTransportReceipt({ receipt, t, tOutbound }: {
  receipt: EmailMessageView["receipt"];
  t: ClientAdminMailInboxMessages;
  tOutbound: ClientAdminMailOutboundMessages;
}) {
  return receipt && <div className="flex flex-col gap-1 text-sm text-muted-foreground"><p>{t.submission( { state: tOutbound.format(`values.${receipt.submission}`) })}</p><p>{t.delivery( { state: tOutbound.format(`values.${receipt.delivery}`) })}</p>{receipt.providerMessageId && <p className="break-all">{t.providerId( { id: receipt.providerMessageId })}</p>}</div>;
}

function MailMessageActions({ message, contentPath, returnTo, locale, t, tOutbound }: {
  message: EmailMessageView;
  contentPath: string;
  returnTo?: string;
  locale: Locale;
  t: ClientAdminMailInboxMessages;
  tOutbound: ClientAdminMailOutboundMessages;
}) {
  const retained = message.bodyState !== "expired" && message.bodyState !== "purging";
  return <Flex wrap gap="middle">
    {retained && message.direction === "inbound" && <Link className="text-sm underline underline-offset-4" href={contentPath} prefetch={false} download>{t.raw()}</Link>}
    {message.direction === "inbound" && message.bodyState === "ready" && message.replyAddress && <Button href={localizedPathname({ pathname: `/admin/mail/compose?${new URLSearchParams({ inboundMessageId: message.messageId, ...(returnTo ? { returnTo } : {}) })}`, locale })}>{tOutbound.compose()}</Button>}
  </Flex>;
}
