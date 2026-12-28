# 客户 API Key 工作台

为管理员查询客户有效密钥与撤销历史，检查审计记录并带原因撤销密钥。

[screen.tsx](<screen.tsx>) 校验查询并调用 [identity 装配](<../../../../saas-server/src/composition/identity/README.md>) 的客户密钥读取；浏览器组件负责条件导航与确认，写入复用共享撤销弹窗及生成 Action。

| 路径 | 职责 |
| --- | --- |
| [screen.tsx](<screen.tsx>) | 鉴权、查询解析及工作台数据读取 |
| [layout.tsx](<../../app.tsx>) | 客户密钥工作台的客户端消息范围 |
| [query.ts](<query.ts>) | 条件更新、分页重置和工作台 URL 构造 |
| [query.test.ts](<query.test.ts>) | 工作台查询和返回路径回归 |
| [_components/](<_components/README.md>) | 筛选、结果、审计及撤销协调 |
| [_layouts/](<_layouts/README.md>) | 控制区、结果和详情区域布局 |

精确查询字段见 [查询 schema](<../../../../saas-server/src/modules/identity/schemas/admin-customer-api-key.schema.ts>)；当前管理员自己的内部凭据见 [内部 API 页面](<../api/README.md>)。
