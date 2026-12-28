# 邮件编写入口

把用户、入站回复或地址上下文转换为发信表单的初始输入。

用户详情、会话和邮箱列表可导航至此；[screen.tsx](<screen.tsx>) 授权并校验 query，向 [EmailComposer](<../_components/email-composer.tsx>) 提供 actor、目标和安全返回路径。

| 路径 | 职责 |
| --- | --- |
| [screen.tsx](<screen.tsx>) | 管理员准入、上下文参数校验与编辑器组合 |

草稿及提交交互见 [邮件组件](<../_components/README.md>)；允许目标和发送语义见 [邮件设计](<../../../../../../docs/communications/email.md>)。
