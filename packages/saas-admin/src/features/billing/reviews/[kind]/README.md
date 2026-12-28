# 复核对象种类层

把复核深链中的 kind 与具体对象 ID 组合。

由异常表格和审计链接消费；合法 kind 与 ID 由叶子页面的 subject schema 一起验证。

| 路径 | 职责 |
| --- | --- |
| [[id]/](<[id]/README.md>) | 读取原对象、展示历史并提交管理员复核。 |

输入声明见 [复核 schema](<../../../../../../saas-server/src/modules/billing/schemas/console/workbench.ts>)。
