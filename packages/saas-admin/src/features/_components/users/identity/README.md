# 用户原生身份与会话

在用户详情显示登录方法、身份关联证据和浏览器会话，并提供会话撤销。

[概要组件](<../user-overview.tsx>) 消费认证方式；[详情入口](<../../../users/[userId]/screen.tsx>) 消费身份区。数据经 [原生身份装配](<../../../../../../saas-server/src/composition/identity/native-identity.ts>) 读取，会话撤销消费 admin-identity Action。

| 路径 | 职责 |
| --- | --- |
| [user-authentication-methods.tsx](<user-authentication-methods.tsx>) | 服务器读取并展示认证方式 |
| [user-identity-section.tsx](<user-identity-section.tsx>) | 加载原生身份详情并组合证据与会话 |
| [user-identity-evidence.tsx](<user-identity-evidence.tsx>) | 身份和凭据证据的只读展示 |
| [user-identity-evidence.test.tsx](<user-identity-evidence.test.tsx>) | 认证邮件类型及拒绝提交状态的多语言标签回归 |
| [user-browser-sessions.tsx](<user-browser-sessions.tsx>) | 浏览器会话列表与撤销交互 |

精确数据语义见 [原生身份合同](<../../../../../../saas-server/src/modules/account/administration/native-identity/contracts.ts>)；用户其他关联区见 [用户组件入口](<../README.md>)。
