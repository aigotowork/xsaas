# 团队邀请框架入口

为带 token 的团队邀请提供本地化页面。缺少 token 时进入登录；匿名访客登录后返回原邀请 URL，已有会话则进入共享接受邀请界面。

| 路径 | 职责 |
| --- | --- |
| [page.tsx](<page.tsx>) | token、会话与登录返回路径处理 |
| [not-found.tsx](<not-found.tsx>) | 邀请流程的恢复展示 |

邀请交互见[共享团队邀请功能](<../../../../../../../../packages/saas-client/src/features/auth/team-invite/README.md>)；成员与邀请规则见[teams 领域](<../../../../../../../../packages/saas-server/src/modules/teams/README.md>)。
