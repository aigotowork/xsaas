# Studio 查询 handler

接收数据库管理界面的 JSON POST，调用应用 Database Studio 装配执行原生查询并返回 Studio 响应形状。

handler 先检查浏览器 cookie 会话、管理员、Origin 与请求类型，再读取有界正文。审计日志只保留操作者和执行计数。

| 路径 | 职责 |
| --- | --- |
| [route.ts](<route.ts>) | 准入、正文校验、执行与禁止缓存的响应 |
| [route.test.ts](<route.test.ts>) | 真实 handler 的鉴权、输入及执行行为回归 |

请求声明见[Studio schema](<../../../../../../../../../../../packages/saas-server/src/modules/diagnostics/schemas/database-studio.schema.ts>)；界面消费关系见[数据库功能](<../../../../../../../../../../../packages/saas-admin/src/features/database/README.md>)。
