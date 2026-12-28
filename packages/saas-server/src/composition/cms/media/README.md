# CMS 媒体装配

选择 Cloudflare 图片、存储和引用跟踪依赖，为媒体读写提供原生能力。

HTTP 图片资源使用 images 的 reader；父级 CMS 和生成 Actions 使用 library 的媒体服务及上传能力。

| 路径 | 职责 |
| --- | --- |
| [images.ts](<images.ts>) | Cloudflare Images 读取与变体能力装配 |
| [library.ts](<library.ts>) | 图片上传、D1 媒体/引用存储、缓存及搜索效果 |

接口与规则见[CMS media](../../../modules/cms/media/README.md)，HTTP 消费见[resources](../../../runtime/http/resources/README.md)。
