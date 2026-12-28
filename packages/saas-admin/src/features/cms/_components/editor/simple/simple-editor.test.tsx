import { loadCatalog } from "@xsaas/i18n/message-catalogs.ts";
/** @aiPurpose Check the CMS editor composition without starting a browser or creating an editor view. */
import { App } from "antd";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test, vi } from "vitest";
import { AppIntlProvider } from "@xsaas/i18n/provider.tsx";
const messages = await loadCatalog("en");
import { SimpleEditor } from "./simple-editor";

vi.mock("@xsaas/app/generated/browser/cms.ts", () => ({ uploadImageAction: vi.fn(), listCmsMediaForPickerAction: vi.fn() }));

describe("CMS editor composition", () => {
  test("renders native formatting controls as buttons without submitting the surrounding form", () => {
    const markup = renderEditor(true)
    expect(markup).toContain('<form method="post">')
    expect(markup).toContain(`aria-label="${messages.Client.Admin.Editor.toolbar}"`)
    expect(markup).toContain(`aria-label="${messages.Client.Admin.Editor.bold}"`)
    expect(markup).toContain(`aria-label="${messages.Client.Admin.Editor.copyMarkdown}"`)
    const buttons = markup.match(/<button\b[^>]*>/g) ?? []
    expect(buttons.length).toBeGreaterThan(15)
    expect(buttons.every((button) => button.includes('type="button"'))).toBe(true)
    expect(buttons.some((button) => button.includes('tabindex="-1"'))).toBe(false)
    expect(markup).not.toContain('class="tiptap-button ')
  })

  test("omits editing controls when the parent disables editing", () => {
    const markup = renderEditor(false)
    expect(markup).not.toContain(`aria-label="${messages.Client.Admin.Editor.toolbar}"`)
    expect(markup).not.toContain("<button")
  })
})

function renderEditor(editable: boolean) {
  return renderToStaticMarkup(
    <AppIntlProvider locale="en" messages={messages}>
      <App><form method="post"><SimpleEditor editable={editable} /></form></App>
    </AppIntlProvider>,
  )
}
