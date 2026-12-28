# 身份与凭据装配

为原生认证、账户恢复、凭据管理、实时管理员和会话生命周期选择具体依赖。

Worker、HTTP/MCP、生成 Actions、Teams 与维护任务从此取得能力；D1、OAuth KV、会话缓存失效、邮件与分析在此衔接。

| 路径 | 职责 |
| --- | --- |
| [index.ts](<index.ts>) | 账户、API key、封禁、邮箱规则与用户管理工厂 |
| [application.ts](application.ts)、[auth.ts](<auth.ts>)、[auth-server.ts](auth-server.ts)、[auth-contracts.ts](auth-contracts.ts) | 选定应用的 Better Auth 原生能力、options/storage 与 full/password-session 依赖合同 |
| [locale.ts](locale.ts) | 当前会话与存储语言偏好的窄组合，不安装完整账户或认证副作用 |
| [email-proofs.ts](email-proofs.ts)、[proof-authority.ts](proof-authority.ts)、[native-settings.ts](native-settings.ts) | 独立于认证回调的原生 proof 投影，供历史邮件恢复使用 |
| [registration.ts](registration.ts) | 注册与邀请共享的未缓存邮箱规则，不获取账户或团队管理能力 |
| [auth-actions.ts](auth-actions.ts)、[request-auth.ts](request-auth.ts) | 从当前传输或显式 HTTP 回调读取新鲜请求头，并转交原生响应 cookie；Vinext 拥有框架 I/O |
| [session.ts](<session.ts>) | 当前身份策略、活动依赖和 cookie 工作区读取/选择，不安装 bearer 失效效果 |
| [session-lifecycle.ts](session-lifecycle.ts) | 原账户/Team 写入与后台维护使用的完整 session/bearer 失效效果 |
| [current-session.ts](current-session.ts) | 唯一的当前 header CookieSession 投影、bearer-first 身份和 verified/admin guard；GET/HEAD 去重，POST 写后重读 |
| [oauth.ts](<oauth.ts>)、[oauth-provider.ts](oauth-provider.ts)、[oauth-options.ts](oauth-options.ts)、[oauth-bearer.ts](<oauth-bearer.ts>) | OAuth 原生 provider、共享选项与服务装配 |
| [api-key-principal.ts](api-key-principal.ts)、[user-activity.ts](user-activity.ts) | 选择当前凭据 Repo 与限频后台使用写入，回调执行时才获取 D1 |
| [admin-identity.ts](<admin-identity.ts>)、[admin-oauth.ts](<admin-oauth.ts>) | 实时后台身份、唯一 live-browser-admin guard 与管理 OAuth 授权能力 |
| [native-identity.ts](<native-identity.ts>) | 原生身份管理和私有操作上下文 |
| [api-key-availability.ts](<api-key-availability.ts>) | 按当前功能配置读取 key 可用性 |

身份边界见[身份指南](../../../../../docs/identity/README.md)，共享服务消费 [current-session](current-session.ts)；[Vinext auth](../../../../saas-vinext/src/utils/auth.ts)仅兼容导出及框架 cookie 删除。

会话 hydration 只依赖 [个人工作区供应](../teams/workspaces.ts)，同次身份/lifecycle 与供应复用一个 D1 session；带 cookie guard 的工作区选择由 [selection](../teams/selection.ts) 单独装配。应用的 `server/auth.ts` 选择原生认证：Starter full 显式安装注册、邮件、Promotion、Analytics 与 providers；Example password-session 仅安装真实密码/会话和双限流，不构造未选 producer。邮件 proof reader 复用 native-settings 的唯一 user 字段映射（image→avatar）、验证存储配置与 Better Auth context，取得 proof 不构造发送、促销或分析回调。

能力闭包也包括 TypeScript 类型边：所选密码操作使用原生 password response，locale 只依赖 AccountAccess，不从完整账户 effects 入口取得身份。完整 response 仍拥有注册/恢复/token 映射，并复用同一密码错误与 HTTP fallback 规则。仅运行时关闭 producer、同时通过类型 barrel 引入完整实现，不能证明未选能力缺席。

password-session 在原生 before hook 同时拒绝 HTTP handler 与内部 `.api` 的未选路径；只开放密码登录、退出和读取会话。存储层另拒绝未装注册与首次验证。full 保留 Auth/Promotion 同 D1 batch、原生密码与 proof、社交/passkey 和 postcommit 语义。cookie 名、secret 与有限 origins 来自当前应用；两种模式均保留 verified/banned admission、鲜读、会话上限和成功退款。这些选装源码仍需中央原生回归接收。

原生 session/user 使用已安装 adapter 的 joins；`/get-session` 的 before hook 通过原生 context 验证签名 cookie、读取 `findSession`，在该 endpoint invocation 内与 handler 共享同一原始结果。封禁拒绝/清理先于 HTTP 限流和 endpoint 工作，原生过期处理、续期和响应只执行一次。会话装配把当前原生 owner 事实传给个人供应以避免重复查询；[请求寿命](../../../../../docs/runtime/rendering-and-navigation.md#请求只读生命周期)由 Worker page 边界拥有，身份工厂不持有跨请求资源。

HTTP 在 policy/admission 到响应完成安装 [live 会话读取作用域](../../modules/identity/auth/cookie-session-scope.ts) 与 [请求/响应能力](../../runtime/utils/http/request-transport.ts)。admission 的一次快照不复用为后续 live 权限；live reader 每次取得当前 headers，POST 不缓存。显式匿名不会落回框架 Cookie，缺 scope 明确失败。密码登录的[原生实现](../../modules/identity/auth/password-sign-in.ts)在写入后直接读取新鲜 Cookie，保留 IP/账户双限流与成功退款语义。

原生认证从当前应用 `config/auth-origins.ts#getTrustedAuthOrigins()` 取得有限来源名单，CSRF 与 Passkey 共用该输入。开发额外来源由应用 manifest 端口和同一个本地站点主机名推导；生产仅使用配置站点，不能从请求 Origin/Host 扩大信任。

存储工厂由 [Identity](../../modules/identity/repository/README.md)、[Account](../../modules/account/repository/README.md)、[API keys](../../modules/api-keys/repository/README.md) 与 [OAuth](../../modules/oauth/repository/README.md) 的唯一契约提供。Service 只 type-import Repo；provider options 不回流到 core。

共享 [session model 与 lifecycle](../../modules/identity/sessions/README.md) 拥有原生 `AppSession`、身份读取与生命周期工厂。Vinext 的同名入口是薄 facade，领域和契约直接引用原生声明。
