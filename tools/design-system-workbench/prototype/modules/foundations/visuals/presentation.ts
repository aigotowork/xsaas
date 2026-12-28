/** @aiPurpose Classify canonical tokens by the visual decision a designer is changing, independently of source layers. */
import type { Token } from "../catalog";

export const visualGroups = ["颜色", "间距", "尺寸", "描边", "圆角", "字体"] as const;

export function visualGroup(token: Token): typeof visualGroups[number] {
  if (token.kind === "color") {
    return "颜色";
  }
  if (token.kind === "font") {
    return "字体";
  }
  if (token.name.includes("radius")) {
    return "圆角";
  }
  if (token.name.includes("border") || token.name === "--grid-line-width") {
    return "描边";
  }
  if (/space|spacing|padding|gap|gutter/.test(token.name)) {
    return "间距";
  }
  return "尺寸";
}

export function visualKind(token: Token): string {
  const group = visualGroup(token);
  if (group === "颜色") {
    return "color";
  }
  if (group === "字体") {
    return "font";
  }
  if (group === "圆角") {
    return token.name.includes("offset") ? "radius-offset" : "radius";
  }
  if (group === "描边") {
    return "border";
  }
  if (token.name === "--admin-header-height") {
    return "height";
  }
  if (token.name.includes("grid") && !token.name.includes("line")) {
    return "grid";
  }
  if (token.name.includes("padding") || token.name.includes("gutter")) {
    return "padding";
  }
  if (token.name.includes("gap")) {
    return "gap";
  }
  return "ruler";
}

export function visualLabel(token: Token): string {
  const labels: Record<string, string> = {
    "--surface-padding": "表面留白", "--control-gap": "控件间距", "--layout-gutter-compact": "紧凑边距",
    "--ds-space-unit": "间距基值", "--spacing": "工具类间距", "--admin-header-height": "页头高度",
    "--ds-content-detail": "详情内容上限", "--ds-content-editor": "编辑内容上限", "--layout-detail-max": "详情宽度", "--layout-editor-max": "编辑宽度",
    "--ds-grid-cell": "网格基值", "--grid-cell-size": "网格间距", "--ds-border-thin": "细边基值", "--border-width": "边框粗细", "--grid-line-width": "网格线宽",
    "--radius": "圆角基值", "--ds-radius-offset-sm": "中号圆角减量", "--ds-radius-offset-lg": "小号圆角减量",
    "--font-sans": "正文", "--font-display": "标题", "--font-mono": "代码",
    "--background": "页面", "--foreground": "正文", "--card": "卡片", "--card-foreground": "卡片文字", "--popover": "浮层", "--popover-foreground": "浮层文字",
    "--primary": "主要操作", "--primary-foreground": "主要操作文字", "--secondary": "次要操作", "--secondary-foreground": "次要操作文字",
    "--muted": "弱化表面", "--muted-foreground": "次要文字", "--accent": "强调", "--accent-foreground": "强调文字",
    "--destructive": "危险操作", "--destructive-foreground": "危险操作文字", "--border": "边界色", "--input": "输入边界", "--ring": "焦点色",
    "--edge": "营销强调", "--edge-foreground": "营销强调文字", "--sidebar": "导航表面", "--sidebar-foreground": "导航文字",
  };
  return labels[token.name] ?? token.name.replace(/^--(?:ds-|color-)?/, "");
}

export function colorPair(token: Token): { background: string; foreground: string } {
  const role = token.name.replace(/^--(?:color-)?/, "");
  if (["border", "input", "ring", "sidebar-border", "sidebar-ring"].includes(role) || role.startsWith("chart-")) {
    return { background: "--background", foreground: "--foreground" };
  }
  if (role === "foreground") {
    return { background: "--background", foreground: token.name };
  }
  if (role.endsWith("-foreground")) {
    return { background: `--${role.slice(0, -11)}`, foreground: token.name };
  }
  return { background: token.name, foreground: role === "background" ? "--foreground" : `--${role}-foreground` };
}
