# 账户设置

组合个人资料、语言偏好、安全、会话与机器访问设置。

应用路由组合负责准入、侧栏和设置导航。`settings-screens.tsx` 组合真实 HTTP 读取与原生认证客户端；资料表单消费会话 store，语言切换使用共享 cookie 与偏好写入入口。

API/MCP 页面在当前登录 session、用户和所选工作区内持有账户密钥的安全列表快照。`onCommitted` 只接收原生创建结果里的安全 key 元数据，secret 继续由创建弹窗一次性交付；确认保存前不刷新。相同身份的传输失败保留可撤销行及真实重试入口，新成功列表完全替换快照；拒绝、身份/工作区切换和卸载清除局部状态。此快照不进入 storage，也不替代服务端授权。

| 路径 | 职责 |
| --- | --- |
| [StarterRoutes](../../../../../apps/starter/client/src/routes.tsx) | 设置工作区准入、侧栏和移动端可见的面包屑页头 |
| [settings-screens.tsx](settings-screens.tsx) | 资料、安全、会话入口及账户密钥快照/刷新恢复的调用方组合 |
| [settings-form.tsx](settings-form.tsx) | 个人资料校验与更新 |
| [settings-dialog.stories.tsx](settings-dialog.stories.tsx) | 用原生资料 schema 和真实 Dialog/Form 控件验证键盘焦点、内联错误及明暗主题；场景不写入资料 |
| [language-form.tsx](language-form.tsx) | 语言偏好切换 |
| [settings-nav.tsx](settings-nav.tsx) | 响应式设置主题导航 |
| [settings-breadcrumbs.tsx](settings-breadcrumbs.tsx) | 设置页头使用的当前路由面包屑，子页保留返回设置入口 |
| [api-mcp/](api-mcp/README.md) | 账户密钥、OAuth 连接与 MCP 指引 |
| [security/](security/README.md) | 密码、Passkey 与提供方连接 |
| [sessions/](sessions/README.md) | 会话查看与撤销 |

继续阅读：[身份与账户](../../../../../docs/identity/README.md)；[共享应用侧栏](../shell/README.md)。
