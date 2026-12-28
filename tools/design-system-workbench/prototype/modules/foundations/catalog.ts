/** @aiPurpose Expose canonical runtime tokens and validate atomic style/mode drafts with their dependency graph. */
import valueParser from "postcss-value-parser";
import type { FoundationSource, SourceToken } from "./source-contract";

export const modes = ["light", "dark"] as const;
export const styles = ["default", "ocean"] as const;
export const sourcePath = "packages/ui/src/";
export const groups = ["全部", "基础尺度", "布局与空间", "表面与文字", "动作与反馈", "边界与焦点", "数据与导航", "局部扩展", "形状与字体", "适配别名", "待补元数据"];
const foundationSource: FoundationSource = __FOUNDATION_SOURCE__;
export const tokens: Token[] = foundationSource.tokens.map((token) => {
  const metadata = tokenMetadata(token);
  return { ...token, ...metadata, editable: metadata.group !== "待补元数据" };
});
export const buildTimeTokens = foundationSource.buildTimeTokens;
export const derivedCount = tokens.filter((token) => token.derived).length;
const sourceFingerprint = __BASE_FINGERPRINT__;
const tokenByName = new Map(tokens.map((token) => [token.name, token]));
const MAX_VALUE_LENGTH = 600;
const MAX_DRAFT_LENGTH = 1_000_000;
const MAX_LENGTH_PX = 16384;

export function baseValues({ style, mode }: ThemeContext): Record<string, string> {
  return Object.fromEntries(tokens.map((token) => [token.name, token.values[style][mode]]));
}

export function emptyOverrides(): Overrides {
  return { default: { light: {}, dark: {} }, ocean: { light: {}, dark: {} } };
}

export function validateValue({ token, value, style, mode, overrides }: ThemeContext & { token: Token; value: string; overrides: Overrides }): string {
  try {
    if (!tokenByName.get(token.name)?.editable) {
      throw new Error("不是受管 token。");
    }
    validateTheme({ style, mode, values: { ...overrides[style][mode], [token.name]: value } });
    return "";
  } catch (error) {
    return error instanceof Error ? error.message : "无效的 token 值。";
  }
}

export function makeDraft({ name, overrides }: { name: string; overrides: Overrides }): Draft {
  return parseDraft(JSON.stringify({ schemaVersion: 2, name, base: sourceFingerprint, source: sourcePath, createdAt: new Date().toISOString(), overrides }));
}

export function parseDraft(text: string): Draft {
  if (text.length > MAX_DRAFT_LENGTH) {
    throw new Error("草稿文件过大，未应用。");
  }
  const draft: unknown = JSON.parse(text);
  if (!isRecord(draft) || draft.schemaVersion !== 2 || draft.base !== sourceFingerprint || draft.source !== sourcePath) {
    throw new Error("草稿版本或基础来源指纹不匹配，未应用任何覆盖。");
  }
  assertKeys({ value: draft, expected: ["schemaVersion", "name", "base", "source", "createdAt", "overrides"] });
  if (typeof draft.name !== "string" || !draft.name.trim() || draft.name.length > 80 || typeof draft.createdAt !== "string" || !Number.isFinite(Date.parse(draft.createdAt)) || !isRecord(draft.overrides)) {
    throw new Error("草稿元数据不完整，未应用。");
  }
  assertKeys({ value: draft.overrides, expected: styles });
  const overrides = emptyOverrides();
  for (const style of styles) {
    const byMode = draft.overrides[style];
    if (!isRecord(byMode)) {
      throw new Error(`缺少风格 ${style}，未应用。`);
    }
    assertKeys({ value: byMode, expected: modes });
    for (const mode of modes) {
      overrides[style][mode] = parseModeOverrides({ values: byMode[mode], style, mode });
    }
  }
  return { schemaVersion: 2, name: draft.name, base: sourceFingerprint, source: sourcePath, createdAt: draft.createdAt, overrides };
}

function parseModeOverrides({ values, style, mode }: ThemeContext & { values: unknown }): Record<string, string> {
  if (!isRecord(values)) {
    throw new Error(`缺少 ${style}/${mode} 覆盖，未应用。`);
  }
  const clean: Record<string, string> = {};
  for (const [name, value] of Object.entries(values)) {
    if (!tokenByName.get(name)?.editable || typeof value !== "string") {
      throw new Error(`${style}/${mode}/${name} 不是有效的受管 token，未应用。`);
    }
    clean[name] = value;
  }
  validateTheme({ style, mode, values: clean });
  return clean;
}

export function draftCss(overrides: Overrides): string {
  const validated = makeDraft({ name: "CSS export", overrides }).overrides;
  const blocks = styles.flatMap((style) => modes.map((mode) => {
    const selector = `[data-design-theme="${style}"]${mode === "dark" ? ".dark" : ":not(.dark)"}`;
    const declarations = Object.entries(validated[style][mode]).map(([name, value]) => `  ${name}: ${value};`).join("\n");
    return `${selector} {\n${declarations}\n}`;
  }));
  return `/* Draft overrides; base ${sourceFingerprint}; apply after canonical sources. */\n${blocks.join("\n\n")}\n`;
}

function validateTheme({ style, mode, values }: ThemeContext & { values: Record<string, string> }): void {
  const merged = { ...baseValues({ style, mode }), ...values };
  const resolved = new Map<string, string>();
  function resolve({ name, visiting = new Set<string>() }: { name: string; visiting?: Set<string> }): string {
    const cached = resolved.get(name);
    if (cached !== undefined) {
      return cached;
    }
    if (!(name in merged) || visiting.has(name)) {
      throw new Error(`${name} 存在未知引用或引用循环，未应用。`);
    }
    const raw = merged[name];
    if (!raw.trim() || raw.length > MAX_VALUE_LENGTH || /[;{}<>\\]|\/\*|\b(?:url|env|attr)\s*\(|\b(?:inherit|initial|unset|revert|currentcolor)\b/i.test(raw)) {
      throw new Error(`${name} 必须是受管 CSS 值，不能含规则、外部资源或继承关键字。`);
    }
    const next = new Set(visiting).add(name);
    const ast = valueParser(raw);
    let result = "";
    for (const node of ast.nodes) {
      result += substitute({ node, visiting: next });
    }
    resolved.set(name, result);
    return result;
  }
  function substitute({ node, visiting }: { node: valueParser.Node; visiting: Set<string> }): string {
    if ("unclosed" in node && node.unclosed) {
      throw new Error("CSS 字符串或函数未闭合。 ");
    }
    if (node.type !== "function") {
      return valueParser.stringify(node);
    }
    if (node.value === "var") {
      const reference = node.nodes[0];
      if (node.nodes.length !== 1 || reference?.type !== "word" || !tokenByName.has(reference.value)) {
        throw new Error("只允许引用受管 token；不接受未知变量或备用分支。");
      }
      return resolve({ name: reference.value, visiting });
    }
    return `${node.value}(${node.nodes.map((child) => substitute({ node: child, visiting })).join("")})`;
  }
  for (const token of tokens) {
    const value = resolve({ name: token.name });
    if (!token.editable) {
      continue;
    }
    const property = token.kind === "color" ? "color" : token.kind === "font" ? "font-family" : "margin-left";
    if (!CSS.supports(property, value)) {
      throw new Error(`${token.name} 不是有效的 ${token.kind} 值。`);
    }
    if (token.kind === "length" || token.kind === "radius") {
      validateLength({ name: token.name, value });
    }
  }
  const radius = measureLength(resolve({ name: "--radius" }));
  const offset = Math.max(measureLength(resolve({ name: "--ds-radius-offset-sm" })), measureLength(resolve({ name: "--ds-radius-offset-lg" })));
  if (radius <= offset) {
    throw new Error("--radius 必须大于两个圆角偏移；派生圆角不能为零或负数。");
  }
}

function validateLength({ name, value }: { name: string; value: string }): void {
  if (/%|\b(?:auto|none)\b/i.test(value)) {
    throw new Error(`${name} 需要确定长度，不能是百分比或 auto。`);
  }
  const pixels = measureLength(value);
  if (!Number.isFinite(pixels) || pixels < 0 || pixels > MAX_LENGTH_PX || (name === "--ds-space-unit" && pixels === 0)) {
    throw new Error(`${name} 长度必须有效、非负且不超过 ${MAX_LENGTH_PX}px；基础间距不能为零。`);
  }
}

function measureLength(value: string): number {
  const probe = document.createElement("span");
  probe.hidden = true;
  probe.style.marginLeft = value;
  document.body.appendChild(probe);
  const pixels = Number.parseFloat(getComputedStyle(probe).marginLeft);
  probe.remove();
  return pixels;
}

function tokenMetadata(token: SourceToken): Pick<Token, "kind" | "group" | "description" | "usage"> {
  const name = token.name;
  const role = name.slice(2);
  const reference = token.references.join("、");
  if (token.layer === "foundation") {
    return { kind: "length", group: "基础尺度", description: token.derived ? `基础派生尺度，引用 ${reference}。` : "共享基础尺度；下游语义变量和组件以此派生。", usage: "布局、边框与空间节奏" };
  }
  if (token.layer === "semantic") {
    return { kind: "length", group: "布局与空间", description: `共享布局角色，默认引用 ${reference}。`, usage: "AdminPage · 控件间隔 · 表面留白 · 营销网格" };
  }
  if (role.startsWith("font-")) {
    return { kind: "font", group: "形状与字体", description: "平台原生字体栈；不会请求外部字体。", usage: "正文 · 标题 · 代码" };
  }
  if (token.layer === "adapter") {
    return { kind: role.startsWith("color-") ? "color" : "length", group: "适配别名", description: `Tailwind inline 别名，引用 ${reference}。工具保留关系，修改上游会自动传递。`, usage: "Tailwind utility 输出" };
  }
  if (role === "radius") {
    return { kind: "radius", group: "形状与字体", description: "主题圆角基值，必须大于共享半径减量。", usage: "Button · Input · surface" };
  }
  if (/^(background|foreground|card|popover|muted)(-foreground)?$/.test(role)) {
    return { kind: "color", group: "表面与文字", description: "按表面组织；foreground 是配对内容色，应成对检查对比度。", usage: "页面 · 卡片 · 浮层 · 次要文字" };
  }
  if (/^(primary|secondary|accent|destructive)(-foreground)?$/.test(role)) {
    return { kind: "color", group: "动作与反馈", description: "操作层级与反馈语义；destructive 表达破坏性操作。", usage: "Button · Badge · feedback" };
  }
  if (["border", "input", "ring"].includes(role)) {
    return { kind: "color", group: "边界与焦点", description: "结构边界、输入边界和键盘焦点分别管理。", usage: "Input · focus-visible · bg-grid" };
  }
  if (role.startsWith("chart-") || role.startsWith("sidebar")) {
    return { kind: "color", group: "数据与导航", description: "数据序列或导航区语义，颜色不能成为唯一含义载体。", usage: "Chart · Sidebar" };
  }
  if (/^edge(-foreground)?$/.test(role)) {
    return { kind: "color", group: "局部扩展", description: "营销局部信号，不自动成为通用控件强调色。", usage: "Marketing surfaces" };
  }
  return { kind: "color", group: "待补元数据", description: "源码已发现，但未声明编辑类型与用途；先补充元数据。", usage: "只读" };
}

function assertKeys({ value, expected }: { value: Record<string, unknown>; expected: readonly string[] }): void {
  if (Object.keys(value).some((key) => !expected.includes(key)) || expected.some((key) => !(key in value))) {
    throw new Error("草稿存在未知项或缺少必要项，未应用。");
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export type Mode = typeof modes[number];
export type Style = typeof styles[number];
export type Overrides = Record<Style, Record<Mode, Record<string, string>>>;
interface ThemeContext { style: Style; mode: Mode }
export interface Token extends SourceToken {
  kind: "color" | "radius" | "font" | "length";
  group: string;
  description: string;
  usage: string;
  editable: boolean;
}
interface Draft {
  schemaVersion: 2;
  name: string;
  base: string;
  source: string;
  createdAt: string;
  overrides: Overrides;
}
