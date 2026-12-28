# 原生存储组合与查询复用

[schema.ts](schema.ts) 聚合共享领域的唯一表声明、既有 inferred model types 和完整基础关系图，供选定应用 `db/schema.ts` 显式导出。它不选择数据库 binding、不取得请求会话，也不保存应用历史。不同应用可以共享表声明与经过审核的历史输入，运行时仍使用各自的资源与请求/任务能力。

| 领域 | 表声明 |
| --- | --- |
| Identity、Account、Teams | [原生账户](../../modules/identity/storage/user-schema.ts)、[注册规则](../../modules/identity/storage/registration-schema.ts)、[封禁历史](../../modules/account/storage/ban-schema.ts)、[团队与试用](../../modules/teams/storage/team-schema.ts) |
| API keys、OAuth | [机器凭据](../../modules/api-keys/storage/api-key-schema.ts)、[凭据事件](../../modules/api-keys/storage/api-key-events-schema.ts)、[OAuth 应用](../../modules/oauth/storage/oauth-schema.ts) |
| CMS、Scheduler | [内容/媒体/导航](../../modules/cms/storage/cms-schema.ts)、[任务](../../modules/scheduler/storage/scheduler-schema.ts) |
| Billing、Promotion | [计费](../../modules/billing/storage/billing-schema.ts)、[人工复核](../../modules/billing/storage/billing-review-schema.ts)、[营销](../../modules/promotion/storage/promotion-schema.ts) |
| Communications、Analytics、Configuration | [Email](../../modules/email/storage/email-schema.ts)、[通知](../../modules/notifications/storage/notification-schema.ts)、[反馈](../../modules/feedback/storage/feedback-schema.ts)、[分析](../../modules/analytics/storage/analytics-schema.ts)、[功能覆盖](../../modules/configuration/storage/feature-flags-schema.ts) |

Repo 通过 [index.ts](index.ts) 复用原生 Drizzle 查询的投影、解码、关系描述及单次观测。领域 Repo 声明检查查询，数据库检查 Repo 负责自动发现和绑定会话。本模块不反向依赖发现过程。

| 文件 | 职责 |
| --- | --- |
| [select.ts](select.ts) | 列别名、原生 codec 与单次普通读取 |
| [graph.ts](graph.ts) | 从真实 Select config/SQL 节点提取表角色、连接、字段与筛选排序 |
| [definition.ts](definition.ts) | 绑定唯一输入、查询构造、投影与有界检查能力 |
| [execution.ts](execution.ts) | 同次结果及 D1 metadata，目标与诊断成本分别记账 |
| [query.test.ts](query.test.ts) | 查询变动、别名/前缀、表达式覆盖与 codec 兼容 |

支持普通表、别名、inner/left 等值连接及显式列投影；子查询、原始 SQL 条件、集合操作和无法证明的连接保持 partial。适配当前固定 Drizzle 版本的 `_.config` 与 OriginalName 元数据，升级时须复核兼容性；不引入 SQL DSL 或依赖。

扩展步骤与覆盖语义见 [检查设计](../../../../../docs/data/inspection.md#repo-查询发现与唯一事实源)。
