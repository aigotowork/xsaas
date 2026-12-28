# 认证共用展示

为认证页提供一致的状态反馈、表单分隔与身份提供方按钮。

登录和注册消费分隔与 SSO；密码恢复、邮件验证及邀请消费状态卡。安全设置页也用 SSO 的 link 模式连接账户。

| 路径 | 职责 |
| --- | --- |
| [auth-status-card.tsx](<auth-status-card.tsx>) | 承载状态标题、说明、附加内容与返回动作 |
| [separator-with-text.tsx](<separator-with-text.tsx>) | 分隔登录方式并容纳说明文字 |
| [sso-buttons.tsx](<sso-buttons.tsx>) | 读取提供方配置，发起社交登录或账户连接并展示回调错误 |
| [sso-buttons.test.tsx](<sso-buttons.test.tsx>) | 覆盖连接模式、已有连接过滤与实时开关 |
| [auth-components.stories.tsx](auth-components.stories.tsx) | 使用真实组件展示中立恢复反馈、提供方加载/关闭、连接过滤与受控启动失败 |

身份提供方调用依赖[authClient](<../../../../../saas-server/src/modules/identity/auth/client.ts>)；设置消费者见[安全设置页](<../../settings/settings-screens.tsx>)。
