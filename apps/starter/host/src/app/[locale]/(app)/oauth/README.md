# OAuth 页面入口

承载浏览器中的 OAuth 同意与客户端核验界面。

本组 layout 仅提供 appOauth 消息作用域；authorize 页面处理登录和授权请求，协议端点与 grant 生命周期由 OAuth 服务拥有。

| 路径 | 职责 |
| --- | --- |
| [layout.tsx](layout.tsx) | 仅向 OAuth 页面提供所需客户端消息 |
| [authorize/](authorize/README.md) | 授权请求展示、同意决定与管理员核验提示 |

继续阅读：[OAuth 领域](../../../../../../../../packages/saas-server/src/modules/oauth/README.md)；[API 与 OAuth 设计](../../../../../../../../docs/api/README.md)。
