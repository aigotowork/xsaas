---
schema: document
description: 邮件、通知与反馈后台页面组合、状态归属及实际收敛支持
---

# 通信后台页面收敛

> [文档地图](../../README.md) · [领域入口](README.md)

执行归属：[通信子Task](../../../.controller/admin-console/tasks/convergence/communications.md)，负责人`adaptcomm-zulido`。本设计细化[收敛设计](README.md)与[主设计](../README.md)，业务语义继续由[通信入口及C1–C7](../../communications/README.md)和邮件/反馈/通知子设计拥有。

## 页面责任与组合

全部路由保留RSC鉴权、URL解析与初始读取，固定消费[`AdminPage`](../../../packages/saas-admin/src/features/_layouts/admin-page.layout.tsx)及其[原生合同](../../../packages/saas-admin/src/features/_layouts/contracts.ts)。AdminPage拥有标题、说明、面包屑、extra和外层留白；本域不再使用PageHeader、嵌套main、重复h1或outer padding。

| 页面 | variant与页面区域 | 业务块及状态所有者 |
| --- | --- | --- |
| `/admin/mail` | list；标题/说明；extra写信、诊断；收件箱/已发送集合导航；全部/需关注筛选；表格；下一批 | RSC读取真实cursor页；导航与筛选分层，不编造total；详情链接携带原范围 |
| `/admin/mail/sent` | list；extra写信、诊断；集合导航；URL筛选；可选单封receipt；发送记录；下一批 | SentEmailFilters通过NUQS刷新RSC；时间窗口、type/submission/delivery/cursor进入记录与运维往返 |
| `/admin/mail/compose` | editor；面包屑与返回；EmailComposer | RHF+共享composeEmailSchema唯一字段状态；sessionStorage保留真实管理员/目标隔离的草稿、原requestKey/requestedAt；safe-action发送/查回；回执保留入队/提交/投递事实 |
| `/admin/mail/[conversationId]` | detail；面包屑与返回；逐封MailMessage；下一批 | RSC持有会话cursor；保留列表范围；每封信保留正文状态、下载授权、回复条件与投递事实，回复返回当前会话 |
| `/admin/mail/operations` | workbench；面包屑与返回；外部资源slot；诊断与维护 | 保留Suspense + ExternalResourceShortcuts area=mail；EmailWorkForm使用RHF+共享emailMessageIdSchema，原safe-action决定安全重试/清除；不新增重发能力 |
| `/admin/notifications` | workbench；标题/说明；NotificationFrame安排发布块和记录块 | Composer既有RHF/Valibot与原子发布合同不变；浏览器保存原命令，查回不换键；Records只列完成发布，不把发布数当已读数 |
| `/admin/notifications/[notificationId]` | detail；面包屑与返回；NotificationDetail | 只读原发布事实；保留userId/cursor返回范围，不增加阅读分析或重发 |
| `/admin/feedback` | list；标题/说明；URL筛选；原服务器分页表格 | 移除ProForm竞争状态，URL仍为筛选真源；RHF+原共享查询schema负责提交；筛选重置页码 |
| `/admin/feedback/[feedbackId]` | detail；标题、面包屑与返回；原文/处理块；联系块/联系历史 | 明确new/handled、联系accepted/unconfirmed/rejected、邮件投递与通知发布互相独立；contactPage与原集合query一起恢复；保留既有联系幂等/历史查回 |

MailFrame仅接收`navigation`、`filters`、children三个slots，安排垂直间距；不读取服务或持有业务状态。NotificationFrame仅安排children，不重复页面头。简单页面直接组合AdminPage与已有业务块，不增加Screen/通用CRUD层。表格水平滚动，窄屏动作换行；宽度和主题由共享壳拥有。

## 表单、状态与恢复

- 独立AntD字段存储迁移为RHF：邮件写信、邮件运维、反馈筛选。Form仅`component={false}`布局；Form.Item不含name/rules，不产生第二份字段状态。共享Valibot/schema与原safe-action沿用，不修改领域服务。
- 邮件草稿先恢复再允许提交；发送前保存完整命令。未知结果保持输入与原键，查回不会生成新意图。成功回执区分受理与实际提交/投递；模拟保留simulated，过期保留原ID。
- 写信字段通过useId生成实例前缀；label、控件及错误说明保持同一实例关联。切换写信目标/运维messageId时按目标重挂载，刷新同一目标不重置输入。
- 通知的预览、不可变命令、发布、查回、明确新草稿不变；个人通知阅读不在本域写入。反馈处理仍使用revision；联系失败不丢反馈，查回原contact不新建联系。
- 页面反馈统一App.useApp；关键结果留在页面。所有新增可见copy只精确修改MailInbox/MailOutbound/MailOperations/FeedbackInbox或Notifications相关键，每个locale同步，不触碰Shell/Resources。

## 完整路径与验证边界

| 路径 | 保留的判断与证据 |
| --- | --- |
| 收件箱需关注/下一批→会话→回复→回执→返回 | attention与cursor保留；回复仅ready入站可用；原件/附件仍授权；受理不等于送达 |
| 已发送筛选→receipt→运维→返回原范围 | 七类活动与完整时间窗保留；unknown由领域拒绝不安全重试；配置presence不冒充连接成功 |
| 反馈筛选/页码→详情→处理/联系→目标记录→返回 | 原范围与contactPage保留；可信账号和手填邮箱不同；联系不自动handled；原键恢复不重复发布 |
| 指定用户通知→预览→发布→详情→返回 | userId与cursor保留；发布完成和个人已读分开，原键与requestedAt不变 |

按总控hcom #19500，本切片仅运行精确文件unit；lint（含定向）、typecheck、integration、build、check:vinext、E2E、浏览器/UI、fallow统一交总控串行执行。E2E仅适配断言，保留业务数据库检查。不占18788、不管理他人进程；不启动headless或新Agent。18794旧冻结通信候选不代表本轮新root UI已验。真实线上邮件送达不在本地验证能力内。

## 实际支持

9个路由已完成上表组合，通知error边界也采用AdminPage。MailFrame与NotificationFrame只承担布局；3处遗留表单已由RHF+原共享schema持有字段状态。原领域服务、schemas、safe-action与通知个人阅读路径未修改；既有通知发布/查回与反馈联系/处理流程保留。邮件not-found查回提示保留原键，retired结果明确原受理仍存在，运维结果以持久页面Alert呈现。收件/已发送集合、过滤和写信/诊断动作已分层；筛选重置cursor或page，发送筛选同时关闭旧messageId检查面板。

源码残余审计：mail/notifications/feedback自有UI无旧PageHeader、shadcn基础控件、sonner、ProForm、Form.useForm、带name/rules的Form.Item、重复h1或嵌套main。mail/operations的Suspense + ExternalResourceShortcuts area=mail、sent页NuqsAdapter完整保留；未写共享admin组件或Resources文案。en/es/zh仅精确补齐MailInbox、MailOutbound、MailOperations、FeedbackInbox相关键。

6个精确unit文件共41例通过：inbox 9、navigation 15、email-draft 8、email-presentation 3、notification-presentation 3、feedback-presentation 3。覆盖授权前置、正文转义/下载与回复状态、完整查询/安全返回、原键/时间与目标隔离、未完成草稿、三语字段关联、双写信实例ID、实际cursor/offset呈现。执行命令与具体路径见[子Task证据](../../../.controller/admin-console/tasks/convergence/communications.md)。这些是纯选择器与SSR证据，未验证浏览器sessionStorage effect、实际交互、主题、硬刷新和窄屏体验。

`tests/e2e/communications.test.ts`已补指定用户发布→详情→返回、需关注会话→写信→返回→恢复草稿；`tests/e2e/feedback-flow.test.ts`已补原筛选/页码→详情→处理/重开→返回。原D1、私有下载、模拟回复、独立阅读与原联系幂等断言保留，E2E未执行。后续接收人为父Task负责人`@vurora`，整体新壳运行验收由总控统一完成。
