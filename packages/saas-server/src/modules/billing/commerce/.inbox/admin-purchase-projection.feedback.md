---
schema: document
status: open
description: 管理查询需要逐期逐效果的履约投影，不能直接复用客户购买摘要
links: [../../../../../docs/billing/administration.md, ../../../../../.controller/billing-platform/tasks/console-queries.md]
---

场景：管理员查“已付款未到账”或年付订阅未来月度发放。`commerce/service.ts:listPurchases` 的当前轻量摘要主要供客户固定 target 列表读取；没有平台范围、付款事实详情和完整过滤条件。

具体语义缺口：`fulfillmentStatus` 只将 blocked/pending/processing/retry_wait 分支显式分类，存在 effects 且不落入这些分支时汇总为 succeeded。因此只有 scheduled 或含 canceled 的集合也可能显示 succeeded。此处是源码推导，未在本轮构造数据或浏览器复现。该摘要不能直接成为新的后台“全部到账”依据。

建议：后续后台查询由 commerce/fulfillment 原生服务公开逐期逐效果读模型，显示 planned/due/future/applied/blocked/canceled 和实际 grant 引用，明确聚合口径；需要修正共享客户摘要时复用同一个纯 selector 并覆盖未来发放与取消组合。管理页面不自行手写第二套状态算法。本轮仅设计，不修改运行代码。
