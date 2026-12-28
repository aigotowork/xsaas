/** @aiPurpose Render the repository's canonical Markdown tutorials inside a local contextual drawer. */
import { useEffect, useRef, type ReactNode } from "react";
import type { Root, RootContent } from "mdast";
import { Button, Image, Space, Tooltip } from "antd";
import { Terminal } from "lucide-react";

import { PREPARATION_COMMANDS, type PreparationActionId } from "../preparation-contracts.ts";
import en from "./messages/preparation/en.json";
import es from "./messages/preparation/es.json";
import zh from "./messages/preparation/zh.json";
import "./components/preparation-actions.scss";

const COPIES = { en, es, zh };

/** @aiPurpose Display safe Markdown nodes with local document navigation.
 * @aiUsage Pass a server-parsed tree; embedded HTML is never executed.
 */
export function GuideDocument({
  tree,
  path,
  onNavigate,
  locale = "en",
  onPreparationAction,
  anchor,
}: {
  tree: Root;
  path: string;
  onNavigate: (path: string) => void;
  locale?: keyof typeof COPIES;
  onPreparationAction?: (action: PreparationActionId) => void;
  anchor?: string;
}) {
  const article = useRef<HTMLElement>(null);
  const headingIds = getHeadingIds(tree);
  useEffect(() => {
    // Internal navigation replaces the focused link; keep keyboard commands inside the drawer.
    article.current?.focus();
    let selected: Element | null | undefined;
    try {
      selected = anchor ? article.current?.querySelector(`#${CSS.escape(decodeURIComponent(anchor.replace(/^#/, "")))}`) : undefined;
    } catch {
      selected = undefined;
    }
    if (selected) {
      selected.scrollIntoView({ block: "start" });
    } else {
      article.current?.parentElement?.scrollTo(0, 0);
    }
  }, [path, anchor, tree]);
  return (
    <article ref={article} tabIndex={-1} className="guide-content">
      {tree.children.map((node, index) => (
        <MarkdownNode
          key={index}
          node={node}
          path={path}
          onNavigate={onNavigate}
          locale={locale}
          onPreparationAction={onPreparationAction}
          headingIds={headingIds}
        />
      ))}
    </article>
  );
}

function MarkdownNode({
  node,
  path,
  onNavigate,
  locale,
  onPreparationAction,
  headingIds,
}: {
  node: RootContent;
  path: string;
  onNavigate: (path: string) => void;
  locale: keyof typeof COPIES;
  onPreparationAction?: (action: PreparationActionId) => void;
  headingIds: Map<RootContent, string>;
}): ReactNode {
  const children =
    "children" in node
      ? node.children.map((child, index) => (
          <MarkdownNode
            key={index}
            node={child}
            path={path}
            onNavigate={onNavigate}
            locale={locale}
            onPreparationAction={onPreparationAction}
            headingIds={headingIds}
          />
        ))
      : undefined;
  switch (node.type) {
    case "text":
      return node.value;
    case "strong":
      return <strong>{children}</strong>;
    case "emphasis":
      return <em>{children}</em>;
    case "delete":
      return <del>{children}</del>;
    case "inlineCode":
      return <code>{node.value}</code>;
    case "code":
      return <GuideCommand value={node.value} locale={locale} onPreparationAction={onPreparationAction} />;
    case "image":
      return <GuideImage url={node.url} alt={node.alt ?? ""} path={path} />;
    case "html": {
      const match = node.value.match(/^<a\s+(?:id|name)=["']([a-zA-Z0-9_-]+)["']\s*>(?:<\/a>)?$/);
      return match ? <span id={match[1]} /> : null;
    }
    case "link":
      return <GuideLink url={node.url} path={path} onNavigate={onNavigate}>{children}</GuideLink>;
    default:
      return <MarkdownBlock node={node} headingIds={headingIds}>{children}</MarkdownBlock>;
  }
}

function MarkdownBlock({ node, children, headingIds }: { node: RootContent; children: ReactNode; headingIds: Map<RootContent, string> }): ReactNode {
  switch (node.type) {
    case "paragraph":
      return <p>{children}</p>;
    case "heading": {
      const Heading = `h${node.depth}` as "h1";
      return <Heading id={headingIds.get(node)}>{children}</Heading>;
    }
    case "list":
      return node.ordered ? <ol>{children}</ol> : <ul>{children}</ul>;
    case "listItem":
      return <li>{children}</li>;
    case "blockquote":
      return <blockquote>{children}</blockquote>;
    case "table":
      return (
        <table>
          <tbody>{children}</tbody>
        </table>
      );
    case "tableRow":
      return <tr>{children}</tr>;
    case "tableCell":
      return <td>{children}</td>;
    case "thematicBreak":
      return <hr />;
    case "break":
      return <br />;
    default:
      return null;
  }
}

function GuideLink({ url: href, path, onNavigate, children }: { url: string; path: string; onNavigate: (path: string) => void; children: ReactNode }) {
  const url = new URL(href, `http://guide.local/${path}`);
  if (
    url.hostname === "guide.local" &&
    url.pathname.startsWith("/docs/") &&
    url.pathname.endsWith(".md")
  ) {
    return (
      <a
        href={`/guide?path=${encodeURIComponent(url.pathname.slice(1))}${url.hash}`}
        onClick={(event) => {
          event.preventDefault();
          onNavigate(url.pathname.slice(1) + url.hash);
        }}
      >
        {children}
      </a>
    );
  }
  return ["https:", "http:"].includes(url.protocol) &&
    url.hostname !== "guide.local" ? (
    <a href={url.href} target="_blank" rel="noreferrer">
      {children}
    </a>
  ) : (
    <span>{children}</span>
  );
}

function GuideCommand({ value, locale, onPreparationAction }: {
  value: string;
  locale: keyof typeof COPIES;
  onPreparationAction?: (action: PreparationActionId) => void;
}) {
  const actions = (Object.keys(PREPARATION_COMMANDS) as PreparationActionId[]).filter((action) => {
    const command = PREPARATION_COMMANDS[action];
    return value.split("\n").some((line) => line.trim() === [command.command, ...command.args].join(" "));
  });
  return (
    <>
      <pre><code>{value}</code></pre>
      {onPreparationAction && actions.length > 0 && (
        <Space wrap className="guide-command-actions">
          {actions.map((action) => (
            <Tooltip key={action} title={COPIES[locale].tutorialAction}>
              <Button icon={<Terminal />} onClick={() => onPreparationAction(action)}>{COPIES[locale].actions[action]}</Button>
            </Tooltip>
          ))}
        </Space>
      )}
    </>
  );
}

function GuideImage({ url, alt, path }: { url: string; alt: string; path: string }) {
  const resolved = new URL(url, `http://guide.local/${path}`);
  const match = resolved.pathname.match(/^\/docs\/getting-started\/assets\/([a-zA-Z0-9-]+\.(?:png|webp|jpg|jpeg|svg))$/);
  return resolved.hostname === "guide.local" && match ? (
    <Image className="guide-image" src={`/guide-assets/${match[1]}`} alt={alt} loading="lazy" preview={false} />
  ) : null;
}

function getHeadingIds(tree: Root): Map<RootContent, string> {
  const ids = new Map<RootContent, string>();
  const counts = new Map<string, number>();
  function visit(node: RootContent) {
    if (node.type === "heading") {
      const slug = nodeText(node).toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, "").trim().replace(/\s/g, "-");
      const count = counts.get(slug) ?? 0;
      ids.set(node, count ? `${slug}-${count}` : slug);
      counts.set(slug, count + 1);
    }
    if ("children" in node) {
      node.children.forEach(visit);
    }
  }
  tree.children.forEach(visit);
  return ids;
}

function nodeText(node: RootContent): string {
  if ("value" in node) {
    return node.value;
  }
  return "children" in node ? node.children.map(nodeText).join("") : "";
}
