# 工作区履约详情入口

从工作区授权或履约历史进入原履约调查，保留工作区和资源上下文。

`page.tsx` 为 `FulfillmentInvestigation` 组装 scope、workspaceId、includeResources 与返回链接；共享组件负责读取及重试入口。

| 路径 | 职责 |
| --- | --- |
| [screen.tsx](<screen.tsx>) | 把工作区深链接入共享履约详情，并恢复相同资源条件下的历史页。 |

详情加载与尝试分页见 [履约调查组件](<../../../../_components/commerce/fulfillment-investigation.tsx>)。
