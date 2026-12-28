# 账户 HTTP 操作

实现当前账户资料/会话、API key 管理与当前 bearer 凭据检查。

公开域根选择这些 router；账户和 key 服务通过上下文提供，credential 使用可信 principal 投影。

| 路径 | 职责 |
| --- | --- |
| [me.ts](<me.ts>) | 当前用户设置、会话列表和会话撤销 |
| [api-keys.ts](<api-keys.ts>) | API key 创建、列表、scope 更新和撤销 |
| [credential.ts](<credential.ts>) | 当前凭据身份、scope 与受众投影 |
| [api-keys.test.ts](<api-keys.test.ts>) | 密钥操作与服务适配验证 |

输入输出从[公开契约](../../../../contracts/public/README.md)与[API schema](../../../../modules/api/schemas/README.md)进入。
