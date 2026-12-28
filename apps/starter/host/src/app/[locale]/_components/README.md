# 本地化页面共享界面

为生产宿主提供根文档、SPA 挂载和公开站点界面组合。根布局消费 runtime，站点布局消费 site-navigation；内容与偏好目录保留共享组件的宿主场景和回归。

| 路径 | 职责 |
| --- | --- |
| [runtime/](<runtime/README.md>) | 根壳、应用挂载、配置、会话和分析运行支持 |
| [site-navigation/](<site-navigation/README.md>) | 公开导航、页脚、品牌和偏好控件 |
| [recovery/](<recovery/README.md>) | 规范恢复 UI 的宿主导出与场景 |
| [content/](<content/README.md>) | 共享 CMS 图标的原生场景与规则回归 |
| [preferences/](<preferences/README.md>) | 配置语言标记的 Storybook 画廊 |

Agent 接入与验证码由[共享 agent-connection](<../../../../../../../packages/saas-client/src/features/shared/agent-connection/README.md>)及[共享 verification](<../../../../../../../packages/saas-client/src/features/shared/verification/README.md>)拥有；归属原则见[组件结构](<../../../../../../../docs/engineering-governance/component-structure.md>)。
