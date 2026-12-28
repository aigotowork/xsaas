# 媒体与断点订阅

为 UI 侧栏、图片上传和高亮控件提供客户端媒体状态。共享客户端保留指向这些实现的兼容导出，媒体订阅只有一份实现。

| 路径 | 职责 |
| --- | --- |
| [use-is-breakpoint.ts](use-is-breakpoint.ts) | 订阅调用方给定的 min/max 断点，挂载后取得状态并在卸载时移除监听 |
| [useMediaQuery.ts](useMediaQuery.ts) | 将命名尺寸和范围映射到 usehooks-ts 媒体查询，保持首次渲染稳定 |

修改组件布局时由 [基础组件](../../components/README.md) 或 [编辑器](../../editor/README.md) 进入；元素与光标测量在 [客户端视窗组合](../../../../saas-client/src/hooks/viewport/README.md)。
