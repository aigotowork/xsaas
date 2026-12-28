# 集成场景共享装配

供相邻 workerd/D1 测试使用的私有 helper，保留原生身份、服务和存储路径，只在指定边界注入测试能力。

| 文件 | 职责 |
| --- | --- |
| [session-probe.ts](session-probe.ts) | 创建原生会话、签名 cookie 并探测浏览器身份边界 |
| [api-key-read-failure.ts](api-key-read-failure.ts) | 对真实 D1 primary session 的指定凭据读取注入失败 |
| [email-service.ts](email-service.ts) | 用本地 D1/R2 和显式传输装配邮件服务与持久化检查 |
| [promotion-auth.ts](promotion-auth.ts) | auth 拥有的用户/注册原子写与营销注册事实 |
| [promotion-commerce-fixture.ts](promotion-commerce-fixture.ts) | Stripe HTTP 合成回复及商品/付款场景数据 |

需要场景覆盖时先读[集成入口](../README.md)；底层 SDK 与领域服务由测试保留，HTTP fixture 本身不证明真实 provider 行为。
