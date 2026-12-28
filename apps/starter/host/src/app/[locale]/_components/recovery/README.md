# 页面恢复界面

为本地化缺页和异常提供返回首页、反馈与重试入口。

`not-found.tsx` 从请求解析语言，并独立提供 recovery 消息和 `FrameworkNavigationProvider` 后渲染共享 `RecoveryState`。框架可能在根布局之外渲染该边界，因此不能依赖根布局的 provider。共享 UI 位于 `@xsaas/saas-client/features/feedback/recovery-state.tsx`，同时供 SPA 的未知路由使用。传入重试回调时会先刷新数据再调用回调，没有回调时重新加载页面；HTTP 状态由框架边界决定。

| 路径 | 职责 |
| --- | --- |
| [recovery-state.tsx](recovery-state.tsx) | 导出共享恢复界面，保留 host 消费路径 |
| [recovery-state.stories.tsx](recovery-state.stories.tsx) | 演示本地化出口和受控重试；HTTP 状态、页面重载由应用验证 |

继续阅读：[404 入口](../../not-found.tsx)；[共享恢复界面](<../../../../../../../../packages/saas-client/src/features/feedback/recovery-state.tsx>)。
