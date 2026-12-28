# CMS 媒体管理

提供媒体库分页入口，以及单个媒体的预览、元数据和使用情况详情。

CMS 首页和侧栏链接媒体库；服务端表格通过生成的 CMS Action 读取分页，客户端组件处理删除与刷新。

| 路径 | 职责 |
| --- | --- |
| [screen.tsx](<screen.tsx>) | 读取 URL 页码，在局部 Suspense 内组合存储资源入口与媒体表格。 |
| [_components/](<_components/README.md>) | 服务端分页读取、客户端列表/删除和大小格式化。 |
| [[mediaId]/](<[mediaId]/README.md>) | 媒体详情、条目引用和 alt 编辑。 |

媒体业务入口见 [CMS 服务](<../../../../../saas-server/src/modules/cms/README.md>)；上传和选图入口见 [图片节点](<../_components/editor/image-upload-node/README.md>)。
