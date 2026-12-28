# 推荐归因与候选测试

验证注册事实随身份原子提交，以及候选链接在浏览器和原生认证请求中的选择。

测试结合注入式候选存储、原生 Auth 与 SQLite D1；固定推荐归因和临时 cookie/KV 候选分别验证。

| 路径 | 职责 |
| --- | --- |
| [referrals.test.ts](referrals.test.ts) | 真实注册批次回滚、实时推荐人、固定归因和首次验证快照 |
| [request-candidate.test.ts](request-candidate.test.ts) | 安全 opaque cookie、KV TTL、首个有效候选及显式请求输入 |

规则与端口见 [Referrals](../README.md)，首次验证语句见 [Onboarding](../../onboarding/README.md)。
