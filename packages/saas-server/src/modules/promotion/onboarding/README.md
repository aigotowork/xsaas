# 首次验证与新人礼

从不可变注册和首次验证快照建立独立 enrollment，并恢复原始新人礼、邀请礼及支付活动承诺。

[Promotion 装配](../../../composition/promotion/index.ts) 注入 Claims、存储、工作区建立能力和时钟；Auth 通过 [Referrals 账户事实](../referrals/README.md) 在身份提交内保留首次验证事实。

| 路径 | 职责 |
| --- | --- |
| [index.ts](index.ts) | 新人礼服务与领域契约出口 |
| [contracts.ts](contracts.ts) | offer、enrollment、进度和原生服务协议 |
| [ports.ts](ports.ts) | 注册快照、enrollment 存储和服务依赖 |
| [policy.ts](policy.ts) | 首次验证时可组合 offer 的纯选择 |
| [service.ts](service.ts) | 固定验证时间/个人目标、入组、claim 恢复与进度读取 |
| [policy.test.ts](policy.test.ts) | 默认礼、邀请礼和支付条款的组合 |
| [service.test.ts](service.test.ts) | 重复处理、丢失完成响应与工作区暂不可用恢复 |
| [store.test.ts](store.test.ts) | 快照不变、同批次回滚和完成/拒绝竞争 |

参与与奖励原子承诺见 [Claims](../claims/README.md)，身份写入边界见 [Auth database](../../identity/auth/database/README.md)。

持久化契约及 SQL 见 [Promotion Repo](../repository/onboarding/README.md)；应用选择会话后注入，领域不读取 DB/binding。
