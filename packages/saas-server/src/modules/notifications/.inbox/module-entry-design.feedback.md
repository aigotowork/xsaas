---
schema: document
description: Notifications 按真实调用角色划分入口的设计反馈
---

# 公开入口角色与内部 helper 归属

来源：[工程治理模块设计](../../../../../../docs/engineering-governance/module-design.md)，本次仅研究，不修改 Notifications。

当前 `index.ts` 同时导出用户收件箱、admin 发布/查询、Feedback 专用 publisher 与 scheduler cleanup；四类真实消费者都经过同一个入口。`inbox.ts` 又为共享身份、解析和 cursor helper 导入 `service.ts`。只拆根 re-export 不能得到相应的内部依赖边界。

推荐作为后续试点，用户明确先保持一个 Notifications 模块：同一 contracts 中分组声明当前用户、live-admin、固定 Feedback 来源和 maintenance 的能力，必要时才提取 admin.contracts.ts 等语义文件；统一从根 index 提供约定内容，不为每个角色创建 index/contracts/factory 目录。access/cursor 等 helper 先在模块内理清职责，无需升格为公开模块。

确需实例时通过工厂创建，应用提供依赖并按请求/任务作用域组合；公开 client 不夹带私有能力。保持现有身份检查、原始 contact/request 绑定、幂等与保留期语义；先由拥有者确认精确导出与迁移表，再实现。未实施方案不构成当前违规，不要求增加 RPC、DI 容器或新的消息链路。更大的拆分需有实际依赖/加载/生命周期证据。

## 2026-11-02：工厂与依赖倒置实施

用户已明确授权将 Notifications 改造成架构范例。实现保留一个领域模块，在同一契约中提供 administration/inbox/publisher/maintenance 能力；`ports.ts` 定义存储与身份要求，服务工厂接收显式时钟。D1/session 适配器通过应用 runtime 组装；Feedback 联系工厂接收发布接口，原固定实例移除。纯 cursor/输入校验归 `rules.ts`，不再由 inbox 反向依赖 admin/service helper。

本轮保留同步原子发布及现有授权、幂等、固定 contact 绑定和保留期保证，不扩展产品能力或数据库结构。[当前结构](../README.md)、[核心实现](../service.ts)、[应用组装](../../../composition/communications/notifications.ts)是恢复入口。2026-11-02 本轮检查：

- `pnpm run test:unit src/lib/notifications tools/lint/oxlint/architecture/modules`：4 文件、97 项通过，含新增 7 项注入服务测试与真实 Vinext browser-boundary probe。
- `pnpm run test:integration tests/integration/notifications.test.ts tests/integration/feedback-flow.test.ts --maxWorkers=1`：2 文件、45 项通过；真实 D1 的 1,000 接收人边界、原子回滚、幂等、成员规则、个人收件状态和 Feedback 丢响应恢复保持成立。
- `pnpm run lint`：通过；仓库现有 Storybook/CSS warnings 保留。
- 全量 `pnpm run test:unit`：507 文件/5,863 项通过、24 跳过；无关 `customer-key-workbench.test.tsx` 的 en 场景 5 秒超时，未修改其断言或超时。
- `pnpm run typecheck` 初次全量结果仅余 `governance-query-invitations.test.ts` 的 6 个 nullable fixture email 错误；该领域拥有者已接手并报告修复，最终复核待串行窗口。
- `pnpm run check:vinext` 与全量单测并发时遇到治理临时 probe 被清理的 ENOENT；应在不创建/删除该 probe 的窗口复核。
- 两条通信 E2E 的 Vinext 预览构建实际完成（677.3 秒），18788 preview 已启动；Feedback 场景在页面 load-state 等待中 8 秒超时，诊断显示无浏览器异常、页面已 hydrated。资源收尾时终止本轮 runner（143），不能声称浏览器通过；全部 5 个已知 owned PID 与 18788 监听均已清理，回执 `/tmp/notification-e2e-cleanup.log`。未删除共享 dist/tmp 产物。`pnpx fallow audit` 待串行资源窗口，未声称已通过。

原始本机日志为 `/tmp/notification-unit-focused.log`、`/tmp/notification-integration-focused.log`、`/tmp/notification-lint.log`、`/tmp/notification-unit-full.log`、`/tmp/notification-typecheck.log`、`/tmp/notification-vinext.log`、`/tmp/notification-e2e.log`。本轮不以其他工作区或此前冻结候选的验收替代当前结果。


## 2026-11-02：API typed context 与入口组装

用户继续授权以通知贯通 API 分层。初版领域 runtime 每次都创建实例，并非进程单例；实际缺口是领域仍承担默认组装，handler 依赖模块级转发函数，Hono 调用 oRPC 时固定传空 context。本阶段移除这两个连接缺口，不改变 HTTP 契约、业务规则或数据库结构。

| 职责 | 当前归属与约束 |
| --- | --- |
| 业务能力 | `contracts.ts` 的 NotificationAdministration/Inbox/Publisher/Maintenance；服务工厂只消费 ports |
| 默认组装 | `src/application/communications/notifications.ts` 注入 D1、live access 和 clock；Feedback 联系组装迁到同目录，两个领域 runtime 删除，无兼容转发 |
| oRPC 绑定 | `src/api/admin/routes/notifications.ts` 的 stateless router 使用原生 `$context`，直接消费 NotificationAdministration；删除 identity mapper |
| HTTP context | `src/api/runtime/contracts/contract-routes.ts` 从 router 推导必需 context；可异步创建，已有无依赖 router 保持原绑定；guard 先于解析/组装 |
| API 入口 | `src/api/admin/index.ts` 注入每请求 provider；注册 app/router 时不创建服务或数据库 session |
| 其他入口 | 通知页面/action 直接消费能力；Worker scheduled 惰性组装 cleanup 注入 scheduler，lib 不反向依赖 application |
| 必要连带迁移 | Feedback contact API 通过 context 接收能力，页面/action 使用应用工厂；Feedback 其他业务与真正 Date→ISO mapper 保留 |

本阶段源码范围：新增 `src/application/{notifications.ts,feedback.ts,README.md}`；修改 `src/api/contract-routes{,.test}.ts`、`src/api/admin/{index.ts,cms-capability.test.ts,routes/notifications{,.test}.ts,routes/feedback.ts}`、Notifications/Feedback 根入口及删除各自 runtime；迁移两域直接页面/actions、`src/lib/scheduler/worker{,.test}.ts`、`worker-entrypoint.ts`；更新两份真实 integration 调用和 `tools/lint/oxlint/architecture/modules/server-boundary.test.ts` 的实际导出探针。设计入口为模块 README、application README、`docs/api/internals.md` 和通知唯一模型。此前 service/ports/D1/access 结构仍有效，不覆盖并行改动。

本轮定向结果：

- `pnpm run test:unit src/api/runtime/contracts/contract-routes.test.ts src/api/admin/routes/notifications.test.ts src/lib/notifications/tests/service.test.ts src/lib/scheduler/worker.test.ts --maxWorkers=1`：4 文件 **50/50 通过**，日志 `/tmp/notification-api-unit-focused.log`。覆盖 native oRPC 注入、HTTP 两请求不同实例、guard 前置、输入转换、null 恢复和原服务规则；scheduler 现有 analytics server-only 隔离 stderr 保留，未将其描述为 clean stderr。
- API 注册/CMS 开关及 Worker 静态启动闭包：2 文件 **18/18 通过**，日志 `/tmp/notification-api-adapters-focused.log`。同一命令列出的不存在 `src/api/admin/operation.test.ts` 未产生测试，不计入通过数。
- 相关源码普通 scoped Oxlint exit 0，`/tmp/notification-api-lint-focused.log`。 最终包含页面/action 的 scoped type-aware Oxlint 亦 exit 0，日志 `/tmp/notification-api-lint-type-aware.log`；限定 `git diff --check` 通过。
- 使用 `/tmp/notification-api-tsconfig.json` 对 typed context、admin 入口、应用工厂和直接页面/action/scheduler/integration 调用及真实依赖图做 scoped tsrs，补齐项目原有 ambient declarations 后 **exit 0**，日志 `/tmp/notification-api-types-focused-complete.log`。首次临时配置遗漏 virtual/use-intl 声明造成的失败保留于 `/tmp/notification-api-types-focused.log`；未改产品代码绕过声明，也不称为 root typecheck。

共享资源串行约束：promo-zulupe #58459 已登记一次 root typecheck 类型反馈槽位，须在 nonazo 当前 DB build/browser 与清理结束后具名放行，当前尚未启动。全量 lint/unit/Vinext/fallow、两份通信真实 D1 和构建/浏览器验证仍待窗口；旧 service 阶段的结果不能证明本 API 阶段已完成这些检查。无新增部署、迁移或外部状态变更。


## 2026-11-02：Admin API App 的初始化边界

用户继续授权：目标是契约隔离和简单结构，不为每一层机械增加 create/转发方法。本阶段将前一节的 API 入口进一步拆清：`createAdminApiApp(AdminApiDependencies)` 是 API 的实现；`src/application/admin.ts` 是选择具体实现与管理生命周期的组合入口。前一节中“API 自己选择应用工厂”和两项 route 装配工厂的描述已被本阶段取代。

```text
Worker（首次需要时持有一个初始化 Promise）
  → createAdminApplication()
    → createAdminApiApp({ createNotifications, createFeedbackContacts })
      → stateless oRPC router / request context
        → NotificationAdministration / FeedbackContactService
    → lazy createAdminMcpApiHandler({ app: 同一个 API 实例 })
```

API 模块不再导入 `src/application` 或导出默认 `adminApiApp`；admin MCP 不再查找默认 API，也不导出预建 handler。删除 `createAdminNotificationRoutes` 与 `createAdminFeedbackRoutes`，由 API App 直接将已有 native router/context 交给共同 Hono/oRPC adapter。构建应用时只保留无请求状态的 API/handler 与能力 provider；服务、数据库 session 和 principal 按请求解析。MCP SDK 保持动态加载；两个独立应用实例互不串用 API，首次并发 MCP 请求只创建一个属于本实例的 handler。public API 及其余领域的旧绑定暂未整体迁移，不将此试点描述为全仓 DI 完成。

本阶段精确代码范围：

- 新增 `src/application/admin.ts`、`src/application/tests/admin.test.ts`。
- 修改 `src/api/admin/index.ts`、`src/api/admin/routes/{notifications.ts,feedback.ts,notifications.test.ts}`、`src/api/admin/cms-capability.test.ts`。
- 修改 `src/mcp/admin.ts`、`src/mcp/admin.test.ts`、`worker-entrypoint.ts`。
- 直接集成消费者仅把默认 App import 替换为 `createAdminApplication()` 并在本 fixture 初始化：`tests/integration/{admin-api-pagination,admin-api-route-policy,admin-system-actions,api-key-admission,api-key-lifecycle-scenarios,feedback-flow,promotion-api,promotion-permissions,promotion-scenarios}.test.ts`；admission 同时使用返回的 mcp；`admin-openapi-endpoint.test.ts` 的预加载改为组合入口。Promotion 三路径其余业务断言不变，新增私有 Promotion 消费者由该 owner 使用同一 native 入口适配。
- 更新 application/Notifications README、API internals 和通知唯一模型。无 HTTP schema、path、operationId、scope、数据库、生成客户端或部署改动。

本阶段检查：

- `pnpm run test:unit src/application/admin.test.ts src/api/admin/routes/notifications.test.ts src/api/admin/cms-capability.test.ts src/mcp/admin.test.ts tools/startup-import-closure.test.ts --maxWorkers=1`：5 文件32/32通过，`/tmp/notification-admin-app-unit.log`。
- 新增真实 API App 双实例注入测试首次失败原因是5秒测试预算内执行了7.8秒模块冷导入，原始失败保留 `/tmp/notification-admin-app-injection-unit.log`；将模块加载放在测试 collection setup，不改变预算或业务断言。最终单文件4/4通过，见 `/tmp/notification-admin-app-injection-unit-final.log`；本阶段去重计33项定向测试通过。
- scoped tsrs 对新应用/MCP/Worker及所有直接消费者与真实依赖图 exit0，配置 `/tmp/notification-admin-app-tsconfig.json`、日志 `/tmp/notification-admin-app-types.log`；该结果先于最后新增 App 双实例测试，最终源码类型以协调的 root typecheck 为准。
- scoped Oxlint 对本阶段相关源码 exit0，日志 `/tmp/notification-admin-app-lint.log`；限定空白检查通过。当前全量 lint/unit/Vinext/fallow、真实 D1、构建/浏览器尚未完成；不得继承前阶段结果为当前通过证据。

协调：promo-zulupe #58586/#58608 管理源码冲突与单次 root typecheck 放行；#58664已表示无主控运行时占用，待本轮最终 SOURCE READY。范围稳定后等待具名许可，不抢占 full gate/build/browser/D1。


#58704具名放行后，最终 root 类型反馈已完成：`/Volumes/shanssd/longcode/xsaas` 执行唯一一次 `pnpm run typecheck`，**exit0 / 14.560秒**；完整日志 `/tmp/notification-admin-app-typecheck-root.log`，命令回执 `/tmp/notification-admin-app-typecheck-root-receipt.json`。覆盖 SOURCE READY58699 的 Admin API App/MCP/Worker/全部直接消费者及当前 root 治理修正；Promotion 本批仍仅在私有候选，此结果不能计为 D4/C3 或后续合并门禁。已立即向 promo-zulupe/dblint-genove 归还窗口，无残留 owned 检查进程。最终新增 App 注入测试的 scoped Oxlint 亦 exit0，日志 `/tmp/notification-admin-app-lint-final-test.log`。
