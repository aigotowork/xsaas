# 布局与披露原语

为内容区域提供折叠、滚动和分隔结构。

Dashboard 布局、页头与页面内容组合这些 Base UI 适配；容器尺寸和页面布局由调用方决定。

| 路径 | 职责 |
| --- | --- |
| [accordion.tsx](accordion.tsx) | 多个关联内容分区的展开/折叠 |
| [collapsible.tsx](collapsible.tsx) | 单个内容区域的展开触发器与面板 |
| [scroll-area.tsx](scroll-area.tsx) | 滚动视口、滚动条与角落结构 |
| [separator.tsx](separator.tsx) | 水平/垂直分隔与装饰语义 |

[accordion.stories.tsx](accordion.stories.tsx) 展示单选/多选折叠、次要说明、Separator 和真实 ScrollArea 内的长历史；键盘操作与末尾链接的可达性由场景断言。

当前 Base UI Accordion 遵循原生 Tab/Shift+Tab 顺序；其 `orientation`/`loopFocus` 已不再控制焦点。场景使用 Tab 访问各标题、Enter 切换展开，不添加自定义方向键行为。

完整导出与接入条件见 [AGENTS.md](AGENTS.md)，精确 props 看对应源码；分类导航见 [基础组件](../README.md)。
