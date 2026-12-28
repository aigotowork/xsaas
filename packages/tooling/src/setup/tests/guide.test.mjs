import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { once } from "node:events";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createProcessor } from "@mdx-js/mdx";
import remarkGfm from "remark-gfm";
import { describe, expect, test } from "vitest";

import { GuideDocument } from "../ui/frontend/guide.tsx";
import { serveGuide } from "../ui/assets.ts";

function render(markdown) {
  return renderToStaticMarkup(createElement(GuideDocument, {
    tree: createProcessor({ format: "md", remarkPlugins: [remarkGfm] }).parse(markdown),
    path: "docs/getting-started/services/github.md",
    locale: "es", onNavigate: () => {}, onPreparationAction: () => {},
  }));
}

describe("contextual preparation tutorials", () => {
  test("serves owned tutorial image bytes with the native media type and rejects other files", async () => {
    const root = await mkdtemp(join(tmpdir(), "setup-guide-assets-"));
    const assets = join(root, "docs/getting-started/assets");
    const images = [
      { filename: "diagram.svg", type: "image/svg+xml" },
      { filename: "screen.jpg", type: "image/jpeg" },
      { filename: "screen.jpeg", type: "image/jpeg" },
      { filename: "screen.png", type: "image/png" },
      { filename: "screen.webp", type: "image/webp" },
    ];
    const server = createServer((request, response) => {
      if (!serveGuide({ request, response, url: new URL(request.url, "http://localhost"), projectRoot: root })) {
        response.writeHead(404);
        response.end();
      }
    });
    try {
      await mkdir(assets, { recursive: true });
      await Promise.all(images.map(({ filename }) => writeFile(join(assets, filename), `fixture:${filename}`)));
      server.listen(0, "127.0.0.1");
      await once(server, "listening");
      const origin = `http://127.0.0.1:${server.address().port}`;
      for (const { filename, type } of images) {
        const response = await fetch(`${origin}/guide-assets/${filename}`);
        expect(response.status).toBe(200);
        expect(response.headers.get("content-type")).toBe(type);
        expect(await response.text()).toBe(`fixture:${filename}`);
      }
      for (const path of ["/guide-assets/private.txt", "/guide-assets/missing.png", "/guide-assets/../.env"]) {
        expect((await fetch(origin + path)).status).toBe(404);
      }
    } finally {
      if (server.listening) {
        const closed = once(server, "close");
        server.close();
        server.closeAllConnections();
        await closed;
      }
      await rm(root, { recursive: true, force: true });
    }
  });

  test("offers fixed preparation actions for exact command lines without executing arbitrary blocks", () => {
    const html = render("```sh\ngh auth status --hostname github.com\n```\n\n```sh\ngh auth token\nsh -c 'bad'\n```");
    expect(html).toContain("Estado de la cuenta de GitHub");
    expect(html.match(/<button /g)).toHaveLength(1);
    expect(html).toContain("gh auth token");
  });

  test("serves only owned tutorial image names while rejecting arbitrary files, foreign hosts and active HTML", () => {
    const html = render("![Owned](../assets/setup-settings.png)\n\n![Private](../../../.env)\n\n![Foreign](https://elsewhere.example/private.png)\n\n<script>alert('bad')</script>");
    expect(html).toContain('src="/guide-assets/setup-settings.png"');
    expect(html).toContain('alt="Owned"');
    expect(html).not.toContain(".env");
    expect(html).not.toContain("elsewhere.example");
    expect(html).not.toContain("<script");
    expect(html.match(/<img /g)).toHaveLength(1);
  });

  test("retains internal hashes, stable duplicate heading anchors and safe explicit anchor markers", () => {
    const html = render("# Account recovery\n\n## Account recovery\n\n<a id=\"administrator-diagnosis-and-recovery\"></a>\n\n[Recover](../../setup.md#administrator-diagnosis-and-recovery)");
    expect(html).toContain('id="account-recovery"');
    expect(html).toContain('id="account-recovery-1"');
    expect(html).toContain('id="administrator-diagnosis-and-recovery"');
    expect(html).toContain('href="/guide?path=docs%2Fsetup.md#administrator-diagnosis-and-recovery"');
  });

  test("keeps nested tutorial formatting and renders only supported navigation links", () => {
    const html = render("> **Review** *this* ~~old~~ `plan`\n\n1. First\n2. Second\n\n| Step | State |\n| --- | --- |\n| Inspect | Ready |\n\n---\n\n[External](https://example.org/guide) [Unsafe](javascript:alert) [Private](../../../.env)");
    expect(html).toContain("<blockquote>");
    expect(html).toContain("<strong>Review</strong>");
    expect(html).toContain("<em>this</em>");
    expect(html).toContain("<del>old</del>");
    expect(html).toContain("<code>plan</code>");
    expect(html).toContain("<ol><li><p>First</p></li><li><p>Second</p></li></ol>");
    expect(html).toContain("<table><tbody><tr><td>Step</td><td>State</td></tr>");
    expect(html).toContain("<hr/>");
    expect(html).toContain('href="https://example.org/guide" target="_blank" rel="noreferrer"');
    expect(html).toContain("<span>Unsafe</span>");
    expect(html).toContain("<span>Private</span>");
    expect(html).not.toContain("javascript:");
    expect(html).not.toContain(".env");
  });
});
