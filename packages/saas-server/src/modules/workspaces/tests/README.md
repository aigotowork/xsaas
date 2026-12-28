# 个人工作区建立测试

验证 PersonalWorkspaceService 的资格、永久所有者关系和创建竞争处理。

Vitest 注入 PersonalWorkspaceRepo，并复用 [Teams fixture](../../teams/tests/fixture.ts)；测试服务对原子写结果的解释，不冒充真实 D1 接入。

| 路径 | 职责 |
| --- | --- |
| [provisioning.test.ts](provisioning.test.ts) | 不合格账户拒绝、永久成员完整性、竞争赢家与未知批次结果传播 |

修改建立语义看 [personal-workspace.ts](../personal-workspace.ts)与 [contracts.ts](../contracts.ts)；持久化契约见 [PersonalWorkspaceRepo](../repository/contracts.ts)，完整模型见 [Workspaces](../README.md)。
