# 推荐关系与注册事实

维护用户推荐码、脱敏推荐历史和注册时固定归因，并提供浏览器候选的临时捕获。

[账户装配](../../../composition/promotion/accounts.ts) 向 Auth 注入同会话事实语句；[Promotion 装配](../../../composition/promotion/index.ts) 向客户能力提供推荐服务。候选链接不等于持久归因。

| 路径 | 职责 |
| --- | --- |
| [index.ts](index.ts) | 推荐服务、候选能力及领域契约出口 |
| [contracts.ts](contracts.ts) | 推荐码、候选、注册和脱敏历史协议 |
| [ports.ts](ports.ts) | 推荐存储、候选存储和 Auth 同批次事实端口 |
| [service.ts](service.ts) | 实时 owner 校验、推荐码分配及用户历史 |
| [rules.ts](rules.ts) | 候选有效期、码规范化与名称脱敏 |
| [request-candidate.ts](request-candidate.ts) | 显式推荐码、请求候选和已捕获链接的选择 |
| [tests/README.md](tests/README.md) | 原子注册归因及浏览器候选测试 |

首次验证后入组看 [Onboarding](../onboarding/README.md)，身份写入看 [Auth database](../../identity/auth/database/README.md)。

持久化契约及 SQL 见 [Promotion Repo](../repository/referrals/README.md)；应用选择会话后注入，领域不读取 DB/binding。
