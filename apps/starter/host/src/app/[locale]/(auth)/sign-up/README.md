# 注册框架入口

为 `/sign-up` 提供本地化元数据及安全返回地址处理；已登录请求沿现有策略跳转。注册交互调用共享原生操作，页面不另建注册业务规则。

| 路径 | 职责 |
| --- | --- |
| [page.tsx](<page.tsx>) | 规范化返回地址并呈现共享注册表单 |
| [opengraph-image.tsx](<opengraph-image.tsx>) | 注册页分享图片 |
| [sign-up.actions.test.ts](<sign-up.actions.test.ts>) | 隔离能力下的原生注册操作回归 |

表单见[共享注册功能](<../../../../../../../../packages/saas-client/src/features/auth/sign-up/README.md>)；操作绑定见[注册操作](<../../../../../../../../packages/saas-server/src/runtime/http/browser/operations/identity.ts>)。
