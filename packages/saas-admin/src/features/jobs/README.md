# 调度与 Queue 观测

展示 D1 待调度记录、Cloudflare Queue 指标及有界消息样本，保持各自来源和失败状态。

[screen.tsx](<screen.tsx>) 经 [scheduler 装配](<../../../../saas-server/src/composition/scheduler/README.md>) 分别读取三类诊断；表格分页只作用于已返回的记录或样本，外部控制台入口来自共享资源组件。

| 路径 | 职责 |
| --- | --- |
| [screen.tsx](<screen.tsx>) | 调度诊断读取、日期序列化和工作区组合 |
| [layout.tsx](<../../app.tsx>) | 调度页客户端消息范围 |
| [jobs-tables.tsx](<jobs-tables.tsx>) | D1 列表、Queue 指标、样本与局部披露 |
| [jobs-tables.test.tsx](<jobs-tables.test.tsx>) | 来源、配置不足及表格呈现回归 |

精确来源与限制见 [调度服务](<../../../../saas-server/src/modules/scheduler/README.md>)；平台运维交互见 [运维设计](<../../../../../docs/admin-console/operations.md>)。
