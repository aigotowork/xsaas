# 旧后台诊断入口

保留旧 `/admin/debug` 书签，鉴权后按当前 URL 语言重定向至安全配置诊断。

[screen.tsx](<screen.tsx>) 使用 requireAdminOrRedirectHome 和站点本地化导航；实际诊断由 [配置工作区](<../config/README.md>) 拥有。

| 路径 | 职责 |
| --- | --- |
| [screen.tsx](<screen.tsx>) | 管理员检查与 `/admin/config` 本地化重定向 |
| `_components/` | 空的结构占位，当前重定向不消费组件 |

重定向回归位于 [配置页面测试](<../config/page.test.ts>)；诊断 DTO 见 [配置服务端入口](<../../../../../apps/starter/config/server.ts>)。
