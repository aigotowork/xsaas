# Studio 私有查询桥

接收 Studio 的 query/transaction POST，将有效请求交给 application 层执行。

[Studio BFF adapter](<../studio.client.tsx>) 使用本地化 URL 调用该路由；入口校验 cookie 身份、管理员、Origin、JSON 类型与有界请求体，再调用 [数据库 Studio 装配](<../../../../../saas-server/src/composition/admin/database-studio.ts>)。

| 路径 | 职责 |
| --- | --- |
| [route.ts](<../../../../../../apps/starter/host/src/app/[locale]/(app)/(admin)/admin/database/query/route.ts>) | 请求准入、schema 校验、执行结果和无缓存响应 |
| [route.test.ts](<../../../../../../apps/starter/host/src/app/[locale]/(app)/(admin)/admin/database/query/route.test.ts>) | 身份、同源、请求约束及执行桥回归 |

原生输入见 [Studio 请求 schema](<../../../../../saas-server/src/modules/diagnostics/schemas/database-studio.schema.ts>)；读写与审计边界见 [Studio 指南](<../../../../../../docs/data/studio.md>)。
