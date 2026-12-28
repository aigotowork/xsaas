# 公共 API 鉴权指南

在 `/docs/authentication` 解释公共 API 凭据、OAuth 与 scope 使用方式。

代码页面从 API_SCOPES 派生 scope 清单并读取本地化说明，通过 DocsProsePage 和互链组件接入 Docs 外壳。

| 路径 | 职责 |
| --- | --- |
| [page.tsx](<page.tsx>) | 鉴权说明、scope 清单与参考/MCP 链接 |
| [opengraph-image.tsx](<opengraph-image.tsx>) | 鉴权指南分享图片 |

scope 原生声明见[API_SCOPES](<../../../../../../../../../packages/saas-server/src/runtime/operation/scopes.ts>)；协议与凭据设计从[API 文档地图](<../../../../../../../../../docs/api/README.md>)进入。
