# 密钥权限选择与替换

让创建和编辑表单显式选择受众允许的权限，并提交完整替换集合。

公共创建和编辑表单消费 `ScopePicker`；资源与敏感权限来自 API 领域的受众投影，编辑端使用共享 schema 和生成的 update Action 校验权限。

| 路径 | 职责 |
| --- | --- |
| [scope-picker.tsx](scope-picker.tsx) | 呈现固定受众的资源读写矩阵与敏感权限选择 |
| [edit-api-key-scopes-dialog.tsx](edit-api-key-scopes-dialog.tsx) | 编辑全量权限集合，失败时保留当前选择 |
| [api-key-permissions.stories.tsx](api-key-permissions.stories.tsx) | 演示独立授权、敏感权限排除、团队受众、禁用时指针/键盘不改变授权及受控失败重试 |

继续阅读：[公共 scope 规则](../../../../../../saas-server/src/runtime/operation/README.md)；[密钥输入 schema](../../../../../../saas-server/src/modules/identity/schemas/api-key.schema.ts)。
