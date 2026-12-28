# 策略归属导航

本目录只保留迁移后的导航；策略实现已归所属领域、技术运行时或应用输入。按具体拥有者的叶子入口使用，不在此重建统一常量 barrel。

| 需要修改的事实 | 拥有者 |
| --- | --- |
| 平台角色、密码、员工身份读取界限 | [Identity policy](../modules/identity/policy/README.md) |
| 成员权限与工作区归属 | [Teams policy](../modules/teams/policy/README.md)、[Workspaces policy](../modules/workspaces/policy/README.md) |
| OAuth 生命周期与 Stripe 事件集合 | [OAuth policy](../modules/oauth/policy/README.md)、[Billing policy](../modules/billing/policy/README.md) |
| CMS 图标/节点协议及 Markdown 指令 | [CMS policy](../modules/cms/policy/README.md)、[Content policy](../modules/content/policy/README.md) |
| 数据库工具预算 | [Diagnostics policy](../modules/diagnostics/policy/README.md) |
| 配置解析与产品无关协议界限 | [Configuration policy](../modules/configuration/policy/README.md)、[contracts/policy.ts](../contracts/policy.ts) |
| 缓存与保留预算 | [Runtime policy](../runtime/policy/README.md) |
| 套餐/附加项、品牌、路由与产品开关 | 选定应用的 config；starter 示例见 [应用配置](../../../../apps/starter/config/README.md) |

产品商业条款与不可变版本由应用 catalog 拥有，图片/宿主资源和 UI 几何进入各自模块。新增声明前先搜索拥有者，保持规则、类型和实际消费者的唯一来源；职责边界见 [定制地图](../../../../docs/development/customization.md)。
