# OAuth 原生同意页

处理本地化 OAuth 授权请求：保留完整查询参数用于登录返回，读取实时会话后解析客户端与 scope，并向共享同意表单供应展示数据。

未知客户端或未登记回调在当前页拒绝；连接替换提示由与批准操作共用的 grant 淘汰规则生成。协议端点与 grant 写入归 OAuth 服务。

| 路径 | 职责 |
| --- | --- |
| [page.tsx](<page.tsx>) | 请求解析、会话准入、同意数据和拒绝展示 |

同意界面见[共享 OAuth 功能](<../../../../../../../../../packages/saas-client/src/features/oauth/README.md>)；协议与服务见[OAuth 领域](<../../../../../../../../../packages/saas-server/src/modules/oauth/README.md>)。
