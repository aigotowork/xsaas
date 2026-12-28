---
schema: document
description: Promotion 跨领域场景、验证方法和证据入口
links: [./method.md, ./scenarios.md, ./promotion.md, ./entitlements.md, ./payments.md, ./billing.md, ./permissions.md, ./browser.md]
---

# 促销、权益、支付、计费与权限验证

本目录连接玩法、领域不变量与实际验证证据。玩法配置见[手册](../playbooks/README.md)，当前领域边界见[Promotion 架构](../architecture.md)，场景步骤与编号见[场景目录](scenarios.md)。源码存在、测试已编写或其他层通过，都不能替代目标层的实际结果。

| 验证主题 | 入口 |
| --- | --- |
| 选择单元、D1、生成客户端、浏览器和 provider 验证层 | [验证方法](method.md) |
| Promotion 准入、时间、次数与重复行为 | [Promotion](promotion.md) |
| 权益 occurrence、恢复与冲正 | [Entitlements](entitlements.md) |
| Stripe、折扣、付款事实与返利 | [Payments](payments.md) |
| 资产、消费、预留和结算 | [Billing](billing.md) |
| 角色、scope、audience 与实时权限 | [Permissions](permissions.md) |
| 管理员和客户的完整界面路径 | [Browser](browser.md) |

先按已持久事实定位停点，再选择能验证该边界的最小层；排查反复失败时读[系统性排查指引](../../development/systematic-troubleshooting.md)。当前接受版本、逐次结果、失败记录和未验证范围由[验证主控](../../../.controller/promotion/verification/controller.md)拥有，不能从历史候选推断当前通过。

本轮精简前 README 的旧接受段落及原始未验边界保留于[历史摘录](../../../.controller/engineering-governance/structure-review/tasks/readme-docs-history.md)，用于追溯原记录，不代表当前版本的接受结果。
