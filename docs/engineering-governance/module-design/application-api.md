---
schema: document
status: draft
description: 应用层 oRPC 契约、handler、schema 与路由的语义组织和渐进拆分
---

# 应用层接口与文件组织

> [文档地图](../../README.md)

[模块设计](../module-design.md)约束可复用逻辑模块。应用层负责框架、协议与实例组合，应使用适合它的语义结构；不能把“所有 index 只能导入导出、所有契约只能 interface/纯值”套到整个 `src/`。

现有权威说明为 [API/MCP internals](../../api/internals.md) 与 [扩展指南](../../api/extending.md)。本文补充结构设计，不替代原生 operation、权限、生成和挂载规则。

## 契约到实现的实际链路

```mermaid
flowchart LR
  Schema["Zod 输入/输出 schema"] --> Operation["oRPC operation / policy"]
  Operation --> Binding["implement(contract).router(...)" ]
  Client["应用组合的领域 client"] --> Binding
  Binding --> Adapter["createContractRoutes / Hono"]
  Operation --> OpenAPI["构建时 OpenAPI"]
  OpenAPI --> Consumers["生成 SDK / CLI，推导 MCP / reference"]
```

当前 oRPC 的 `implement(contract)` 提供类型约束的 handler/router 绑定，不会自动生成业务实现。领域逻辑仍由人/Agent 按模块契约编写，handler 调用相同的领域能力。服务端运行时路由与文档/SDK 是同一 operation 的不同投影，不能各自维护一份接口事实。

根 public/admin operation 集合分别聚合；Hono 的认证、policy guard、输入/输出验证与错误映射继续复用。修改 operation 后沿用 `generate:clients` 和 `check:clients`，应用层契约变更仍受[生成一致性](../consistency.md)治理。

## 按职责命名，先保持小文件集合

| 应用层职责 | 现有位置/语义名 | 文件负责什么 |
| --- | --- | --- |
| 外部 API 契约 | `src/contracts/{public,admin}/<domain>.ts` | method/path、operationId、scope/audience、说明、输入/输出；允许 oRPC builder 调用 |
| 运行时输入/输出形状 | `packages/saas-server/src/modules/api/schemas/<domain>.schema.ts` | Zod/schema 定义，沿用项目 validation helper 和原生上限要求 |
| 类型约束的 operation 实现 | `packages/saas-server/src/runtime/http/{admin/}routes/<domain>.ts` | implement、handler 绑定与 HTTP 适配，调用应用供应的领域能力 |
| 应用根装配 | `src/contracts/{public,admin}/index.ts`、`packages/saas-server/src/runtime/http/{admin/}index.ts` | 分别聚合协议与挂载 router；这些 index 可以包含必要组装逻辑 |
| DTO/协议映射 | 确需独立时 `<subject>.mapper.ts` | 领域结果到 response 的显式投影，返回类型引用原生 output schema |
| 页面/Server Action | 框架 `page.tsx`、`route.ts`、现有 `.actions.ts` 等 | 框架入口、授权/验证适配与交互，不要求 index 或工厂模板 |

职责已由目录说明时，不要求给现有 `notifications.ts` 再加 `.operations.ts`；语义不清或同目录多种角色并存时，可使用 `.operations.ts`、`.handlers.ts`、`.routes.ts` 区分声明、执行绑定与 HTTP 挂载。名称表达职责，不能先规定每个接口必须有三个文件。

例如当前 Notifications 的一个 admin contract 文件和一个薄 route 文件承载多个相关操作是合理的。没有因为存在 list、preview、publish、inspect 就要求每个 endpoint 单独建目录或文件。

## 什么时候分组或拆文件

| 当前情况 | 合适的下一步 | 保留的边界 |
| --- | --- | --- |
| 少量相关 operation、共同资源与权限，handler 很薄 | 同一个领域文件，按用例分组命名 | 协议声明不导入业务 runtime |
| 同一文件已有稳定且独立增长的业务能力 | 按能力拆 operation 文件，如 `history.operations.ts`、`publication.operations.ts` | 分组仍归同一远程协议领域，不自动变成独立逻辑模块 |
| 某个 handler 有复杂协议映射，其他 handler 很薄 | 只提取该映射/handler 的语义文件 | 业务决策仍在领域模块，不挪到 transport helper |
| 运行时挂载、handler 与 mapper 都明显增长 | 在同一领域目录区分 `.handlers.ts`、`.mapper.ts` 和 router 装配 | 装配保持可发现，不出现多层只转发的空目录 |
| 不同 scope/audience、public/admin 边界 | 按现有安全边界分开，记录操作前提 | admin 不并入 public；这与每个 operation 单文件无关 |

优先按业务能力/用例拆，而不是按 GET/POST、读写动词或文件长度机械拆。业务语义确实按读/发布组织时可用这些组名；同一用例所需的相邻 operation 不必因 HTTP 动词不同而分散。

确需拆大领域时，可以采用以下结构；这是增长后的选项，不是初始化模板：

```text
packages/saas-server/src/contracts/admin/notifications/
  index.ts                       远程契约的根聚合，保留原操作集合
  history.operations.ts
  publication.operations.ts

packages/saas-server/src/runtime/http/admin/routes/notifications/
  index.ts                       路由/实现组装，应用层允许必要逻辑
  history.handlers.ts
  publication.handlers.ts
  notification.mapper.ts
```

这里 index 是协议/应用组合根，不属于工具模块纯导出入口。子文件的直接引用由该应用职责设计决定，不把工具模块的禁止 deep import 规则覆盖到整个 API 树。需要提炼可复用逻辑时，才建立遵循目录模块规范的独立拥有者。

## 拆分后的完整性

- 聚合保持 stable operationId、path、scope/audience、输入/输出与文档语义，不能因为换文件改变外部方法名。
- operation 只定义一次，聚合引用原声明；相同 schema 和 DTO 不因拆文件产生副本。
- 完整契约仍与完整的 `implement(contract).router(...)` 绑定校验，不以类型断言或只实现一个局部集合掩盖遗漏。
- 契约根、运行时挂载和构建生成根都能发现拆分后的操作；调整目录后实测现有自动发现、生成漂移与路由 policy 检查。
- schema 对不可信输入有界；mapper 按 `z.output<typeof schema>` 定型，私有存储事实不能因为结构兼容就直接外泄。

拆分建议的信号与提醒级别统一见[渐进结构](progressive-structure.md)。本轮只设计，不迁移 API、重生成消费者或改变运行时接线。
