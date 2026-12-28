---
schema: document
status: active
description: 权益兑换码的批次生成、运营查询、停用与可信领取接入。
links: [../README.md, ../../../.controller/promotion/tasks/core-codes.md]
---

# 权益兑换码

> [文档地图](../../README.md) · [领域入口](README.md)

本模块实现本地权益包兑换码，面向已发布活动的 `redeem_package` 规则。码不对应 Stripe Promotion Code；权益实际发放沿 Promotion Claim/Reward 和 Billing 履约。原生声明见 [codes/contracts.ts](../../../packages/saas-server/src/modules/promotion/codes/contracts.ts)，运行入口见 [codes/service.ts](../../../packages/saas-server/src/modules/promotion/codes/service.ts)，输入边界见 [schemas/promotion/code.ts](../../../packages/saas-server/src/modules/promotion/schemas/code.ts)。

当前已实现生成、批次与单码读取、分页导出、批次与单码停用，以及用户预览/兑换适配。真实 D1 并发、完整后台/用户/API 路径由 integration 窗口验证；本子任务只运行纯策略和输入边界单测，没有生成或应用迁移。

## 职责与持久身份

```mermaid
flowchart LR
  A[已授权后台适配器] -->|生成 / 查询 / 停用| C[PromotionCodesService]
  U[已认证用户适配器] -->|code + requestKey + 可信 actor| C
  C -->|批次与码持久化| D[(D1)]
  C -->|preview / claim + codeId| Q[PromotionClaimsService]
  Q -->|原子准入 + Claim / Reward| D
  D -->|持久 Reward| B[Billing 履约]
```

一个批次属于一个活动和稳定规则键，包含 `count` 个码；每个码只属于一个批次。批次和码的参数在生成后不编辑，只能停用。码不固定活动 revision；新的兑换按当前已发布规则决定奖励，已提交 Claim 保留原始活动版本和 Reward。

`createPromotionCodesService({ database?, claims? })` 接受原始 `D1Database` 和可选核心 `preview/claim` 服务。每次存储操作使用 `first-primary` 会话。默认 claims 读取 Promotion 准入开关，部署默认关闭；既有回执与历史读取不依赖新准入开关。后台授权、已验证状态、停用账号状态及个人 workspace 由可信调用方解析，不接收浏览器提供的 actor 或 target。

## 生成与运营

先发布含有奖励包的 `redeem_package` 规则，再创建批次。可在活动暂停或尚未开始时备码；兑换资格仍由核心检查活动状态和时间。批次创建使用一组 D1 batch 原子写入批次及全部码，单条码写入的参数量受限；任何插入失败都会使整批回滚。随机码复用仓库随机 token 工具，使用区分大小写的 24 字符随机值。

以下为完整生成命令，活动和规则必须已存在，起止时间取其发布条款：

```ts
const command = {
  requestKey: "channel-issuance-0001",
  campaignId: publishedCampaign.campaignId,
  ruleKey: "package-redemption",
  label: "渠道试用礼包",
  count: 20,
  batchMaximumClaims: 15,
  maximumClaims: 1,
  maximumUserClaims: 1,
  startsAt: publishedCampaign.startsAt,
  endsAt: publishedCampaign.endsAt,
};
// staffUserId由已授权适配器解析；提交前持久保存完整command。
const issued = await codes.createBatch({ actorUserId: staffUserId, command });
```

| 字段 | 真实含义与边界 |
| --- | --- |
| `requestKey` | 同一staff账号的一次发码意图，1–128字符，区分大小写、不清理空白；未知结果继续原键 |
| `count` | 生成码数量，整数 1–100，不是可兑换次数 |
| `batchMaximumClaims` | 本批所有码累计 Claim 上限；持久批次字段为 `maximumClaims` |
| `maximumClaims` | 每个码累计 Claim 上限，正安全整数 |
| `maximumUserClaims` | 每人使用同一码的 Claim 上限，正安全整数且不超过单码总上限 |
| `label` | 运营自定义标签，去除首尾空白后 1–200 字符 |
| `startsAt` / `endsAt` | UTC 毫秒；窗口包含开始、排除结束，且必须落在当前发布活动窗口内 |
| `now` | 仅可信测试/时钟适配器可选传入；浏览器表单和机器请求需省略此字段 |

示例会生成 20 个一次性码，整批最多兑换 15 次。活动本身的次数和预算限制仍生效。`maximumClaims` 等字段表示上限，不是余额；已经接受的 Claim 占用次数，不因奖励尚未到账或停用而释放。

`getBatch`、`getCode` 使用各自 ID 读取。`listBatches({ campaignId?, page?, issuance?: { actorUserId, requestKey } })` 和 `listCodes({ campaignId?, batchId?, page? })` 提供有界游标分页，可供后台逐页导出。`page` 支持 `limit` 1–100 与返回的 `cursor`；按创建时间、ID 倒序排列，续页时保持过滤条件不变。无效查询参数抛出校验错误；写入/兑换的领域拒绝返回 `PromotionResult`。

`disableCode` 写入单码 `disabledAt`；`disableBatch` 写入批次 `disabledAt`，核心准入据此阻止全部成员码。批次停用不会逐个改写码的 `disabledAt`，展示生效状态时应同时查看批次。重复停用保留首次时间，查询和历史 Claim 保留。发码身份由本安装、固定操作、可信staff账号和requestKey确定。同键同规范化参数返回原批次及全部原码的当前停用标记；同键变参对已提交批次返回request_conflict，缺失或不一致收据返回not_ready，不生成替代批次。返回未知时，原样显式重放或用issuance精确读取（不得带cursor，最多一批、nextCursor=null），再按batchId读取全部码。空查询不证明没有提交。

确切原生前置拒绝只表示该次调用未发码；管理员可沿同一key显式修正参数，保留原body和更正提案。旧在途提案仍可能先提交，需核对实际赢家及条款差异；未知、授权失败和不完整收据不能授权换键。完整恢复流程与证据分层见[后台适配](../surfaces.md#d4发码恢复的有限状态与证据)。

当前D4为已审查的私有SOURCE，尚待统一迁移、生成Client、真实D1和浏览器执行；上述契约不能作为运行通过记录。

## 用户预览、兑换与恢复

用户输入码先执行有界校验与首尾空白清理，保留大小写。`preview({ actor, code })` 返回核心 `PromotionDecision` 或稳定领域拒绝，不占用名额。`redeem({ actor, code, requestKey })` 返回持久 Claim/Reward 回执；Reward 待履约不等于权益已到账。

一次兑换的 `requestKey` 为 1–128 字符。源身份由服务端解析出的随机 `codeId` 和原始请求键组成；受益者固定为可信 actor 的个人空间。回执丢失后重传相同码和请求键，核心返回原回执，即使此后活动/批次/码被停用或已过期。相同请求键改用另一码会得到 `request_conflict`。新的请求键代表新的领取尝试，由各级次数上限裁决，不能用换键绕过单码、个人或批次上限。

核心服务是运行时规则的唯一所有者：在 Claim 条件插入中重新读取码与批次状态、码窗口、单码累计次数、单码个人次数、批次跨码总次数，以及活动次数/预算；Claim 和所有 Reward 在同一 D1 batch 中落库。Codes 模块不先做一个可漂移的配额预留，也不直接发 Billing 权益。

常见拒绝包括 `not_found`、`invalid_input`、`not_eligible`、`disabled`、`unverified`、`suspended`、`not_active`、`not_started`、`ended`、`limit_reached`、`budget_exhausted` 和 `request_conflict`。调用方按核心错误码本地化文案，存储异常保持异常，不能显示为“码不存在”或“没有资格”。

## 验证与交接

定向命令 `pnpm exec vitest run --config vitest.unit.config.ts packages/saas-server/src/modules/promotion/codes/policy.test.ts` 已通过 9 项测试：生成数量/次数边界、只允许已发布兑换规则、码窗口包含关系、码规范化、禁止浏览器身份与时钟字段、JSON Schema 可表达性、个人受益者固定、原请求重试与新请求区分、特殊字符请求键的源身份长度。

尚需 integration 在真实 D1 执行：100 码生成与失败整批回滚；同码最后名额竞争；同批不同码最后名额竞争；个人码次数限制；活动/码/批次停用后的原请求回放；窗口边界；分页同时间戳无遗漏；失败准入不产生 Reward。核心 schema、原子 Claim 条件和总 schema 接线由 core/integration 所有；后台、用户及 API/MCP 适配由 surfaces 所有。本子任务未运行全局 lint/typecheck/unit/integration/build/E2E/fallow。
