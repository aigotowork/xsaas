# 准备信息与做出选择

> [文档地图](../README.md) → [初始化流程](README.md)

先回答“现在要达到什么结果”。仅体验本地环境时，不必先购买域名、创建 Stripe 价格或配置全部 OAuth 提供方。

## 分批沟通

| 何时询问 | 信息 / 决策 | 推荐与影响 | 负责位置 |
| --- | --- | --- | --- |
| 开始 | 本地体验 / 新产品云环境 / 已有项目检查 | 默认先跑通本地；已有环境可以跳过 | [本地启动](local-development.md)、[setup](../setup.md) |
| 创建产品 | 产品名称、简述、使用者、主要语言 | 名称用于品牌；资源项目名另按 CLI 规则校验 | [定制清单](../development/customization.md) |
| 创建产品 | 个人模式 / 个人加团队 | 保留现有模式，先解释成员、订阅归属再调整 | [工作区](../identity/workspaces.md) |
| 准备云环境 | 项目名、Cloudflare 账户与域名、GitHub `OWNER/REPO` | 必须显式确认归属；模板默认值不是新项目的决定 | [setup 目标规则](../setup.md#configuration) |
| 准备云环境 | 回复邮箱、发件名称和发信地址 | 回复地址不授予后台权限；发信域需验证 | [邮件](../communications/email.md) |
| 准备首位管理员 | 管理员邮箱、新账户的密码 | 管理员独立于回复邮箱；已有管理员不重设密码 | [首位管理员](../setup.md#first-platform-administrator) |
| 接入某项服务前 | 该能力现在启用还是稍后配置 | 先讨论用户需求，再索取该服务的必要输入 | 下表 |
| 发布前 | 标题、描述、品牌、法律文案、是否允许索引 | SEO 索引默认关闭；测试环境保持关闭 | [定制](../development/customization.md)、[SEO](../seo/README.md) |

AI 每轮只询问当前阶段的一小组关联问题，先复述已知信息和推荐理由。对尚未决定的内容标记“待决定”；不要自动变成某个默认生产配置。

## 按所选能力准备

| 能力 | 何时需要 | 输入来源与最小下一步 | 不配置时 |
| --- | --- | --- | --- |
| 本地账户 | 本地运行 | 私下生成本地 `AUTH_SECRET`；使用本地开发数据 | 认证不能正常工作 |
| Cloudflare 与部署 | 云端准备 | 账户中已有域名 zone；Wrangler/Cloudflare 授权、长期 CI API token；[权限说明](../setup.md#credentials-to-prepare-once) | 可以先做纯本地开发 |
| Google / GitHub / OIDC 登录 | 选择该登录渠道 | 自己创建 OAuth 客户端并登记回调，见 [setup](../setup.md#credentials-to-prepare-once) | 未完整配置的可选渠道不可用 |
| Stripe | 开始验证收费 | 同一账户测试密钥、浏览器 key、webhook；[计费入口](../billing/README.md) | 收费界面依赖配置就绪；`--no-stripe` 仅跳过资源准备 |
| Turnstile | 启用验证码 | 对应域名的 widget 公私钥；setup 可创建或复用 | 是否启用还受功能开关和测试模式控制 |
| 邮件 | 验证真实投递 | 生产发信域、发件配置与 Cloudflare Email；[邮件指南](../communications/email.md) | 本地仿真不能证明线上投递 |
| CMS / 内容 | 选择内容来源 | [内容配置](../../apps/starter/content/README.md)、[SEO 内容](../seo/content.md) | 按 CMS/MDX 与部署开关决定可用能力 |
| Analytics | 需要采集数据 | 独立环境的 GA4 stream 与同意策略；[分析初始化](../analytics/setup.md) | 默认关闭；不妨碍应用启动 |
| R2 外部 S3 工具 | 需要导入、备份或迁移 | 额外 S3 凭据，见 [setup](../setup.md#optional-r2-s3-credentials) | 应用使用 R2 绑定，无需这些凭据 |

## 凭据与交接

密钥通过忽略的 `.env`、环境变量或受支持的隐藏输入提供；聊天和项目简报只记录“已提供 / 缺失”和下一步。`apps/starter/host/.env.example` 是说明，不应填入真实凭据。每项配置的敏感性、支持目标和生效时机以 [配置定义](../../apps/starter/config/definitions.ts)为准。

需要交给另一个人或 AI 时，记录：当前阶段、确认的非敏感项目身份、服务选择、已验证结果、未完成项及下一条操作。执行结论放在自己的项目任务记录中；不要把本次输入写回模板指南。
