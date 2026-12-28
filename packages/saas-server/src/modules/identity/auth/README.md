# 原生认证能力

提供注册规则、可信认证调用、当前身份、密码登录、邮件 proof 读取和已提交事实的分析投影。[Identity Repo](../repository/README.md) 拥有原生持久化与 batch；[应用认证装配](../../../composition/identity/README.md) 选择 Better Auth、provider、资源与请求/任务寿命。

| 入口 | 职责 |
| --- | --- |
| [index.ts](index.ts)、[contracts.ts](contracts.ts)、[ports.ts](ports.ts) | 具名能力及其必需依赖 |
| [blocked-email-guard.ts](blocked-email-guard.ts)、[registration-pattern.ts](registration-pattern.ts) | 注册 blocklist 准入与纯模式解析 |
| [session-reader.ts](session-reader.ts)、[cookie-session-scope.ts](cookie-session-scope.ts) | bearer 优先的当前身份与单次 cookie HTTP 读取能力 |
| [actions.ts](actions.ts)、[action-context.ts](action-context.ts)、[response.ts](response.ts) | 可信已验证调用、原生响应和错误映射 |
| [password-sign-in.ts](password-sign-in.ts)、[rate-limit.ts](rate-limit.ts) | 密码登录、两层限流键与新鲜 session 读取 |
| [password-response.ts](password-response.ts)、[response-core.ts](response-core.ts) | 所选密码/会话错误词汇与原生错误/HTTP fallback；完整 response 复用这些规则后添加注册与 proof 映射 |
| [email-proofs.ts](email-proofs.ts) | 原生 proof 的只读投影；不兑换 proof 或建立 session |
| [analytics.ts](analytics.ts) | 已提交注册/验证/登录事实的尽力投影 |
| [client.ts](client.ts) | 单独的 Better Auth React/passkey 浏览器入口 |
| [stripe](stripe/README.md) | endpoint-only 原生签名 webhook 插件 |
| [database](database/README.md)、[tests](tests/README.md) | 原生适配、证明、准入与生命周期回归；同目录测试覆盖对应叶子 |

[原生 Session 模型](../sessions/README.md) 与框架 cookie 投影分开。HTTP 在 provider/procedure 整个调用期提供可信 reader；显式匿名结果不回退到框架 cookie，bearer 不读取浏览器身份。认证写入后的 session 读取使用最新 Cookie，原生响应中的各 Set-Cookie 由 [request transport](../../../runtime/utils/http/README.md) 保留。

Auth 保留原生账户、凭据、session 和 proof 权威。注册 blocklist 与已有账户封禁是两种规则，详见 [停用与 blocklist](../../../../../../docs/identity/suspension-and-blocklist.md)。账户/Promotion 的联合写入由 Repo 保持同一 D1 batch；provider 顺序、未知结果和 proof 生命周期不能被装配改写。完整服务构造和只读 [proof 装配](../../../composition/identity/email-proofs.ts) 采用各自窄依赖，不保留跨请求身份或数据库。

修改原生选项进入 [auth-server.ts](../../../composition/identity/auth-server.ts)，可信输入与效果进入 [request-auth.ts](../../../composition/identity/request-auth.ts)。应用显式提供的有限 origin 同时用于 CSRF 与 passkey；请求头不能扩展受信任列表。
