# CMS 导航区域布局

为导航工作台安排工具栏、反馈、树、节点面板和弹窗区域。

CmsNavigationManagerImpl 提供各业务块；本层负责响应式组合和局部布局样式。

| 路径 | 职责 |
| --- | --- |
| [cms-navigation-layout.tsx](<cms-navigation-layout.tsx>) | 以明确 slot 组合导航工作台，窄屏按阅读顺序排列树与面板。 |
| [cms-navigation-layout.scss](<cms-navigation-layout.scss>) | 导航区域的尺寸、滚动与响应式样式。 |

草稿与事件拥有者见 [导航编辑组件](<../_components/README.md>)。

[cms-navigation.tokens.scss](<cms-navigation.tokens.scss>) 是导航高度、列宽、行高的局部拥有者；间距复用共享语义。布局消费这些变量，树的展开、选择和滚动寿命仍由组件持有。

SCSS 入口通过 `@use` 加载本地 token；响应式条件消费设计系统共享 `$wide-min`，保持 80rem 断点及树的现有滚动几何。
