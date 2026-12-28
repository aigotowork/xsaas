# Starter 产品 SPA

[StarterClientApp](src/app.tsx) 是独立 Vite 和生产主机共用的入口，仅接收 `{locale, basename?}`。`basename` 是语言前缀；业务数据通过同源 HTTP 读取。生产主机保留登录准入、文档元数据和原生认证/OAuth/公共页面。

应用组合见 [src](src/README.md)，独立浏览器挂载见 [dev](dev/README.md)。

| 路径 | 功能 |
| --- | --- |
| `/dashboard` | 当前真实工作区及可用操作 |
| `/dashboard/teams`、`/dashboard/teams/create`、`/dashboard/teams/:teamSlug` | 团队、邀请、成员和工作区密钥 |
| `/dashboard/billing`、`/dashboard/teams/:teamSlug/billing` | 订阅、扩展项、付款确认和门户 |
| `/dashboard/billing/history` | 权益、消耗、购买、履约及分笔付款事实 |
| `/dashboard/promotions` | 推荐、活动参与、兑换和奖励历史 |
| `/settings` 及 `api-mcp`、`sessions`、`security` | 资料、语言、账户凭据、会话和安全设置 |
| `/notifications` | 收件箱、未读筛选和分页 |

未知产品路径显示现有本地化恢复界面。[routes.tsx](src/routes.tsx) 还组合独立开发入口所需的原生认证表单，生产认证路由仍由主机提供。

[dev/main.tsx](dev/main.tsx) 解析 URL 语言后挂载同一入口；[vite.config.ts](vite.config.ts) 从应用 manifest 读取端口与输出目录，同源代理 `/api`、`/auth`，原生站点文档导航转至同主机名的 host 端口以加载正确资源，可选接入 Inspection。独立开发使用与 `SITE_URL` 相同的回环主机名；认证仅允许配置生成的有限开发来源，生产策略不变。命令由仓库的显式应用选择入口提供，见 [项目结构](../../../docs/development/structure.md)。
