---
schema: document
description: 账户认证现状、账号绑定与恢复风险，以及 OAuth 客户端和授权服务器的边界审查。
---

# 账户认证审查（替换前历史记录）

此文记录自研认证替换前的审查与选型，不代表当前实现。已选方案、实际支持和验收状态以 [Better Auth 任务](../../auth/.controller/better-auth.md) 为准。模板不保留旧凭据或 KV 会话兼容层。

范围：当前工作区的密码注册登录、Google 登录、Passkey、Cookie/KV 会话、密码恢复，以及 OAuth 授权服务的职责。只审查并记录反馈，未修改认证行为；工作区含其他任务尚未提交的变更。以下安全结论基于源码路径，未对线上账户或真实 Google 客户端进行攻击验证。

## 当前职责与依赖

```mermaid
flowchart LR
  Password[密码入口] -->|调用| Session[自研账户与会话]
  Passkey[SimpleWebAuthn 入口] -->|调用| Session
  Google[自研 Google OAuth/OIDC 客户端] -->|调用| Session
  Session -->|读取账户与凭据| D1[D1]
  Session -->|持久化会话| KV[KV]
  Session -->|写入凭证| Cookie[HttpOnly Cookie]
  Consent[本站 OAuth 授权入口] -->|要求已登录并验证邮箱| Session
  Consent -->|签发授权| Provider[Cloudflare workers-oauth-provider]
  Provider -->|提供访问令牌| Clients[API / MCP / CLI 客户端]
```

这是当前调用关系示意，未执行 Mermaid 渲染检查。原生声明仍是接口与数据模型的唯一来源。

| 能力 | 源码确认的状态 |
| --- | --- |
| Better Auth / Auth.js / Lucia 包 | 未使用；[auth.ts](../../../../../../saas-vinext/src/utils/auth.ts) 说明参考 Lucia 实现会话 |
| 密码 | 自研 PBKDF2-SHA256 封装，随机 salt，带版本的哈希及登录时升级 |
| Passkey | 使用 SimpleWebAuthn，注册与认证要求用户验证 |
| Google | 授权码 + S256 PKCE + state；首次登录可以创建本地账户 |
| GitHub 登录 | 未找到登录入口、回调、客户端凭据定义或身份字段；GitHub 运维登录与星标查询不属于此能力 |
| 通用外部 OAuth/OIDC 登录 | 未找到可配置的 provider/issuer 注册机制，现有客户端专用于 Google |
| 本站 OAuth 授权服务器 | 使用 Cloudflare 库，已有 scope、授权页面、令牌、刷新、撤销与客户端注册策略；面向 API/MCP/CLI，未找到完整 OIDC Provider 登录接口 |

Google ID Token 不验 JWS 签名是明确的实现选择：[google-sso.ts](../google-sso.ts) 仅处理从固定 Google token endpoint 经 TLS 直接取得的令牌，并检查 issuer、audience、authorized party、subject 与时效。不能据此直接断言浏览器可提交伪造 JWT；若未来扩大令牌来源，应重新评估该信任边界。

## 需要优先处理的行为

| 优先级 | 问题与证据 | 后续修复应验证的结果 |
| --- | --- | --- |
| 高 | [Google 回调](<../../../app/[locale]/(auth)/sso/google/callback/google-callback.action.ts>) 在按邮箱找到已有账户后直接写入 googleAccountId 并创建会话，未要求 email_verified 为 true；该字段只控制是否标记邮箱已验证。 | 未验证的外部邮箱不能授权访问已有本地账户；绑定应要求已有账户的认证证明，或受明确规则限制的邮箱所有权证明。 |
| 高 | 同一回调会合并未验证的本地账户，保留其密码和 Passkey。[密码注册](<../../../app/[locale]/(auth)/sign-up/sign-up.actions.ts>) 允许先持久化未验证账户；攻击者可先用受害邮箱和自有凭据注册，邮箱主人后来用 Google 登录会验证同一个账户，而攻击者仍可用旧凭据重新登录。 | 在真实邮箱主人完成注册或认领时，未验证注册残留的攻击者凭据、会话及恢复授权不能获得或继续保有访问权；覆盖密码与 Passkey 两条路径。 |
| 高 | [reset-password.ts](../../../account/reset-password.ts) 只更新 passwordHash 并删除本次重置令牌，未撤销现有浏览器会话。[auth.ts](../../../../../../saas-vinext/src/utils/auth.ts) 验证会话时不检查密码是否已更换。 | 明确恢复时撤销策略；恢复后，恢复前的失窃会话不得继续访问。覆盖跨存储失败及 KV 一致性，而非只验证新密码可用。 |
| 中 | [sign-in-auth.ts](<../../../app/[locale]/(auth)/sign-in/sign-in-auth.ts>) 发现任何 Passkey 都拒绝密码登录。密码重置不会改变此判断。 | 明确 Passkey 是可选登录方式还是强制策略；丢失全部 Passkey 的用户须有闭环恢复路径，不能显示重置成功却继续拒绝登录。 |
| 中 | [user-schema.ts](../../storage/user-schema.ts) 将 googleAccountId 放在 user 表上，且只有普通索引；没有第三方身份的唯一约束。Google 回调直接承担用户查询、绑定、创建及会话编排。 | 增加 GitHub/其他 provider 前，明确 Account 与 ExternalIdentity 的边界，身份至少以 provider/issuer + subject 唯一；并发绑定不能将同一外部身份绑定给多个账户。无需仅为重命名而拆分模块。 |
| 中 | 密码、Passkey、Google 注册都直接调用 [createPromotionAccount](../../promotion/referrals/account.ts)，账户创建与推广归因的表写入处在同一个必经 D1 batch 中；Google 回调还直接编排统计、验证与 CMS 缓存。 | 通用账户服务应拥有账户创建及身份绑定，推广模块通过明确的注册事实或扩展接口参与。保留当前需要原子落地的业务保证；不能只把依赖改成异步后丢失归因。 |

[README](../../../../../../../README.md) 仍称 Authentication with Lucia Auth，容易被理解为安装了 Lucia 包；应明确为参考 Lucia 的自研会话实现。

## 一致性取舍

[封禁设计](../../../../../../../docs/identity/suspension-and-blocklist.md) 已声明：最终一致的 KV list 可能漏掉刚写入的会话，该会话可继续认证到过期。[auth.ts](../../../../../../saas-vinext/src/utils/auth.ts) 的正常会话有效期为 30 天。它不是缺少登录时封禁检查，而是撤销的保证有限；作为可复用模板，应明确是否接受这一保证，敏感入口可考虑读取权威撤销状态。

## 建议次序与验证边界

先修正绑定、账户认领、会话撤销及 Passkey 恢复，再决定扩展 provider 时继续使用现有会话实现，还是迁移到认证框架。仅凭自研不足以支持立即迁移 Better Auth；还需评估 Vinext/Workers/D1/KV 适配、已有账户和会话迁移、Passkey 及现有 API/MCP 授权的集成成本。本次未进行外部框架的兼容性选型。

已执行 6 个相关单测文件，49 项通过：google-sso、Google 回调、密码登录、会话封禁、会话 Cookie、KV 会话。现有 Google 回调测试固定 email_verified 为 true；密码恢复集成测试只检查密码与令牌，未覆盖旧会话失效。这些通过结果不证明上表风险已被覆盖或修复。

已执行 `pnpx fallow audit`，退出码 1。其审计范围为当前分支相对上游 merge-base 的 3952 个变更文件，报告包含未使用代码、重复代码及其他全局问题；结果不能归因于本次仅新增的审查文档，本次也未越界修复这些全局改动。

## Better Auth 迁移评估

依据：当前官方文档索引明确为 1.7.x 稳定线，另有 1.8 beta。本次仅比较现有源码和官方能力，未安装依赖、生成迁移或执行 Workers/Vinext 兼容性 PoC；文档支持不等于本项目已通过运行验证。

### 能力匹配与职责

| 能力 | 官方支持与本项目适配判断 |
| --- | --- |
| Google、GitHub 与通用 OAuth/OIDC 登录 | 内置 social providers，加 Generic OAuth 插件。接入完成后增加提供方主要是凭据、回调、scope、profile 映射及账户绑定策略，不需重复实现协议。 |
| 密码、邮箱验证与恢复 | 原生支持，自定义 password.hash/verify 可接现有 PBKDF2 校验；迁移不必强迫所有用户修改密码。默认 scrypt 在 Workers 的成本仍需实测。 |
| Passkey、2FA、Magic Link、Email OTP | 官方插件覆盖。现有 Passkey 迁移须核对 RP ID/origin、userHandle、凭据和公钥编码、计数器，不能承诺仅改表名即可迁移。 |
| 组织及权限 | Organization 提供邀请、成员、静态权限及数据库动态角色；Admin 提供账户角色、封禁等。当前 team 是租户/工作区，语义更接近 Organization，而插件中的 Team 是组织内分组。不能直接按同名表替换。 |
| Stripe | 插件处理 Customer、订阅、webhook 验签与生命周期、试用、组织订阅及席位。authorizeReference 仍须由项目校验账单目标权限；当前工作区权益、额度、积分、预留结算、推广奖励和退款撤权并未因此自动获得。 |
| OAuth 2.1 Provider/OIDC/MCP | 官方有对应插件，可签发 ID Token 和 UserInfo。但当前 Cloudflare provider 的客户端、授权、令牌及 scope 策略需另行迁移；更换用户登录实现并不要求同时替换对外授权服务器。 |

### 实际改造范围

1. **运行入口，中等。** 官方支持 Hono 的标准 Request/Response handler，以及 Workers 的 nodejs_compat。仓库已有两者，可挂到 Hono 网关而不依赖 Next App Router auth catch-all。Drizzle 文档已有 Relations v2 入口，但当前 Drizzle 1.0 RC、D1 withSession 和 Vinext Cookie/RSC 行为仍需集成验证。
2. **数据与已有凭据，中到高。** 对齐 user/account/session/verification 与 Passkey schema，保留业务 user ID；将现有 googleAccountId 和 passwordHash 转为 provider/credential account。当前 emailVerified 是时间戳，Better Auth 的验证状态不能直接按字段名映射；业务需要验证时间时须单独保存。
3. **会话与消费端，中等。** 当前约 130 个非测试文件涉及 getCurrentSession/requireVerifiedEmail/requireAdmin/requireCookieSession。复用应用的身份入口可以集中切换实现，但 KV Session DTO、前端 Zustand、选中工作区、设备会话列表、退出和撤销必须实改。应切换为一套有效会话体系，避免长期双读双写；切换时可要求已有浏览器会话重新登录，保留登录态则是额外工作。
4. **业务规则和副作用，中等。** 注册 blocklist、封禁级联撤销和订阅处理、locale、邮件、推广归因、统计及个人工作区初始化需要接回清晰的服务边界。D1 不支持传统事务，不能假定数据库 after hook 与账户创建之间具有现有单 batch 的原子保证。
5. **完整插件替换，较大。** 如果连组织、权限、Stripe、API Key、OAuth provider 一并替换，就涉及租户、账单和机器客户端的模型、数据及公开行为迁移，已超出单纯认证替换。

无历史账户的模板可明显减少第 2 项成本；需保留线上密码、Passkey、订阅与客户端授权时应按中到大型迁移安排。本次不以未执行的 PoC 给出精确工期。

### 安全与存储配置不能省略

- Better Auth 默认不在密码重置时撤销其他会话；须明确启用 emailAndPassword.revokeSessionsOnPasswordReset。
- 同邮箱 OAuth 登录默认仍可能隐式绑定；可启用 account.accountLinking.disableImplicitLinking，并设计已登录后的显式绑定与邮箱验证/账户认领流程。trustedProviders 会允许未验证邮箱参与自动绑定，不能仅因提供方知名就无条件加入。
- SecondaryStorage 的 1.7 接口包含 getAndDelete 和 increment；普通 Cloudflare KV 不能靠 get/put/delete 组合得到原子的消费和计数保证。可以优先用 D1 持久化会话和验证状态，再根据实际需求选择缓存/限流存储，不必为迁移额外引入 Redis。
- Cookie cache 和 secondary storage 都影响撤销时效。对要求及时失效的入口，应查询权威状态或关闭相关缓存；采用框架不会自动消除平台一致性取舍。
- Stripe 插件当前文档采用 Stripe SDK ^23，仓库为 ^22.3.0；启用该插件时额外核对 SDK/API 与现有 webhook 兼容性。既有 Stripe Customer/Subscription 必须复用和迁移，不能因启用注册钩子就重复创建。税务、支付方式和业务权益仍是应用/Stripe 配置责任。

建议方向：用 Better Auth 承接标准认证，保留稳定的应用身份入口；组织权限按行为一致性决定是否收敛到插件，现有业务计费独立保留。先完成认证与安全策略切换，再决定其他插件的替换范围，避免同一身份、成员关系或订阅出现两套权威状态。

官方依据：[文档版本索引](https://better-auth.com/docs/llms.txt)、[Hono / Workers](https://better-auth.com/docs/integrations/hono)、[Drizzle](https://better-auth.com/docs/adapters/drizzle)、[数据库与 hooks](https://better-auth.com/docs/concepts/database)、[账户绑定](https://better-auth.com/docs/concepts/users-accounts#account-linking)、[密码重置撤销](https://better-auth.com/docs/authentication/email-password#revoking-sessions-on-password-reset)、[会话缓存](https://better-auth.com/docs/concepts/session-management)、[Generic OAuth](https://better-auth.com/docs/plugins/generic-oauth)、[Organization](https://better-auth.com/docs/plugins/organization)、[Admin](https://better-auth.com/docs/plugins/admin)、[Stripe](https://better-auth.com/docs/plugins/stripe)、[OAuth Provider](https://better-auth.com/docs/plugins/oauth-provider)。
