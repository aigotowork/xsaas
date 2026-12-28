# HTTP 二进制资源

提供 CMS 图片原图和变体的 HTTP 响应适配。

网关通过注入的 CmsImageReader 工厂读取图片；格式、缓存标签和限流在此转成 HTTP 行为，存储能力由 CMS 媒体实现。

| 路径 | 职责 |
| --- | --- |
| [cms-images.ts](<cms-images.ts>) | 解析图片路径、选择变体并输出缓存响应 |
| [cms-images.test.ts](<cms-images.test.ts>) | 路径、格式、读取及缓存行为验证 |

装配入口见[HTTP 应用](../../../composition/http.ts)，媒体能力见[CMS 媒体](../../../modules/cms/media/README.md)。
