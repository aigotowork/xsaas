/** @aiPurpose Exercise inbound download clicks and localized read states against isolated local Email, D1 and R2. */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { afterAll, afterEach, beforeAll, describe, expect, test } from "vitest";
import { chromium, type Browser, type BrowserContext, type Locator, type Page } from "playwright";
import { theme as antdTheme } from "antd";
import { parseWranglerConfig } from "@xsaas/tooling/utils/parse-wrangler.mjs";
import { DEFAULT_LOCALE, ENABLED_LOCALES, type Locale } from "../../config/i18n/config";
import { localizedPathname } from "@xsaas/i18n/localized-pathname.ts";
import { loadCatalog } from "@xsaas/i18n/message-catalogs.ts";
import { buildSupportReplyAddress } from "@xsaas/saas-server/modules/email/rules.ts";
import { createRandomId } from "@xsaas/saas-server/runtime/utils/random-token.ts";
import { createVerifiedUserInLocalD1, DEFAULT_MESSAGES, SEEDED_USER_PASSWORD } from "./auth-helpers";
import { getE2ERuntimeEnv, scaleE2ETimeout } from "./e2e-environment.mjs";
import { queryLocalD1, sqlStringLiteral } from "./local-wrangler-state";

const baseUrl = getE2ERuntimeEnv().E2E_BASE_URL;
const timeout = scaleE2ETimeout(8_000);
const configuredMailbox: unknown = parseWranglerConfig().vars?.EMAIL_REPLY_TO;
const themes = ["light", "dark"] as const;
const readStates = ["pending", "parse-failed", "expired", "purging"] as const;
const inboundAdminEmail = `email-inbound-${crypto.randomUUID()}@example.com`;

describe.skipIf(typeof configuredMailbox !== "string" || configuredMailbox.length === 0)("inbound private content", () => {
  let browser: Browser;
  let adminState: Awaited<ReturnType<BrowserContext["storageState"]>>;
  let context: BrowserContext | undefined;
  let page: Page | undefined;
  let pageErrors: string[] = [];

  beforeAll(async () => {
    await createVerifiedUserInLocalD1({ email: inboundAdminEmail, role: "admin", idPrefix: "usr_email_inbound" });
    browser = await chromium.launch({ headless: true });
    const loginContext = await browser.newContext();
    try {
      const loginPage = await loginContext.newPage();
      loginPage.setDefaultTimeout(timeout);
      trackErrors(loginPage);
      const auth = DEFAULT_MESSAGES.Client.Auth;
      await loginPage.goto(`${baseUrl}/sign-in?redirect=%2Fadmin%2Fmail`, { waitUntil: "networkidle" });
      await loginPage.getByPlaceholder(auth.Common.emailPlaceholder).fill(inboundAdminEmail);
      await loginPage.getByPlaceholder(auth.Common.passwordPlaceholder).fill(SEEDED_USER_PASSWORD);
      await loginPage.getByRole("button", { name: auth.SignIn.signInWithPassword, exact: true }).click();
      await loginPage.waitForURL((url) => url.pathname === "/admin/mail", { timeout });
      adminState = await loginContext.storageState();
    } finally {
      await loginContext.close();
    }
    if (pageErrors.length > 0) {
      throw new Error(`Inbound browser errors:\n${pageErrors.join("\n")}`);
    }
  });

  afterEach(async ({ task }) => {
    try {
      if (task.result?.state === "fail" && page) {
        const artifact = `tmp/e2e/email-inbound-${task.name.replace(/[^a-zA-Z0-9-]/g, "-")}-failed`;
        await mkdir("tmp/e2e", { recursive: true });
        await Promise.all([
          page.screenshot({ path: `${artifact}.png`, fullPage: true }),
          page.locator("body").ariaSnapshot().then((snapshot) => writeFile(`${artifact}.aria.txt`, snapshot)),
        ]);
      }
      if (pageErrors.length > 0) {
        throw new Error(`Inbound browser errors:\n${pageErrors.join("\n")}`);
      }
    } finally {
      await context?.close();
      context = undefined;
      page = undefined;
      pageErrors = [];
    }
  });

  afterAll(async () => {
    await browser?.close();
  });

  test("accepts an unknown plus address once and downloads the exact HTML-only original and attachment by click", async () => {
    const htmlMessage = await receiveHtmlMessage();
    const response = await deliver(htmlMessage);
    expect(response.status).toBe(200);
    expect(await queryLocalD1({
      sql: `select count(*) from email_message where envelopeFrom = ${sqlStringLiteral(htmlMessage.sender)};`,
    })).toBe("1");
    const current = await openMessage({ message: htmlMessage });
    const copy = DEFAULT_MESSAGES.Client.Admin.MailInbox;
    await current.getByRole("alert").filter({ hasText: copy.noText }).waitFor();
    await current.getByRole("alert").filter({ hasText: copy.differentReply }).waitFor();
    await current.getByText(htmlMessage.replyAddress, { exact: true }).waitFor();
    expect(await current.getByText(htmlMessage.htmlText, { exact: true }).count()).toBe(0);
    await expectDownload({ link: current.getByRole("link", { name: copy.raw, exact: true }), bytes: Buffer.from(htmlMessage.raw) });
    await expectDownload({
      link: current.getByRole("link", { name: htmlMessage.filename, exact: true }),
      bytes: htmlMessage.attachment,
      filename: htmlMessage.filename,
    });
    const compose = current.getByRole("link", { name: DEFAULT_MESSAGES.Client.Admin.MailOutbound.compose, exact: true });
    await compose.click();
    await current.waitForURL((url) => url.pathname === "/admin/mail/compose", { timeout });
    expect(new URL(current.url()).searchParams.get("inboundMessageId")).toBe(htmlMessage.messageId);
    await current.getByLabel(DEFAULT_MESSAGES.Client.Admin.MailOutbound.text, { exact: true }).waitFor();
  }, scaleE2ETimeout(30_000));

  describe.each(ENABLED_LOCALES)("%s mobile content", (locale) => {
    test.each(themes)("keeps the %s theme and localized download/reply actions after reload", async (theme) => {
      const htmlMessage = await receiveHtmlMessage();
      const current = await openMessage({ message: htmlMessage, locale, theme, mobile: true });
      const messages = await loadCatalog(locale);
      const copy = messages.Client.Admin.MailInbox;
      await current.getByRole("alert").filter({ hasText: copy.noText }).waitFor();
      await expect.poll(() => current.locator("html").getAttribute("class"), { timeout }).toContain(theme);
      const card = current.locator(".ant-card").filter({ has: current.getByRole("heading", { name: htmlMessage.subject, exact: true }) });
      const token = antdTheme.getDesignToken({ algorithm: theme === "dark" ? antdTheme.darkAlgorithm : antdTheme.defaultAlgorithm }).colorBgContainer;
      const background = `rgb(${[1, 3, 5].map((offset) => Number.parseInt(token.slice(offset, offset + 2), 16)).join(", ")})`;
      await expect.poll(() => card.evaluate((element) => getComputedStyle(element).backgroundColor), { timeout }).toBe(background);
      await current.reload();
      await current.getByRole("alert").filter({ hasText: copy.noText }).waitFor();
      await expect.poll(() => current.locator("html").getAttribute("class"), { timeout }).toContain(theme);
      await expect.poll(() => card.evaluate((element) => getComputedStyle(element).backgroundColor), { timeout }).toBe(background);
      expect(await current.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
      const raw = current.getByRole("link", { name: copy.raw, exact: true });
      await raw.scrollIntoViewIfNeeded();
      expect(await raw.isVisible()).toBe(true);
      const compose = current.getByRole("link", { name: messages.Client.Admin.MailOutbound.compose, exact: true });
      expect(await compose.getAttribute("href")).toContain(localizedPathname({ pathname: "/admin/mail/compose", locale }));
      await mkdir("tmp/e2e", { recursive: true });
      await current.evaluate(() => window.scrollTo({ top: 0, left: 0, behavior: "instant" }));
      await expect.poll(() => current.evaluate(() => window.scrollY), { timeout }).toBe(0);
      await current.evaluate(async () => {
        await document.fonts.ready;
      });
      await current.screenshot({ path: `tmp/e2e/email-inbound-${locale}-${theme}-mobile.png`, fullPage: true });
    });
  });

  test.each(readStates)("shows synthetic %s content state without an unavailable reply action", async (state) => {
    const fixture = await receiveHtmlMessage();
    // Synthetic read fixtures exercise UI presentation, not the failure/retention worker lifecycle.
    await queryLocalD1({
      sql: `update email_message set bodyState = ${sqlStringLiteral(state)}, workKind = null, nextWorkAt = null, dispatchAfter = null
        where id = ${sqlStringLiteral(fixture.messageId)};`,
    });
    const current = await openMessage({ message: fixture });
    const copy = DEFAULT_MESSAGES.Client.Admin.MailInbox;
    const statusCopy = state === "parse-failed" ? copy.parseFailed : copy[state];
    await current.getByRole("alert").filter({ hasText: statusCopy }).waitFor();
    expect(await current.getByRole("link", { name: DEFAULT_MESSAGES.Client.Admin.MailOutbound.compose, exact: true }).count()).toBe(0);
    const retained = state === "pending" || state === "parse-failed";
    expect(await current.getByRole("link", { name: copy.raw, exact: true }).count()).toBe(retained ? 1 : 0);
    expect(await current.getByRole("link", { name: fixture.filename, exact: true }).count()).toBe(0);
    if (retained) {
      await expectDownload({ link: current.getByRole("link", { name: copy.raw, exact: true }), bytes: Buffer.from(fixture.raw) });
    }
  }, scaleE2ETimeout(30_000));

  async function openMessage({ message, locale = DEFAULT_LOCALE, theme = "light", mobile = false }: {
    message: InboundFixture;
    locale?: Locale;
    theme?: "light" | "dark";
    mobile?: boolean;
  }): Promise<Page> {
    context = await browser.newContext({
      storageState: adminState,
      viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 900 },
      colorScheme: theme,
      reducedMotion: "reduce",
    });
    await context.addInitScript((value) => localStorage.setItem("theme", value), theme);
    page = await context.newPage();
    page.setDefaultTimeout(timeout);
    page.setDefaultNavigationTimeout(timeout);
    trackErrors(page);
    await page.goto(new URL(localizedPathname({ pathname: `/admin/mail/${message.conversationId}`, locale }), baseUrl).href);
    await page.getByRole("heading", { name: message.subject, exact: true }).waitFor();
    return page;
  }

  function trackErrors(current: Page): void {
    current.on("pageerror", (error) => pageErrors.push(error.message));
    current.on("console", (message) => {
      if (message.type() === "error") {
        pageErrors.push(message.text());
      }
    });
  }
});

async function receiveHtmlMessage(): Promise<InboundFixture> {
  const suffix = crypto.randomUUID();
  const sender = `inbound-ui-${suffix}@example.net`;
  const replyAddress = `reply-${suffix}@example.net`;
  const detail = createRandomId();
  const recipient = buildSupportReplyAddress({ baseAddress: String(configuredMailbox), token: detail });
  if (!recipient) {
    throw new Error("Configured support mailbox cannot express a valid plus reply address.");
  }
  expect(await queryLocalD1({
    sql: `select count(*) from email_conversation where replyToken = ${sqlStringLiteral(detail)};`,
  })).toBe("0");
  const subject = `Inbound UI fixture ${suffix}`;
  const htmlText = `HTML-only fixture ${suffix}`;
  const filename = `evidence-${suffix}.bin`;
  const attachment = Buffer.from([0, 255, 128, 65, 13, 10]);
  const raw = [
    `From: ${sender}`, `Reply-To: ${replyAddress}`, `To: ${recipient}`, `Subject: ${subject}`,
    `Message-ID: <ui-${suffix}@example.net>`, "MIME-Version: 1.0",
    `Content-Type: multipart/mixed; boundary="${suffix}"`, "",
    `--${suffix}`, "Content-Type: text/html; charset=utf-8", "", `<p>${htmlText}</p>`,
    `--${suffix}`, "Content-Type: application/octet-stream",
    `Content-Disposition: attachment; filename="${filename}"`, "Content-Transfer-Encoding: base64", "",
    attachment.toString("base64"), `--${suffix}--`, "",
  ].join("\r\n");
  const response = await deliver({ raw, sender, recipient });
  expect(response.status).toBe(200);
  await expect.poll(() => queryLocalD1({
    sql: `select bodyState from email_message where envelopeFrom = ${sqlStringLiteral(sender)};`,
  }), { timeout: scaleE2ETimeout(20_000), interval: 100 }).toBe("ready");
  const stored = await queryLocalD1({
    sql: `select conversationId, id, envelopeTo from email_message where envelopeFrom = ${sqlStringLiteral(sender)};`,
  });
  const [conversationId, messageId, storedRecipient] = stored.split("|");
  expect(storedRecipient).toBe(recipient);
  expect(conversationId).toBeTruthy();
  expect(messageId).toBeTruthy();
  return { conversationId, messageId, sender, replyAddress, recipient, subject, htmlText, filename, attachment, raw };
}

function deliver({ raw, sender, recipient }: { raw: string; sender: string; recipient: string }): Promise<Response> {
  return fetch(new URL(`/cdn-cgi/local/email?${new URLSearchParams({ from: sender, to: recipient })}`, baseUrl), {
    method: "POST", headers: { "Content-Type": "message/rfc822" }, body: raw,
  });
}

async function expectDownload({ link, bytes, filename }: { link: Locator; bytes: Buffer; filename?: string }): Promise<void> {
  const downloaded = link.page().waitForEvent("download");
  await link.click();
  const download = await downloaded;
  const path = await download.path();
  expect(path).toBeTruthy();
  expect(await readFile(path)).toEqual(bytes);
  if (filename) {
    expect(download.suggestedFilename()).toBe(filename);
  }
}

interface InboundFixture {
  conversationId: string;
  messageId: string;
  sender: string;
  replyAddress: string;
  recipient: string;
  subject: string;
  htmlText: string;
  filename: string;
  attachment: Buffer;
  raw: string;
}
