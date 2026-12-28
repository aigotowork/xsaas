# 密码管理器改密发现

为 `/.well-known/change-password` 请求返回本地化的密码重置入口。

GET 将 locale cookie 与 Accept-Language 交给 `getChangePasswordPath`，以不缓存的临时跳转承接已登录及匿名访客。

| 路径 | 职责 |
| --- | --- |
| [route.ts](<route.ts>) | 读取语言信号并构造跳转响应 |

目标表单从[forgot-password](<../../[locale]/(auth)/forgot-password/README.md>)进入；语言选择见[路由约定](<../../../../../../../docs/i18n/routing.md>)。
