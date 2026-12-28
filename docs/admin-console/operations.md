---
schema: document
description: 平台诊断、系统维护与管理凭据的页面组合及实际支持
---

# 平台运维与管理凭据

> [文档地图](../README.md) · [领域入口](README.md)

实施负责人和结果见 [Task](../../.controller/admin-console/tasks/operations.md)。共享呈现只消费 [AdminPageProps](../../packages/saas-admin/src/features/_layouts/contracts.ts)，不拥有后台外壳。领域规则由 [Scheduler](../../packages/saas-server/src/modules/scheduler/README.md)、[SystemAdministration](../../packages/saas-server/src/modules/administration/system-actions/README.md)、[账户管理契约](../../packages/saas-server/src/modules/account/administration/contracts.ts) 与 [OAuth 服务](../../packages/saas-server/src/modules/oauth/README.md) 提供，应用层在授权后注入具体能力。

## 页面与区域

| 页面 | AdminPage / 区域顺序 | Block 与数据来源 |
| --- | --- | --- |
| `/admin/jobs` | workbench；待投递记录 → 外部资源入口 → Queue 指标与预览 | RSC 各读取一次；D1ScheduledJobsTable 接收序列化 jobs 与真实 limit；CloudflareQueueTable 接收独立 metrics/preview 状态及 preview limit |
| `/admin/system` | workbench；能力警告 → 按对象分组的操作 → 最近结果 → API 帮助 | RSC 鉴权后读 availability；SystemActions 只调用既有 runSystemAction；ZonePurgeMissingAlert 保留跨数据中心 TTL 警告 |
| `/admin/api` | detail；端点说明 → 内部密钥 → OAuth 授权 → OpenAPI 使用说明 | RSC 鉴权并独立读取两个凭据 store；AdminApiKeysPanel、AdminOAuthGrantsCard 持有各自撤销和反馈；CreateAdminApiKeyDialog 持有创建/一次性 secret |
| `/admin/oauth-apps` | list；来源/验证说明 → 注册应用集合 | OAuthAppsTable 以原 action 的 offset 页与 totalCount 展示，不新增搜索；来源、验证、DCR 续期保留独立含义 |

窄屏区域纵向排列；表格在自己的 scroll.x 内滚动。长 ID、端点、payload 和 scope 可读可复制；payload/metadata、scope 细节按需展开。页面标题、面包屑与外边距仅由 AdminPage 提供。

## 原生合同与状态所有者

| Block | 输入/事件 | 状态与保证 |
| --- | --- | --- |
| D1ScheduledJobsTable | ScheduledJobTableRow[]、limit | 分页进入独立 URL 键；显示实际已读取数和上限，不声称是执行历史或全部积压；due 仅说明计划时间已到 |
| CloudflareQueueTable | QueueMetricsTableState、QueuePreviewTableState、limit | 指标缺失不显示为 0；预览 missing-config/not-found/error 各有提示；预览不是 lease/ack，分页仅作用于所读样本 |
| SystemActions | AdminSystemActionAvailability | pendingConfirm → submitting → completed/partial/failed；提交时防重；partial 保留 warning；结果常驻本页直到下一次提交 |
| CreateAdminApiKeyDialog | 服务端 scopeOptions、REST/MCP URLs | RHF + 原 Valibot 为唯一字段状态；失败保留输入；成功后只显示一次 secret，关闭即清除；copy 使用共享 useAdminCopy |
| AdminApiKeysPanel / AdminOAuthGrantsCard | 原服务 DTO、scopeDescriptions | 两种 store 分开列示；撤销前 Modal 展示对应后果；提交中 loading；成功 refresh，失败保留对象与对话框 |
| OAuthAppsTable | 既有 getOAuthAppsAction DTO | URL page/pageSize；加载保留已有集合，读取失败可重试；验证变更与删除分别确认，删除说明全部用户授权与 token 失效；失败保留待处理对象 |
| AdminCredentialScopes | scopes、teamId、descriptions | AntD Collapse/Descriptions；摘要直接可读，具体 scope 可展开复制；复用 summarizeApiScopes 与 catalog；由用户 OAuth 与各凭据列表共用 |
| AdminApiKeysLedger | 保留泛型 apiKeys、renderSubject、scopeTeamIdOf、Promise onRevoke | 用户/工作区消费者合同不变；scope 说明仍复用领域 catalog；不读取/更改后台授权 |

系统分组为搜索索引/搜索结果、CMS/应用数据缓存、边缘 HTML 与 CDN。分组只改变空间组织，不新增 action、权限、scope 或 API 合同。Cloudflare zone purge 缺配置时继续隐藏执行入口并展示现有警告。

## 完整路径与验证边界

- 任务：识别 D1 上限/Queue 样本 → 检查时间与 payload → 翻页后 URL 可恢复；缺配置与 metrics 错误保持独立可见。
- 系统：识别作用对象与后果 → 取消或确认原操作 → 提交中防重 → 在本页读成功/部分完成/失败；不执行真实生产清理。
- 管理密钥：查看端点 → 填名称/scope/到期 → 校验失败保留输入 → 创建 → 一次性复制 → 关闭清除 → 列表刷新 → 撤销确认与结果。OAuth grant 撤销保持不同后果。
- OAuth：分页 → 查 client ID、来源、验证和 DCR 续期 → 验证确认 → 刷新；删除前明确跨用户授权/token 后果，失败可重试。

按用户追加硬约束，本域只运行自己修改范围的精确文件 unit。完整 lint/typecheck/unit/Vinext/integration/E2E（含 build）/fallow 与有窗口浏览器接受归 integration Task 串行执行；未获得证据前不声称完成浏览器验收。

## 实际支持

四页及上表所有 Block 已实现，未保留占位。原服务、鉴权、schema 与 machine contract 不变；仅从 scheduler/admin 导出原有 D1/Queue 读取上限供页面说明复用。jobs 的外部资源入口保持原插入。OAuth 来源和验证含义、系统可用性与 partial/TTL 反馈、内部密钥和 OAuth grant 的不同撤销范围全部保留。

本域源文件已无旧 PageHeader/DataTable/AdminTableShell/shadcn/sonner/use-copy-to-clipboard 运行时消费；ScopeOption 由客户端安全的 `packages/saas-server/src/modules/account/administration/contracts.ts` 声明。共享基础组件未修改；旧父壳清理由总控承担。AdminCredentialScopes 已释放给 identity 的用户 OAuth 消费，AdminApiKeysLedger 通过 ownerIdOf 明确目标归属，用户/团队详情与客户工作台共用同一撤销 Action/表单；当前结构见 [API Key 设计](../api/key-system.md#工程结构与契约归属)。

OAuth 菜单图标只使用直接依赖 `lucide-react`；整合报告的 `@ant-design/icons` TS2307 已在源文件修复，待总控候选复验。真实凭据路径另由总控在 `tests/e2e/admin-console.test.ts` 补入，目前未执行。

7 个精确 unit 文件合计 62 tests 通过，包括 12 个新增三语言服务端 markup 用例，覆盖来源独立性、读取上限和共享账本的 subject/team audience。可重复执行的断言见[系统操作单测](../../packages/saas-server/src/modules/administration/system-actions.test.ts)和[共享账本单测](<../../packages/saas-admin/src/features/_components/admin-api-keys-ledger.test.tsx>)。静态旧依赖扫描及 whitespace 检查无问题。

完整类型、lint、构建、integration、E2E、主题/窄屏/键盘与真实浏览器路径仍由 integration Task 接受。上述 unit 结果不代表这些项目已通过；本域未创建浏览器或开发服务进程。
