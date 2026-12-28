# 计费供应商绑定页面

供管理员检查当前环境的商品就绪状态及保留的 Stripe 映射。

目录导航进入本页；`readCatalogBindings` 读取视图并交给 `CatalogBindings`，本页承担查询展示。

| 路径 | 职责 |
| --- | --- |
| [screen.tsx](<screen.tsx>) | 加载当前语言的绑定投影，并保留返回目录的上下文。 |

就绪情况的界面实现见 [绑定组件](<../_components/catalog-bindings.tsx>)；规则依据见 [后台计费设计](<../../../../../../../docs/billing/administration.md>)。
