# 后台计费能力

为实时平台管理员提供固定目录检查、客户资产读取、授予/调整/撤销及恢复操作。

[Billing 后台装配](../../../composition/billing/administration.ts)提供权限与 Billing 依赖；后台页面和原生 browser router 消费这些门面。

| 路径 | 职责 |
| --- | --- |
| [index.ts](<index.ts>)、[contracts.ts](<contracts.ts>)、[ports.ts](<ports.ts>) | 能力导出、管理契约与显式依赖 |
| [service.ts](<service.ts>) | 将注入依赖绑定为管理能力 |
| [workspaces.ts](<workspaces.ts>) | 实时权限、精确客户目标和工作区读取 |
| [mutations.ts](<mutations.ts>) | 预览/执行、调整、撤销与重试 |
| [catalog.ts](<catalog.ts>) | 目录检查、草稿生成及固定版本克隆 |
| [history.ts](<history.ts>)、[presentation.ts](<presentation.ts>) | 历史 URL 查询和表格投影 |
| [checkout-recovery/README.md](<checkout-recovery/README.md>) | 原始 Checkout 链接检查与人工恢复 |
| [console/README.md](<console/README.md>) | 目录、资产、商业记录和异常工作台读取 |
| [access.test.ts](<access.test.ts>) | 同目录 *.test.ts 验证访问、历史和变更能力 |

计费规则见[Billing](../../billing/README.md)，管理输入见[billing-admin.schema](../../billing/schemas/billing-admin.schema.ts)。
