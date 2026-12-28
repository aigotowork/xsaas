# 单接口参考

从公共 OpenAPI 按 operationId 读取一个接口，复用现有文档布局和操作说明组件。

| 路径 | 职责 |
| --- | --- |
| [[operationId]/page.tsx](<./[operationId]/page.tsx>) | 详情正文、404、单页 SEO 与 Markdown 链接 |

接口目录和展示边界见[API 参考页](../README.md)；路径由 `src/lib/api/reference-paths.ts` 统一派生。
