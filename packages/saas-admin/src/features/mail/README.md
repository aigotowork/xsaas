# 平台邮箱工作区

提供支持会话收件箱、上下文发信、发送活动与邮件运维入口。

screen 通过生成的 `browserActionClient` 读取原生邮件投影，表单通过生成的 mail-compose/mail-admin 浏览器绑定提交；邮件服务继续拥有接收、提交、投递和内容保留语义。消息和 provider 由外层 AdminApp 提供。

| 路径 | 职责 |
| --- | --- |
| [screen.tsx](<screen.tsx>) | 会话收件箱、attention 条件和 cursor 分页 |
| [AdminApp](../../app.tsx) | 邮箱消息和共享 provider |
| [inbox-table.tsx](<inbox-table.tsx>) | 会话摘要及携带返回范围的详情链接 |
| [inbox.test.ts](<inbox.test.ts>) | 收件箱入口与查询行为回归 |
| [navigation.ts](<navigation.ts>) | 邮箱及关联支持路径的安全返回目标 |
| [navigation.test.ts](<navigation.test.ts>) | 返回范围与非法路径回归 |
| [_components/](<_components/README.md>) | 发信表单、草稿恢复及呈现测试 |
| [_layouts/](<_layouts/README.md>) | 局部导航、条件和内容区域 |
| [[conversationId]/](<[conversationId]/README.md>) | 有界会话消息与私有内容下载 |
| [compose/](<compose/README.md>) | 用户或回复上下文中的发信入口 |
| [operations/](<operations/README.md>) | 诊断、任务重试与内容删除 |
| [sent/](<sent/README.md>) | 发送活动列表、回执和尝试详情 |
| `_actions/` | 空的结构占位；当前客户端消费生成的邮件 Actions |

修改提交、投递或内容期限读 [邮件设计](<../../../../../docs/communications/email.md>)；反馈联系入口见 [反馈工作区](<../feedback/README.md>)。
