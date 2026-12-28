# CMS 导航编辑组件

由配置导航页面消费，管理一份树草稿、节点选择、移动、翻译、图标与保存结果。

manager 通过生成的 CMS Actions 保存和翻译；纯树模型统一移动与路径计算。树和面板接收显式状态及事件，公开图标 renderer 负责预览。

| 路径 | 职责 |
| --- | --- |
| [cms-navigation-manager.tsx](<cms-navigation-manager.tsx>) | 导航编辑器的延迟客户端入口。 |
| [cms-navigation-manager.impl.tsx](<cms-navigation-manager.impl.tsx>) | 持有草稿、URL 选择、离开保护及服务端保存回执。 |
| [cms-navigation-editor-blocks.tsx](<cms-navigation-editor-blocks.tsx>) | 工具栏、反馈和添加页面弹窗。 |
| [cms-navigation-node-panel.tsx](<cms-navigation-node-panel.tsx>) | 选中节点的内容、层级、图标和语言编辑。 |
| [cms-navigation-tree.tsx](<cms-navigation-tree.tsx>) | 把 AntD 树选择与拖放映射到共享移动规则。 |
| [cms-navigation-row.tsx](<cms-navigation-row.tsx>) | 节点路径、发布状态和翻译覆盖展示。 |
| [cms-navigation-tree-model.ts](<cms-navigation-tree-model.ts>)、[cms-navigation-tree-model.test.ts](<cms-navigation-tree-model.test.ts>) | 树变换、移动许可、路径、选中视图及纯规则回归。 |
| [cms-icon-picker.tsx](<cms-icon-picker.tsx>) | 首次打开时加载并保留图标弹窗。 |
| [cms-icon-picker-dialog.tsx](<cms-icon-picker-dialog.tsx>) | 图标集搜索、自定义 SVG 解析及完整选择数据。 |

布局入口见 [导航布局](<../_layouts/README.md>)；持久化规则见 [CMS 服务](<../../../../../../../saas-server/src/modules/cms/README.md>)。

[cms-navigation.stories.tsx](<cms-navigation.stories.tsx>) 覆盖真实懒加载工作台、树选择、节点编辑和失败保存后的草稿保留；[cms-icon-picker.stories.tsx](<cms-icon-picker.stories.tsx>) 覆盖已固定图标复用和搜索错误。编辑树装配复用领域的 `assembleNavigationTree`，孤立节点和兄弟排序规则只有一个实现；预览不会保存或调用 AI。

树行的 `aria-selected` 直接投影受控的 `selectedNodeId`，弥补当前 rc-tree 将可选择性代入该属性的行为；原有选择、展开、揭示与拖放合同保留。图标场景等待原生弹窗完成关闭及恢复焦点，再检查重开，不使用固定延时或手动聚焦。

图标重新打开后分别观察 dialog 的挂载和可见性，避免把 enter-prepare 的存在等同于已显示。原有选择载荷、首次关闭和焦点恢复断言仍全部执行。
