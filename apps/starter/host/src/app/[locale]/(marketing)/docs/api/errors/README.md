# 公共 API 错误指南

在 `/docs/api/errors` 解释问题响应、公共错误码与字段错误。

页面读取 PROBLEM_CODES、PROBLEM_BY_CODE 和 FIELD_ERROR_CODES，再通过消息目录提供含义说明；DocsProsePage 供应正文结构与目录。

| 路径 | 职责 |
| --- | --- |
| [page.tsx](<page.tsx>) | 问题格式、错误码表及 API 参考互链 |
| [opengraph-image.tsx](<opengraph-image.tsx>) | 错误指南分享图片 |

运行时错误来源见[API errors](<../../../../../../../../../../packages/saas-server/src/runtime/operation/errors.ts>)；契约边界从[API 文档地图](<../../../../../../../../../../docs/api/README.md>)继续阅读。
