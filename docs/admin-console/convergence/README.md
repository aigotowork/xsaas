---
schema: document
description: 已有Ant Design模块页面组合、状态归属和实际支持
---

# 已有模块结构收敛

> [文档地图](../../README.md)

范围与执行见[Task](../../../.controller/admin-console/tasks/convergence.md)，总体模式见[主设计](../README.md)。本设计拥有页面组合与控件呈现；[计费](../../billing/administration.md)、[SEO](../../seo/admin.md)、[配置](../../configuration.md)、[通信](../../communications/README.md)、[数据库](../../data/inspection.md)保留领域规则。

## 页面责任与组合

| 域 | 页面入口与任务 | 页面合同与布局 | Block与状态所有者 |
| --- | --- | --- | --- |
| 计费 | `/admin/billing`工作台、catalog/purchases/subscriptions/fulfillments/workspaces/operations/audit集合与详情 | AdminPage按list/detail/editor/workbench取值；内容流首位放BillingResourceShortcuts；稳定集合交给侧栏，详情保留关联导航 | 既有查询、资产与恢复块持有URL/幂等/结果；[子设计](billing.md)详述 |
| SEO | `/admin/seo`概况、pages目录、pages/detail来源详情、sitemap、checks | 每个任务页面自己的AdminPage头；SeoWorkspaceLayout接resources/children，路由layout只守卫子树；移除重复全模块Menu | 目录URL查询、sitemap来源/树、检查运行/报告由原块持有；详情返回保留query |
| 配置 | `/admin/config?section=…` | AdminPage workbench持有标题/说明；ConfigFrame安排工作区；配置分区Tabs继续使用URL | FeatureSwitches/OverrideForm编辑运行覆盖；Diagnostics只读来源/存在性，不推导连接成功；资源入口保留 |
| 邮件 | `/admin/mail`、sent、compose、operations、会话详情 | 集合list；写信editor；诊断workbench；会话detail；集合导航与筛选分离 | 查询/会话/投递记录/写信各自持有状态；[子设计](communications.md)详述 |
| 通知/反馈 | 各集合与详情 | 通知workbench/detail，反馈list/detail；NotificationFrame仅布局；去除重复padding/标题 | 发布、阅读、反馈处理继续由原服务/块持有；[子设计](communications.md)详述 |
| 数据库 | `/admin/database`字典/场景查询/Studio | AdminPage workbench；DatabaseLayout安排提示/工作区；外围Skeleton统一AntD | Inspector的URL页签/场景状态留本块；Studio保留成熟引擎，明确第三方内部UI边界 |

页面头唯一来源为[`AdminPageProps`](../../../packages/saas-admin/src/features/_layouts/contracts.ts)，固定消费`AdminPage` from `@xsaas/app/host/src/app/[locale]/(app)/(admin)/admin/_layouts/admin-page.layout.tsx`，由shell owner实现。页面提供标题/说明/面包屑/extra，布局不添加main或重复外层留白。不改共享旧PageHeader。

## 状态、布局与完整路径

URL持有查询、分页和页签；RSC继续鉴权与初始读取。业务Block持有临时交互与输入，新/收敛表单以RHF+Valibot为唯一字段状态来源，提交走原safe-action。数据库既有专业参数表单按已确认原任务合同保留AntD Form单一状态，继续共享Valibot与服务端校验，不为外框收敛重写。AntD App上下文提供短反馈，关键结果留在对象/记录。页面动作通过extra组合，布局不读取领域数据。窄屏区块堆叠，表格自行滚动；最大宽度与外层间距由AdminPage控制。

| 路径 | 验证要点 |
| --- | --- |
| 计费查询→详情→原记录恢复→结果→原集合 | 查询完整保留，不复制规则或扩大操作，恢复幂等仍可查 |
| SEO目录筛选→来源详情→原来源编辑/配置→返回 | query/returnTo保留；非CMS来源只读；检查结果不伪造 |
| 配置分区→覆盖编辑/重置→有效值→诊断 | 部署值/运行覆盖明确；失败保留输入；诊断依据真实 |
| 反馈→联系人→邮件/通知→发送/发布记录→返回 | 接受/投递/阅读区别保留；关联目标稳定 |
| 数据库字典→场景查询→结果/错误→Studio | 只读边界、截断/范围保留；Studio加载/错误真实 |

## 实施与证据

SEO五任务页面、配置与数据库已使用AdminPage，内容块不再重复h1/outer padding/main。SEO稳定集合移交shell，详情保留候选身份、来源动作、检查与返回范围；资源入口通过SeoWorkspaceLayout的resources slot放在标题下方，继续Suspense与原组件，extra仅放当前任务动作。配置有效值/覆盖/历史、诊断资源关联均保持原数据合同。数据库保留原NuqsAdapter、字典、场景参数表单、Studio adapter和hash，外围Skeleton换AntD。

配置覆盖编辑与SEO目录筛选改为RHF+既有Valibot，AntD Form仅提供布局且Form.Item不拥有name；覆盖失败保留输入、版本冲突后刷新仍沿用原恢复合同；筛选提交仅传显式筛选字段，不把旧page带回从而覆盖分页重置。

SEO loading/error/非法query状态仍使用AdminPage，移除子树外框后也保持可识别的页面和一致留白。SEO筛选使用schema的真实InferInput/InferOutput合同，草稿page固定为1，避免原分页参与新筛选的offset校验。

本人已运行8个精确unit文件，共51项通过：config/page、config-workspace、feature-override-form、feature-switches、config-diagnostics、admin-seo-query.schema、admin/seo/queries，以及新增seo-directory-filters的en/es/zh默认值与标签关联检查。新壳未由本域运行浏览器验收；先前独立候选的浏览器结论不覆盖本轮UI。完整lint/typecheck/unit/Vinext/integration/E2E/浏览器/fallow由总控串行执行，本域按新增硬约束仅运行小范围unit。第三方Studio内部不纳入全AntD声明。

计费19路由已收敛AdminPage并删除BillingFrame/横向Menu；资产控件保持RHF/Valibot/safe-action、原requestKey、预览与持久结果；5处sonner改App反馈。资源上下文位于每个AdminPage内容区首位，按记录binding解析的StripeObjectLink保留。计费1个精确unit文件3项三语表单SSR检查通过，E2E已适配AntD Select并增加预览失效断言，未执行。原有ProForm筛选保持单一字段状态；不为统一外观复制计费规则。详细证据与边界见[计费实际支持](billing.md)。

通信9个路由与通知error边界已统一AdminPage；MailFrame区分集合导航、筛选和内容。写信、邮件运维、反馈筛选三处采用RHF+原共享Valibot；保留原键/时间、草稿、完整查询返回和独立的受理/提交/投递/发布/阅读状态。多写信实例用useId保持标签、控件与错误说明独立关联，通知与反馈原safe-action及服务不变。外部resources与sent NuqsAdapter保留，6个精确unit文件41项通过；两个E2E只适配未执行。详见[通信实际支持](communications.md)。

合计35个任务路由完成页面壳收敛，15个精确unit文件95项通过。两子Task均完成并绑定实际身份；没有待实现占位或未交付子任务。此为实现与小范围unit证据，整体类型/构建和新root浏览器接受仍交总控。外部resources能力持续保留，不竞争共享目录或占用他人预览端口。

## 残余边界与总体验收输入

总控focused-2已验证DB6项（含三locale诊断200/200/400）和billing assets2项全部通过，含点目录404消失。后续Package严格combobox定位仍失败，本域已为Package/Wallet输入补稳定翻译aria-label并通过三语SSR unit3项；commerce/workbench全skip的终栈确认为beforeAll使用expect.poll，辅助等待已改vi.waitFor。后半Collapse定位已同步，相关E2E仍待总控新候选运行；旧日志中这些问题的“待定位”状态以下述新证据为准。

18842 首轮总控浏览器记录揭示三个合法含点目录 ID 的关联链接预取 404，根因为共享 locale 路由误判中间路径段；已精确修正为仅最终段判文件，并以 `src/i18n/localized-paths.test.ts` 的 10 项小 unit 覆盖。计费手动入口的 E2E 定位同步 AntD Collapse 原生可访问名称；操作事件 cursor 断言等待实际异步导航。数据库 en 已由日志/截图证明首次真实查询成功，失败在第二次请求之前；测试新增每次提交状态 JSON、按钮恢复等待，以及第二次200/新参数/空 rows和第三次400/非法limit的响应核对，仍待复验根因。以上是源码/测试返修，不是新候选浏览器通过证明。Commerce/workbench 全 skip 的 fixture 已确认存在，待总控定向复验 beforeAll/runner 状态；en/zh 数据库诊断与计费三处失败亦须重验。

七域运行时代码静态审计未发现`PageHeader`、`@xsaas/saas-client/components/ui/*`、`sonner`、额外`main/h1`或横向全模块`Menu`。除AdminPage/原生合同和外部资源组件外，没有导入另一套共享基础UI的间接入口。保留的AntD/ProForm筛选与数据库既有专业参数表单各自只有一个字段状态源；Prisma Studio内部继续是第三方UI，不计入自有控件迁移完成声明。

总控最终候选需要运行已有`billing-admin.test.ts`、`billing-commerce-console.test.ts`、`admin-seo.test.ts`、`admin-config.test.ts`、`admin-config-overrides.test.ts`、`admin-config-theme.test.ts`、`database-studio.test.ts`、`communications.test.ts`、`feedback-flow.test.ts`，并接纳外部resources owner提供的`admin-resources.test.ts`。本域未启动这些E2E或浏览器；既有独立冻结候选不能替代新壳验收。

真实限制保持：SEO无持久检查历史或官方收录接入；配置presence不证明连接可用；邮件受理不等于送达，通知发布不等于阅读；反馈不扩展为工单；计费只保留现有查询和受控恢复，不新增退款/结算/外部provider能力。数据库原查询/Studio权限与SQL执行仍由原模块拥有。本轮不改底层规则来补齐服务缺口。
