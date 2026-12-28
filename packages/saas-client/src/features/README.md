# 应用共享界面

提供可复用的工作区、账户、通知、认证和访问凭据界面。

应用组合拥有路由、消息和准入；特性读取真实 HTTP 状态，最终授权和变更由原生服务及同一契约生成的浏览器投影承担。

| 路径 | 职责 |
| --- | --- |
| [shell/](shell/README.md) | 工作区侧栏、团队切换与用户菜单 |
| [dashboard/](dashboard/README.md) | 工作区、团队、订阅、历史与活动 |
| [settings/](settings/README.md) | 资料、语言、安全、会话及机器访问 |
| [notifications/](notifications/README.md) | 当前账号收件箱、未读分页与阅读操作 |
| [auth/](auth/README.md) | 复用原生认证表单，主机保留认证页面准入 |
| [oauth/](oauth/README.md) | 消费主机传入的原生授权提示与安全投影 |
| [api-access/](api-access/README.md) | API Key、OAuth 凭据和权限说明 |
| [feedback/](feedback/README.md) | 读取失败后的本地化重试界面 |
| [shared/](shared/README.md) | Agent 接入说明、语言标记和验证码组合 |

继续阅读：[组件结构](../../../../docs/engineering-governance/component-structure.md)。
