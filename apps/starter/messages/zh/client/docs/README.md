# 简体中文文档界面消息

保存 `Client.Docs.*`，供产品文档页面、API/MCP 指南以及导航搜索组件消费。工程说明位于根 docs；这些 JSON 提供页面文案，公开 API 的精确操作仍来自原生契约。

| 路径 | 职责 |
| --- | --- |
| [api-reference.json](api-reference.json) | 契约生成 API 参考页的说明、认证指引与交互标签 |
| [api-errors.json](api-errors.json) | 公开 API 错误说明页及错误码的展示说明 |
| [auth.json](auth.json)、[mcp.json](mcp.json) | 认证集成和 MCP 接入指南 |
| [navigation.json](navigation.json)、[search.json](search.json) | 文档导航、搜索框与搜索结果反馈 |
| [markdown-button.json](markdown-button.json) | Markdown 复制、打开与 llms 入口 |
| [page.json](page.json)、[meta.json](meta.json) | 文档页结构、回退说明和页面元数据 |

API 参考的生成边界看 [API 内部设计](../../../../../../docs/api/internals.md)；消息入口与 provider 范围见 [i18n 运行时](../../../../../../packages/i18n/src/README.md)；改键名、ICU 参数或翻译前读 [翻译审阅](../../../../../../docs/i18n/translation-review.md)。
