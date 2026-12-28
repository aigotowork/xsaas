# Admin 路由与读取生命周期

本目录把 [功能贡献](../composition/README.md) 接入 React Router 与 TanStack Query，保留原生 HTTP 结果和授权失败语义。[AdminApp](../app.tsx) 持有 provider、router 创建/销毁和操作完成后的刷新；领域 screen 与局部面板调用这里的适配。

| 文件 | 职责 |
| --- | --- |
| [route-data.tsx](route-data.tsx) | 加载显式 screen 模块，保留重复查询值、locale 和 actor，渲染 loader 结果及可重试错误边界 |
| [route-query.ts](route-query.ts) | 用身份、语言和语义参数组成读取键；取消同键旧请求，合并导航/查询信号并拒绝缓存已取消结果 |
| [session-boundary.ts](session-boundary.ts) | 根据会话、账号、验证状态、工作区、角色和权限形成隔离边界；名称等外观变化保持边界稳定 |
| [use-admin-read.ts](use-admin-read.ts) | 为独立面板提供同一身份/语言规则下的 Suspense 读取，向 HTTP 转发取消信号 |
| [read-lifetime.ts](read-lifetime.ts) | 在原生调用前后检查取消，订阅既有 session boundary 并终止身份/权限已变化的读取，不自动重试 mutation |
| [errors.ts](errors.ts) | 解释原生资源与授权错误，传播拒绝/取消，并通过共享 locale URL 规则执行重定向 |
| [lazy-component.tsx](lazy-component.tsx) | 用 React lazy/Suspense 加载可选编辑器和诊断工具 |
| [entry-feedback.tsx](entry-feedback.tsx) | 应用所选 Admin.Shell 的入口/路由失败与重试反馈，无 CMS 业务依赖 |
| [workspace-query-adapter.tsx](workspace-query-adapter.tsx) | 保留既有 Admin 浅查询行为；有草稿阻断需求的应用显式选择共享 router query adapter |

[route-data.test.tsx](route-data.test.tsx) 覆盖输入与懒加载取消，[route-query.test.ts](route-query.test.ts) 覆盖旧请求取代、迟到结果和缓存隔离，[session-boundary.test.ts](session-boundary.test.ts) 覆盖权限变化与外观更新。

AdminRouteError 使用共享浏览器诊断报告被边界接住的 loader/render fault；HTTP已报告的fault不重复写。原重试、未找到、登录导航与取消语义保持；日志只保留有限关联信息及可定位代码资源，不保页面URL/输入。见[tracing](../../../../docs/runtime/tracing.md)。

HTTP 业务规则和授权归 canonical 服务端操作；表单值与 dirty 基线归 [features](../features/README.md)。CMS 的浅查询 adapter、blocker 和外链/unload 协作见 [集合工作区](<../features/cms/[collection]/_workspace/README.md>)。返回 [源码入口](../README.md)。

AdminApp 接收应用 messages、shell 与可选 queryAdapter，shell 位于真实 Intl/query/router/session runtime 内。Starter 显式保留原全域导航和 CMS feedback；Example 只装资料领域、必要壳消息与账户链接。选装不改变身份修订、取消、query 清理或 router disposal 合同；组合行为尚需中央运行接收。
