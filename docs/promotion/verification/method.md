# Promotion 验证方法

> [目录入口](README.md) · [文档地图](../../README.md)

本目录管理业务场景与验证证据。配置方法仍以[七份玩法手册](../playbooks/README.md)为准，原生契约和职责见[当前架构](../architecture.md)。[场景目录](./scenarios.md)保留PB-*编号、参与角色、准备数据、步骤和预期；测试标题引用同一编号。测试可作为开发Agent的可运行示例，但源码存在不等于执行通过。

长期未收敛或同类失败反复时，先按[系统与契约排查指引](../../development/systematic-troubleshooting.md)分析；本体系已观察到的职责、迁移fixture、版本归属和验证成本问题见[系统排查判断](../architecture.md#系统性排查原因与验证流程)。领域负责人分析完整链路，只有设计分析留下的运行事实缺口才安排对应验证。

先定位流程实际停点，按[跨域完成语义](../architecture.md#跨域完成的不同含义)决定下一步，避免重跑整条购买或注册流程：

| 已有事实 | 下一步及停止点 |
| --- | --- |
| 活动发布成功，但正常入口始终not_eligible | 核对该玩法的条件与可信事实供给；缺事实先修接口，不加名额、不放宽谓词 |
| resource unknown或busy | 核对原operation/key、lease与provider查询覆盖；无充分证据不得换key重建 |
| 远端Session存在，本地关联缺失 | 使用原生staff核对/恢复原链接；linked不表示paid或到账 |
| monetary snapshot已有，coverage fact没有 | 检查原签名事件、时间及关联proof；GET或余额读取不能补造付款事实 |
| 返利coverage_pending或waiting | 读取原coverage、paidAt与due；本轮调度返回不等于到期或已推进该买家 |
| Claim已有，Reward pending/blocked | 核对原window、attempt与原因；永久hold/review不能靠反复retry解除 |
| Reward succeeded，但当前余额为零 | 查原Grant/Bucket的expiry、消费和冲正；不以交付状态推断当前可用量 |
| commit已有原结果，collector不可用 | 先由可信owner读取原operation/receipt并保留原命令身份；精确终态重放的改进见架构，不重新执行业务 |

## 状态驱动的单测审查

| 领域 | 模型和覆盖记录 | 主要不变量 |
| --- | --- | --- |
| 促销与参与 | [活动、领取、邀请、新人及打卡](./promotion.md) | 发布版本不可变；重复来源不新增承诺；现金折扣与积分领取共享活动总数；每期与总数分别限制 |
| 权益 | [计划、发放、恢复、撤回](./entitlements.md) | 每个reward/occurrence/受益方对应原始来源；恢复不改有效期；退款不得扣其他来源 |
| 支付 | [Stripe资源、结账、支付事实、返利](./payments.md) | 外部未知结果不等于失败；原provider key恢复；真实支付与预期折扣分开；金额不明不猜测 |
| 计费 | [资产、消费、预留、结算、到期](./billing.md) | 非负整数；预留/消费/退回守恒；独立批次到期；终态不可再次结算 |
| 权限 | [角色、scope、audience及live权限](./permissions.md) | 凭据scope只收窄权限；个人与团队边界明确；独立admin合同；客户只见自身结果 |
| 浏览器 | [管理员到客户的真实操作](./browser.md) | UI反馈、持久状态和账本结果一致；不同角色独立身份 |

审查以原生状态和规则为依据，每个领域记录`状态 × 事件 → 守卫、下一状态、持久变更、效果、重复/拒绝行为`。测试从迁移表生成参数化用例，并额外覆盖有意义的事件序列。判断完成度时分别核对合法迁移、拒绝迁移、守卫边界、终态、重放、恢复和并发；测试数量与行覆盖率只是辅助信息。

优先序列包括：重复请求、同key变参、重复/乱序事件、事实更新后受理、回复丢失后原身份恢复、两worker恢复、暂停/结束后既有承诺、过期前后、首次验证开关、退款后不可重新发放。实际D1条件写入与外部效果不可仅凭纯模型或内存mock宣布正确。

## 场景与验证层

每个完整场景包含以下关联：

```mermaid
flowchart LR
  Manual[玩法与固定场景编号] --> Setup[目录版本、价格、角色及配置]
  Setup --> Admin[管理员操作]
  Admin --> Use[客户使用]
  Use --> Receipt[Claim / Reward / Purchase / Payment事实]
  Receipt --> Assets[Fulfillment / Grant / Bucket]
  Assets --> Ledger[Event / Ledger / Usage]
  Ledger --> Read[客户与后台查询]
  Read --> UI[浏览器反馈]
```

场景中的每一步声明预期结果和适用的验证层。没有UI的受信系统恢复不需要人为附加页面，但应有原始receipt、持久状态和效果证据；需要后台操作的步骤必须由浏览器实际操作，不能用seed冒充。

| 层 | 验证内容 | 不能据此声称 |
| --- | --- | --- |
| 单元/状态模型 | 决策、状态迁移、边界和事件轨迹 | D1原子性、真实provider、完整UI已通过 |
| D1服务集成 | 真实条件写入、并发、身份与关联账本 | HTTP/SDK序列化及浏览器已验证 |
| 生成Client→注册API | public/admin SDK输入输出、真实权限、业务服务和D1 | 管理员已在页面完成操作 |
| Playwright E2E | 真实后台和客户动作、页面结果、独立D1关联 | 未访问的Stripe live/test账户已验收 |
| Stripe受控provider适配 | 安装SDK的实际参数、固定模拟传输和未知结果恢复 | 已在Stripe账户完成端到端支付 |
| 已核验Stripe Sandbox | 真实Coupon/促销码、实际结账、订阅与一次购买、原始事件及本地权益关联 | 创建Session不等于付款；真实event本地重放不等于实际webhook投递；test通过不等于live验收 |

Client声明源为当前Zod/oRPC合同，经统一OpenAPI生成`packages/sdk`和独立`packages/admin-sdk`。集成示例注入fetch进入真实`apiApp`/`adminApiApp`，保留认证、校验、业务和D1；不mock掉Client函数。Stripe外部传输可受控替换，内部资产/返利链仍使用真实服务。

## 关联断言

一条领取至少核对`campaignId/revision → claimId → rewardId/occurrence → Billing sourceId → fulfillmentId → grantId → bucketId → eventId/ledger`。付费链额外核对账户/模式、canonical payment、buyer与冻结referrer/target、实际订单折扣及累计退款证据。接口中的用户脱敏结果与管理员/数据库的原始身份分别验证，不能把内部字段透给客户来方便断言。

积分批次须满足：

```text
grant.amount = available + held + consumed + expired + reversed
各分量均为非负安全整数
bucket分量 = 该bucket全部ledger对应delta之和
重复同来源/同操作不会新增grant、fulfillment、消费或退回
```

余额查询按当前时间排除已过期批次；查询本身不必把历史bucket改写成expired分量。场景需同时证明到期后可用余额为零、继续消费被拒绝、历史账本仍守恒，不能要求只读接口产生虚构过期流水。

时间同时检查活动受理窗口、Enrollment原始付款截止、有限周期锚点、每次承诺窗口及Catalog实际资产到期；它们互不替代。记录同一时钟下的边界，使用真实UTC毫秒或原生日期规则，不靠等待真实天数，也不重新计算已有承诺的起点。

## 当前可运行入口

| 场景 | 代码 | 关键关联检查 |
| --- | --- | --- |
| PB-COMBINED-02 | [promotion-scenarios.test.ts](../../../tests/integration/promotion-scenarios.test.ts) | Admin SDK创建/发布/活动状态和码批次；Customer SDK打卡+兑换+重放；Admin SDK原奖励到账；共享claim总数、独立有效期、真实消费与到期、bucket/ledger守恒、他人查询为空 |
| PB-WELCOME-01 / PB-WELCOME-02 | [promotion-scenarios.test.ts](../../../tests/integration/promotion-scenarios.test.ts) | Admin SDK配置七期权益；无邀请新账号真实验证/Enrollment/Core；七期原始due与expiry边界、原source/grant/bucket/账本；延迟重放不复活、无第八份；Customer SDK进度7 |
| 兑换与权限基础回归 | [promotion-api.test.ts](../../../tests/integration/promotion-api.test.ts) | 注册API、原奖励幂等到账、收款关闭仍可查询本地权益、账户scope/audience/live成员边界 |

其他领域与浏览器用例由对应覆盖记录和场景目录登记。目录不存在测试绑定或尚未运行的项目保持缺口，不以其他领域的通过结果代替。

## 执行与证据

```sh
pnpm run test:unit <所属状态模型测试文件>
pnpm run test:integration tests/integration/promotion-scenarios.test.ts
FEATURE_PROMOTION_ADMISSIONS_ENABLED=false pnpm run test:e2e
FEATURE_PROMOTION_ADMISSIONS_ENABLED=true pnpm run test:e2e tests/e2e/promotion-workflows.test.ts --fileParallelism=false --maxWorkers=1
```

命令沿用仓库运行器和隔离环境；集成测试在测试D1应用fixture迁移，不操作共享开发/远程数据库。E2E runner仅在调用环境显式设置时将原生Promotion开关传给本地Worker；未设置保持默认。完整玩法接受须使用true，disabled fallback或条件skip不构成主路径通过。总控在独立固定源码候选上统一运行lint、typecheck、unit、integration、Vinext、E2E和fallow；E2E会自行构建。开发中仅运行变更相关小单测，避免多个Agent争用构建和数据库运行资源。

欢迎活动按注册/验证窗口生效，没有测试专属邮箱白名单；与其他signup文件共用服务端时，其他新账号可能合法进入活动。后台到客户的玩法文件应单独启动preview执行并重置其D1，文件/worker并发设为1，完成后再运行其他E2E。唯一名称和finally结束活动仍须保留；它们不能代替服务端场景隔离。

[CI](../../../.github/workflows/deploy.yml)的E2E job按相同方式先完整关闭轮、再单文件启用轮，使主玩法不会因默认关闭而长期跳过。两次运行使用同一源码；是否复用构建以runner实际日志为准。

接受记录需保留源码/候选身份、精确命令、开始结束结果、通过/失败/条件跳过、日志位置及环境范围。状态分别为：已审查、已补源码、已执行通过、失败待修、未执行、不适用；矩阵声明不是执行证据。真实provider和浏览器结果独立记录。

