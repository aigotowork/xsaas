# 西班牙语消息目录

为 locale `es` 提供翻译资源。与英语源文案保持消息键和 ICU 参数契约一致，保留本语言的语序与复数表达。

由 [生成加载入口](../../generated/i18n/resource-loaders.ts)按 namespace 引用；公共页、签入页面和后台服务通过各自的 i18n 入口读取。

| 路径 | 职责 |
| --- | --- |
| [client/](client/README.md) | Client.* 消息，供页面、浏览器组件与可展示反馈读取 |
| [emails/](emails/README.md) | 事务邮件主题、正文和共享外框 |
| [public-site/](public-site/README.md) | 公共站点页面正文、导航与元数据 |
| [blog.json](blog.json) | 博客列表、文章、作者与标签展示 |
| [breadcrumb.json](breadcrumb.json)、[footer.json](footer.json) | 面包屑和页脚公共导航 |
| [landing.json](landing.json) | 首页静态区块和页面元数据 |
| [legal.json](legal.json) | 隐私政策和服务条款文案 |
| [og-image.json](og-image.json) | OpenGraph 图片上的页面分类标签 |
| [server.json](server.json) | Server.mailOutbound 的可展示错误消息 |

消息入口与 provider 范围见 [i18n 运行时](../../../../packages/i18n/src/README.md)；改键名、ICU 参数或翻译前读 [翻译审阅](../../../../docs/i18n/translation-review.md)。
