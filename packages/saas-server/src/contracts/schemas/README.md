# 共享校验

保存表单、操作输入、wire 输出和受控工具输入的 Zod 声明，供客户端与服务端复用。

contracts 和表单消费同一校验；基础 helpers 来自 [validation](../validation.ts)，业务谓词由领域拥有，输入界限覆盖由 [bounded-strings](bounded-strings.test.ts) 从原生操作契约发现。

按输入所属领域定位文件；`admin-` 表示该领域的管理输入，`api/` 处理 wire 表达。`fields.ts` 只拥有跨域字段规则，各领域的限制、身份与业务决定继续复用其原生声明。小型密码、证明、语言和会话 schema 是独立可复用输入，不需要为增加文件长度而合并。

| 路径 | 职责 |
| --- | --- |
| [identity/](../../modules/identity/schemas/README.md) | 账户、团队、凭据与管理输入；[authentication](../../modules/identity/schemas/authentication/README.md) 拥有登录、注册、密码和证明组合 |
| [billing/](../../modules/billing/schemas/README.md) | 订阅、商品目录、资产命令与 Checkout 恢复；[console](../../modules/billing/schemas/console/README.md) 拥有后台有界查询 |
| [communications/](../../modules/communications/schemas/README.md) | 邮件命令/事件、收件箱、通知及反馈 |
| [database/](../../modules/diagnostics/schemas/README.md) | 数据库检查器、场景与 Studio 输入 |
| [seo/](../../modules/seo/schemas/README.md) | 页面目录、检查请求与后台 URL 查询 |
| [promotion/](../../modules/promotion/schemas/README.md) | 活动/兑换码原生输入、管理与客户组合、推荐码 |
| [cms/](../../modules/cms/schemas/README.md) | CMS 条目、媒体、导航、翻译与版本输入 |
| [content/](../../modules/content/schemas/README.md) | 仓库文章 frontmatter、作者与标签 |
| [api/](../../modules/api/schemas/README.md) | REST/私有 HTTP 请求及 wire 响应表达 |
| [fields.ts](fields.ts)、[action-metadata.schema.ts](action-metadata.schema.ts) | 跨域字段界限与 Action 元数据 |
| [docs-search.schema.ts](docs-search.schema.ts) | 文档搜索输入 |
| [feature-override.schema.ts](feature-override.schema.ts)、[system-action.schema.ts](system-action.schema.ts)、[analytics-context.schema.ts](analytics-context.schema.ts) | 功能覆盖、系统维护与分析上下文 |
| [setup-settings.schema.ts](setup-settings.schema.ts)、[setup-wizard.schema.ts](setup-wizard.schema.ts) | 本地初始化设置与目标校验 |
| [bounded-strings.test.ts](bounded-strings.test.ts) | 递归发现各领域输入、保留显式非 schema.ts 输入并排除 api/test/spec/d.ts；从原生契约识别混合模块的输出根，同一 schema 用作操作输入时仍检查，上限相邻测试留在各领域 |

添加操作输入先进入[contracts](../README.md)，复用本目录匹配的声明；调整输入边界或移动 schema 时，同步核对 `bounded-strings.test.ts` 的输入发现路径。领域实现与应用装配的分工见[模块设计](../../../../../docs/engineering-governance/module-design.md)。
