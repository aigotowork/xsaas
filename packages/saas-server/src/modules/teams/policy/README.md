# Teams 纯规则

集中团队权限过滤、成员有效期、操作者邮箱和角色显示名称的值规则。

团队服务、身份/工作区读取和界面消费此纯入口；角色翻译由调用方提供，不在这里读取会话或数据库。

| 路径 | 职责 |
| --- | --- |
| [index.ts](index.ts) | 纯规则的命名导出 |
| [permissions.ts](permissions.ts) | 过滤当前可用的团队权限 |
| [membership.ts](membership.ts) | 结合成员有效期与工作区性质判断当前成员资格 |
| [email.ts](email.ts) | 要求并规范化团队操作者邮箱 |
| [role-labels.ts](role-labels.ts) | 系统角色翻译与自定义角色名回退 |
| [role-labels.test.ts](role-labels.test.ts) | 角色标签的翻译和缺失信息回退 |

工作区种类及选择规则见 [Workspaces policy](../../workspaces/policy/README.md)；服务边界见 [Teams](../README.md)。
