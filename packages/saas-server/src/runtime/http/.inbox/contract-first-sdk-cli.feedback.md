# 独立契约、SDK 与 CLI 的设计反馈

现有 Hono / Valibot → OpenAPI → MCP 已同源；用户进一步要求独立契约约束服务端，并生成 SDK 和 CLI。用户已重新开放 Valibot / Zod 选型比较，一致性要求是最终只维护一套业务 schema。

实现设计、现状证据、转换边界及待验证事项统一记录在 [设计提案](../../../../../../docs/api/contracts-and-clients.md)。本反馈不另建一份契约或实施清单。

当前状态：设计与两库选型复核完成，运行代码与依赖未改动。oRPC stable v1 采用 Zod 4 是长期模板的优先验证候选；现有 Hono 路径可继续复用 Valibot。最终选型和完整适配尚待代表性操作验证。
