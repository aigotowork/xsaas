# 创建共享团队页面

在允许创建共享工作区时展示团队创建表单。

页面检查当前会话及工作区创建策略，使用 dashboard 标题；实际提交由本地表单调用生成 teams Action，创建规则归团队领域。

| 路径 | 职责 |
| --- | --- |
| [_components/create-team-form.tsx](_components/create-team-form.tsx) | 登录和模式判断、metadata 与表单入口 |
| [_components/](_components/README.md) | 团队创建表单 |

继续阅读：[工作区创建策略](../../../../../../saas-server/src/modules/workspaces/README.md)；[团队服务](../../../../../../saas-server/src/modules/teams/README.md)。
