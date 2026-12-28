---
schema: document
description: 邮件收发、一次性反馈与站内通知的领域设计入口
---

# 邮件、反馈与站内通知

> [文档地图](../README.md)

本目录保存用户已确认的产品边界与领域设计。三域服务、后台页面及共享接入已落地，并完成隔离候选的本地场景验收：真实 D1/R2/Queue、后台操作与原有邮件流程均有通过证据。后台采用 Ant Design；公开反馈页和个人通知页沿用原组件。真实云端收发与部署尚未执行；并行变化中的整个共享根目录不在本次验收结论内。决策见[方案](../../.controller/communications/proposal.md)，实际证据及审计限制见[实施交付](../../.controller/communications/implementation.md)；原[设计交付](../../.controller/communications/delivery.md)保留其历史范围。

## 已确认的产品边界

- Cloudflare Email Sending 继续负责发信；Email Routing 将客服来信交给 Worker，由平台保存内容并提供后台收件箱，不依赖外部邮箱才能工作。
- 后台能查看客服来信、邮件往来与发送记录，回复来信，也能从指定用户发起邮件。
- 反馈是一次性提交：用户提交成功即完成，不要求登录、不提供用户侧工单列表、处理进度或反馈会话。联系邮箱可选，后台用户关联可选。
- 表单与邮件是两种收集入口；后台统一处理相关信息，需要联系时复用邮件或站内通知。没有邮箱或可靠用户关联也能保存反馈。
- 站内通知是独立渠道，支持指定用户、现有 team 成员、全部用户；用户明确纠正为 **team**，不新增 group、受众管理系统或用户分组实体。
- 通知类别与接收范围分开；一条通知的内容可共享，每位接收人的已读状态独立。业务明确选择邮件、站内通知或两者，不默认双发。
- 本轮不扩展短信、浏览器推送、营销群发、用户互发私信或复杂客服工单流程。

## 实施范围与依据

| 能力 | 当前依据 | 本次设计目标 |
| --- | --- | --- |
| 事务邮件 | [业务入口](../../packages/saas-server/src/modules/email/outbound/transactional.ts)、[模板](../../packages/saas-server/src/modules/email/outbound/templates.tsx)、[任务定义](../../packages/saas-server/src/modules/scheduler/jobs.ts)；验证、重置、邀请、封禁和解封 | 保留现有业务，增加后台主动联系、客服回复和投递记录 |
| 邮件接收 | [邮件原生入口](../../packages/saas-server/src/modules/email/index.ts)、[邮件表](../../packages/saas-server/src/modules/email/storage/email-schema.ts)；收信服务及后台已接线 | Cloudflare 入站 → 持久化 → 后台可读；纯文本优先，原文与附件可下载 |
| 用户反馈 | [反馈实施](../../.controller/communications/tasks/feedback-implementation.md) | 一次性表单/API 提交与后台处理，再接联系渠道 |
| 站内通知 | [通知原生入口](../../packages/saas-server/src/modules/notifications/index.ts)、[通知表](../../packages/saas-server/src/modules/notifications/storage/notification-schema.ts)；服务与后台/个人页面已接线 | 同步单次 D1 batch 发布、固定收件关系、个人未读与已读；无专用通知队列 |
| 运维与配置 | [后台任务](../../packages/saas-server/src/modules/scheduler/admin.ts)、[统一配置](../../apps/starter/config/README.md) | 复用配置与任务能力，区分配置、入队、平台接受、送达与阅读 |

## 领域职责与依赖

```mermaid
flowchart LR
    Form[反馈表单/API] --> Feedback[反馈收集与后台处理]
    Routing[Cloudflare Email Routing] --> Mail[邮件接收与发送记录]
    Mail --> Inbox[后台客服收件箱]
    Feedback --> Inbox
    Staff[管理员联系用户] --> Mail
    Staff --> Notifications[站内通知]
    Feedback --> Mail
    Feedback --> Notifications
    Business[支付等业务事件] --> Notifications
    Business --> Mail
    Mail --> Sending[Cloudflare Email Sending]
    Notifications --> Receipt[每用户通知与已读状态]
```

箭头表示调用或展示组合。邮件拥有传输与收发事实；反馈拥有提交内容和最小后台处理状态；通知拥有通知内容、接收范围和每用户阅读状态。后台工作台组合这些事实，不将全部邮件转成反馈，也不把通知已读当作反馈已处理。

领域接口与规则分别由[邮件设计](./email.md)、[反馈设计](./feedback.md)、[通知设计](./notifications.md)维护；跨领域编排、目录及验收由[工程整合设计](./integration.md)维护。本文的场景是唯一的跨领域验收来源，子设计引用场景编号，不另写不同版本的用户承诺。

## 场景与验收边界

| 编号 | 触发与预期结果 | 必须覆盖的分支 |
| --- | --- | --- |
| C1 | 外部用户发信到客服地址；后台看到正文、发件地址与附件信息 | 非注册地址、重复入站、存储失败不能报接收成功；地址匹配不授予账号权限 |
| C2 | 管理员回复来信或给指定用户发信；后台保留发送事实，用户回信继续进入后台 | 平台接受与送达分开；发送结果未知不能盲目重发；邮件往来无需用户工单界面 |
| C3 | 匿名或登录用户提交一次反馈；提交成功后无需继续操作 | 联系邮箱可空；登录身份由服务端附加；提交重试不重复落库；无用户侧查询/回复接口 |
| C4 | 管理员从反馈联系提交者，选邮件或站内通知 | 无邮箱不可邮件联系；无可靠账号关联不可发站内通知；联系失败不丢失反馈 |
| C5 | 业务或管理员向指定用户、team、全部用户发布站内通知 | 确定接收人、租户隔离、重复请求、成员变化、原子物化失败与恢复、新用户不意外接收历史定向消息 |
| C6 | 用户查看通知、标记已读并进入关联业务（若有） | 仅自己的收件记录；各用户独立已读；通知本身无需二次回复流程 |
| C7 | 管理员检查邮件/收信配置与失败记录，跳转 Cloudflare 详情 | 有配置不等于真实可投递；本地模拟不误报线上送达；不能暴露凭据或认证令牌 |

## 平台依据

官方资料核对于 2026-11-01；账号订阅、域名 DNS、收信规则与真实投递尚未检查。向任意注册用户发事务邮件需要 Workers Paid，每账户每月含 3,000 封，超额每 1,000 封 0.35 美元；向 Cloudflare 已验证的固定目标地址发信可免费，不能将此理解成任意收件人免费。收信路由免费，Worker/存储/队列按各自规则计费。

Cloudflare 提供收信处理能力、投递事件与控制台，没有本项目所需的现成客服邮箱界面。平台通过 Worker 获取来信内容并存储，后台收件箱由本项目实现；转发到开发者或客服的外部邮箱是可选备份，不是必需前提。

- [价格](https://developers.cloudflare.com/email-service/platform/pricing/)
- [收信 Worker 与完整 MIME](https://developers.cloudflare.com/email-service/api/route-emails/email-handler/)
- [发送 API 与 messageId](https://developers.cloudflare.com/email-service/api/send-emails/workers-api/)
- [活动日志与正文预览](https://developers.cloudflare.com/email-service/observability/logs/)
- [投递事件订阅](https://developers.cloudflare.com/email-service/reference/event-subscriptions/)

## 设计导航与维护

此入口与子文档是当前方案模型。领域规则留在各子设计，已经进入源码的精确类型与签名以原生声明为准，工程整合引用其名称。类型和表定义存在不代表相应服务可调用；实施任务分别记录已定义、已实现、已连接与已验证。

[领域主控与分工](../../.controller/communications/owners.md)保留三位原负责人，由他们分派具体功能开发；当前执行以[实施交付](../../.controller/communications/implementation.md)为准。[设计深化与分派准备](../../.controller/communications/planning.md)为已完成的准备记录。所有新子 Agent 启动必须省略 `--headless`。
