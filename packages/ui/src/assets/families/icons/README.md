# 通用语义图标

把具名 Lucide 来源绑定为界面用途明确的组件，每个组件同时暴露 `.asset` 定义。

站点导航、Dashboard、基础 UI 与工作台使用这些分类入口；`source.ts` 通过 semanticVector 统一记录来源与许可。

| 路径 | 职责 |
| --- | --- |
| [actions.ts](actions.ts) | 新增、保存、复制、搜索、重试与删除等动作 |
| [navigation.ts](navigation.ts) | 方向、菜单、位置与外部目标 |
| [feedback.ts](feedback.ts) | 成功、警告、失败与加载状态 |
| [subjects.ts](subjects.ts) | 用户、工作区、内容、配置等对象与领域标识 |
| [source.ts](source.ts) | lucideAsset：语义用途到 Lucide SVG 的绑定适配 |

修改分类或来源时看 [SVG 适配](../../vectors/README.md) 与 [素材契约](../../README.md)；消费者继续按具体分类导入。
