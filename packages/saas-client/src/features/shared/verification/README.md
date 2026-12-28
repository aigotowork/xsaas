# 表单验证码

为注册、找回密码、验证邮件和公开反馈表单提供浏览器端 Turnstile 挑战。

`Captcha` 从公开配置读取启用状态与 site key，动态加载客户端组件并使用当前 locale；未启用或缺少 site key 时不渲染。宿主表单保存 token、处理过期，认证表单还通过 ref 在提交结束后重置组件；服务端校验由各提交操作负责。

| 路径 | 职责 |
| --- | --- |
| [captcha.tsx](captcha.tsx) | 组合 Turnstile、语言和公开配置，透传宿主回调与 ref，并显示传入的校验消息 |
| [captcha.stories.tsx](captcha.stories.tsx) | 用宿主受控 Turnstile 适配器验证显式完成、过期、失败、字段反馈与部署关闭；不请求真实挑战 |

继续阅读：[公开认证表单](../../auth/README.md)；[反馈表单](<../../../../../../apps/starter/host/src/app/[locale]/(marketing)/feedback/README.md>)；[浏览器公开配置](../../../runtime/state/public-config.ts)。
