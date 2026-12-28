# 应用局部失败反馈

为账户设置、会话、团队密钥和通知提供可恢复的读取失败卡片。

页面读取适配器或错误边界提供已本地化消息；组件只负责显示和重试，调用 reset 回调或框架 refresh。

| 路径 | 职责 |
| --- | --- |
| [page-error-state.tsx](page-error-state.tsx) | 显示错误消息、重试按钮与执行状态 |
| [page-error-state.stories.tsx](page-error-state.stories.tsx) | 键盘调用边界 reset 与独立框架 refresh 的真实恢复卡片 |

继续阅读：[页面读取结果适配](../../../../saas-vinext/src/utils/page-action-result.ts)；[全页恢复界面](../../../../../apps/starter/host/src/app/[locale]/_components/recovery/README.md)。
