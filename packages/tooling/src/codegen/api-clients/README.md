# API 客户端生成支持

[生成脚本](../generate-api-clients.mjs)使用这里的 OpenAPI 派生逻辑、模板与固定工具依赖，分别生成公共和管理 SDK/CLI。

| 文件 | 职责 |
| --- | --- |
| [openapi.mjs](openapi.mjs) | operation/参数派生、CLI 命名校验、OAuth 默认值及两套表面隔离检查 |
| [sdk-runtime.ts.template](sdk-runtime.ts.template) | SDK 客户端工厂、端点限制与 Problem 错误适配的生成源 |
| [sdk-readme.md](sdk-readme.md) | SDK 使用文档模板 |
| [cli-readme.md](cli-readme.md)、[admin-cli-readme.md](admin-cli-readme.md) | 公共/内部 CLI 使用文档模板 |
| [package.json](package.json) | Hey API、TypeScript 与打包工具版本 |

这里的 TypeScript 服务于生成器兼容性；应用编译器由根项目维护。`node_modules/` 是本地依赖，不是模板源。修改后应沿[客户端生成与一致性链](../../../../README.md)更新消费者，契约仍由 `src/contracts` 拥有。
