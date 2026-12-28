# 控制台上下文与通用工具

为整个管理后台提供 AntD/Pro locale、主题与 SSR 样式、URL 状态、账户工具和外部资源展示。

[后台布局](<../../../app.tsx>) 使用 provider，AdminShell 使用账户菜单；资源目录、分析和运维页面复用资源组件与复制反馈。服务端资源读取经 [平台装配](<../../../../../saas-cloudflare/src/composition/external-resources.ts>)。

| 路径 | 职责 |
| --- | --- |
| [console-provider.tsx](<console-provider.tsx>) | AntD、Pro、主题、SSR registry 与 nuqs 上下文 |
| [console-provider.test.tsx](<console-provider.test.tsx>) | 原生字段语言和 URL adapter 边界回归 |
| [account-menu.tsx](<account-menu.tsx>) | 管理身份、语言、主题和退出操作；账户触发器使用明确翻译名称，不拼入头像/邮箱 |
| [admin-table-body.tsx](<admin-table-body.tsx>) | 为含交互表头的非虚拟表格提供 tbody；隐藏测量行设为 inert，空表滚动容器可聚焦，保留列宽测量与真实控件 |
| [external-resource-links.tsx](<external-resource-links.tsx>) | 安全资源 DTO 的摘要与详细链接展示 |
| [external-resource-shortcuts.tsx](<external-resource-shortcuts.tsx>) | 按当前运维区域读取并展示资源快捷入口 |
| [use-admin-copy.ts](<use-admin-copy.ts>) | 共享复制动作及本地化反馈 |
| [admin-help-popover.tsx](<admin-help-popover.tsx>) | 就近披露辅助说明；点击、触摸及键盘打开，Escape 关闭并恢复焦点 |
| [navigation/](<navigation/README.md>) | 后台深链的菜单选择规则 |

理解外壳装配见 [AdminShell](<../admin-sidebar.tsx>)；设计约束见 [后台设计](<../../../../../../docs/admin-console/README.md>)。

Provider 在 AntD 原生明暗算法上选择同一 palette 的可读链接、主按钮、选中菜单和语义 Tag 颜色，Avatar、描述标签与表格空状态使用原生次级文字色。页面级 axe、键盘和焦点覆盖由 [accessibility E2E](<../../../../../../apps/starter/tests/e2e/accessibility.test.ts>)维护；仅计算调色板对比度不代表所有合成页面状态已通过。

链接、Tabs 与 processing Tag 共用主题文字阶；Form 帮助、Empty、Typography 和 Select 占位使用次级文字色。错误文字和 danger Button 共用红色文字阶，填充 danger 按钮配对前景色；Button 的公共 `opacityLoading` 保持为 1，避免等待文字随整体透明度失去对比度，原生 spinner、加载守卫和动画仍有效。语义 `colorErrorText` / `colorSuccessText` 供业务内容在原生状态背景上消费。当前修复及真实浏览器验收见 [warning Task](<../../../../../../.controller/engineering-governance/warning-remediation/domains/admin-platform/task.md>)。

链接进一步覆盖选中行 hover 表面的可读性；ProTable 选择摘要直接读取的全局 tertiary 文字角色也映射到当前次级文字色，保留原生摘要及选择行为。

Select 禁用后的已选值仍是保留命令的可读内容，因此 `colorTextDisabled` 与 Table 共用当前次级文字色；禁用背景、焦点行为和操作许可保持原生约束。
