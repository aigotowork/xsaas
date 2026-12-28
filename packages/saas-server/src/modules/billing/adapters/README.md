# 计费授权适配

把现有 cookie/bearer 身份和实时管理员资格接入 Billing 的授权端口。

[客户装配](../../../composition/billing/index.ts) 通过自己的 [access.ts](../../../composition/billing/access.ts) 选择 cookie/bearer 身份与实时工作区权限；本目录向 [管理装配](../../../composition/billing/administration.ts) 提供注入式 staff 适配器。核心服务只接收授权能力。

| 路径 | 职责 |
| --- | --- |
| [admin-access.ts](admin-access.ts) | 在 staff session 门禁后调用共享 AdminIdentity 的实时管理员判定 |

客户端口见 [ports.ts](../ports.ts)，资源注册边界见 [access](../access/README.md)，管理服务见 [Admin Billing](../../administration/billing/README.md)。
