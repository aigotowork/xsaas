# 分隔线节点

统一水平分隔线的 DOM 包装与局部样式。

基础扩展集合注册 HorizontalRule，编辑器与正文样式消费匹配的 SCSS；工具条通过 setHorizontalRule 插入节点。

| 路径 | 职责 |
| --- | --- |
| [horizontal-rule-node-extension.ts](horizontal-rule-node-extension.ts) | 扩展 TipTap HorizontalRule，输出带 data-type 的 div/hr |
| [horizontal-rule-node.scss](horizontal-rule-node.scss) | 分隔线容器与选中状态样式 |

命令界面见 [分隔线按钮](../../controls/structure/horizontal-rule-button/README.md)；扩展导出见 [AGENTS.md](AGENTS.md)。
