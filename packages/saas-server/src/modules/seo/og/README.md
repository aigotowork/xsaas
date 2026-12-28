# OpenGraph 分享图

为框架图片路由生成站点、Blog 和 Docs 分享图。动态图片消费调用方注入的 Blog / Docs 与 SEO 读取能力，静态图片复用页面元数据翻译；缓存标签连接 CMS 失效流程。

| 路径 | 职责 |
| --- | --- |
| [index.ts](index.ts)、[types.ts](types.ts) | 渲染函数和路由参数 / 栏目标签类型 |
| [og-image.tsx](og-image.tsx) | `ImageResponse` 基础卡片、品牌图形、文案适配和响应头 |
| [translated-og-image.tsx](translated-og-image.tsx) | 从元数据目录读取文案，或给已解析标题添加本地化栏目 |
| [blog-og-image.ts](blog-og-image.ts)、[content-og-image.tsx](content-og-image.tsx) | 博客分面 / 正文与 Docs 路由卡片 |
| [og-paths.ts](og-paths.ts) | 无运行时依赖的图片路径识别，供边缘 HTML 缓存等使用 |
| [routing/](routing/README.md) | 国际化路径识别使用的纯入口 |
| [基础测试](og-image.test.ts)、[博客测试](blog-og-image.test.ts)、[Docs 测试](content-og-image.test.ts)、[路径测试](og-paths.test.ts) | 缓存头、来源事实和图片路由回归 |

公开页面与分享图的共同 SEO 决策见 [SEO](../README.md)；动态内容读取见 [Content](../../content/README.md)。
