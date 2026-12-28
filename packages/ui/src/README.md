# 设计系统

拥有共享视觉语义、样式、基础组件、编辑器与素材；业务流程和页面布局由各领域拥有。应用从 [index.css](index.css) 加载公共样式，Storybook 与[独立工作台](../../../tools/design-system-workbench/README.md)消费同一实现。

| 直属入口 | 职责 |
| --- | --- |
| [tokens/](tokens/README.md) | 基础尺度、语义角色与构建期断点 |
| [themes/](themes/README.md) | 与 light/dark 独立的视觉风格包 |
| [styles/](styles/README.md) | 全局渲染、公共类与内容阅读样式 |
| [adapters/](adapters/README.md) | Tailwind 输出和按需加载的 TipTap 资源 |
| [assets/](assets/README.md) | 语义素材契约、来源和显式主题解析 |
| [components/](components/README.md) | 按用途组织的基础 UI 组件 |
| [editor/](editor/README.md) | 通用 TipTap 控件、节点、扩展和工具 |
| [hooks/](hooks/README.md) | 侧栏和编辑器使用的浏览器媒体订阅 |
| [lib/](lib/README.md) | 类名合并与跨渲染环境共用的 SVG ID 命名空间 |
| [index.css](index.css) | 不加载后台/编辑器专属资源的浏览器入口 |
| [AGENTS.md](AGENTS.md) | 使用与维护约束 |

修改视觉规则看[设计角色与采用边界](../../../docs/development/design-system.md)，修改组件索引看[生成工具](../../../tools/design-system/components/README.md)，规则范围看[样式门控](../../../tools/lint/oxlint/design-system/README.md)。迁移与验证保留在[原任务](../../../.controller/css-design-system/task.md)；讨论稿由设计专题链接，未作为新规范生效。
