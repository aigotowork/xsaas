# 团队创建表单

采集团队名称与描述，并提交共享团队创建请求。

由父级创建页消费；`CreateTeamForm` 使用共享 schema、react-hook-form 与 `useAppAction`，从生成 HTTP 操作取得创建结果。创建确认后先等待现有 mutation 会话读取，再按返回 slug 导航，避免旧成员快照将新团队拒绝到 dashboard。

| 路径 | 职责 |
| --- | --- |
| [create-team-form.tsx](create-team-form.tsx) | 表单校验、提交反馈与创建结果处理 |
| [create-team-form.stories.tsx](create-team-form.stories.tsx) | 必填名称、提交中禁用及保留输入的服务拒绝 |

提交与会话同步期间禁用按钮，已确认的创建不重放。失败、身份替换或组件卸载后的结果不能触发迟到导航；成员关系来自真实会话读取。Storybook 覆盖校验和服务拒绝，不创建真实租户；[产品屏幕回归](../../../../../runtime/product-screens.browser.tsx)覆盖延迟会话、失败与身份/卸载隔离，真实持久化由应用团队流程验证。

继续阅读：[创建入口](../README.md)；[团队输入 schema](../../../../../../../saas-server/src/modules/identity/schemas/team.schema.ts)。
