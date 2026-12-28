# Agent 内容发现文本

为 `/llms.txt` 输出统一内容目录的机器发现文本。

GET 使用 application SEO page service 与 buildContentLlmsTxt，设置内容/导航缓存依赖及描述链接；目录读取失败返回不缓存的 503。

| 路径 | 职责 |
| --- | --- |
| [route.ts](<route.ts>) | 发现正文、缓存标签与失败响应 |
| [route.test.ts](<route.test.ts>) | 覆盖中立内容目录、失效标签及失败关闭 |

发现政策见[内容与机器消费](<../../../../../../docs/seo/content.md>)；兼容入口见[docs/llms.txt](<../docs/llms.txt/README.md>)。
