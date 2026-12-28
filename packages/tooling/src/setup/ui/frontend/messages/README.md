# 初始化工作区文案

由前端 `main.tsx`、`app.tsx` 与 `state.ts` 直接导入，独立于 SaaS 的运行时 catalog；支持工作台在应用初始化前切换语言。

| 路径 | 职责 |
| --- | --- |
| [en.json](en.json)、[es.json](es.json)、[zh.json](zh.json) | 工作区导航、字段、反馈与报告展示的英/西/中文案 |
| [preparation/](preparation/README.md) | 固定准备命令及教程动作的文案 |

管理员和设置等组件的专属文案由[组件目录](../components/README.md)就近维护；CLI 结构化报告文案由上层 `report-messages.ts` 拥有。

消息键类型以 [state.ts](../state.ts) 的英文集合为基础；交互语义见[向导设计](../../../../../../../docs/getting-started/wizard-design.md)。

Target-field examples and the Stripe test-mode badge belong to these same three locale resources. Examples retain valid hostname, repository, project and email syntax across languages; the mode label follows the selected UI language. They are setup-tool copy, independent of application message generation and review ledgers.
