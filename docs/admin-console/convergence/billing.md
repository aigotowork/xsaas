---
schema: document
status: active
description: 计费后台页面组合、资产表单控件收敛与实际支持
---

# 计费后台结构收敛

> [文档地图](../../README.md) · [领域入口](README.md)

负责人 `adaptbill-lazuna`；[Task](../../../.controller/admin-console/tasks/convergence/billing.md)、[父设计](README.md)、[后台设计](../README.md)。[计费设计](../../billing/administration.md)继续拥有对象、查询、付款与权益规则。本次只改变页面组合、控件和反馈，不增加支付或修复业务。

## 页面与布局合同

所有页面消费 `AdminPage` from `@xsaas/app/host/src/app/[locale]/(app)/(admin)/admin/_layouts/admin-page.layout.tsx`，[原生props](../../../packages/saas-admin/src/features/_layouts/contracts.ts)是唯一页面头合同。RSC继续授权、解析URL和初读；AdminPage负责标题、说明、面包屑、extra和外层留白。删除BillingFrame；业务块自身保留必要gap。全模块Menu在侧栏稳定入口接通后移除，详情关联与返回保留。layout只保留授权和children；领域server block `BillingResourceShortcuts`在每个AdminPage内容区首位包裹原`Suspense`与`ExternalResourceShortcuts area="billing"`，资源内容位于标题下方并使用统一留白。

| 页面 | AdminPage variant / slots | 业务块与状态归属 |
| --- | --- | --- |
| `/admin/billing` | workbench；标题/说明；审计与复核关联入口 | WorkbenchFilters、ExceptionTable、WorkbenchPaging；URL保留category、observedAt、窗口与cursor；服务失败有读取错误 |
| `catalog` | list；商品与权益标题/说明 | CatalogCollection保留类型/搜索/版本URL和真实readiness |
| `catalog/[collection]/[id]/[revision]` | detail；名称、固定版本、返回集合面包屑 | CatalogDetail保留规则、说明、关系、JSON、固定版本与returnTo |
| `catalog/editor` / `catalog/bindings` | editor / workbench；标题、集合面包屑 | 原草稿校验/导出与只读支付绑定；不写Stripe、不修改已发布规则 |
| `purchases` / `subscriptions` / `fulfillments` | list；各自对象名 | CommerceCollection与表格保留原查询/独立cursor；不伪造total |
| `purchases/[purchaseId]` | detail；购买标题、ID、集合面包屑与原范围返回 | PurchaseDetail保留付款事实、效果独立分页与真实缺失；StripeObjectLink按purchase.binding解析原provider |
| `fulfillments/[fulfillmentId]`及workspace兼容入口 | detail；原发放ID、返回集合 | FulfillmentInvestigation/Detail保留原记录、尝试、原因、原requestKey与执行结果 |
| `workspaces` | list；客户资产标题与搜索说明 | AssetDirectory保留workspace kind/search/cursor，筛选仍由已有ProForm单独持有 |
| `workspaces/[workspaceId]` | detail；workspace名称、slug/ID；目录面包屑 | 当前资产、资源来源、history、AssetActions；query持有view/resource/state/status/time/cursor；同对象范围与历史导航保留 |
| `operations` / `operations/[operationId]`及workspace入口 | list / detail；标题、ID与返回范围 | 原消费解释/分配/事件/账本分别分页；保留只读与可信执行依据边界 |
| `audit` / `audit/reviews` / `reviews/[kind]/[id]` | list / list / detail；对象标题、说明、相关路径 | 原审计/复核读取与人工记录，状态不覆盖源对象事实 |

页面流按窄屏堆叠；表格已有横向滚动保留。布局不二次添加main，不把RSC整体改为client；没有数据支持的关联与操作继续明确受限。

WorkbenchFilters在异常、事件审计和复核集合使用原生QueryFilter的vertical布局与labelWrap，完整标签置于输入上方并可随列宽换行；避免固定80px横向标签列裁切en/es/zh的作用域、资源及UTC边界说明。现有ProForm字段、URL提交/重置与分页失效不变。

本次视觉返修仅运行`workbench-query.test.ts`精确unit，3项通过，覆盖scope/UTC/非法filter及分页返回query；未启动浏览器，三语与窄屏新视觉由总控复验。

## 资产表单与反馈

`GrantForm`、`AdjustmentForm`、`RevokeGrantForm`继续使用RHF + Valibot + safe-action。AntD `Form component={false}`与`Form.Item`只做布局/错误，不设置name/initialValues/rules；字段由Controller及FormProvider唯一持有。Card/Input/Select/Button与反馈改用AntD，日期继续显式UTC。`CommandFields`共享原因/requestKey/作用域/到期输入，不复制schema。既有ProForm筛选和目录编辑没有第二个RHF来源时保留原有单一状态。

授予状态为编辑→校验→预览→按预览同一输入执行→持久结果。任一受控字段变化立即失效旧预览，尤其AntD Select不依赖DOM change冒泡。请求失败保留输入和requestKey；刷新继续恢复原会话草稿。新操作显式换key并清除旧预览与旧结果。撤销/积分调整保留原效果、原因、幂等与结果，不增加批量能力。

短反馈统一`App.useApp().message`；错误与关键结果留在当前表单/详情，不以短message替代持久结果。复核与重试已有RHF/AntD布局沿用，只迁移sonner与审计竞争状态。

## 完整路径与定向验证

| 路径 | 保持的证据 |
| --- | --- |
| 查购买→付款事实→原发放→原身份重试→同记录结果→原集合 | 原scope/time/cursor/returnTo、requestKey、无新发放身份；保留外部provider快照 |
| 查客户→当前权益/资源→历史→人工授予→预览→执行→发放详情 | 同一target、固定包版本、UTC、预览变更失效、结果链接与刷新恢复 |
| 当前资产→持久授予→撤销；钱包→调整→结果 | 虚拟基线无独立撤销；保留金额/原因/schema/幂等，不增加能力 |
| 消费集合→详情→分配/事件/账本分页→原筛选 | 独立cursor，预占与实扣分开、无伪造恢复 |
| 异常→复核→人工审计→原队列 | 原观察窗口/原因与复核版本，无隐藏源异常 |

父负责人#19500收紧检查后，本域仅运行精确unit并适配E2E语义；lint/typecheck/integration/build/check:vinext/E2E/UI/fallow均由总控串行执行。本域未启动浏览器/重检查进程，未占18788。

## 实际支持与检查证据

总控focused-2已真实通过客户资产/消费2项，含点目录关联404消失。GrantForm的Package及同结构Wallet Select显式传翻译后的aria-label到rc-select原生combobox，保留唯一ID与可见Form.Item标签，使精确可访问名称独立于required标签装饰；asset-forms精确SSR unit补en/es/zh角色与名称唯一性检查，3项通过（17.57s）。billing-admin后半Collapse定位同步原生结构，严格包选择和业务断言保留，待新候选验证实际发放流程。

Commerce/workbench全部skip的focused-2终栈已确认是beforeAll辅助登录误用仅限test内的expect.poll；相关fill/hydrated等待改为vi.waitFor与相同条件失败throw，fixture/schema/等待预算及test业务断言不变。本域未运行其E2E，不能把hook修复当作购买或工作台验收通过。

2026-11-01已实现：19个路由都通过AdminPage消费统一标题/variant/留白，两个发放路由复用同一FulfillmentInvestigation。目录详情/编辑/绑定、购买/发放、资产与消费详情、复核详情提供实际层级面包屑；原返回链接继续使用既有returnTo校验与查询合同。Shell owner确认并已接入工作台、目录、购买、订阅、发放、客户资产、消费和审计侧栏入口；本域删除横向Menu及其主题分支。

资产原Card/Input/Button/Form、原生select已迁至AntD；新增BillingHistoryFilters使用单一ProForm状态、URL提交和原schema选项。授予/调整/撤销仍只有RHF字段来源，唯一字段ID通过useId生成；授予包/钱包可搜索。预览失效订阅RHF字段变化，覆盖Select与程序赋值；新操作清除quote/execute结果。五处业务表单反馈统一App上下文，并保留错误/结果。没有新增服务、查询、schema、locale键或依赖。

精确命令：

```sh
pnpm exec vitest run --config vitest.unit.config.ts 'packages/saas-admin/src/features/billing/workspaces/_components/__tests__/asset-forms.test.tsx'
```

结果：1文件、3测试（en/es/zh）通过；最后一次完成用时47.31s。用真实RHF/AntD/ProForm SSR验证四个表单同屏无重复标签目标ID、每个label能找到唯一控件、独立requestKey、固定版本名称转义、资源初值、UTC时间与cursor不成为筛选字段；SSR没有执行任何staff action。测试不证明浏览器交互或真实D1变更。

`tests/e2e/billing-admin.test.ts`保留原发放/原身份恢复/去重/调整/撤销断言，包选择改为可搜索combobox+option，并增加原因/包变更使旧预览消失的断言。未执行E2E。原owner的精确selected/focus、折叠水合、commerce登录与personal guard、assets cursor等待等已有修复未回退。

残余静态审计：billing子树无`@xsaas/saas-client/components/ui`、sonner、PageHeader、SidebarTrigger、旧BillingFrame、BillingConsoleNavigation、原生select和额外h1；共享组件依赖仅AdminPage与ExternalResourceShortcuts。purchase-detail中按purchase.binding解析的StripeObjectLink及Resources文案依赖未改。

限制：全树类型/构建、路由/RSC运行、AntD portal键盘/窄屏/主题、刷新草稿、预览→执行→恢复真实链路仍待总控最终候选接受；已有集成Task所记目录浏览器case根因未定不在此宣称解决。本次未增加完整订阅生命周期、退款、可信消费结算或资源adapter，沿用计费领域设计的实际支持边界。
