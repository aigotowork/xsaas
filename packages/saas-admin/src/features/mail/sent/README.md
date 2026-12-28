# 发送活动与回执

展示邮件发送活动，按类型、提交和投递状态查询，并检查单条回执与尝试记录。

[screen.tsx](<screen.tsx>) 经邮件服务按有界时间范围和 cursor 读取；筛选使用 URL 并重新读取服务端列表，记录可进入运维页且保留当前范围。

| 路径 | 职责 |
| --- | --- |
| [screen.tsx](<screen.tsx>) | 查询校验、活动分页与所选回执读取 |
| [filters.tsx](<filters.tsx>) | 类型/提交/投递条件与分页重置 |
| [records.tsx](<records.tsx>) | 活动列表、回执详情、尝试和运维链接 |

提交与投递含义见 [邮件设计](<../../../../../../docs/communications/email.md>)；恢复处理入口见 [邮件运维](<../operations/README.md>)。
