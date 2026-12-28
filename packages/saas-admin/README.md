# 可组合 Admin

应用在自己的 `admin/src/routes.tsx` 选择管理功能，由同一个 `admin/src/app.tsx` 接入独立 Vite 和生产宿主。共享包保留现有表格、表单和管理行为；宿主在加载 SPA 前检查真实管理员身份，每次 HTTP 操作继续独立授权。

```tsx
import { AdminApp } from "@xsaas/saas-admin/app.tsx";
import { identityAdminFeature } from "@xsaas/saas-admin/composition/features.ts";

const features = [identityAdminFeature];
const capabilities = { cms: false };
// Render with the URL locale supplied by the host or the standalone launcher.
<AdminApp locale={locale} features={features} capabilities={capabilities} />;
```

| 模块 | 职责 |
| --- | --- |
| [app.tsx](src/app.tsx) | 消息、主题、session/config bootstrap、AntD、查询缓存和一个浏览器 router |
| [composition/contracts.ts](src/composition/contracts.ts) | 功能贡献、screen loader、能力投影和自定义嵌套路由接口 |
| [composition/features.ts](src/composition/features.ts) | 六个可选功能：identity、billing、CMS、support、discovery、platform；同时派生导航和路由 |
| [runtime/route-data.tsx](src/runtime/route-data.tsx) | 显式异步 screen loader 和可重试错误边界 |
| [runtime/route-query.ts](src/runtime/route-query.ts) | 读取取消、身份/语言隔离、禁止拒绝重试和过期结果缓存 |
| [runtime/session-boundary.ts](src/runtime/session-boundary.ts) | 会话、账号、工作区和权限变化时重建 router，普通名称更新保留输入 |
| [features/](src/features/README.md) | 现有管理界面和同目录回归场景 |

目录导航见 [源码入口](src/README.md)，或直接进入 [composition](src/composition/README.md)、[runtime](src/runtime/README.md) 和 [testing](src/testing/README.md)。

管理首页仍是 `/admin` 用户列表。router 用 `localizedPathname({pathname:"/",locale})` 作为 basename，内部路径保留 `/admin/...`。功能未安装或能力关闭时不贡献菜单和页面；这不代替服务端权限判断。`composeAdminFeatures` 拒绝重复功能、等价 URL、嵌套路径冲突及路由实现与声明不一致。

screen 导出 `loadScreen({locale,params,searchParams,signal,actor})`，由 React Router loader 调用，返回现有 React 界面。读取只使用生成的 `browserActionClient`；表单使用生成的 `browser/<module>.ts` Action 反馈接口。原生 Date、Map、Set、File 和 undefined 由统一传输保留。复杂表格保持局部 HTTP 读取和 nuqs 查询状态；表单值与 dirty 基线仍归 RHF/编辑器持有。

CMS 集合的列表、新建、编辑共用外层 Admin router，浅查询更新和显式刷新分别保留原有语义；内链用原生 blocker，外链和关闭页面继续走 leave guard。`CmsWriteFeedback` 在切换页面后保留写入后续效果警告；`SimpleEditor` 自己注入共享 UI 编辑器消息。

数据库 Studio POST 与邮件下载 GET 由真实宿主保留原生协议。独立 Vite 转发 `/api`、`/auth` 和这些原生协议，保持浏览器 Origin；离开 Admin 的页面导航跳转宿主端口，使页面与 Vite 资源同属一个宿主。

迁移事实与完整路径见 [精确路由清单](../../.controller/application-composition/xsaasr-1/admin-route-manifest.json)。CMS 状态约束见 [工作区契约](../../docs/admin-console/client-workspace.md)。生成与检查按根 [AGENTS](../../AGENTS.md#check-scope-and-ownership) 选择。
