# 简体中文设置消息

为设置路由提供 `Client.Settings.*` 文案；团队 API Key 管理和共享账户菜单复用对应 namespace。页面及浏览器表单使用同一消息契约，实际授权和安全规则归各领域服务。

| 路径 | 职责 |
| --- | --- |
| [nav.json](nav.json) | 设置导航、退出和共享账户菜单 |
| [profile.json](profile.json)、[language.json](language.json) | 账户资料表单和语言偏好卡片 |
| [security.json](security.json) | Passkey、关联身份和安全操作反馈 |
| [sessions.json](sessions.json)、[device.json](device.json) | 会话撤销、认证方式与设备信息标签 |
| [api-keys.json](api-keys.json) | 个人与团队 API Key 的创建、授权修改、撤销和容量提示 |
| [connected-apps.json](connected-apps.json) | 已授权应用的连接事实和撤销管理 |

消息入口与 provider 范围见 [i18n 运行时](../../../../../../packages/i18n/src/README.md)；改键名、ICU 参数或翻译前读 [翻译审阅](../../../../../../docs/i18n/translation-review.md)。
