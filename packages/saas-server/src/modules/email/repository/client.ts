/** @aiPurpose Implement email query and atomic-write contracts over one injected D1 session. */
import "server-only";
import { and, asc, count, desc, eq, exists, gt, gte, inArray, isNull, lt, lte, ne, notExists, notInArray, or, sql } from "drizzle-orm";
import type { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { emailAttachmentTable, emailAttemptTable, emailConversationTable, emailDeliveryEventTable, emailMessageTable, emailRequestTable } from "@xsaas/saas-server/modules/email/storage/email-schema.ts";
import { EMAIL_MAILBOX_KEY, EMAIL_MAX_ATTEMPTS, EMAIL_PROTECTED_SUPPORT_SUBMISSIONS } from "@xsaas/saas-server/modules/email/constants.ts";
import type { EmailRepo, EmailRetryExpectation, InboundParseCommit } from "./contracts";

type EmailDatabase = ReturnType<typeof getDB>;

/** @aiPurpose Bind email persistence to the request or task's primary-consistent D1 session. @aiUsage No database is acquired or retained by this factory. */
export function createEmailRepo({ db }: { db: EmailDatabase }): EmailRepo {
  return {
    async findRequest({ source, requestKey }) {
      const row = await db.select().from(emailRequestTable).where(and(
        eq(emailRequestTable.sourceKind, source.kind), eq(emailRequestTable.sourceId, source.id), eq(emailRequestTable.requestKey, requestKey),
      )).get();
      return row ?? null;
    },
    async findMessage({ messageId }) {
      return await db.select().from(emailMessageTable).where(eq(emailMessageTable.id, messageId)).get() ?? null;
    },
    async findConversation({ conversationId }) {
      return await db.select().from(emailConversationTable).where(eq(emailConversationTable.id, conversationId)).get() ?? null;
    },
    async findInboundByDedupeKey({ ingestDedupeKey }) {
      return await db.select().from(emailMessageTable).where(eq(emailMessageTable.ingestDedupeKey, ingestDedupeKey)).get() ?? null;
    },
    async acceptOutboundEmail(input) {
      const { command, now } = input;
      const conversationId = input.conversationId ?? (input.replyToken
        ? sql<string>`(select id from ${emailConversationTable} where ${emailConversationTable.replyToken} = ${input.replyToken})`
        : null);
      const messageId = sql<string>`(select id from ${emailMessageTable} where ${emailMessageTable.preparedKey} = ${input.preparedKey})`;
      const message = db.insert(emailMessageTable).values({
        createdAt: now, updatedAt: now, mailboxKey: EMAIL_MAILBOX_KEY, direction: "outbound", purpose: input.purpose,
        activityType: input.activityType, conversationId, preparedKey: input.preparedKey, bodyKey: input.bodyKey,
        bodyState: "ready", envelopeFrom: input.senderAddress, headerFrom: input.senderAddress, envelopeTo: input.recipientAddress,
        recipientAddress: input.recipientAddress, maskedRecipient: input.maskedRecipient, matchedUserId: input.userId,
        sourceKind: command.source.kind, sourceId: command.source.id, requestKey: command.requestKey,
        subject: input.purpose === "support" ? input.subject : null, replyAddress: input.replyAddress,
        inReplyTo: input.inReplyTo, references: input.references, submission: input.simulated ? "simulated" : "pending",
        delivery: "unobserved", acceptedAt: now, contentExpiresAt: input.contentExpiresAt,
        workKind: input.simulated ? null : "send", nextWorkAt: input.simulated ? null : now,
        dispatchAfter: input.simulated ? null : now,
      }).returning();
      const request = db.insert(emailRequestTable).values({
        createdAt: now, updatedAt: now, sourceKind: command.source.kind, sourceId: command.source.id,
        requestKey: command.requestKey, requestedAt: command.requestedAt, commandKind: input.commandKind,
        messageId, originalMessageId: messageId, originalConversationId: conversationId,
        preparedKey: input.preparedKey, acceptedAt: now,
      });

      if (input.replyToken) {
        const results = await db.batch([
          db.insert(emailConversationTable).values({
            createdAt: now, updatedAt: now, mailboxKey: EMAIL_MAILBOX_KEY, replyToken: input.replyToken,
            externalAddress: input.recipientAddress, subject: input.subject, lastActivityAt: now,
          }),
          message,
          request,
        ]);
        return results[1][0];
      }
      if (input.conversationId) {
        const results = await db.batch([
          message,
          request,
          db.update(emailConversationTable).set({ updatedAt: now, lastActivityAt: now }).where(eq(emailConversationTable.id, input.conversationId)),
        ]);
        return results[0][0];
      }
      const results = await db.batch([message, request]);
      return results[0][0];
    },
    async claimOutboundAttempt({ messageId, sendGeneration, claimToken, now }) {
      const attemptNo = sendGeneration + 1;
      const claim = db.update(emailMessageTable).set({
        updatedAt: now, submission: "sending", activeAttemptToken: claimToken, sendGeneration: attemptNo,
        nextWorkAt: null, dispatchAfter: null,
      }).where(and(
        eq(emailMessageTable.id, messageId), eq(emailMessageTable.submission, "pending"),
        eq(emailMessageTable.sendGeneration, sendGeneration), eq(emailMessageTable.bodyState, "ready"),
        isNull(emailMessageTable.purgingAt), lte(emailMessageTable.nextWorkAt, now),
        sql`${emailMessageTable.contentExpiresAt} > ${now.getTime()}`,
        sql`${emailMessageTable.sendGeneration} < ${EMAIL_MAX_ATTEMPTS}`,
      )).toSQL();
      const attempt = db.insert(emailAttemptTable).values({
        createdAt: now, updatedAt: now, messageId, attemptNo, claimToken, startedAt: now, outcome: "sending",
      }).toSQL();
      const valuesAt = attempt.sql.indexOf(" values (");
      if (valuesAt < 0 || !attempt.sql.endsWith(")")) {
        throw new Error("Unsupported Drizzle email attempt insert");
      }
      const guardedAttempt = `${attempt.sql.slice(0, valuesAt)} select ${attempt.sql.slice(valuesAt + 9, -1)} where exists (select 1 from email_message where id = ? and activeAttemptToken = ?)`;
      const [claimed] = await db.$client.batch([
        db.$client.prepare(claim.sql).bind(...claim.params),
        db.$client.prepare(guardedAttempt).bind(...attempt.params, messageId, claimToken),
      ]);
      return claimed.meta.changes > 0 ? { attemptNo } : null;
    },
    async finishOutboundAttempt({ messageId, claimToken, outcome, submission, providerMessageId, failureCode, attemptErrorCode, retryAt, now }) {
      const ownership = and(
        eq(emailMessageTable.id, messageId), eq(emailMessageTable.activeAttemptToken, claimToken),
        or(eq(emailMessageTable.submission, "sending"), eq(emailMessageTable.submission, "unknown")),
      );
      await db.batch([
        db.update(emailAttemptTable).set({
          updatedAt: now, outcome, providerMessageId, errorCode: attemptErrorCode, finishedAt: now, retryAfter: retryAt,
        }).where(and(
          eq(emailAttemptTable.claimToken, claimToken),
          or(eq(emailAttemptTable.outcome, "sending"), eq(emailAttemptTable.outcome, "unknown")),
          sql`exists (select 1 from ${emailMessageTable} where ${ownership})`,
        )),
        db.update(emailMessageTable).set({
          updatedAt: now, submission, providerMessageId, failureCode,
          workKind: retryAt ? "send" : null, nextWorkAt: retryAt, dispatchAfter: retryAt,
        }).where(ownership),
      ]);
    },
    async markPendingSendExpired({ messageId, now }) {
      await db.update(emailMessageTable).set({
        updatedAt: now, submission: "not-accepted", failureCode: "EMAIL_CONTENT_EXPIRED",
        workKind: null, nextWorkAt: null, dispatchAfter: null,
      }).where(and(eq(emailMessageTable.id, messageId), eq(emailMessageTable.submission, "pending")));
    },
    async recordAcceptedOutboundWakeup({ messageId, now, dispatchAfter }) {
      await db.update(emailMessageTable).set({
        updatedAt: now, dispatchCount: sql`${emailMessageTable.dispatchCount} + 1`, dispatchAfter,
      }).where(and(
        eq(emailMessageTable.id, messageId), eq(emailMessageTable.workKind, "send"), eq(emailMessageTable.submission, "pending"),
      ));
    },
    async acceptInboundEmail(input) {
      const { now } = input;
      await db.batch([
        db.insert(emailConversationTable).values({
          createdAt: now, updatedAt: now, mailboxKey: EMAIL_MAILBOX_KEY, replyToken: input.replyToken, lastActivityAt: input.receivedAt,
        }),
        db.insert(emailMessageTable).values({
          createdAt: now, updatedAt: now, mailboxKey: EMAIL_MAILBOX_KEY, direction: "inbound", purpose: "support",
          conversationId: sql`(select id from ${emailConversationTable} where ${emailConversationTable.replyToken} = ${input.replyToken})`,
          ingestToken: input.ingestToken, ingestDedupeKey: input.ingestDedupeKey, rawFingerprint: input.rawFingerprint,
          envelopeFrom: input.envelopeFrom, envelopeTo: input.envelopeTo, rawKey: input.rawKey, bodyState: "pending",
          receivedAt: input.receivedAt, contentExpiresAt: input.contentExpiresAt, workKind: "parse", nextWorkAt: now, dispatchAfter: now,
        }).onConflictDoNothing({ target: emailMessageTable.ingestDedupeKey }),
        db.delete(emailConversationTable).where(and(
          eq(emailConversationTable.replyToken, input.replyToken),
          notExists(db.select({ id: emailMessageTable.id }).from(emailMessageTable).where(eq(emailMessageTable.conversationId, emailConversationTable.id))),
        )),
      ]);
    },
    async recordInitialParseWakeup({ messageId, now, dispatchAfter }) {
      await db.update(emailMessageTable).set({ updatedAt: now, dispatchAfter, dispatchCount: 1 })
        .where(and(eq(emailMessageTable.id, messageId), eq(emailMessageTable.workKind, "parse")));
    },
    async claimInboundParse({ messageId, now, leaseUntil }) {
      const row = await db.update(emailMessageTable).set({
        updatedAt: now, bodyState: "pending", parseLeaseUntil: leaseUntil,
        parseAttempts: sql`${emailMessageTable.parseAttempts} + 1`, nextWorkAt: leaseUntil,
      }).where(and(
        eq(emailMessageTable.id, messageId), eq(emailMessageTable.direction, "inbound"),
        eq(emailMessageTable.purpose, "support"), isNull(emailMessageTable.purgingAt),
        or(eq(emailMessageTable.bodyState, "pending"), eq(emailMessageTable.bodyState, "parse-failed")),
        or(isNull(emailMessageTable.parseLeaseUntil), lte(emailMessageTable.parseLeaseUntil, now)),
        sql`${emailMessageTable.parseAttempts} < ${EMAIL_MAX_ATTEMPTS}`,
        sql`${emailMessageTable.contentExpiresAt} > ${now.getTime()}`,
      )).returning();
      return row[0] ?? null;
    },
    async commitInboundParse(input) {
      await commitParsedGeneration({ db, input });
      const latest = await db.select({ generation: emailMessageTable.bodyGeneration })
        .from(emailMessageTable).where(eq(emailMessageTable.id, input.messageId)).get();
      return latest?.generation === input.generation;
    },
    async failInboundParse({ messageId, parseLeaseUntil, parseAttempts, code, retryAt, now }) {
      await db.update(emailMessageTable).set({
        updatedAt: now, bodyState: "parse-failed", parseFailureCode: code, parseLeaseUntil: null,
        workKind: retryAt ? "parse" : null, nextWorkAt: retryAt, dispatchAfter: retryAt,
      }).where(and(
        eq(emailMessageTable.id, messageId), eq(emailMessageTable.bodyState, "pending"),
        eq(emailMessageTable.parseLeaseUntil, parseLeaseUntil), eq(emailMessageTable.parseAttempts, parseAttempts),
      ));
    },
    async findConversationByReplyToken({ replyToken, mailboxKey }) {
      return await db.select().from(emailConversationTable).where(and(
        eq(emailConversationTable.replyToken, replyToken), eq(emailConversationTable.mailboxKey, mailboxKey),
      )).get() ?? null;
    },
    async findThreadConversations({ rfcMessageIds, mailboxKey }) {
      if (rfcMessageIds.length === 0) {
        return [];
      }
      return await db.selectDistinct({ id: emailConversationTable.id, externalAddress: emailConversationTable.externalAddress })
        .from(emailMessageTable).innerJoin(emailConversationTable, eq(emailMessageTable.conversationId, emailConversationTable.id))
        .where(and(
          eq(emailMessageTable.purpose, "support"), eq(emailMessageTable.mailboxKey, mailboxKey),
          sql`${emailMessageTable.rfcMessageId} in (select value from json_each(${JSON.stringify(rfcMessageIds)}))`,
        )).limit(2);
    },
    async listInbox({ mailboxKey, attentionOnly, boundary, limit }) {
      const needsAttention = sql<boolean>`(${emailMessageTable.direction} = 'inbound' or ${emailMessageTable.submission} in ('not-accepted', 'unknown'))`.mapWith(Boolean);
      const rows = await db.select({
        conversation: {
          id: emailConversationTable.id, subject: emailConversationTable.subject,
          externalAddress: emailConversationTable.externalAddress, lastActivityAt: emailConversationTable.lastActivityAt,
        },
        latestMessageId: emailMessageTable.id,
        needsAttention,
      }).from(emailConversationTable).innerJoin(emailMessageTable, and(
        eq(emailMessageTable.conversationId, emailConversationTable.id),
        eq(emailMessageTable.id, sql`(
          select m.id from email_message m where m.conversationId = ${emailConversationTable.id} and m.purpose = 'support'
          order by m.createdAt desc, m.id desc limit 1
        )`),
      )).where(and(
        eq(emailConversationTable.mailboxKey, mailboxKey), eq(emailMessageTable.purpose, "support"),
        attentionOnly ? needsAttention : undefined,
        boundary ? or(
          lt(emailConversationTable.lastActivityAt, new Date(boundary.at)),
          and(eq(emailConversationTable.lastActivityAt, new Date(boundary.at)), lt(emailConversationTable.id, boundary.id)),
        ) : undefined,
      )).orderBy(desc(emailConversationTable.lastActivityAt), desc(emailConversationTable.id)).limit(limit);
      return rows;
    },
    async listConversationMessages({ conversationId, mailboxKey, boundary, limit }) {
      return await db.select().from(emailMessageTable).where(and(
        eq(emailMessageTable.conversationId, conversationId), eq(emailMessageTable.purpose, "support"),
        eq(emailMessageTable.mailboxKey, mailboxKey),
        boundary ? or(
          gt(emailMessageTable.createdAt, new Date(boundary.at)),
          and(eq(emailMessageTable.createdAt, new Date(boundary.at)), sql`${emailMessageTable.id} > ${boundary.id}`),
        ) : undefined,
      )).orderBy(asc(emailMessageTable.createdAt), asc(emailMessageTable.id)).limit(limit);
    },
    async findAttachment({ attachmentId, messageId, generation }) {
      return await db.select().from(emailAttachmentTable).where(and(
        eq(emailAttachmentTable.id, attachmentId), eq(emailAttachmentTable.messageId, messageId),
        eq(emailAttachmentTable.generation, generation),
      )).get() ?? null;
    },
    async listMessageAttachments({ messageId, generation }) {
      return await db.select({
        id: emailAttachmentTable.id, filename: emailAttachmentTable.filename, contentType: emailAttachmentTable.contentType,
        bytes: emailAttachmentTable.bytes, disposition: emailAttachmentTable.disposition,
        contentId: emailAttachmentTable.contentId,
      }).from(emailAttachmentTable).where(and(
        eq(emailAttachmentTable.messageId, messageId), eq(emailAttachmentTable.generation, generation),
      )).orderBy(asc(emailAttachmentTable.partOrdinal));
    },
    async listOutboundActivity({ after, before, limit, boundary, activityType, submission, delivery }) {
      const filters = [
        eq(emailMessageTable.direction, "outbound"), gte(emailMessageTable.createdAt, after), lt(emailMessageTable.createdAt, before),
      ];
      if (activityType) {
        filters.push(eq(emailMessageTable.activityType, activityType));
      }
      if (submission) {
        filters.push(eq(emailMessageTable.submission, submission));
      }
      if (delivery) {
        filters.push(eq(emailMessageTable.delivery, delivery));
      }
      if (boundary) {
        filters.push(or(
          lt(emailMessageTable.createdAt, boundary.createdAt),
          and(eq(emailMessageTable.createdAt, boundary.createdAt), lt(emailMessageTable.id, boundary.id)),
        )!);
      }
      return await db.select({
        id: emailMessageTable.id, createdAt: emailMessageTable.createdAt, acceptedAt: emailMessageTable.acceptedAt,
        conversationId: emailMessageTable.conversationId, activityType: emailMessageTable.activityType,
        maskedRecipient: emailMessageTable.maskedRecipient, submission: emailMessageTable.submission,
        delivery: emailMessageTable.delivery, dispatchCount: emailMessageTable.dispatchCount,
        providerMessageId: emailMessageTable.providerMessageId, failureCode: emailMessageTable.failureCode,
      }).from(emailMessageTable).where(and(...filters))
        .orderBy(desc(emailMessageTable.createdAt), desc(emailMessageTable.id)).limit(limit);
    },
    async listOutboundAttempts({ messageId }) {
      return await db.select({
        attemptNo: emailAttemptTable.attemptNo, startedAt: emailAttemptTable.startedAt,
        finishedAt: emailAttemptTable.finishedAt, outcome: emailAttemptTable.outcome,
        providerMessageId: emailAttemptTable.providerMessageId, errorCode: emailAttemptTable.errorCode,
      }).from(emailAttemptTable).innerJoin(emailMessageTable, and(
        eq(emailAttemptTable.messageId, emailMessageTable.id), eq(emailMessageTable.direction, "outbound"),
      )).where(eq(emailAttemptTable.messageId, messageId)).orderBy(emailAttemptTable.attemptNo);
    },
    async countFailures() {
      const [result] = await db.select({
        parse: sql<number>`coalesce(sum(case when ${emailMessageTable.bodyState} = 'parse-failed' then 1 else 0 end), 0)`.mapWith(Number),
        notAccepted: sql<number>`coalesce(sum(case when ${emailMessageTable.submission} = 'not-accepted' then 1 else 0 end), 0)`.mapWith(Number),
        unknown: sql<number>`coalesce(sum(case when ${emailMessageTable.submission} = 'unknown' then 1 else 0 end), 0)`.mapWith(Number),
      }).from(emailMessageTable);
      return result;
    },
    async recordProviderEvent({ event, recipient, now }) {
      const [inserted, updated] = await db.batch([
        db.insert(emailDeliveryEventTable).values({
          createdAt: now, updatedAt: now, accountId: event.accountId, eventId: event.eventId,
          providerMessageId: event.providerMessageId, recipient, type: event.type,
          providerTimestamp: new Date(event.occurredAt), terminal: event.terminal, reasonCode: event.reasonCode,
          observedAt: now,
          attemptId: sql`(SELECT a.id FROM email_attempt AS a JOIN email_message AS m ON m.id = a.messageId
            WHERE a.providerMessageId = ${event.providerMessageId} AND m.recipientAddress = ${recipient})`,
        }).onConflictDoNothing({ target: [emailDeliveryEventTable.accountId, emailDeliveryEventTable.eventId] })
          .returning({ id: emailDeliveryEventTable.id }),
        db.update(emailMessageTable).set({
          updatedAt: now, delivery: deliveryProjection({ providerMessageId: event.providerMessageId }),
          complainedAt: sql`(SELECT MIN(providerTimestamp) FROM email_delivery_event
            WHERE providerMessageId = ${event.providerMessageId} AND recipient = ${recipient} AND type = 'complained')`,
        }).where(and(
          eq(emailMessageTable.providerMessageId, event.providerMessageId), eq(emailMessageTable.recipientAddress, recipient),
        )).returning({ id: emailMessageTable.id }),
      ]);
      if (inserted.length === 0) {
        return { state: "duplicate" };
      }
      return { state: updated.length > 0 ? "recorded" : "unmatched" };
    },
    async reconcileProviderDelivery({ providerMessageId, now }) {
      await db.batch([
        db.update(emailDeliveryEventTable).set({
          updatedAt: now,
          attemptId: sql`(SELECT a.id FROM email_attempt AS a JOIN email_message AS m ON m.id = a.messageId
            WHERE a.providerMessageId = ${providerMessageId} AND m.recipientAddress = email_delivery_event.recipient)`,
        }).where(eq(emailDeliveryEventTable.providerMessageId, providerMessageId)),
        db.update(emailMessageTable).set({
          updatedAt: now, delivery: deliveryProjection({ providerMessageId }),
          complainedAt: sql`(SELECT MIN(providerTimestamp) FROM email_delivery_event
            WHERE providerMessageId = ${providerMessageId} AND recipient = email_message.recipientAddress AND type = 'complained')`,
        }).where(eq(emailMessageTable.providerMessageId, providerMessageId)),
      ]);
    },
    async listStaleOutbound({ before, limit }) {
      return await db.select().from(emailMessageTable).where(and(
        eq(emailMessageTable.submission, "sending"), lte(emailMessageTable.updatedAt, before),
      )).limit(limit);
    },
    async failExhaustedInboundParses({ now, limit }) {
      const exhausted = await db.select({ id: emailMessageTable.id }).from(emailMessageTable).where(and(
        eq(emailMessageTable.workKind, "parse"), sql`${emailMessageTable.parseAttempts} >= ${EMAIL_MAX_ATTEMPTS}`,
        or(isNull(emailMessageTable.parseLeaseUntil), lte(emailMessageTable.parseLeaseUntil, now)),
      )).limit(limit);
      if (exhausted.length === 0) {
        return;
      }
      await db.update(emailMessageTable).set({
        updatedAt: now, bodyState: "parse-failed", parseFailureCode: "EMAIL_ATTEMPTS_EXHAUSTED",
        parseLeaseUntil: null, workKind: null, nextWorkAt: null, dispatchAfter: null,
      }).where(and(
        inArray(emailMessageTable.id, exhausted.map(({ id }) => id)),
        eq(emailMessageTable.workKind, "parse"),
        or(isNull(emailMessageTable.parseLeaseUntil), lte(emailMessageTable.parseLeaseUntil, now)),
      ));
    },
    async listReadyWork({ now, limit }) {
      return await db.select().from(emailMessageTable).where(and(
        or(eq(emailMessageTable.workKind, "parse"), eq(emailMessageTable.workKind, "send")), lte(emailMessageTable.nextWorkAt, now),
        or(isNull(emailMessageTable.dispatchAfter), lte(emailMessageTable.dispatchAfter, now)),
        isNull(emailMessageTable.purgingAt), sql`${emailMessageTable.contentExpiresAt} > ${now.getTime()}`,
      )).orderBy(asc(emailMessageTable.nextWorkAt)).limit(limit);
    },
    async recordWorkWakeup({ messageId, kind, now, dispatchAfter }) {
      await db.update(emailMessageTable).set({
        updatedAt: now, dispatchAfter, dispatchCount: sql`${emailMessageTable.dispatchCount} + 1`,
      }).where(and(eq(emailMessageTable.id, messageId), eq(emailMessageTable.workKind, kind)));
    },
    async scheduleRetry(input: EmailRetryExpectation) {
      const conditions = [
        eq(emailMessageTable.id, input.messageId), eq(emailMessageTable.bodyState, input.bodyState),
        isNull(emailMessageTable.purgingAt),
      ];
      if (input.kind === "send") {
        conditions.push(eq(emailMessageTable.direction, "outbound"));
        conditions.push(input.submission ? eq(emailMessageTable.submission, input.submission) : isNull(emailMessageTable.submission));
      } else {
        conditions.push(eq(emailMessageTable.direction, "inbound"), eq(emailMessageTable.bodyState, "parse-failed"));
        conditions.push(or(isNull(emailMessageTable.parseLeaseUntil), lte(emailMessageTable.parseLeaseUntil, input.now))!);
      }
      const updated = await db.update(emailMessageTable).set({
        updatedAt: input.now,
        ...(input.kind === "send" ? { submission: "pending" as const } : {}),
        workKind: input.kind, nextWorkAt: input.now, dispatchAfter: input.now,
      }).where(and(...conditions)).returning({ id: emailMessageTable.id });
      return updated.length > 0;
    },
    async listExpiredContent({ now, limit }) {
      return await db.select().from(emailMessageTable).where(and(
        ne(emailMessageTable.bodyState, "expired"),
        or(eq(emailMessageTable.purpose, "transactional"), isNull(emailMessageTable.submission),
          notInArray(emailMessageTable.submission, [...EMAIL_PROTECTED_SUPPORT_SUBMISSIONS])),
        or(eq(emailMessageTable.bodyState, "purging"), lte(emailMessageTable.contentExpiresAt, now)),
      )).orderBy(asc(emailMessageTable.contentExpiresAt)).limit(limit);
    },
    async pruneExpiredMessages({ before, limit }) {
      const expired = await db.select({ id: emailMessageTable.id }).from(emailMessageTable).where(and(
        eq(emailMessageTable.bodyState, "expired"), lt(emailMessageTable.createdAt, before),
      )).limit(limit);
      if (expired.length === 0) {
        return;
      }
      const ids = expired.map(({ id }) => id);
      await db.batch([
        db.delete(emailAttachmentTable).where(inArray(emailAttachmentTable.messageId, ids)),
        db.delete(emailAttemptTable).where(inArray(emailAttemptTable.messageId, ids)),
        db.delete(emailMessageTable).where(inArray(emailMessageTable.id, ids)),
      ]);
    },
    async pruneRetiredMetadata({ before, limit }) {
      await db.batch([
        db.delete(emailRequestTable).where(sql`${emailRequestTable.id} in (
          select id from email_request where acceptedAt < ${before.getTime()} and retiredAt is not null limit ${limit})`),
        db.delete(emailDeliveryEventTable).where(sql`${emailDeliveryEventTable.id} in (
          select id from email_delivery_event where observedAt < ${before.getTime()} limit ${limit})`),
        db.delete(emailConversationTable).where(sql`${emailConversationTable.id} in (
          select c.id from email_conversation as c where not exists (
            select 1 from email_message where conversationId = c.id) limit ${limit})`),
      ]);
    },
    async freezeContentForPurge({ message, now }) {
      if (message.bodyState === "expired") {
        return { state: "expired" };
      }
      if (message.bodyState === "purging") {
        return { state: "ready", keys: message.purgeKeys ?? [] };
      }
      const parts = await db.select({ key: emailAttachmentTable.bucketKey }).from(emailAttachmentTable)
        .where(eq(emailAttachmentTable.messageId, message.id));
      const keys = [...new Set([message.rawKey, message.preparedKey, message.bodyKey, ...parts.map(({ key }) => key)].filter((key): key is string => !!key))];
      const frozen = await db.update(emailMessageTable).set({
        updatedAt: now, bodyState: "purging", purgingAt: now, purgeKeys: keys,
        parseLeaseUntil: null, workKind: null, nextWorkAt: null, dispatchAfter: null,
        ...(message.submission === "pending" ? { submission: "not-accepted" as const, failureCode: "EMAIL_CONTENT_EXPIRED" } : {}),
      }).where(and(
        eq(emailMessageTable.id, message.id), eq(emailMessageTable.bodyState, message.bodyState),
        message.submission ? eq(emailMessageTable.submission, message.submission) : isNull(emailMessageTable.submission),
        message.bodyGeneration ? eq(emailMessageTable.bodyGeneration, message.bodyGeneration) : isNull(emailMessageTable.bodyGeneration),
      )).returning({ id: emailMessageTable.id });
      if (frozen.length > 0) {
        return { state: "ready", keys };
      }
      const latest = await db.select({ bodyState: emailMessageTable.bodyState })
        .from(emailMessageTable).where(eq(emailMessageTable.id, message.id)).get();
      if (latest?.bodyState === "expired") {
        return { state: "expired" };
      }
      if (latest?.bodyState === "purging") {
        return { state: "purging" };
      }
      return { state: "conflict" };
    },
    async completeContentPurge({ messageId, conversationId, now }) {
      await db.batch([
        db.delete(emailAttachmentTable).where(eq(emailAttachmentTable.messageId, messageId)),
        db.update(emailRequestTable).set({ updatedAt: now, preparedKey: null, retiredAt: now }).where(eq(emailRequestTable.messageId, messageId)),
        db.update(emailMessageTable).set({
          updatedAt: now, bodyState: "expired", rawKey: null, preparedKey: null, bodyKey: null,
          bodyGeneration: null, purgeKeys: null, envelopeFrom: null, envelopeTo: null,
          headerFrom: null, replyAddress: null, recipientAddress: null, subject: null,
          inReplyTo: null, references: [],
        }).where(and(eq(emailMessageTable.id, messageId), eq(emailMessageTable.bodyState, "purging"))),
      ]);
      if (conversationId) {
        await db.update(emailConversationTable).set({ updatedAt: now, externalAddress: null, subject: null }).where(and(
          eq(emailConversationTable.id, conversationId),
          sql`not exists (select 1 from email_message where conversationId = ${conversationId} and bodyState != 'expired')`,
        ));
      }
    },
    async countActiveParses({ now }) {
      const [result] = await db.select({ total: count() }).from(emailMessageTable)
        .where(sql`${emailMessageTable.parseLeaseUntil} > ${now.getTime()}`);
      return result.total;
    },
    async findReferencedContentKeys({ keys }) {
      if (keys.length === 0) {
        return [];
      }
      const rows = await db.select({ key: sql<string>`candidate.value` }).from(sql`json_each(${JSON.stringify(keys)}) AS candidate`)
        .where(sql`exists (select 1 from email_message where rawKey = candidate.value or preparedKey = candidate.value or bodyKey = candidate.value)
          or exists (select 1 from email_attachment where bucketKey = candidate.value)
          or exists (select 1 from email_request where preparedKey = candidate.value)
          or exists (select 1 from email_message, json_each(email_message.purgeKeys) as manifest where manifest.value = candidate.value)`);
      return rows.map(({ key }) => key);
    },
  };
}

function deliveryProjection({ providerMessageId }: { providerMessageId: string }) {
  return sql`(select case
    when count(distinct case when terminal = 1 and type != 'complained' then type end) > 1 then 'conflicting'
    when count(distinct case when terminal = 1 and type != 'complained' then type end) = 1
      then max(case when terminal = 1 and type != 'complained' then type end)
    when max(case when type = 'deferred' then 1 else 0 end) = 1 then 'deferred'
    else 'unobserved' end from email_delivery_event
    where providerMessageId = ${providerMessageId} and recipient = email_message.recipientAddress)`;
}

function commitParsedGeneration({ db, input }: { db: EmailDatabase; input: InboundParseCommit }) {
  const message = emailMessageTable;
  const attachments = emailAttachmentTable;
  const conversations = emailConversationTable;
  const ownsLease = and(
    eq(message.id, input.messageId), eq(message.bodyState, "pending"),
    eq(message.parseLeaseUntil, input.parseLeaseUntil), eq(message.parseAttempts, input.parseAttempts),
  );
  const committed = and(eq(message.id, input.messageId), eq(message.bodyGeneration, input.generation), eq(message.bodyState, "ready"));
  return db.batch([
    db.update(message).set({
      updatedAt: input.now, headerFrom: input.headerFrom, replyAddress: input.replyAddress,
      matchedUserId: input.matchedUserId, subject: input.subject, rfcMessageId: input.rfcMessageId,
      inReplyTo: input.inReplyTo, references: input.references, bodyKey: input.bodyKey,
      bodyGeneration: input.generation, bodyState: "ready", parseLeaseUntil: null,
      parseFailureCode: null, workKind: null, nextWorkAt: null, dispatchAfter: null,
      conversationId: input.targetConversationId,
    }).where(ownsLease),
    ...input.attachments.map((part) => db.insert(attachments).values({ ...part, createdAt: input.now, updatedAt: input.now })),
    db.delete(attachments).where(and(eq(attachments.messageId, input.messageId), notExists(
      db.select({ id: message.id }).from(message).where(and(
        eq(message.id, attachments.messageId), eq(message.bodyGeneration, attachments.generation),
      )),
    ))),
    db.update(conversations).set({
      updatedAt: input.now,
      lastActivityAt: sql`max(${conversations.lastActivityAt}, (select coalesce(receivedAt, createdAt) from email_message where id = ${input.messageId}))`,
      ...(input.targetConversationId === input.originalConversationId
        ? { externalAddress: input.externalAddress, subject: input.subject } : {}),
    }).where(and(
      eq(conversations.id, input.targetConversationId), exists(db.select({ id: message.id }).from(message).where(committed)),
    )),
    db.delete(conversations).where(and(
      eq(conversations.id, input.originalConversationId ?? ""), ne(conversations.id, input.targetConversationId),
      notExists(db.select({ id: message.id }).from(message).where(eq(message.conversationId, conversations.id))),
    )),
  ]);
}
