# 内容图标呈现

为公共导航和 CMS 管理预览呈现同一份已净化 SVG 及节点类型回退。服务端负责净化和内容持久化；本目录只拥有渲染、颜色支持判断与回退视觉。

| 路径 | 职责 |
| --- | --- |
| [cms-icon.tsx](cms-icon.tsx) | 呈现安全 SVG，以独立命名空间隔离文档 ID；同时提供 currentColor 判断和对应消息键 |
| [cms-navigation-node-icon.tsx](cms-navigation-node-icon.tsx) | 优先使用指定图标，否则按 page/group 选择统一图案、颜色与调用方尺寸 |

ID 重写复用 [唯一命名空间工具](../../lib/icon-id-namespace.ts)，不会代替 SVG 净化。调用方的接入要求见 [生成指南](AGENTS.md)；其他基础组件见 [上级入口](../README.md)。
