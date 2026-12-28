---
schema: document
status: active
description: 独立 Repo 层的契约、领域推广、唯一来源与 lint 隔离设计
---

# Repo 契约、领域模型与 Schema 的边界

> [数据文档](README.md) · [模块设计](../engineering-governance/module-design.md)

本文记录2026-11-03的Repo设计及2026-11-04完成的16域推广。随后多应用迁移将原 `src/repo/<domain>` 映射为 `packages/saas-server/src/modules/<domain>/repository/`，应用组装位于 `composition/`；职责仍独立，Service通过原生TypeScript interface表达依赖，composition选择实现及生命周期。原[推广任务](../../.controller/engineering-governance/tasks/repository-rollout.md)保留当时的定向验证，后续组合结果和条件限制归[总体接收](../../.controller/service-architecture/delivery.md#总体接收2026-11-12)。下文src路径/目录树用于说明原职责，当前物理归属以链接源码和[项目结构](../development/structure.md)为准，不从旧路径恢复迁移。

## 1. 结论与需要修正的前提

确定的结构是：**`src/repo/<domain>/contracts.ts` 唯一声明 Repo 能力，`src/repo/<domain>/client.ts` 实现它，domain Service 只做 type-only 契约依赖，application 负责选择实现与生命周期。** Notifications 的完整边界作为其他领域的改造依据。查询、映射和原子提交从 domain 内部移到 Repo 层；领域仍拥有业务语义。

Service 直接编写 SQL 不是所有系统中的普遍架构错误；对本项目要求的独立领域、显式依赖和并行实施而言，它会让业务策略依赖 ORM 与表结构，因此值得收敛。判断依据应是职责、依赖和行为保证，而非文件是否叫 `service.ts`。

“Repo 封装查询”应理解为：Service 调用有领域意义的持久化能力，Repo 内部决定使用一条还是多条语句。不能要求 Service 逐条调用所有 SQL；需要共同提交的写入必须保持为一个契约操作。

契约设计也不等于每层都要使用 oRPC、Zod 或代码生成。同进程端口可直接使用 TypeScript interface；编译器已能检查实现和消费者。生成适合消除机械重复，无法从表结构推导业务意图、原子边界或失败语义。

Repo 可通过 `inspection.ts` 声明可供后台检查的有界只读查询。输入 schema 与原生查询分别自动发现，表单、实际 SQL 和查询图从各自事实源派生；不为后台再复制筛选或连接规则。通知试点复用收件箱查询，后台只选择必要投影。此约定不是自动公开全部 Repo 方法，业务写入和敏感列仍不进入查询目录。扩展方式及 partial 覆盖边界见 [数据检查设计](inspection.md#repo-查询发现与唯一事实源)。

## 2. 当前源码实际处于什么状态

| 代表路径 | 已有支持或缺口 | 架构含义 |
| --- | --- | --- |
| [Notifications Repo 契约](../../packages/saas-server/src/modules/notifications/repository/contracts.ts)、[service](../../packages/saas-server/src/modules/notifications/service.ts)、[Repo client](../../packages/saas-server/src/modules/notifications/repository/client.ts) | Service 接收 `NotificationRepo`，仅 type-import 存储契约；`publishAtomically` 在一个 batch 中固定收件人并提交发布结果 | 独立 Repo 已接管查询、映射与原子持久化 |
| [Notifications composition](../../packages/saas-server/src/composition/communications/notifications.ts) | application 获取 DB，构造 Repo、access 与 Service | 可作为装配方式的参考；工厂返回契约，依赖由外部供应 |
| [Teams Repo](../../packages/saas-server/src/modules/teams/repository/README.md)、[Workspaces Repo](../../packages/saas-server/src/modules/workspaces/repository/README.md) | 唯一 interface、实际 D1 client 与 application 注入已接入；共享容量守卫和原子图保留 | 表不是 Repo 边界，创建/邀请接受/重新激活不拆成独立 CRUD |
| [Feedback Repo](../../packages/saas-server/src/modules/feedback/repository/contracts.ts) | 存储契约说明幂等键仲裁、处理版本比较交换及联系恢复 | 参数、结果和并发语义一起构成契约 |
| [CMS Repo](../../packages/saas-server/src/modules/cms/repository/README.md)、[纯 model](../../packages/saas-server/src/modules/cms/model/README.md) | 持久化接口与实现归 Repo；Entry、Version、Media 和查询投影由领域拥有 | 不再通过表行类型决定 Service 的实体与读模型 |
| [Identity](../../packages/saas-server/src/modules/identity/repository/README.md)、[Account](../../packages/saas-server/src/modules/account/repository/README.md)、[API keys](../../packages/saas-server/src/modules/api-keys/repository/README.md)、[OAuth](../../packages/saas-server/src/modules/oauth/repository/README.md) | Service 依赖类型；原生 Better Auth 存储与同会话扩展留在 Repo，配置和请求接入由 application 负责 | 业务持久化契约与第三方原生资源桥接分别表达，不把 D1 类型传入业务 Service |
| [Email Repo](../../packages/saas-server/src/modules/email/repository/README.md) | 接受、claim/attempt、事件投影与恢复持久化已接入；R2/Queue/provider 顺序保留在 Service | 多存储调用顺序不能因移动 SQL 被打散 |
| [Analytics](../../packages/saas-server/src/modules/analytics/repository/README.md)、[Scheduler](../../packages/saas-server/src/modules/scheduler/repository/README.md)、[Retention](../../packages/saas-server/src/modules/maintenance/repository/README.md) | 显式 Repo 与真实装配已接入；跨域事实沿用拥有者能力 | outbox CAS、延后任务恢复、有界清理各自保留原语义 |
| [Billing Repo](../../packages/saas-server/src/modules/billing/repository/README.md) | 账本、支付事实、购买、订阅、发放与后台查询已完成迁移和实际接线，最终接口已 release | 领域拥有规划、重试与 provider 顺序；Repo 编译存储意图并保持原 batch，定向 unit / D1 / 类型证据见推广任务 |
| [Promotion Repo](../../packages/saas-server/src/modules/promotion/repository/README.md) | 活动、奖励、优惠与来源关闭已接入唯一 Repo 契约，并完成最终 Billing 接口后的定向回归 | Billing 原子 descriptor 仍由调用方放入同一收据 batch；本地 SQLite / D1 和局部类型通过不等于真实 provider 验收 |
| [数据库诊断 Repo](../../packages/saas-server/src/modules/diagnostics/repository/README.md) | 查询和观测执行移出 Service；领域保留场景分派、纯计划解释与汇总 | 诊断仍沿用同一会话、不重复目标 SELECT，也不重算 Billing 业务事实 |

已有 Store 按其真实存储意图演进为唯一 Repo interface，实际消费者迁到新入口后删除旧声明和实现，不保留 Store 外套一层只转发的 Repository。纯策略、跨存储编排与第三方协议不因名称包含 adapter 就统一降格为数据库代码。

## 3. 四类声明各自拥有哪种事实

实际目录是 `src/schemas/`。它与 `src/db/` 都使用“schema”概念，但维护的是不同边界。

| 声明 | 权威事实 | 可以派生 | 不应由它决定 |
| --- | --- | --- | --- |
| `src/db/*-schema.ts` 及 `schema.ts` | 表、列、存储类型、索引、关系与持久化约束 | Drizzle 行类型、生成迁移、必要的存储校验 | 外部可写字段、公开 DTO、业务状态转换、Repo 操作 |
| `src/schemas/` 中的 Zod schema | 输入/输出或外部数据的运行时形状、字段上限和验证语义 | `z.input` / `z.output` 类型，以及既有协议生成链所需数据描述 | SQL 执行计划、原子提交边界、所有领域行为 |
| `src/lib/<domain>/` 中的模型与规则 | 领域词汇、实体身份、值的含义、合法状态和业务决策 | 必要的共享类型、纯选择器、状态判断 | Worker binding、HTTP 编码、存储驱动选择 |
| Service 契约与 required ports | 可调用能力、输入/结果、依赖、失败、副作用及一致性保证 | 实现与消费者的编译期检查，必要的接口资料 | 通过表字段自动推导完整用例 |

`src/contracts/` 中的 oRPC operation 进一步拥有远程操作与调用策略，继续派生 REST、Actions、OpenAPI、MCP、SDK 和 CLI。它不需要成为 Repo 的声明位置。

**唯一性应落实为“一项事实有一个权威拥有者”。** 它不意味着只有一份万能 schema。例如，领域决定金额单位和有效期规则，Drizzle 描述相应列的表示，API schema 描述序列化形式；相同概念在不同边界的表示并不是应被消灭的重复。

有意区分三种表示：数据库 record、领域值/实体、传输 DTO。只有含义、字段权限、生命周期和兼容要求一致时才共享类型。简单数据不强制复制三份；需要稳定领域边界的类型，也不应长期通过 `Pick<typeof table.$inferSelect, ...>` 向外暴露。

CMS 的 [model](../../packages/saas-server/src/modules/cms/model/README.md) 已拥有 Entry、Version、Media 等领域值，由 Repo 负责持久化表示的映射或结构兼容检查。无需一次性为每张表造一个实体类；当前项目继续使用不可变数据与纯函数表达规则。

## 4. 推荐的职责、目录与依赖方向

```text
src/lib/<domain>/
  index.ts              Service 工厂与公共类型
  contracts.ts          Service 对外提供的能力、命令和结果
  model/                Service 与 Repo 共用的纯领域值类型
  service.ts            用例编排、业务准入、调用顺序与恢复
  ...                   私有业务实现；按需要提供纯策略子模块

src/repo/<domain>/
  index.ts              持久化 client 工厂的公开入口
  contracts.ts          Repo client 的唯一接口和存储意图契约
  client.ts             实现 Repo 契约：查询、行映射、条件写入和 batch

src/application/<domain>/
  index.ts 或语义文件   选择 Repo 与 Service 实现，管理请求/任务作用域
  ...                   请求身份、框架上下文等接入适配

src/db/                 D1/Drizzle 会话、表声明、关系与迁移
src/schemas/            已有共享运行时校验
src/contracts/          已有传输操作契约
```

这是职责映射，不是新模块的强制文件清单。Repo 按领域划分 client，不按每张表生成 CRUD。当前只有 D1 实现，直接在 `client.ts` 中构造并实现，不增加 `repo → adapter → driver` 的重复转发层。实现增长后在 Repo 模块内按真实查询/提交职责拆分。

领域内已有独立存储能力时，可以在对应子目录的 `contracts.ts` 唯一声明接口，再由领域 Repo 的根入口导出。例如 Promotion 的 claims、rewards 与 discounts 各自拥有不同的存储意图；不把这些接口复制到根 `contracts.ts`，也不为统一文件名增加转发层。

契约位置与实现位置承担不同责任：`packages/saas-server/src/modules/notifications/contracts.ts` 定义 Service 提供的业务能力，`packages/saas-server/src/modules/notifications/repository/contracts.ts` 定义 Repo 提供的持久化能力。Service 只对 Repo contract 做 erased type import；Repo client 实现自己目录内的接口。每项契约只有一个声明位置，不把 Repo interface 再复制到 Service 的 `ports.ts`，也不把 Service interface 复制到 Repo。已有其他模块的 `ports.ts` 可在对应改造中逐步归并，不开展全仓文件命名迁移。

“统一契约”指每项语义只有一个权威来源，不要求所有层挤在同一个文件。Service API、Repo API、领域值模型和传输 schema 是不同边界；把它们强行合成一个万能 `contracts.ts`，反而会让 Repo 看到 HTTP 字段、让 Service 看到存储字段。跨层共享的领域值放在 Notifications 自己的 model/schema 来源中，由两侧以 type-only 方式引用。

```mermaid
flowchart TD
  Entry[API / Action / RSC / Queue] --> App[application 装配]
  App --> Service[领域 Service 工厂]
  App --> Adapter[src/repo 中的 client 工厂]
  Service --> Port[Repo contract]
  Adapter --> Port
  Service --> Model[领域模型与纯规则]
  Port --> Model
  Adapter --> Model
  Adapter --> Storage[Drizzle / 表 / D1 session]
  App -. 将 adapter 实例注入 .-> Service
```

实线表示源码依赖，虚线表示装配。Service 只对 Repo 契约做 type-only 依赖，不导入 Repo 实现。Repo 契约依赖 domain 的纯模型；Repo client 依赖该契约和需要的纯策略，不加载 Service 工厂。契约与模型不依赖 `@xsaas/saas-cloudflare/database/index.ts`、Drizzle、application 或请求框架。Repo 工厂的资源参数可以包含 DB 类型，这是基础设施构造契约，不传播到 Service 的 required dependencies。

这里统一的是存储适配。请求、身份、HTTP 或第三方支付适配各有职责，不应因名称包含 adapter 就全部放入 Repo；Repo 不解析 cookie/bearer、不访问 Next headers，也不替 Service 编排支付。

跨领域协作默认调用对方公开能力，避免写入对方的表。涉及跨领域列表/报表时，可以在有明确拥有者的查询适配器内 join 多张表，再返回受控投影；不必为一个 join 制造多次 Service 往返。跨领域不变量需要原子写入时，先明确一致性边界和操作拥有者，再设计共同提交的端口，不能拼接两个独立 Repo 写入来假装原子。

## 5. Repo 契约应表达什么

每项操作按相关性说明以下内容，精确签名维护在原生端口，行为意义写在相邻注释或领域设计中：

| 维度 | 应明确的约定 |
| --- | --- |
| 意图与范围 | 查找发布、接受邀请、持久化购买尝试等；使用 workspace、主体 ID 或可信系统范围限定操作 |
| 输入与结果 | 领域值、受控命令或查询投影；不接收 Drizzle `SQL`、任意 where、table、query builder 或框架 context |
| 缺失与冲突 | 区分未找到、版本冲突、已存在、容量不足；按领域用明确联合结果或稳定错误，不统一吞成 `null` |
| 提交保证 | 单行条件更新、多语句共同提交、哪些事实会同时生效；零行更新属于何种结果 |
| 幂等与恢复 | 幂等键作用域、同键不同参数行为、响应丢失后的查找与重试规则 |
| 一致性 | 最新准入判断、同会话后续读取或允许旧数据的展示查询；不要求 Service 选择 D1 会话参数 |
| 规模与顺序 | 有界列表、稳定排序与游标、有限批量输入；由调用策略确定业务限制、由适配器保留硬边界 |

现有 `NotificationStore.publishAtomically` 已是良好实例：一次调用提交发布和收件人快照，契约要求提交时复核资格、容量、身份和时间。不要将它拆成 `insertNotification`、`insertReceipts`、`markPublished` 三个由 Service 独立执行的方法。

Service 仍拥有业务决策和副作用顺序。例如，决定能否发起购买、如何恢复已有尝试、何时联系支付供应商、提交后如何处理缓存失败。Repo 负责将需要持久化保证的条件落实到 SQL。并发条件不能只在 Service 预读时检查；也不能因此把定价、资格策略和支付编排整体搬进 Repo。

领域规则有一个拥有者，持久化层可以有它的 SQL 执行形式。能复用同一生产查询构造的预览和提交应复用；必须分别表达纯规则与 SQL 时，要将后者明确作为领域规则的执行映射，以同组边界案例验证等价性，避免各自发展成独立政策。

## 6. D1 决定了哪些设计不能照搬

Cloudflare 官方确认 [batch 中的 SQL 构成事务](https://developers.cloudflare.com/d1/worker-api/d1-database/#batch)：按序执行，语句失败会中止并回滚整个序列。本项目不能使用常规交互式事务；已安装的 `drizzle-orm@1.0.0-rc.4` 虽然存在 `transaction` 方法，其实现仍发送 `BEGIN` / `COMMIT`，方法存在不是平台支持证据。相关约束由[数据库治理](../engineering-governance/database.md)维护。

因此不要建立 `unitOfWork(async repos => { 读取; JavaScript 判断; 写入; })`，并承诺回调内拥有可回滚事务。应该让一个语义端口接收完整命令，在适配器内使用条件 SQL 和一次 `db.batch` / `db.$client.batch` 实现。确有多步外部效果时，保留 durable attempt、幂等键和既有恢复流程。

一个容易漏掉的差别：**条件更新影响零行通常是成功执行，不会自动回滚 batch。** 后续语句必须依赖实际成功写入的事实，或使用能使整个提交失败的数据库约束；仅把多条语句塞进 batch，不能证明业务原子性。既有 Notifications/Teams 的条件写入不可在抽取 Repo 时简化掉。

[Sessions API](https://developers.cloudflare.com/d1/best-practices/read-replication/) 保证同一 session 的顺序一致性，不等于给一段 Service 代码加锁，也不等于跨多个请求自动延续同一个快照。`first-primary`、允许旧数据的读取和 bookmark 应由装配与适配器协调，授权/容量准入使用满足其保证的数据源。

同一次操作中需要协作的适配器应显式共享合适的会话；不要让每个 Repo 私自获取 binding、重新建立 session。RSC 的 `React.cache` 与 Hono/Queue 的作用域并不相同，需要分别确认真实复用行为，不能仅凭 `getDB` 包装了 cache 就假定所有入口已按请求复用。携带请求身份或会话的实例不能存为跨请求全局对象。

D1 batch 不能原子提交 KV、R2、Stripe 或 Queue。按现有业务保证组织先后顺序和恢复；只有需要可靠投递的用例才评估并复用持久化 outbox，不能给整个模板统一增加消息框架。

## 7. 读模型与写模型可以不同，但应保留现有行为

复杂写入按不变量/一致性边界设计；列表、搜索、统计可由领域拥有的 `Reader` / `Queries` 返回所需投影，不必先加载完整实体，也不要求一张表一个 Repo。这属于同一个 D1 内部的读写职责分开，无需额外数据库、event sourcing 或消息总线。

Microsoft 的 [CQRS 资料](https://learn.microsoft.com/en-us/azure/architecture/patterns/cqrs)明确区分共享一个数据源与分离数据源的方案，也说明简单 CRUD 不一定需要完整 CQRS。本项目适合按实际复杂度使用前一种分离方式。

当前 Billing 的 `getSummaryWithSources` 会先执行支付/权益恢复，再读持久化事实。抽取查询时不能因为方法叫 `get` 就删除这些写入。应将恢复编排留在 Service，再调用无副作用的投影读取；对外观察到的顺序和结果仍由原用例契约负责。

## 8. 如何使用 Schema 与代码生成

| 需求 | 推荐机制 | 原因 |
| --- | --- | --- |
| 表与迁移一致 | 既有 Drizzle schema + Drizzle Kit | 已有权威声明和迁移审阅流程；本次不需要改表 |
| adapter 内部存储行类型 | Drizzle 推导类型 | 消除手写行结构，保持在存储边界 |
| 原始持久化 JSON、导入或供应商数据确需校验 | 领域已有 Zod schema；适合时使用 Drizzle 内置 Zod 集成 | 对真实不可信或可漂移数据验证，不默认给每个内部函数增加 parse |
| Repo / Service 输入结果与依赖契约 | 原生 TypeScript interface，factory 显式返回契约 | 同进程无序列化和 stub 重复；无需额外生成器 |
| 远程输入输出、Actions 与客户端 | 既有 Zod + oRPC 生成链 | 保留 API 表面与运行时校验的唯一来源 |
| Repo 查询、提交条件和领域实体行为 | 人工设计与实现，行为验证 | 表结构无法推导意图、权限、幂等、原子边界与查询成本 |

版本核实：当前已安装 `drizzle-orm` / `drizzle-kit` 均为 `1.0.0-rc.4`，Zod 为 `4.6.7`；ORM 已导出 `drizzle-orm/zod`，包含 `createSelectSchema`、`createInsertSchema`、`createUpdateSchema`。当前[官方集成文档](https://orm.drizzle.team/docs/zod)也使用该路径。若确有存储结构校验需求，可以先复用现有依赖，无需另装旧路径的集成包。

这只证明集成能力存在，本文没有验证每种项目列类型、JSON 内容和转换配置。由表派生的 insert/update schema 也不会自动知道字段是否允许由用户修改、状态能否转换、输入是否满足领域上限。不能把它直接作为通用公开写入 API，或在浏览器校验图中引入整个数据库声明。

比较后的选择：

| 方案 | 收益 | 代价与判断 |
| --- | --- | --- |
| Service 继续直接使用 DB | 局部最短，少一层契约 | 难以实现本项目要求的领域隔离；保留给明确属于存储适配的代码，逐步迁出业务编排 |
| 从表生成 `BaseRepository<T>` 和全量 CRUD | 快速得到统一方法集合 | 表粒度不等于一致性边界；泛化 where 泄漏 SQL，复杂原子操作仍需旁路；不推荐 |
| 领域存储端口 + Drizzle/D1 adapter | 显式语义与依赖，复用现有能力，不增加 runtime 框架 | 需人工设计操作和映射；推荐 |
| 新建一份 Repo DSL，生成端口和 SQL | 大量稳定机械重复时可能有价值 | 新增声明语言、生成器和语义旁路；当前未发现足以抵消成本的生成需求，暂不建设 |

如果未来确有跨语言 Repo 消费者、独立存储进程或大量重复适配，再依据实际边界重新评估生成。不能为了“每层一致”预先创造一种协议。

## 9. 可以怎样分批实施与分配 Agent

1. **先完成下节的 Notifications 试点。** 一并处理契约归并、Repo 实现、access 接入、共享 SQL 来源和试点 lint，验证完整调用路径。既有测试定义与 README 声明不是本轮运行证据。
2. **试点通过后再选择其他领域。** Billing commerce 必须先明确购买尝试、条件变更、恢复与支付调用顺序；CMS 重点收敛类型所有权；Email 保留接受、发送、读取、清理及重试保证。按完整用例迁移，不按 SQL 数量分批。
3. **逐步扩大门禁范围。** 先在 Notifications 上启用确定性约束，再根据存量分析推广。Better Auth 等库的原生存储集成归相应基础设施实现，不借试点展开全仓治理或增加无意义 CRUD。

Agent 的并行单位应是“完整领域用例及其存储边界”。先共同确定原生端口、结果/错误、一致性、规则拥有者和测试案例，再分别实现 Service 与 adapter；由一个整合责任方连接真实消费者。跨领域 batch、共享 SQL 谓词、表 schema 和 application 组合由明确拥有者协调。不能按表机械分配 CRUD 后再补原子性。

每个切片至少检查：Service 在无 Cloudflare/Drizzle 的依赖替身下能运行；真实 D1 下适配器满足条件更新、失败回滚和幂等语义；输入与结果不会泄漏存储/传输细节；新增一项业务能力不需要修改无关领域。替身不证明真实 D1 原子性。

## 10. Notifications 的完整试点设计

### 10.1 唯一声明与共享值的来源

同一模块的 Service API 和依赖装配声明集中在 `packages/saas-server/src/modules/notifications/contracts.ts`；Repo API 集中在 `packages/saas-server/src/modules/notifications/repository/contracts.ts`。前者定义 `NotificationService`、`NotificationAccess` 和 `NotificationServiceDependencies`，后者定义 `NotificationRepo` 及其存储意图。跨层领域值类型从纯子模块 `packages/saas-server/src/modules/notifications/model/` 唯一导出。原 `ports.ts` 中的声明按归属拆入这些唯一位置后删除，不保留平行声明或同名包装。

现有 Zod 已拥有命令的运行时结构，TypeScript 不再手写相同字段。`packages/saas-server/src/modules/notifications/model/contracts.ts` 从 `notificationCommandSchema` 和共享数据 schema 的 output 推导 `NotificationCommand`、`NotificationRecipients`、`NotificationContent`、`NotificationCategory` 及结果投影；Service 契约和 Repo 契约都通过 `@xsaas/saas-server/modules/notifications/model/index.ts` type-only 引用这份 model。model 不引用 Service 或 Repo 契约，避免形成类型循环。`UserNotificationCommand` 等确有不同可信来源的命令通过已有类型组合表达，仍保留自己的语义。

这意味着 Repo 方法使用 TypeScript interface，方法引用的业务值类型可以来自已有 Zod 推导；Repo 本身无需 oRPC 或重复的运行时接口 schema。Zod schema 不反向导入 Service、Repo 或 DB，实现无运行时循环的类型复用。

发布结果也按相同原则处理：将当前 `schemas/api/notifications.schema.ts` 中可跨层复用的发布/管理记录 schema 移到已有的 `schemas/notification.schema.ts`，原 API 文件导入或重导出它，再组合 HTTP query 等传输结构。`Publication`、`AdminNotification` 等通过 `z.output` 复用，不继续维护字段相同的 interface。移动时保持字段、timestamp 校验和公开输出语义，不能把输入专属转换和限制套到输出上。

| 事实 | 唯一来源 | 消费方式 |
| --- | --- | --- |
| 命令字段和输入限制 | `packages/saas-server/src/modules/communications/schemas/notification.schema.ts` | 表单/operation 复用 schema；契约通过已擦除的类型推导复用 |
| Service 方法与依赖 | `packages/saas-server/src/modules/notifications/contracts.ts` | Service、application 和消费者使用同一个声明 |
| Repo 方法与持久化保证 | `packages/saas-server/src/modules/notifications/repository/contracts.ts` | Repo client、Service、application 和测试替身使用同一个声明 |
| 跨层领域值和结果投影 | `packages/saas-server/src/modules/communications/schemas/notification.schema.ts` 的共享通知数据 schema，经 `packages/saas-server/src/modules/notifications/model/` 暴露给类型消费者 | 可复用的字段类型从 schema 派生一次；Repo 所需操作和原子意图由自己的 TypeScript interface 声明 |
| 公开 HTTP 通知投影 | `packages/saas-server/src/modules/communications/schemas/notification.schema.ts` 的共享 schema；`packages/saas-server/src/modules/api/schemas/notifications.schema.ts` 组合传输专属结构 | API 使用同一 row schema，Service 和 Repo 通过输出类型消费；不得另写字段相同的 `AdminNotification` interface |
| 收件人上限、请求窗口和保留期 | Notifications 的纯 `policy` 子模块 | Service 与 Repo 共享；不从 Service 实现加载它们 |
| 表和行类型、索引与关系 | `packages/saas-server/src/modules/notifications/storage/notification-schema.ts` | Repo 内部使用；表的 JSON 类型仅 type-import 领域契约 |
| 收件人 SQL 与可见性谓词 | `packages/saas-server/src/modules/notifications/repository` 私有实现 | 预览与发布复用同一个构造；列表、计数、已读复用同一可见性条件 |
| 成员资格业务规则 | `packages/saas-server/src/modules/teams/policy/membership.ts` 的 `isMembershipCurrentlyActive` | 纯 TypeScript 规则只有一个拥有者 |
| D1 原子查询中的成员资格映射 | `packages/saas-server/src/modules/teams/repository` 内的单一 SQL 谓词 | SQL 不可调用 TypeScript；抽取现有 `getActiveMembershipSql`，把它作为上述规则的存储执行映射，并用相同边界案例验证一致性 |

`policy` 只承载跨层确有消费者的纯值与规则。命令规范化、游标编码和 locale 选择仍留在 Notifications 私有业务实现。共享 Zod 字段结构和 Repo interface 不可混为一谈：前者定义需要 runtime 校验的数据形状，后者定义需要哪些可替换能力及效果。清理批大小、SQL 方言、SQL 错误识别等技术细节留在 Repo，不进入公共业务契约。

### 10.2 目标目录及现有文件如何处理

以下是 Notifications 试点的源码结构；原有领域内存储与请求 adapters 已移出。

```text
packages/saas-server/src/modules/notifications/
  index.ts                    导出 Service 工厂与原生类型
  contracts.ts                Service provided API 与 required dependencies
  model/
    README.md                 跨层领域值的唯一来源与消费者
    index.ts                  纯领域类型公开入口
    contracts.ts              从共享 schema 派生的值类型与必要原生值
  service.ts                  发布、幂等重放、恢复和管理行为
  inbox.ts                    个人收件箱、文案选择、游标行为
  rules.ts                    私有规范化、校验与游标工具
  repository.ts               存储异常转稳定领域失败
  policy/
    index.ts                  纯策略公共入口，只做具名导出
    rules.ts                  共享上限、窗口与保留期
  tests/                      使用 NotificationRepo 替身的业务测试

src/repo/
  README.md                   持久化实现层的入口与依赖方向
  notifications/
    README.md                 通知查询及原子写入的拥有者说明
    index.ts                  导出 createNotificationRepo
    contracts.ts              NotificationRepo 唯一接口
    client.ts                 从原 adapters/d1.ts 迁入的持久化实现
  identity/
    README.md                 已有身份事实存储的 Repo 实现说明
    index.ts                  公开已有身份事实读取的 Repo 工厂
    contracts.ts              从既有 AdminIdentityStore 迁入的唯一事实契约
    authority.ts              复用现有 findAuthority 查询与契约
  teams/
    README.md                 跨 Repo 消费的成员资格 SQL 所有者
    index.ts                  供持久化消费者使用的成员资格 SQL 入口
    membership.ts             从现有 utils 中抽出的共享 SQL 谓词

packages/saas-server/src/composition/communications/
  notifications.ts            创建同作用域 Repo、access 与 Service
  notifications-access.ts     cookie/bearer 和实时身份能力的接入适配
```

`policy` 是有真实 Service/Repo 消费者的公共子模块，不扩展为额外框架。Repo 根目录不导出一个携带全部领域 client 的万能对象；application 只构造本次操作需要的模块。

`packages/saas-server/src/modules/notifications/adapters/d1.ts` 迁入 `packages/saas-server/src/modules/notifications/repository/client.ts`，原工厂改为 `createNotificationRepo`，显式返回 `NotificationRepo`。不在新 client 内再创建原 Store，不留两套实现。`packages/saas-server/src/modules/notifications/index.ts` 移除存储工厂与请求 access 工厂的值导出；Repo 的工厂和 Repo contract 从 `packages/saas-server/src/modules/notifications/repository` 导出，供 application 装配以及 Service 的 type-only 依赖使用。

### 10.3 Access 中的查询也必须离开 domain

当前 `adapters/access.ts` 同时读取 bearer/cookie、调用管理员身份能力，并直接查询用户 `bannedAt`。它不能整体归入 Repo，因为“解析当前请求并进行授权”不是存储职责。处理方式是：

1. 请求适配迁到 application，继续实现唯一的 `NotificationAccess` 接口。个人 audience、实时管理员、scope、账号存在和封禁判断保持原有顺序和意义。
2. 用户状态 SQL 复用现有 `AdminIdentityStore.findAuthority` 事实读取能力；其查询会返回任意目标用户的 role/bannedAt，不等于授予管理员权限。将原事实接口迁到 `packages/saas-server/src/modules/identity/repository/contracts.ts`，演进为 `IdentityAuthorityRepo`；原管理员依赖改为 type-only 引用它，删除旧声明。D1 事实实现迁到 `packages/saas-server/src/modules/identity/repository/authority.ts`，管理员和个人 access 共用，不各写一份用户查询。
3. application 用同一作用域的 DB 构造通知 Repo 与身份事实 Repo，再将事实读取供给管理员身份服务和 access。需要事实的分支才读取，管理员分支不额外重复一次个人状态检查。缺失用户不能当作“未封禁”。

该辅助抽取只迁移既有身份事实接口、实现和必要装配，不展开 Identity 业务的整体改造，不新增等价的 `UserReader`。管理员服务仍拥有管理员资格与 scope 判定；身份 Repo 只返回当前事实。

通知候选 SQL 由 `packages/saas-server/src/modules/teams/repository` 拥有；当前身份的实时成员读取由 `packages/saas-server/src/composition/teams/membership.ts` 装配。Teams、Billing 和 Notifications 直接消费共享拥有者，不经 Vinext 转发，也不为通过 lint 在通知 Repo 复制条件。成员存活的纯业务 predicate 仍由 `packages/saas-server/src/modules/teams/policy/membership.ts` 拥有。D1 发布时必须用 SQL 在同一批次重验；纯函数与 SQL 是不同执行环境中的必要映射，不能一份调用另一份。增加共同边界例的纯规则/查询行为验证，防止两份语义漂移。

### 10.4 Repo 提供哪些能力

将现有 Store 的九项操作迁移为 `NotificationRepo` 的同一份声明，保留外部功能、结果和失败语义；内部写入返回值可以为显式失败分支调整：

| 能力 | 操作 | 必须保留的保证 |
| --- | --- | --- |
| 请求恢复与发布 | `findByRequest`、`publishAtomically` | 原键查找；提交时复核；发布与全部 receipts 同批完成；不确定结果可恢复 |
| 收件人预览 | `countRecipients` | 有界观察；超限为下界；不预留，不作为后续提交授权 |
| 管理读取 | `listPublications`、`inspectPublication` | 仅完整发布结果；稳定排序；不返回个人 receipts |
| 个人读取和已读 | `listInbox`、`countUnread`、`markRead` | 当前用户范围、发布/过期过滤；第一次 readAt 不被覆盖 |
| 保留清理 | `cleanupExpired` | 有界 sweep，先 receipts 后无依赖父记录 |

Service dependencies 中将 `store` 改为 `repo: NotificationRepo`，类型从 `@xsaas/saas-server/modules/notifications/repository/index.ts` 擦除导入。Factory 的返回类型直接引用这个接口，不使用 `ReturnType<typeof createNotificationRepo>` 反向定义领域契约。Repo 参数/结果不包含 DB record、query builder、SQL、cookie、principal 或完整 env。

Repo client 内直接实现查询与原子提交，复用当前 helper；Service 继续拥有规范化、同键不同内容判定、原请求重放、丢失响应恢复和公开结果投影。Repo 将唯一约束竞争等可预期存储结果映射到契约声明的结果分支；原始 SQL、Drizzle 和 provider 异常不得进入结果、ActionError 或日志。Service 把结果分支映射为稳定 `ActionError`。真正不可预期的 I/O 故障仍以失败传播，通知的 Service 恢复流程用原 request key 查询已提交事实；未找到已提交结果时再由领域边界转换成稳定临时失败。这样 Repo 不依赖页面/Action 错误呈现，既有幂等恢复顺序仍由 Service 拥有。

具体先收窄 `publishAtomically`：提交成功与可判定拒绝是不同的结果分支，拒绝 code 复用既有 `NotificationErrorCode` 的对应子集；传输结果不确定则保持失败路径。一个已存在的同键请求继续通过原键读取，再由 Service 判定重放或内容冲突，不能被 Repo 提前改写成普通唯一键错误。读取失败不能转成 `null` 或空数组。该结果契约与 Service 的处理必须一起修改，不扩展为全项目的泛型 Result 框架。

### 10.5 真实装配路径

```mermaid
flowchart TD
  Entry[现有 API / Action / RSC / Scheduler] --> App[application notifications]
  App --> Repo[createNotificationRepo]
  App --> Authority[身份事实 Repo]
  App --> Access[application access]
  Authority --> Access
  App --> Service[createNotificationService]
  Repo -. 以 NotificationRepo 注入 .-> Service
  Access -. 以 NotificationAccess 注入 .-> Service
  Repo --> D1[同作用域 D1 session]
  Authority --> D1
```

这个图表示构造与运行时供给；源码依赖方向仍按第 4 节。application 获取 DB 并选择 client，不编写通知 SQL、收件人条件或行映射。Service 只接收 `repo`、`access` 与 `now`。构造不查询数据库；每次操作按既有 guard 和恢复顺序进行 I/O，不在 Worker 的全局应用图中保留请求 client 或用户身份。

### 10.6 lint 作为试点的一部分设计

先复用已有 Oxlint 的 `importVisitor`、路径归一化和模块入口机制；现有 `module-contracts-declarations-only`、`module-index-exports-only` 继续生效，已有 `no-app-imports-in-core` 将 Repo 纳入核心实现范围。新增约束按源码角色判断，不通过变量恰好名为 `db` 或文件恰好名为 `service.ts` 猜测。

| 边界 | 应报错的依赖 | 合法依赖 |
| --- | --- | --- |
| 已迁移领域业务实现及声明 | DB、Drizzle、Repo 运行时实现、application、直接 binding 和请求上下文；包括 type-only DB 依赖 | 自有契约、Repo 的 type-only 接口、共享校验、纯模型和策略 |
| Repo 实现 | application、API/Action/RSC、请求身份读取、Service 根入口/实现及混合运行时 helper | 自有 Repo contract、DB/Drizzle、纯领域 model、type-only 值声明、明确公开的纯策略、Repo 内共享 SQL |
| application 装配/access | 表声明、Drizzle 查询构造与 SQL 语句 | 获取 DB 资源、Repo/Service 工厂、身份上下文和契约 |
| 业务模块公开入口 | 重新导出 Repo 工厂、DB 类型或请求 adapter | Service 工厂、所需原生类型 |
| 契约文件 | 方法实现、初始化副作用、DB/ORM 类型、由具体工厂 ReturnType 推导业务接口 | interface/type、schema 的 type-only 推导、必要协议字面量 |

Service 层禁止直接 DB 并不表示全仓任何文件都不能调用 `getDB`：资源入口 `src/db` 和 application 构造资源有明确责任；只有 Repo 承担已迁移路径中的应用查询。现有第三方存储集成与未迁移领域不因本轮设计宣称完成治理。

实现时应把归一化后的本地路径和外部包来源用于检查，覆盖静态 import、re-export、字面量动态 import、TS import type，并对受控核心中的不可分析动态加载给出明确诊断。D1 全局资源类型也不能通过无 import 的参数声明流入业务契约；不能只检查 `getDB` 的 import。

当前模块入口规则需要支持明确公共子模块：目标路径归属最具体的已选模块，例如 `lib/notifications/model` 与 `lib/notifications/policy`；不能先被父模块规则误判为私有 deep import。这应扩展既有规则，不新增一套平行模块登记与解析器。该选择来自真实公共模块入口，其他私有文件仍不可越界。

直接 AST lint 不证明完整传递依赖或所有资源访问。以“共享 helper 偷带 DB”“Repo 从业务根 barrel 加载 Service”“type-only 引用 DB”“相对路径绕开 alias”等案例检验边界，并扩展现有 Vinext browser probe，确认纯类型擦除、Repo 运行时不会进入浏览器。行为原子性仍由 D1 集成验证。

### 10.7 完整迁移与验收顺序

1. 归并原生契约、消除命令字段重复、建立最小纯策略入口；明确九项 Repo 操作的保证。
2. 将通知持久化 client、已有身份事实查询和成员 SQL 单源实现移到 Repo；更新必要的真实调用者。
3. 迁移请求 access 与 application 装配，Service 注入 `repo`；删除旧 Store、adapter 和旧工厂入口。
4. 更新 Service 替身、真实 D1 测试和模块边界测试的引用；测试应保持原有行为预期，不只检查新文件名或 mock 调用次数。
5. 在试点角色上启用 lint，验证合法依赖与各类越界样例；确认剩余旧路径没有生产引用，再评审推广。

首个试点的完成标准包括：发布/幂等/恢复、个人收件箱、预览和清理都通过同一 Repo 契约；生产路径无领域 DB/ORM 引用；构造无 I/O；旧实现无残留；现有功能和 D1 原子性行为通过必要验证。仅移动 `d1.ts` 或得到 lint 通过，均不足以宣称试点完成。

## 11. 方案验收与本次研究边界

建议实施后的验收使用三类证据：纯规则/Service 的语义测试、真实 D1 的存储行为集成测试，以及现有架构规则的依赖检查。重点案例包括同键重复/不同参数、版本竞争、容量临界、条件更新零行、批量失败整体回滚、提交成功但响应丢失后的恢复，以及跨租户查询范围。列表查询按需要验证真实结果和访问成本，沿用已有 Teams 查询治理方式，不统一给所有查询设置分数。

Notifications 试点证据保留在 [试点任务](../../.controller/engineering-governance/tasks/notification-repo.md)；本轮推广证据与剩余边界由 [推广任务](../../.controller/engineering-governance/tasks/repository-rollout.md) 维护。分层规则已覆盖迁移领域及各 Repo 的公开入口；检查 Repo 工厂类型推导，不误禁纯函数的 ReturnType。原生协议的资源桥接留在 Repo/application 构造边界。没有修改表结构、引入依赖或另建生成框架；本轮只做定向检查，不声明完整构建、全仓类型或全仓审计通过。

### 调研来源

- Martin Fowler：[Repository](https://martinfowler.com/eaaCatalog/repository.html)、[Data Mapper](https://martinfowler.com/eaaCatalog/dataMapper.html)。前者解释集中查询与领域访问，后者解释领域与存储表示的独立性；本项目采用函数式契约，不照搬类模型。
- Cloudflare：[D1 Database / batch / session](https://developers.cloudflare.com/d1/worker-api/d1-database/)、[Read replication](https://developers.cloudflare.com/d1/best-practices/read-replication/)。作为原子性和会话一致性的主要平台依据。
- Drizzle：[Zod integration](https://orm.drizzle.team/docs/zod)。并结合已安装 rc.4 的导出和 D1 driver 核对。其[通用 batch 页面](https://orm.drizzle.team/docs/batch-api)本次读取以 Neon 示例为主，不将该页面当作 D1 交互式事务支持证据。
- Microsoft：[CQRS pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/cqrs)。采用按需读写模型分离，不引入独立读库或 event sourcing。

首轮调研的检查：`pnpm run docs:check` 通过（140 份文档、2433 个本地链接、0 个缺失目标）；当时的 `pnpx fallow audit` 在 180 秒后退出 124，未完成。此次按用户要求不运行 audit，也未运行代码测试或构建。修订后 `pnpm run docs:check` 再次通过（161 份文档、2753 个本地链接、0 个缺失目标），`git diff --check` 通过。
