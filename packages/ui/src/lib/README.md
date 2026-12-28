# 视觉纯工具

为组件、编辑器与共享内容渲染提供无框架 I/O 的样式和 SVG 文档工具。产品规则、会话和接口调用不属于这里。

| 路径 | 职责 |
| --- | --- |
| [utils.ts](utils.ts) | 通过 clsx 和 tailwind-merge 合并条件类名与冲突工具类 |
| [icon-id-namespace.ts](icon-id-namespace.ts) | 为 SVG ID 及其 url/href 引用加命名空间，保留外部引用 |

命名空间工具由 [CMS 图标](../components/content/README.md) 与 [服务端 SVG 净化实现](../../../saas-server/src/modules/cms/icons/svg-markup.ts) 共用；安全净化仍由服务端拥有。更改视觉约定前读 [UI 入口](../README.md)。
