# Swagger iframe 静态宿主

由站点 `/swagger` 页面嵌入，读取同源公共 OpenAPI；与 `/docs/api` 的原生参考 UI 分别维护。

| 路径 | 职责 |
| --- | --- |
| [index.html](index.html) | iframe 文档、CSP 和本地脚本/样式引用 |
| [initialize.js](initialize.js) | 装载公共规范、限制同源 GET/HEAD 试用并向父窗口报告状态 |
| [embed.css](embed.css) | iframe 中的展示适配 |
| `vendor/` | `prepare-swagger-ui.mjs` 准备的第三方分发资源；不手工维护 |

父页面接线见 [swagger-frame.tsx](../../host/src/app/[locale]/(marketing)/swagger/swagger-frame.tsx)，依赖准备见[资源脚本](../../../../packages/tooling/src/commands/prepare-swagger-ui.mjs)。升级或修改执行限制前读[参考 UI 设计](../../../../docs/api/reference-ui.md)。
