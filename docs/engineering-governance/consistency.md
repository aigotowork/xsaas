---
schema: document
description: 生成漂移、遗漏集合与本地验证入口的设计
---

# 生成一致性与遗漏检查

> [文档地图](../README.md) · [领域入口](README.md)

HTTP/Server Action 整体迁移的原则、当前支持边界与拟补检查见
[统一契约迁移指引](../development/contract-driven-migration.md)。当前 `check:clients` 还会先运行
`packages/tooling/src/codegen/generate-server-actions.mjs --check`，检查明确选择的 Action 域；产物一致不等于已证明域选择完整或安全。

## governance/generated-clients

- 原因：修改契约后旧客户端仍可能互相兼容并通过编译，必须单独拦住源与派生物漂移。
- 原理：使用固定版本生成器在临时目录生成 public/admin 消费者树，逐文件比较当前内容。
- 覆盖：现有 SDK、CLI、OpenAPI 和生成文档；品牌/endpoint 等配置也是生成输入。
- 限制：不证明业务语义或任意外部消费者兼容；生成内容一致与消费者测试通过是不同事实。
- 修复：审查契约/模板/配置后显式运行 `generate:clients`，审查 diff 并构建测试消费者。
- 例外：检查不静默重写仓库、不以未跟踪文件或脏工作区的 git diff 代替产物比较；没有跳过某个 surface 的默认例外。
- 验证：`check:clients`、`build:clients`、`test:clients`；本轮实际漂移与独立消费者结果见[验收记录](../../.controller/engineering-governance/verification/README.md)。
- 移除：仓库不再保存派生源码且所有分发消费者从同一源契约构建，并验证独立分发流程后，才移除对应比较。

原因：oRPC 契约修改后，旧 SDK/CLI 仍可能互相兼容并通过类型检查。权威产线是当前 contracts → OpenAPI envelope → public/admin SDK 与 CLI；不得手改生成消费者。

原理：`packages/tooling/src/codegen/generate-api-clients.mjs --check` 在临时目录生成完整产物树，与仓库生成内容逐项比较，发现不同、缺失或过期文件时报错。临时目录在 finally 中清理，检查不重写已提交消费者。`generate:clients` 才执行显式更新。

适用：public/admin 两个 surface、SDK 源码、CLI 元数据与生成文档。检查固定生成器版本，保留品牌、package 名、endpoint 等真实配置输入。部署工作流已经执行 `check:clients`、`build:clients`、`test:clients`；本地入口应复用。

边界：生成一致不证明服务实现遵守业务语义，也不证明所有独立消费者兼容；生成器、模板和配置变化同样可能造成漂移。应测试比较器能拒绝新增/删除/修改的生成文件，不能只依赖 git diff，因为未跟踪文件或脏工作区会改变结果。

修复：先审查契约和配置，再运行 `pnpm run generate:clients`，检查产物 diff，构建并测试消费者。发布检查失败时直接说明漂移，不在检查流程中静默更新源码。

移除条件：所有消费者改为构建时从同一契约生成且仓库不再保存派生源码，并验证独立分发流程后，才可移除对应漂移比较。

## 自动发现与集合完整性

| 对象 | 应维持的不变量 | 已有依据/后续范围 |
| --- | --- | --- |
| locale 目录 | 各 locale 的键、占位符、ICU 与非空值满足当前策略 | `packages/i18n/src/messages.test.ts` |
| 配置示例 | 共享定义与 `apps/starter/host/.env.example` 一致 | `config:check` |
| 请求 schema | 声明的 public/admin 输入自动纳入现有字符串/数组上限检查 | `packages/saas-server/src/contracts/schemas/bounded-strings.test.ts`；从原生契约发现，不再手工登记 API schema |
| API 策略 | 每个 operation 有 scope/audience 且有限例外精确匹配 | 现有 contract 和 API policy tests |
| 公开路由 | 页面发现集合和公共路由声明一致 | `apps/starter/config/constants/public-site/public-routes.test.ts`；覆盖默认 `page.tsx`/`.ts`/`.jsx`/`.js`，真实文件验证新增遗漏和陈旧声明 |
| 错误码 | machine code、可行动详情和各 locale 文档完整 | 现有 API error tests；不能翻译机器响应 |
| 新规则 | 已注册项目规则有目的、机制、边界、修复、例外、证据及移除依据 | 本轮新增文档一致性检查 |
| 数据库变更 | schema、快照与迁移链相符，危险重建可见 | 遵循 `docs/data/migrations.md`，不自动生成并应用迁移 |

新增对象应自动进入检查集合。手工列出每个 schema 或 endpoint 的检查名单无法阻止新对象遗漏。自动发现也要测试非空与拒绝非法样例，防止扫描失效仍报成功。

## governance/static-public-route-discovery

- 原因：既有静态公开页 walker 只收集 `page.tsx`，而当前 Vinext 默认也路由 `page.ts`、`page.jsx`、`page.js`；新增此类页面可能绕过 `STATIC_PUBLIC_ROUTES` 完整性检查，遗漏 sitemap、Markdown 和 llms.txt 的共享声明。
- 原理：复用 `apps/starter/config/constants/public-site/public-routes.test.ts` 的目录遍历，以 `^page\.(?:tsx?|jsx?)$` 匹配当前默认文件形态；URL 目录组透明，保留原有动态段与独立路由族排除。当前仓库与真实文件 fixture 调用同一集合断言，要求发现非空、页面无漏声明、声明无已删除页面。
- 覆盖：locale 根目录及新路由组下的四种默认扩展名；嵌套路由组；新增文件遗漏与删除文件后的陈旧声明。临时树先通过基线检查，再写入真实 page 文件验证拒绝，补声明后恢复通过；删除场景同样验证移除陈旧声明后的恢复。
- 限制：这是静态普通页面的文件集合检查，不执行页面、不证明缓存/SEO 内容或实际 sitemap 输出；不新增对私有目录、并行槽、拦截路由等完整框架语义的支持。当前项目未覆盖 `pageExtensions`；若将来配置自定义扩展名（包括 MDX），必须同步调整发现依据与实际文件样例。非本地化 segment 的既有 `page.tsx`/`route.ts` 扩展名缺口本轮未改。
- 修复：新增页面时更新 `STATIC_PUBLIC_ROUTES` 的原生声明；删除页面时清理陈旧声明。新增框架形态先核对实际安装的 router 支持，再更新现有发现逻辑与拒绝/接受样例，不再手工登记一份待扫描页面清单。
- 例外：沿用 `(app)`、`(auth)`、`blog`、`docs` 和动态目录段的排除；前两者不是静态公开展示页，后两者各有路由族来源。`layout.tsx`、`route.ts`、测试/备份文件及未配置的 `.mdx` 不是本检查的页面。fixture 只位于系统 tmp 的 `xsaas-public-routes-*` 目录，逐例清理，不写产品树、不 mock 发现结果。
- 验证：`pnpm exec vitest run --config vitest.unit.config.ts apps/starter/config/constants/public-site/public-routes.test.ts src/i18n/localized-paths.test.ts`，18/18 通过。修复前新增真实文件样例中 `.ts`/`.jsx`/`.js` 均因“未抛出遗漏诊断”失败；安装的 Vinext 1.3.0 原生 `appRouter` 在独立临时树实际发现四种 page 扩展名。完整执行记录与聚焦 lint 见[本次任务](../../.controller/engineering-governance/enforcement/tasks/omission-discovery.md)；不据此声称全仓检查通过。
- 移除：只有替代检查能从同一真实页面来源发现全部受支持文件形态、双向校验原生声明、保留非空和真实新增/删除拒绝证据时才替换。仅类型约束、手工页面列表或构建成功不能替代集合完整性检查。

## governance/bounded-api-inputs

- 原因：手工 import 和登记请求 schema 会在新 API 增加时被遗漏；旧检查即使全部通过，也可能没检查新 operation。
- 原理：Vitest/Vite 自动加载 `packages/saas-server/src/contracts/public/` 和 `packages/saas-server/src/contracts/admin/` 的非测试声明模块，用安装的 oRPC `isContractProcedure` 识别真实 procedure，仅将其 `~orpc.inputSchema` 交给既有 Zod graph walker。重复导出按对象身份去重。
- 覆盖：两套 surface 的嵌套、未挂载及 feature flag 未启用的声明；当前 forms/actions、CMS 参数、队列输入继续使用原有检查范围。公共与管理集合都必须非空，缺失或非 Zod 的 procedure 输入会明确失败。
- 限制：这不是任意 TypeScript 值的数据流分析；contracts 目录之外的非契约入口不会自动变为 API。复用 walker 已有 Zod string/array 和包装组合支持，不据此证明任意 `unknown`、自定义 transform/lazy 或整包请求字节数有界。字段最大值不证明领域限额合理。
- 修复：把 API 请求在所属原生 contract 中声明，复用 `fields.ts`/领域最大值并使所有嵌套字符串和数组有界；新增边界形态先扩展 walker 的真实拒绝样例。无需再为 API 请求修改手工登记对象。
- 例外：响应 schema 不是外部输入，不纳入此检查；声明目录中的 test/spec 与 `.d.ts` 不作为运行时输入来源。汇总 index 同样发现但按对象身份去重，避免新目录只在 index 声明 operation 时漏检。未注册 handler 或关闭 feature 不豁免已经声明的 operation。
- 验证：`pnpm exec vitest run --config vitest.unit.config.ts packages/saas-server/src/contracts/schemas/bounded-strings.test.ts`；样例覆盖新增嵌套非法请求、响应排除、重复导出、缺失及非 Zod 输入拒绝，并在实际两套声明集合上执行长度检查。实际结果见[输入发现任务](../../.controller/engineering-governance/tasks/input-discovery.md)。
- 移除：只有替代机制能自动发现同一组 operation 的原始输入、保持关闭 feature 覆盖和独立拒绝样例时才替换；仅新增类型约束、手写清单或对输出 schema 的检查不足以替代。

采用已安装 oRPC 1.16.1 的[原生契约能力](https://orpc.dev/docs/contract-first/define-contract)，未引入依赖或平行 schema registry。精确字段以安装包公开类型和当前 contract builders 为准。

## 本地入口

`verify:fast` 作为完成小步修改后的确定性反馈入口；`verify` 在它基础上组合完整一致性、单元与客户端检查。命令的实际顺序以 `package.json` 为准，本文只描述职责。涉及路由、鉴权、bindings、SQL 条件等变更仍按根 AGENTS.md 增加对应 integration、E2E 与构建，不以一个通用命令宣称覆盖所有变更类型。

检查只报告诊断和退出状态；修复/生成另有显式命令。检查失败时让调用方看到原始原因，不能以打印“通过”或忽略非零退出继续执行。本地与交付复用同一脚本，不在本轮新增另一套 CI。
