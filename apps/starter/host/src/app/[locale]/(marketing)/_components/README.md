# 公开站点组合组件

供 marketing 页面组合内容分区、资源入口、代码示例与首页内容。

信息页消费 PublicSection 等展示组合；integrations 和 skills 消费 AgentCodeBlock；博客与 Docs 共用正文目录导航。

| 路径 | 职责 |
| --- | --- |
| [content-sections.tsx](<content-sections.tsx>) | 分区标题、能力网格、步骤与资源链接 |
| [agent-code-block.tsx](<agent-code-block.tsx>) | 展示及复制 Agent 配置文本 |
| [content/](<content/README.md>) | 正文标题树与当前章节导航 |
| [landing/](<landing/README.md>) | 首页介绍、能力、FAQ 与复制操作 |

共享外框见[公开页布局](<../_layouts/README.md>)；整站职责见[公共站点设计](<../../../../../../../../docs/public-site/README.md>)。

[公开信息与代码场景](public-content.stories.tsx)覆盖真实 section/features/steps/resources 组合、内外链接和受控复制；[正文目录场景](content/content-table-of-contents-nav.stories.tsx)覆盖嵌套标题、hash/active 更新、滚动 rail 和空目录，并恢复预览 URL。示例内容不构成新增产品承诺。

步骤编号是正文中的可见文字，使用既有 `muted-foreground` 文本角色；图标仍保留装饰性 `edge`。这修复原生浏览器发现的浅色编号对比度问题，不新增颜色或改变步骤顺序。
