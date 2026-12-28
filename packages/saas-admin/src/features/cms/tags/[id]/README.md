# CMS 标签编辑详情

显示指定标签的编辑表单、语言兄弟和按集合分组的实际引用条目。

列表与语言切换进入本页；应用 tags 服务读取标签和使用关系，TagForm 与 TagLocaleSwitcher 处理写入。

| 路径 | 职责 |
| --- | --- |
| [screen.tsx](<screen.tsx>) | 验证管理员并读取标签；缺失时返回列表，复制翻译回退时保留提示。 |

表单和翻译操作见 [标签组件](<../_components/README.md>)。
