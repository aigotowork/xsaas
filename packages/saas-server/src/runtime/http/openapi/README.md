# 公开 OpenAPI 文档

根据选定应用的品牌、地址和公开 scope 目录构建文档元信息、安全方案和生成选项，并向运行时提供构建期文档。标签与操作安全要求来自[纯契约元数据](../../../contracts/openapi-metadata.ts)，操作声明直接导入该纯入口。

[契约文档生成](../../../contracts/openapi.ts)消费 definition/options；Worker、参考 UI 和 MCP 读取 document 中的文档接口。

| 路径 | 职责 |
| --- | --- |
| [definition.ts](<definition.ts>) | 产品 API 元信息、公开 scope/OAuth 安全方案及纯标签到文档的投影 |
| [options.ts](<options.ts>) | oRPC 文档生成选项、错误响应和 schema 转换 |
| [document.ts](<document.ts>) | 读取虚拟文档并返回预构建响应 |
| [definition.test.ts](<definition.test.ts>) | 声明与公开 scope 对齐验证 |

生成入口见[generate-openapi](../../../../../tooling/src/codegen/generate-openapi.mjs)；管理文档由[admin](../admin/README.md)独立拥有。
