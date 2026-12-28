# 管理员 OAuth 授权管理

列出当前管理员连接应用中的内部授权，并允许其撤销自己的授权。

[身份装配](../../../composition/identity/admin-oauth.ts)注入 OAuth 服务、实时管理员与已验证用户读取；administration 凭据操作消费该能力。

| 路径 | 职责 |
| --- | --- |
| [index.ts](<index.ts>) | 工厂和类型导出 |
| [contracts.ts](<contracts.ts>) | 管理能力及必需依赖 |
| [service.ts](<service.ts>) | 先验证管理员，再筛选内部 scope 或按当前用户撤销 |

调用边界见[凭据操作](../../../runtime/http/browser/operations/administration/credentials/README.md)，授权持久化由[OAuth](../../oauth/README.md)拥有。
