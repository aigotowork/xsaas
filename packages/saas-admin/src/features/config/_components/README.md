# 配置工作区组件

提供配置分区导航、只读诊断、运行时开关和带原因的覆盖表单。

[配置页面](<../screen.tsx>) 传入安全 DTO、分区、运行时值和历史；变量分类复用父目录 sections，覆盖通过生成的 administration Action 提交。

| 路径 | 职责 |
| --- | --- |
| [config-workspace.tsx](<config-workspace.tsx>) | URL 分区与诊断、开关内容的组合 |
| [config-diagnostics.tsx](<config-diagnostics.tsx>) | 变量状态、原因、资源入口和元数据披露 |
| [feature-switches.tsx](<feature-switches.tsx>) | 有效开关、来源与覆盖历史 |
| [feature-override-form.tsx](<feature-override-form.tsx>) | 覆盖值、原因和提交反馈 |
| [config-workspace.test.ts](<config-workspace.test.ts>) | 工作区分区与导航回归 |
| [config-diagnostics.test.ts](<config-diagnostics.test.ts>) | 诊断元数据及原因码呈现回归 |
| [feature-switches.test.ts](<feature-switches.test.ts>) | 开关和历史呈现回归 |
| [feature-override-form.test.ts](<feature-override-form.test.ts>) | 覆盖表单及本地化反馈回归 |
| [config.stories.tsx](<config.stories.tsx>) | 安全诊断、有效开关/历史、不可用状态、必填原因及保存/冲突恢复的真实 UI 场景 |
| [config.fixture.ts](<config.fixture.ts>) | 原生纯 resolver/selector 的安全投影和保留生成 Action 签名的受控替身；不读写 D1 |

输入与约束见 [覆盖 schema](<../../../../../saas-server/src/contracts/schemas/feature-override.schema.ts>)；值的来源见 [feature 实现](<../../../../../../apps/starter/config/features/README.md>)。

覆盖表单的可访问名称包含具体开关名称；保存按钮的名称只跟随保存状态，避免加载图标混入名称。场景等待提交反馈和按钮状态完成更新后再断言刷新或冲突恢复。

分区使用共享 [AntdTabs](<../../../../../ui/src/components/navigation/antd-tabs.tsx>)，将原生溢出与帮助按钮保留在标签集合之外。现有翻译为标签集合和溢出控件命名；URL 分区、帮助披露与原生选择行为不变。

不可用开关场景的窄屏分支验证具名溢出控件的 Tab 可达、Enter 打开、Escape 关闭与焦点保持，以及原生选项键盘导航和分区路由回调；最终保留真实列表供宿主可访问性检查。
