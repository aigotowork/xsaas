# 初始化工作台组件

这些组件由 [工作台入口](../app.tsx) 组合，沿用 Ant Design、Lucide 与工作台设计 token。

| 组件 | 职责 |
| --- | --- |
| [wizard-navigation.tsx](wizard-navigation.tsx) | 顶栏控件、步骤导航、页面标题与准备教程入口；披露状态由 app 持有 |
| [project-target-form.tsx](project-target-form.tsx) | RHF/Zod 目标输入、字段反馈与表单内部标题 |
| [setup-results.tsx](setup-results.tsx) | 结果、计划确认、临时管理员输入与非敏感交接导出；表单复用其 exportHandoff |
| `inspection-findings.tsx` | 按当前语言展示原生检查报告和下一步操作 |
| `environment-settings.tsx` | 分组编辑本地配置、代理与逐项密钥查看 |
| `preparation-actions.tsx` | 固定准备命令、实时输出、取消与复查 |
| `administrator-access.tsx` | 管理员状态、诊断与现有应用的恢复入口 |

app 通过 props 连接目标表单、结果与导航；结果内部复用检查发现和管理员组件。结果按 job id 挂载，表单保留自己的 RHF 状态。设置与准备动作组件使用 [宿主](../../server.ts) 的本地会话接口；资源规则继续由 setup provider 负责。交互与验证约定见 [向导设计](../../../../../../../docs/getting-started/wizard-design.md)。
