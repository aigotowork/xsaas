# 反馈处理工作区

提供反馈列表、处理状态和详情联系入口，保留返回列表的查询范围。

服务端页面经 [反馈 application 装配](<../../../../saas-server/src/composition/communications/feedback.ts>) 读取；状态和联系操作消费生成的 feedback-handling/feedback-admin Actions，邮件与通知结果跳转到各自工作区。

| 路径 | 职责 |
| --- | --- |
| [screen.tsx](<screen.tsx>) | 授权、列表条件校验及分页读取 |
| [layout.tsx](<../../app.tsx>) | 反馈工作区客户端消息范围 |
| [feedback-list.tsx](<feedback-list.tsx>) | 筛选、分页、反馈摘要和详情导航 |
| [detail-panel.tsx](<detail-panel.tsx>) | 反馈内容、来源与处理状态 |
| [handling-button.tsx](<handling-button.tsx>) | 带 revision 的处理状态修改 |
| [contact-panel.tsx](<contact-panel.tsx>) | 联系渠道、提交回执、恢复查询和联系历史 |
| [navigation.ts](<navigation.ts>) | 集合查询序列化和安全返回路径 |
| [feedback-presentation.test.tsx](<feedback-presentation.test.tsx>) | 反馈列表、详情和联系界面的呈现回归 |
| [[feedbackId]/](<[feedbackId]/README.md>) | 单条反馈详情与联系记录读取 |

修改反馈状态或联系语义读 [反馈设计](<../../../../../docs/communications/feedback.md>)；共享输入见 [反馈 schema](<../../../../saas-server/src/modules/communications/schemas/feedback.schema.ts>)。
