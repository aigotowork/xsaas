# 工作区计费历史

呈现已授权工作区的权益摘要、消耗时间线、购买、履约和订单付款事实。

`HistoryScreen` 固定 workspaceId，通过规范筛选 schema 后并行读取真实 HTTP 历史。每个服务端操作保留实时准入；纯展示组件消费安全事实，结账控件调用生成的 HTTP 操作并保存原始恢复请求。

已授权目标的无效筛选/游标和原生 BAD_REQUEST、NOT_FOUND、FORBIDDEN 使用现有 notice 与重置链接；重置保留 workspaceId，清除失效筛选和独立游标。未获本地权限时不启动历史读取，意外服务错误继续显示真实失败及重试。关闭收款不隐藏已有资产或订单付款事实，不把读取失败伪装成空历史或未配置成功。

| 路径 | 职责 |
| --- | --- |
| [history-screen.tsx](history-screen.tsx) | 解析工作区与独立游标、读取历史并处理可展示的拒绝 |
| [history-view.tsx](history-view.tsx) | 权益摘要、消耗/事件表及购买/履约区块 |
| [promotion-order-facts.tsx](promotion-order-facts.tsx) | 区分订单冻结预期和实际付款事实 |
| [checkout-button.tsx](checkout-button.tsx) | 商品结账、折扣输入与原始请求恢复 |
| [checkout-draft.ts](checkout-draft.ts) | 按账号、目标和商品版本保存及读取浏览器草稿 |
| [layouts/](layouts/README.md) | 历史页面区域排布 |
| [../../../../runtime/product-screens.browser.tsx](../../../../runtime/product-screens.browser.tsx) | 核对工作区、权限与筛选边界 |
| [history-view.test.tsx](history-view.test.tsx) | 核对商品报价、可用性与原始版本恢复 |
| [checkout-button.test.tsx](checkout-button.test.tsx) | 核对结账和恢复交互 |
| [checkout-draft.test.ts](checkout-draft.test.ts) | 核对请求身份与恢复存储 |
| [promotion-order-facts.test.tsx](promotion-order-facts.test.tsx) | 核对订单预期与付款事实展示 |

继续阅读：[计费历史契约](../../../../../../saas-server/src/modules/billing/history/README.md)；[权益与账本设计](../../../../../../../docs/billing/entitlements.md)。
