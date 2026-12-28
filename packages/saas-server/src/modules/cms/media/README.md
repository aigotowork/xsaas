# CMS 媒体与图片

管理媒体记录、对象上传、正文引用和图片读取 / 优化。由[媒体应用装配](../../../composition/cms/media/library.ts)与[轻量图片装配](../../../composition/cms/media/images.ts)注入 Repo、对象存储及 Images 能力；编辑器、后台媒体库和图片资源路由消费。

| 文件 | 职责 |
| --- | --- |
| [index.ts](index.ts)、[contracts.ts](contracts.ts) | 媒体工厂、提供能力与图片读写结果 |
| [service.ts](service.ts) | 列表、详情、元数据更新和删除协调 |
| [upload.ts](upload.ts) | 先写图片对象，再保存媒体记录 |
| [media-tracking.ts](media-tracking.ts) | 提取正文图片引用并同步关联 |
| [cms-images.ts](cms-images.ts)、[images.ts](images.ts) | 对象键与图片读取结果；公共 URL 由 [model](../model/media.ts)拥有 |
| [image-source.ts](image-source.ts) | Worker、构建工具与 optimizer 共用的纯 CMS 同源路径判定 |
| [optimize-cms-image.ts](optimize-cms-image.ts) | 按请求选择图片变换与源图回退 |
| [读取测试](images.test.ts)、[上传测试](upload.test.ts)、[优化测试](optimize-cms-image.test.ts) | 路径遍历先于对象读取被拒绝、文件名与检测格式、持久化顺序和图片响应回归 |

修改引用与删除语义看 [CMS 指南](../../../../../../docs/admin-console/cms.md)；存储实现与媒体 SQL 搜索条件 / SQLite 用例见 [CMS Repo](../repository/README.md)。
