# 图片节点样式

为已保存正文和编辑器中的图片提供共享布局与选择表现。

由 CMS 编辑器与 [正文样式入口](../../../styles/content/README.md) 显式加载，共享 TipTap 内容 tokens。

| 路径 | 职责 |
| --- | --- |
| [image-node.scss](image-node.scss) | 图片宽高约束、块间距和选中轮廓 |

响应式图片 URL 和序列化属性见 [CMS image extension](../../../../../saas-server/src/modules/cms/rendering/cms-image-extension.ts)；本目录只维护呈现。
