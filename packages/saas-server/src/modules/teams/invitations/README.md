# 团队邀请操作

为父级 TeamService 实现邀请创建、查询、接受和拒绝，协调角色权限、席位及通知。

[service.ts](../service.ts) 私有组装这些操作；邀请写入与成员激活交给 TeamRepo 的语义原子能力，令牌、邮箱阻止、邮件及效果由依赖注入。

| 路径 | 职责 |
| --- | --- |
| [service.ts](service.ts) | 邀请准入、身份匹配、容量竞争和提交后效果 |
| [roles.ts](roles.ts) | 解析系统/自定义角色并检查操作者能否赋予其权限 |

公共操作和存储边界分别见 [contracts.ts](../contracts.ts)、[contracts.ts](../contracts.ts)；工作区所有权规则见 [工作区设计](../../../../../../docs/identity/workspaces.md)。
