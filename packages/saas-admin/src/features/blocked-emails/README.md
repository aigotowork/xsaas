# 注册邮箱限制页面

提供管理员维护注册邮箱及域名限制的页面入口。

由后台 layout 提供管理员边界；页面将消息与 nuqs adapter 交给 [邮箱限制表格](<../_components/blocked-emails/README.md>)，真实读取和修改由生成 Actions 完成。

| 路径 | 职责 |
| --- | --- |
| [screen.tsx](<screen.tsx>) | 标题、用户列表返回入口与限制表格 |
| [layout.tsx](<../../app.tsx>) | 邮箱限制界面的客户端消息范围 |

修改限制规则先读 [注册限制设计](<../../../../../docs/identity/suspension-and-blocklist.md>)；表格和表单位于 [共享业务组件](<../_components/blocked-emails/README.md>)。
