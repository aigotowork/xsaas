# CMS 媒体详情

展示媒体预览、存储信息、alt 文本及引用它的内容条目。

从媒体表格进入；`getCmsMediaDetailsAction` 提供媒体和引用关系，返回链接保留媒体库页码，alt 由本地客户端组件编辑。

| 路径 | 职责 |
| --- | --- |
| [screen.tsx](<screen.tsx>) | 读取详情并按集合展示引用条目；缺失返回 notFound。 |
| [_components/](<_components/README.md>) | 更新或清空 alt 的客户端交互。 |

列表与文件大小格式见 [媒体列表组件](<../_components/README.md>)。
