# 后台凭据操作

为 administration router 提供内部密钥、客户密钥和用户凭据操作。

父级[index](../index.ts)合并这些 router；领域能力通过上下文注入，框架刷新由 Vinext completion 承接。

| 路径 | 职责 |
| --- | --- |
| [admin.ts](<admin.ts>) | 内部 API key 与管理员自己的 OAuth 授权管理 |
| [customer.ts](<customer.ts>) | 查看和撤销客户 API key |
| [users.ts](<users.ts>) | 用户关联应用与凭据管理 |
| [customer.test.ts](<customer.test.ts>) | 客户 key 原生提交和失败语义用例 |

准入和输入定义见[administration 契约](../../../../../../contracts/browser/administration.ts)；OAuth 授权规则见[管理能力](../../../../../../modules/administration/admin-oauth-grants/README.md)。
