# 共享浏览器 Hooks

为应用与后台界面复用 Action 反馈、会话刷新、导航协调及浏览器测量行为。

页面和通用组件直接消费这些 hooks；服务端状态通过同一契约生成的私有 browser HTTP 取得，客户端快照由 state 保存。

按具体浏览器行为选 Hook。尺寸/光标测量、导航协调、会话刷新与 Action 反馈分别拥有自己的状态和 cleanup；短 Hook 可保持独立。计时器、节流和卸载回调只提供生命周期能力，业务权限和服务端资源由生成操作与所属领域负责。

| 路径 | 职责 |
| --- | --- |
| [use-app-action.ts](<use-app-action.ts>)、[use-managed-loading-toast.ts](<use-managed-loading-toast.ts>) | 类型化 Action 生命周期、通用反馈与 loading toast 清理 |
| [use-fetch-session.ts](<use-fetch-session.ts>)、[use-sign-out.ts](<use-sign-out.ts>) | 私有 HTTP 会话刷新、登出和客户端清理 |
| [useChangeLocale.ts](<useChangeLocale.ts>)、[use-navigate-after-auth.ts](<use-navigate-after-auth.ts>) | 切换语言、登录后 locale 与目标导航 |
| [use-navigate-after-close.ts](<use-navigate-after-close.ts>)、[use-unmount.ts](<use-unmount.ts>) | 弹层关闭后导航及卸载回调 |
| [use-leave-guard.ts](<use-leave-guard.ts>)、[use-before-unload.ts](<use-before-unload.ts>) | 未保存修改的站内/离页保护 |
| [viewport/](viewport/README.md) | 视窗、元素、媒体查询、滚动与编辑光标测量；保留各 Hook 原生订阅和 cleanup |
| [use-throttled-callback.ts](<use-throttled-callback.ts>)、[use-interval-when.ts](<use-interval-when.ts>) | 节流回调与条件计时 |
| [use-copy-to-clipboard.ts](<use-copy-to-clipboard.ts>) | 剪贴板复制及界面反馈 |
| [use-fetch-session.test.ts](<use-fetch-session.test.ts>)、[use-leave-guard.test.ts](<use-leave-guard.test.ts>)、[use-leave-guard-navigation.test.ts](<use-leave-guard-navigation.test.ts>) | 刷新策略与离页保护验证 |

客户端状态见[state](../runtime/state/README.md)，Action 迁移见[统一操作指南](../../../../docs/development/contract-driven-migration.md)。修改测量行为从 [viewport](viewport/README.md) 的光标与尺寸组合进入；订阅、延迟导航和 loading toast 的修改需保留各 Hook 的取消与卸载清理。

私有工作区的必需会话启动、可选初读合并及无 hint 的被动撤销契约见[浏览器运行时](../runtime/README.md)。`useFetchSession` 的 manual/mutation 会取代较早读取；workspace 会合并有效读取并等待真实结果，保留 revision/abort 隔离。

`useSignOut` 在原生成功后按[共享会话退出契约](../runtime/state/README.md)清除身份，再通过既有 locale helper 文档导航到公共首页；拒绝不清除身份。`useFetchSession` 在已确认离开期间不再启动读取，先前读取仍由原 revision 订阅取消。
