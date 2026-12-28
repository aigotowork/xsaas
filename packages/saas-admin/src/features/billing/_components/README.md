# 计费页面共享块

供计费管理页面组合资源入口，以及购买、订阅和履约调查界面。

资源入口复用 admin 的 `ExternalResourceShortcuts`；商业界面消费服务端提供的查询结果和生成的管理员 Actions。

| 路径 | 职责 |
| --- | --- |
| [billing-resource-shortcuts.tsx](<billing-resource-shortcuts.tsx>) | 在局部 Suspense 内读取 billing 区域的外部资源入口。 |
| [billing-console.css](<billing-console.css>) | 计费查询、结果工具栏和记录检查器的局部布局。 |
| [billing-console.tokens.css](<billing-console.tokens.css>) | 技术依据与弹窗内容的局部滚动尺寸。 |
| [query-filter.tsx](<query-filter.tsx>) | 保持服务端与首次水合列数一致，再交回原生容器响应。 |
| [commerce/](<commerce/README.md>) | 商业记录列表、详情、履约重试与 Checkout 关联恢复。 |

页面组装见 [计费路由](<../README.md>)；商业数据边界进入子目录。
