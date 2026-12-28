# 浏览器测量 Hooks

复用视窗、元素、媒体查询、滚动与编辑光标测量。每个 Hook 保留独立状态、订阅和取消/卸载清理，不增加统一入口或业务状态容器。

| 文件 | 职责 |
| --- | --- |
| [use-window-size.ts](use-window-size.ts) | 视窗尺寸 |
| [use-element-rect.ts](use-element-rect.ts) | 元素和文档几何测量 |
| [useMediaQuery.ts](useMediaQuery.ts) | 对 UI 原生媒体查询订阅的兼容导出；断点订阅直接消费 [UI Hook](../../../../ui/src/hooks/viewport/use-is-breakpoint.ts) |
| [use-scrolling.ts](use-scrolling.ts) | 滚动状态 |
| [use-cursor-visibility.ts](use-cursor-visibility.ts) | 组合视窗和元素尺寸，保持编辑光标可见 |

光标 Hook 直接复用本目录尺寸 Hook；节流能力从 [use-throttled-callback](../use-throttled-callback.ts) 取得。媒体订阅实现由 [UI viewport](../../../../ui/src/hooks/viewport/README.md) 拥有。Action、会话、导航和计时清理仍在 [共享 Hooks](../README.md)。
