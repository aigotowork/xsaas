/** @aiPurpose Map every canonical public CSS class/variant to its live workbench specimen. */
const styles = "packages/ui/src/styles/";
export const recipeCoverage = [
  { name: "base.css", source: `${styles}base.css`, category: "基础", sample: "base", tokens: ["--background", "--foreground", "--border"] },
  { name: "text-balance", source: `${styles}utilities.css`, category: "排版与背景", sample: "balance", tokens: [] },
  { name: "bg-grid", source: `${styles}utilities.css`, category: "排版与背景", sample: "grid", tokens: ["--grid-cell-size", "--grid-line-width", "--border"] },
  ...["admin-page", "admin-page-detail", "admin-page-editor", "admin-page-workbench", "admin-page-title", "compact"].map((name) => ({ name, source: "packages/saas-admin/src/features/_layouts/admin-page.styles.scss", category: "后台布局", sample: "admin", tokens: ["--layout-detail-max", "--layout-editor-max", "--layout-gutter-compact"] })),
  ...["admin-console-header", "admin-console .ant-pro-layout-content", "admin-navigation-drawer .ant-drawer-body"].map((name) => ({ name, source: "packages/saas-admin/src/features/_layouts/admin-console.styles.css", category: "后台布局", sample: "console", tokens: ["--admin-header-height", "--control-gap", "--border-width"] })),
  ...["scroll-fade", "scroll-fade-y", "scroll-fade-x", "scroll-fade-t", "scroll-fade-b", "scroll-fade-l", "scroll-fade-r", "scroll-fade-s", "scroll-fade-e", "scroll-fade-none", "scroll-fade-8", "scroll-fade-t-8", "scroll-fade-b-8", "scroll-fade-s-8", "scroll-fade-e-8"].map((name) => ({ name, source: `${styles}vendor/scroll-fade.css`, category: "滚动衰减", sample: "scroll", tokens: ["--spacing"] })),
];
