# 文档导航与正文组件

为 Docs 内容页和代码参考页提供导航、搜索、正文框架及 Markdown 操作。

布局消费导航 chrome，chrome 读取 Docs reader 并组合树与搜索；内容页消费链接卡、目录与复制按钮，代码指南消费 DocsProsePage。

| 路径 | 职责 |
| --- | --- |
| [docs-navigation-chrome.tsx](<docs-navigation-chrome.tsx>) | 服务器导航读取、错误提示与加载占位 |
| [docs-sidebar.tsx](<docs-sidebar.tsx>) | 桌面导航树、节点图标与选中路径 |
| [mobile-docs-nav.tsx](<mobile-docs-nav.tsx>) | 移动抽屉中的文档树与入口 |
| [docs-guide-links.tsx](<docs-guide-links.tsx>) | 独立代码参考页的固定入口 |
| [docs-nav-indent.ts](<docs-nav-indent.ts>) | 导航层级缩进计算 |
| [docs-search.tsx](<docs-search.tsx>) | 调用生成的 searchDocsAction 并展示搜索结果 |
| [docs-search-highlighting.ts](<docs-search-highlighting.ts>) | 查询词匹配和文本高亮分片 |
| [docs-search-highlighting.test.ts](<docs-search-highlighting.test.ts>) | 覆盖转义、最短词及大小写匹配 |
| [docs-link-card.tsx](<docs-link-card.tsx>) | 分组、前后篇链接卡与卡片网格 |
| [docs-on-this-page-nav.tsx](<docs-on-this-page-nav.tsx>) | 为共享正文目录供应本地化标签 |
| [docs-prose-section.tsx](<docs-prose-section.tsx>) | 代码指南正文、段落、目录和 JSON-LD |
| [docs-cross-links.tsx](<docs-cross-links.tsx>) | 代码指南之间的资源互链 |
| [copy-docs-markdown-button.tsx](<copy-docs-markdown-button.tsx>) | 复制正文及打开/下载 Markdown |

数据契约从[内容服务](<../../../../../../../../../packages/saas-server/src/modules/content/README.md>)进入；路由装配见[Docs 页面组](<../README.md>)。

[导航框架](docs-navigation-frame.tsx)消费原生 DocsNavigation 与已翻译标签，生产 chrome 保留异步读取；即时 fallback 仍同步、无语言文案。其 ready/unavailable/loading 与嵌套树、移动抽屉由[阅读导航场景](docs-reading.stories.tsx)覆盖。[搜索场景](docs-search.stories.tsx)在生成 Action 边界控制匹配、空和失败结果；[Markdown 场景](docs-markdown.stories.tsx)覆盖复制成功、拒绝和重试。拒绝时保留原操作并使用现有错误消息；搜索 Dialog 使用真实本地化标题和输入名称。[指南框架场景](docs-prose.stories.tsx)覆盖同源章节、目录和空章节。以上均不证明真实来源排名或框架路由。

异步搜索的状态播报是具名 listbox 的同级持久 live region；只在 listbox 中放置结果 option，避免 status 成为非法子节点。有结果时清空播报文字，保留播报节点；路径使用既有 `muted-foreground`，不用额外透明度。空/失败场景等待最终消息，Escape 场景先重试严格可见性断言、确认进入动画中的 Dialog 实际可见，再发送 Escape，等待实际卸载与焦点恢复后才结束；未用固定延时或删除扫描对象来掩盖关闭行为。浏览器复验尚待控制器的共享窗口；空 listbox 的原生 a11y 人工复核限制仍需保留。

阅读导航的 MobileEscape 同样等待 Sheet 实际可见、Escape 后卸载及触发器焦点恢复；Base UI 原生退出动画和异步焦点恢复保留，不把关闭状态更新当作返回完成。
