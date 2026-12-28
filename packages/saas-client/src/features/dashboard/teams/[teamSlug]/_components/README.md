# 团队管理交互

为团队详情提供成员邀请、移除、团队改名、邀请撤销及密钥区块。

父页面传入固定团队身份与已判断的操作权限；交互调用生成的 teams Actions，`TeamApiKeys` 消费注入的密钥服务并使用共享密钥界面。

| 路径 | 职责 |
| --- | --- |
| [invite-member-modal.tsx](invite-member-modal.tsx) | 校验邀请表单并提交团队邀请 |
| [remove-member-button.tsx](remove-member-button.tsx) | 确认移除成员并刷新列表 |
| [rename-team-modal.tsx](rename-team-modal.tsx) | 提交新团队名称并更新视图 |
| [revoke-invitation-button.tsx](revoke-invitation-button.tsx) | 确认撤销未完成邀请 |
| [team-api-keys.tsx](team-api-keys.tsx) | 读取团队密钥和可用性，局部恢复读取失败 |
| [membership-actions.stories.tsx](membership-actions.stories.tsx) | 移除确认/取消、受保护成员的键盘说明、邀请撤销 |
| [invite-member-modal.stories.tsx](invite-member-modal.stories.tsx) | 邀请校验、提交中保护、服务拒绝及成功重试 |
| [rename-team-modal.stories.tsx](rename-team-modal.stories.tsx) | 未改名保护、必填校验及持久化名称重新打开 |
| [team-api-keys.stories.tsx](team-api-keys.stories.tsx) | 真实服务端区块的空/已存在密钥、关闭/不可用功能及读取失败 |

邀请提交中禁用重复提交；受保护成员使用可聚焦的禁用按钮呈现，提示以明确的 tooltip 角色与描述关系关联到按钮。场景保留原生表单与确认对话框，生成 Actions 和服务读取由预览控制，不执行邮件、成员变更或密钥写入。

继续阅读：[共享密钥界面](../../../../api-access/api-keys/README.md)；[团队规则](../../../../../../../saas-server/src/modules/teams/README.md)。
