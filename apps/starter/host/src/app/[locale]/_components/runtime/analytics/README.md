# 根分析组合

在根壳中组合一次浏览器采集器与可撤回的分析偏好界面。

`RootShell` 挂载 `Analytics`；它读取公开配置，把采集与偏好分别交给 browser 和 consent。事件规则由分析领域拥有。

| 路径 | 职责 |
| --- | --- |
| [analytics.tsx](analytics.tsx) | 按公开配置组合根分析组件 |
| [analytics.stories.tsx](analytics.stories.tsx) | 真实 consent/collector 授权、单次安全页面命令与立即撤回；只替换外部标签和 Actions |
| [browser/](browser/README.md) | 浏览器事件、Google tag 和归因上下文协调 |
| [consent/](consent/README.md) | 明确授权、拒绝与撤回操作 |

继续阅读：[分析架构](../../../../../../../../../docs/analytics/architecture.md)；[分析领域](../../../../../../../../../packages/saas-server/src/modules/analytics/README.md)。
