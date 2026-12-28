# 系统维护入口

展示已有系统维护与缓存操作，并根据服务返回的能力状态提供可用入口。

[screen.tsx](<screen.tsx>) 授权后读取 [系统操作装配](<../../../../saas-server/src/composition/admin/system.ts>) 的可用性；SystemActions 通过生成的 administration Action 执行操作，缺少 zone purge 配置时显示共享说明。

| 路径 | 职责 |
| --- | --- |
| [screen.tsx](<screen.tsx>) | 准入、能力读取、缓存清除提示与工作区组合 |
| [layout.tsx](<../../app.tsx>) | 系统操作页客户端消息范围 |
| [_components/](<_components/README.md>) | 操作分组、确认及执行反馈 |

实际操作集合见 [系统操作服务](<../../../../saas-server/src/modules/administration/system-actions/README.md>)；运维交互见 [运维设计](<../../../../../docs/admin-console/operations.md>)。
