# 文档地图

首次使用从 [START-HERE](../START-HERE.md) 进入。这里按任务定位负责文档；每个领域的入口再披露内部设计、操作场景和验证资料。源代码中的原生契约负责精确接口，设计文档解释边界，执行记录负责说明实际验证到了哪里。

## 按场景阅读

| 你的场景 | 先读 | 需要深入时再读 |
| --- | --- | --- |
| 第一次启动，不知道准备什么 | [初始化流程](getting-started/README.md) | [准备信息](getting-started/preparation.md)、[本地启动](getting-started/local-development.md) |
| 让 AI 带着完成初始化 | [Agent 工作流](getting-started/agent-workflow.md) | 当前阶段的指南；执行 setup 时读 [操作参考](setup.md) |
| 配好域名和云资源 | [生产准备](getting-started/production.md) | [setup](setup.md)、[配置](configuration.md)、[资源中心](external-resources.md) |
| 改品牌、语言、页面和内容 | [项目定制](development/customization.md) | [公共站点](public-site/README.md)、[国际化](i18n/README.md)、[SEO](seo/README.md) |
| 规划多个产品共享 SaaS 基座 | [多应用组合方案](development/application-composition/README.md) | [常见任务配方](development/task-recipes.md)、目标结构、server/UI/Admin 边界、逐目录映射 |
| 改登录、权限、团队或管理员 | [身份与工作区](identity/README.md) | [管理后台](admin-console/README.md)、[认证服务](../packages/saas-server/src/modules/identity/auth/README.md) |
| 配套餐、额度、支付或奖励 | [计费](billing/README.md) | [营销与奖励](promotion/README.md)、[计费服务](../packages/saas-server/src/modules/billing/README.md) |
| 加 REST、MCP、SDK、CLI 或 Action | [API 与契约](api/README.md) | [契约迁移](development/contract-driven-migration.md) |
| 构建、打包或运行独立客户端 | [客户端包](../packages/README.md) | [客户端工具链](api/client-toolchain.md) |
| 改邮件、反馈或站内通知 | [通信](communications/README.md) | [身份](identity/README.md)、[调度服务](../packages/saas-server/src/modules/scheduler/README.md) |
| 接入 GA4 和分析报表 | [分析](analytics/README.md) | [分析初始化](analytics/setup.md)、[配置](configuration.md) |
| 改数据库、缓存、渲染或 Worker | [数据](data/README.md) / [运行时](runtime/README.md) | 当前主题的设计及 [工程治理](engineering-governance/README.md) |
| 运行检查、写测试或维护结构 | [开发与验证](development/README.md) | [项目结构](development/structure.md)、[测试说明](development/testing.md)、[工程治理](engineering-governance/README.md) |
| 用截图评审界面设计 | [UI 读图与设计评审](development/visual-review.md) | [A11Y 与 UI 测试](development/testing.md#ui-可访问性与读图的边界)、[项目设计系统](../packages/ui/src/README.md) |

## 体系关系

```mermaid
flowchart TD
    Entry[START-HERE: 目标分流] --> Journey[getting-started: 初始化流程]
    Entry --> Map[docs/README: 场景和模块地图]
    Journey --> Setup[setup: 执行和恢复]
    Journey --> Config[configuration: 配置来源和生效]
    Map --> Domains[领域 README: 能力和边界]
    Domains --> Topics[专题: 设计 场景 操作 验证]
    Topics --> Native[源代码 README 与原生契约]
    Setup --> Native
    Config --> Native
```

| 领域 | 负责什么 | 与其他领域的关系 |
| --- | --- | --- |
| [getting-started/](getting-started/README.md) | 信息准备、本地运行、生产准备、人和 AI 的协作 | 调用 setup；按所选能力进入领域指南 |
| [identity/](identity/README.md) | 认证、账户生命周期、个人与团队边界 | 为计费、后台和 API 提供身份及授权上下文 |
| [billing/](billing/README.md) | 支付、订阅、权益、额度和管理 | 以工作区为归属；营销调用已有计费规则 |
| [api/](api/README.md) | REST、OAuth、MCP、SDK/CLI、权限与文档 | 契约调用领域服务；不另写一套业务规则 |
| [admin-console/](admin-console/README.md) | 员工操作、后台布局和管理工作区 | 消费领域管理能力；配置与资源诊断见根目录专题 |
| [public-site/](public-site/README.md) | 公开页面和页面块 | 内容来源见 [content/](../apps/starter/content/README.md)，发布和索引见 SEO |
| [seo/](seo/README.md) | 元数据、站点地图、内容来源与索引 | 连接公共站点、CMS 和 MDX；不负责认证 |
| [communications/](communications/README.md) | 邮件、反馈、通知 | 依赖账户、团队和投递基础设施 |
| [analytics/](analytics/README.md) | 事件、采集、同意和分析入口 | 从配置获取环境身份；准备完成不代表 GA 已收数 |
| [promotion/](promotion/README.md) | 活动、推荐、兑换、签到和奖励 | 连接注册事件、计费和权益；按玩法逐步配置 |
| [data/](data/README.md) | D1 迁移、检查与 Studio | 是领域数据的基础设施；不定义业务规则 |
| [runtime/](runtime/README.md) | 渲染、导航、缓存、追踪和 Worker 性能 | 应用到相关领域的框架与边缘边界 |
| [i18n/](i18n/README.md) | locale 路由、消息与翻译审阅 | 所有面向用户的模块共用同一语言体系 |
| [development/](development/README.md) | 定制、测试与契约迁移 | 修改规则见 [AGENTS](../AGENTS.md)，治理依据见工程治理 |
| [engineering-governance/](engineering-governance/README.md) | 质量、架构、安全和一致性规则 | 解释检查的原因；具体命令以 package.json 为准 |

## 文件层次与维护

```text
START-HERE.md              # 给用户和 AI 的简短入口
README.md                  # 项目概览、常用命令与入口
AGENTS.md                  # 贡献约束与按修改场景选读
docs/
  README.md                # 本地图；不承载操作细节
  getting-started/          # 按阶段使用模板
  setup.md                 # 已实现 CLI 的参数、操作、限制和恢复
  configuration.md         # 配置来源、开关、目标和生效时机
  external-resources.md    # 资源诊断与外部平台入口
  <domain>/README.md       # 领域职责、内部资料与相关领域
  <domain>/<topic>.md      # 一个主题的权威说明
src/<owner>/README.md      # 实现、原生接口和扩展边界
.controller/               # 执行状态与有范围的验证记录
```

新增文档先选择所属领域。在领域入口添加“何时阅读”和一两句相关边界；专题提供回到地图与领域入口的链接。流程、参数、配置定义、设计和验证记录各自只保留一个负责位置。可执行的当前行为与未来设计要明确区分；不要把示例、存在的配置或历史测试当作当前线上能力的证明。移动文件时同时修复相对链接和仓库内引用。

运行 `pnpm run docs:check` 检查本地图、根入口和领域文档的本地链接目标；它使用 Markdown 解析器，支持含括号的 App Router 路径。该检查不验证外部网站、标题锚点或历史执行记录。
