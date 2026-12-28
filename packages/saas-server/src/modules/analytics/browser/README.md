# 浏览器分析纯规则与桥接

提供安全页面分类、声明式 CTA 选择、账户上下文转换和商品报告桥接，供根分析 collector 使用。

runtime collector 调用选择器并控制同意；价格卡通过 reporting 把商品观察交给同一 collector，浏览器此层不读取服务端事实。

| 路径 | 职责 |
| --- | --- |
| [index.ts](<index.ts>) | 浏览器安全导出入口 |
| [navigation.ts](<navigation.ts>) | 安全页面、referrer、已提交访问及待发 page view 选择 |
| [interactions.ts](<interactions.ts>) | 仅使用显式属性的可信 CTA 选择 |
| [context-policy.ts](<context-policy.ts>) | 匿名到已证明账户等上下文转换策略 |
| [reporting.ts](<reporting.ts>) | 单 collector 报告连接、就绪通知与商品观察交接 |
| [navigation.test.ts](<navigation.test.ts>) | 同目录 *.test.ts 覆盖导航、交互、上下文和桥接 |

事件约束见[catalog](../catalog/README.md)，同意状态见[consent](../consent/README.md)，实际 collector 位于[根运行时](../../../../../../apps/starter/host/src/app/[locale]/_components/runtime/analytics/README.md)。
