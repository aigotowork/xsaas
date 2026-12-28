---
schema: document
description: Starter application inputs for shared contracts, commerce and request adapters
status: active
owner: starter application
last_updated: 2026-11-07
---

# Starter server

本目录选择 starter 的共享服务与契约，并把本应用的商业文件交给领域构造器。修改前读 [AGENTS](AGENTS.md)。

| 文件 | 职责 |
| --- | --- |
| [contracts.ts](contracts.ts) | 纯导出最终 public/admin/browser 契约根，供应用生成器读取；不复制操作清单 |
| [action-context.ts](action-context.ts) | 为生成 Actions 显式选择原生框架准入、身份和请求效果工厂 |
| [request-locale.ts](request-locale.ts) | 把原生当前账户的已存语言偏好交给框架 locale 流程；不重写优先级或解析规则 |
| [catalog.ts](catalog.ts) | 只打包相邻 `catalog/` 中的 manifest 与固定定义，调用共享解析器与不可变 registry 构造器 |
| [catalog-content.ts](catalog-content.ts) | 将本应用多语言说明绑定到同一份已发布目录 |
| [billing.ts](billing.ts) | 显式选择业务资源/容量/meter 注册与原生 commerce/subscription/provider 工厂；每次调用接受当前 db/instant |

应用业务直接调用服务，不经内部 HTTP 绕回自身。需要组合 account、teams、billing、notifications 的实际用例可向共享 [createSaasServices](../../../packages/saas-server/src/composition/services.ts) 传入原生工厂；目前本应用没有额外的服务聚合调用者。服务作用域按请求或任务创建，授权和写入仍在每次原生调用中执行；不能把作用域保存在 Worker 模块变量中。资源与能力选择见[装配入口](../../../packages/saas-server/src/composition/README.md)。

`@xsaas/app/*` 由构建目标显式解析到当前应用。共享默认 Billing 入口委托当前应用的目录适配器；显式领域消费者也可以直接传入 `createCatalogRegistry` 的结果。数据库组合与历史见 [db](../db/README.md)，商业发布规则见 [catalog](../catalog/README.md)，生成产物位于本应用 `generated/`。

Billing 直接把本应用目录、provider/scope、折扣资源能力交给共享商业装配，不调用会再次读取 `@xsaas/app/server/billing.ts` 的默认入口。商业分析只使用无身份推断的事件/上下文服务，持久化来源仍按当前任务惰性取得；Checkout 折扣与资源复用当前 invocation 的数据库 session。
