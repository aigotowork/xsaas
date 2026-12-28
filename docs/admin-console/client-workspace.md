---
schema: document
description: 完整 Admin SPA、功能贡献和 CMS 编辑工作区的现行导航与数据边界
status: active
owner: saas-admin
related: [../runtime/rendering-and-navigation.md, ../development/application-composition/client-and-admin.md]
last_updated: 2026-11-07
---

# Admin 客户端工作区

> [文档地图](../README.md) · [领域入口](README.md) · [共享 Admin](../../packages/saas-admin/README.md)

Starter 的完整 `/admin/...` 由同一份纯 React 管理应用接管，独立 Vite 和生产 Vinext 使用相同入口。CMS 集合的列表、新建、编辑是其中的一项功能贡献，复用整个 Admin 的 data router、身份、消息和查询寿命。公开站点和原生协议仍由宿主拥有。

[多应用设计](../development/application-composition/client-and-admin.md)拥有整体边界。历史 CMS 试点执行证据保留在 `.controller/`，不能代替当前完整 Admin 的运行验证。

读取保持 Admin 原有 router/query 所有权。loader 合并导航和 Query signal，独立面板使用 Query signal；二者在 `readWithinAdminLifetime` 内订阅既有身份边界，session、workspace 或权限变化立即 abort，原生调用前后检查 signal，迟到结果不得进入缓存。普通外观更新保留身份边界；locale/身份变化仍由 AdminApp dispose router 并清 query。操作完成继续由现有 completion 订阅 invalidate/revalidate，不增加第二套查询注册表。mutation 提交与 promotion 原命令/回执恢复保持原合同。以上源码变更仍待中央浏览器与原生回归接收。

## 组合与入口

```mermaid
flowchart LR
  Host[宿主 locale / live-admin 准入] --> Entry[应用 StarterAdminApp]
  Vite[独立 Vite / createRoot] --> Entry
  Entry --> App[共享 AdminApp]
  Features[应用选择的功能贡献] --> App
  App --> Router[一个 React Router data router]
  Router --> CMS[CMS 列表 / 新建 / 编辑]
  Router --> Other[身份 / Billing / 通信 / SEO / 运维]
  CMS --> HTTP[生成的 cookie HTTP client]
  Other --> HTTP
  HTTP --> Native[原生契约 / procedure / service]
```

| 事实 | 唯一来源 |
| --- | --- |
| 选装功能与产品扩展 | [starter admin routes](../../apps/starter/admin/src/routes.tsx) 选择共享功能贡献 |
| 同源开发与生产组件 | [StarterAdminApp](../../apps/starter/admin/src/app.tsx)，开发启动器只负责 createRoot |
| router、消息、主题和查询生命周期 | [AdminApp](../../packages/saas-admin/src/app.tsx) |
| 贡献类型、路由与菜单组合 | [composition](../../packages/saas-admin/src/composition/) |
| 生产浏览器加载边界 | [host mount](../../apps/starter/host/src/app/[locale]/_components/runtime/admin-app.tsx) |
| CMS route 与 loader | [createCmsCollectionRoute](../../packages/saas-admin/src/features/cms/[collection]/_workspace/workspace.tsx) |
| 服务端操作、权限和读写 | 同一套 saas-server 原生契约、procedure 与领域能力 |

宿主 catchall 只负责直接访问/刷新、locale 和真实管理员入口检查，不再通过 RSC props 供应业务列表、详情或统计。每次 HTTP 操作继续检查实时权限与能力；前端菜单和入口检查不能替代后端授权。原有数据库 Studio query 和邮件正文流继续使用专用宿主协议。

## 路径与状态

router 的 basename 仅为 `localizedPathname({ pathname: "/", locale })` 的 locale 前缀；route 声明保留完整 `/admin/...` 站内路径。不能在 basename 和子 route 重复拼接 admin 或 locale。Admin 只创建一个 data router，CMS 贡献嵌套 routes，不在 screen 内再创建浏览器 router。

| 用户路径 | Screen 与数据 |
| --- | --- |
| `/admin/cms/:collection` | 列表上下文与有界分页；query 保留筛选、页码和排序 |
| `/admin/cms/:collection/new` | 当前集合配置、共享 schema 与新建表单 |
| `/admin/cms/:collection/:entryId` | 新鲜条目、标签、语言兄弟、过时字段与公开 URL |

内部路径使用 React Router Link/navigate，跨出工作区使用导航端口的文档跳转。后退/前进、replace、查询与原生新标签页语义保持。router 离开时 dispose，不读取或复制 Vinext 私有 history 字段。

Admin 使用 CMS 已有的 [custom query adapter](../../packages/saas-admin/src/features/cms/[collection]/_workspace/query-adapter.tsx) 观察 URL 并复用当前 router，避免重复 patch history。产品 SPA 的 adapter 由其自己的 ProductApp 拥有，宿主只在需要的公开页面局部安装 Next adapter。query 默认 shallow；网络读取由真实查询条件显式触发。

## 数据、授权与提交

所有业务读取、写入由应用生成的 browser client 访问私有 cookie HTTP，复用原生 operationId、schema、procedure 和服务，不为 UI 手工添加一份 URL/权限注册表。CMS 能力关闭、匿名或管理员被撤权时，由实际操作边界拒绝；编辑读取还校验条目归属当前集合。

Admin 的 [route query](../../packages/saas-admin/src/runtime/route-query.ts) 将查询键绑定到身份、locale 与参数，转发导航和查询的取消信号；旧导航结果不能覆盖当前 screen。身份改变或退出清除过期 query/context，不跨用户、工作区共享数据。列表保留真实 total/cursor 和有界条件，读取失败不伪造为空列表或零统计。

保存、删除、翻译、版本恢复及标签/媒体操作仍调用原生领域能力。共享完成事件负责对应 SPA 查询的更新/失效；Next 路径失效由框架完成适配器拥有。提交成功后的后效失败保留 warning/committed 语义，不能把已提交写入呈现为可随意重试的未执行状态。

## 草稿与离开

| 状态 | 拥有者与寿命 |
| --- | --- |
| 当前 screen、筛选、分页和可分享条件 | React Router / nuqs；URL 为唯一来源 |
| 条目、列表与统计 | 生成 client / query cache；身份与范围隔离 |
| 编辑输入和 dirty | RHF + 原生共享 schema；更换条目重新初始化，失败保留输入 |
| 内部未保存离开 | useBlocker 对接确认；取消留在表单，确认后继续原导航 |
| 站外离开、刷新或关页 | 共享离开保护与 beforeunload |
| 发布、恢复与公开缓存 | CMS 领域服务及其既有完成合同 |

[CMS leave guard](../../packages/saas-admin/src/features/cms/[collection]/_workspace/use-workspace-leave-guard.ts) 与通用离开保护划分内部和文档导航，避免同一次离开弹出两次确认。React Router 不保存已卸载表单；默认不新增跨刷新未保存草稿恢复，也不永久挂载所有 screens。

## 验证与扩展

新增管理功能时，在应用选择的贡献中声明 screens、导航和能力要求，复用原生读取/写入契约和相同 query/反馈边界。独立界面可替换共享壳，不复制权限、service 或操作注册。

集中验证覆盖独立 Vite 与生产宿主的同一入口、深链刷新/404、locale、真实 cookie/live-admin、内部无业务 RSC 导航、取消竞态、query/history、草稿离开、保存/恢复及 Studio/邮件原生资源。既有 CMS 发布、排期、翻译、版本与搜索场景继续保留；当前执行结果见迁移任务，不能以源码抽出或路由安装完成代替验收。
