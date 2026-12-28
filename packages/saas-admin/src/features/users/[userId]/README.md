# 用户详情入口

按用户 ID 组合概要、原生身份、访问状态、凭据和工作区关联，并提供上下文联系入口。

页面用 React cache 复用 requireApplicationLiveBrowserAdmin 后的详情读取；缺失对象返回 notFound，身份、访问和凭据区分别置于 Suspense，数据经 identity application 装配。

| 路径 | 职责 |
| --- | --- |
| [screen.tsx](<screen.tsx>) | 实时管理员准入、详情/metadata、返回范围与关联区组合 |

具体区块见 [用户组件](<../../_components/users/README.md>)；访问语义见 [封禁设计](<../../../../../../docs/identity/suspension-and-blocklist.md>)，联系入口进入邮件和通知工作区。
