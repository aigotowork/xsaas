# 团队邀请落点

在 `/team-invite?token=…` 接受团队邀请。

服务器先读取会话；匿名访客经登录页返回原邀请。客户端校验令牌并只调用一次 `acceptTeamInviteAction`，接受后等待现有 mutation 会话读取，再使用原生团队 slug 导航。同步期间保留处理状态，不依赖固定延时或框架刷新。

| 路径 | 职责 |
| --- | --- |
| [page.tsx](<../../../../../../apps/starter/host/src/app/[locale]/(auth)/team-invite/page.tsx>) | 元数据、令牌存在性与登录门禁 |
| [team-invite.client.tsx](<team-invite.client.tsx>) | 单次接受、权威会话同步、slug 导航与原生拒绝反馈 |
| [not-found.tsx](<../../../../../../apps/starter/host/src/app/[locale]/(auth)/team-invite/not-found.tsx>) | 邀请不可用时的恢复展示 |

邀请输入见[团队成员 schema](<../../../../../saas-server/src/modules/identity/schemas/team-membership.schema.ts>)；成员流程见[工作区设计](<../../../../../../docs/identity/workspaces.md>)。

Host 已准入而浏览器尚无快照时，同步仍从真实 HTTP 取得会话；已有身份变更或组件卸载后不执行旧导航。同步失败展示现有本地化恢复状态，不重放已接受操作，也不伪装成邀请过期。[产品屏幕回归](../../../runtime/product-screens.browser.tsx)覆盖延迟完成、失败、迟到结果和原生拒绝，完整应用流程保留真实成员数及邮箱匹配校验。
