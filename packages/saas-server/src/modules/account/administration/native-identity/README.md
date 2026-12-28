# 原生身份管理

为浏览器管理后台提供登录方式、浏览器会话和认证诊断的安全视图，以及按用户撤销会话的能力。

[Identity 装配](../../../../composition/identity/native-identity.ts) 注入实时浏览器管理员门禁、Identity Repo、供应商配置和时钟；服务在读取证据或变更前执行该门禁。

| 路径 | 职责 |
| --- | --- |
| [contracts.ts](contracts.ts) | 管理能力与不包含秘密的证据形状 |
| [service.ts](service.ts) | 会话分页、撤销和有界诊断编排 |
| [model.ts](model.ts) | Service 和 Repo 共用的安全身份与诊断形状 |
| [Identity Repo](../../../identity/repository/README.md) | 账户登录方式、会话、分析事件和邮件证据的 D1 读取 |
| [methods.ts](methods.ts) | 区分已绑定登录方式与当前渠道可用性的纯投影 |
| [methods.test.ts](methods.test.ts) | 密码、第三方渠道和 Passkey 的投影边界 |
| [service.test.ts](service.test.ts) | 门禁顺序、分页、撤销失败与诊断上限 |

更改浏览器操作入口时看 [admin-identity 契约](../../../../contracts/browser/admin-identity.ts)；账户管理全貌见 [父级入口](../README.md)。
