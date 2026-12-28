# 静态内容可访问性

状态：已修复；由 [工作台完整接入](../../../../../../tools/design-system-workbench/tasks/coverage.md) 聚合复验。

真实静态节点在 default/ocean × light/dark 下运行 axe，发现代码关键字浅色对比度 4.29、暗色链接 4.21、完成项半透明正文 3.52–3.69，均低于小字号文字 4.5 要求。

- 代码关键字：共享 content token 拥有 light/dark 值；节点 SCSS 与 CMS 高亮配方复用同一 token，保留语法含义。
- 暗色链接：使用既有 brand-300；声明从 editor-only 移入 content tokens，保证只读正文同样可用。其他 brand-400 消费者不变。
- 完成项：保留 checked 和删除线，移除整段半透明处理，避免正文与后代链接一起失去对比度。
- Alert：通用 destructive 变体正文使用 foreground，保留危险色边框与图标；静态 AlertBlock 复用该变体。

证据与重跑方式由工具 verification/README.md 拥有；任意用户设置的配色仍需独立检查。
