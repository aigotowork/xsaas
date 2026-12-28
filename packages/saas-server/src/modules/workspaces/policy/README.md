# 工作区纯策略

从持久所有者关系区分个人/共享工作区，计算权限、产品模式、选择和附加项可用性。

Teams、Identity、导航和计费界面消费此纯入口；选中工作区只影响上下文，不转移所有权或权益。

| 路径 | 职责 |
| --- | --- |
| [index.ts](index.ts) | 浏览器可用的纯策略导出 |
| [policy.ts](policy.ts) | 工作区种类、权限、协作开关、附加项和选择规则 |
| [policy.test.ts](policy.test.ts) | 个人永久所有权、共享角色、产品模式及选择回退 |

业务模型见 [工作区设计](../../../../../../docs/identity/workspaces.md)，个人租户建立见 [Workspaces](../README.md)。
