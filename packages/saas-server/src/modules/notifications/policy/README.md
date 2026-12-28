# 通知共享策略

保存 Service 与 Repo 都需要的纯发布上限、请求窗口和保留时长。技术批大小和 SQL 细节由 [通知 Repo](../repository/README.md) 拥有。

| 文件 | 职责 |
| --- | --- |
| [index.ts](index.ts) | 共享策略的公开入口 |
| [rules.ts](rules.ts) | 上限与时长的唯一声明 |

命令规范化与游标规则仍归 [Notifications](../README.md) 的私有实现。
