# 分析偏好界面

为根分析组件提供查看状态、授权、拒绝和撤回分析采集的控件。

父级 `Analytics` 传入公开分析配置；界面订阅并调用分析领域的 consent 能力，存储和状态语义由该领域拥有。

| 路径 | 职责 |
| --- | --- |
| [preferences.tsx](preferences.tsx) | 渲染本地化偏好弹层并提交同意操作 |
| [preferences.stories.tsx](preferences.stories.tsx) | 实际 store 的键盘打开、授权、拒绝、撤回与部署关闭恢复场景 |
| [consent.preview.ts](consent.preview.ts) | 在场景间恢复宿主 consent 记录，不替换生产状态语义 |

继续阅读：[同意状态与存储](../../../../../../../../../../packages/saas-server/src/modules/analytics/consent/README.md)；[分析启用](../../../../../../../../../../docs/analytics/setup.md)。
