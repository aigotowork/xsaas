# 内容机器发现入口

为 `llms.txt` 路由暴露统一内容发现输出。调用方提供完整公开 SEO 目录能力，具体序列化由父模块 [llms.ts](../llms.ts)实现。

| 文件 | 职责 |
| --- | --- |
| [index.ts](index.ts) | 导出 `buildContentLlmsTxt`，保留独立的发现入口 |

实际消费见 [llms.txt route](../../../../../../apps/starter/host/src/app/llms.txt/route.ts)；目录来源见 [SEO pages](../../seo/pages/README.md)，机器阅读设计见[内容 SEO](../../../../../../docs/seo/content.md)。
