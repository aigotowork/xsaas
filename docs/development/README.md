# 开发、定制与验证

> [文档地图](../README.md)

从 [初始化](../getting-started/README.md)进入开发；模块入口见 [文档地图](../README.md)。贡献规则由 [AGENTS](../../AGENTS.md)负责，规则理由与治理覆盖见 [工程治理](../engineering-governance/README.md)。

| 何时需要 | 文档 | 负责内容 |
| --- | --- | --- |
| 理解目录与放置新文件 | [项目结构](structure.md) | 根目录文件、模块职责、内容与工程工具边界 |
| 常见任务的文件、命令与验证 | [常见任务配方](task-recipes.md) | 新增 API/页面/表/模块/文案/应用的一页式步骤 |
| 发布就绪度与后续演进 | [发布就绪度与路线图](release-readiness.md) | 六维审视结论、已落地改造与后续 P0/P1/P2 缺口追踪 |
| 上游同步、升级与回滚 | [上游同步与故障恢复](upgrading.md) | Fork 同步边界、升级流程、Worker 回滚、D1 Time Travel 与 DLQ 恢复手册 |
| 规划多应用与可组合 SaaS | [多应用组合方案](application-composition/README.md) | 完整 server、双 Vite SPA、可组合 Admin、最终目录与共享边界 |
| 项目定制 | [项目定制](customization.md) | 品牌、语言、工作区、内容与功能选择 |
| 创建新产品或新增应用 | [Agent 初始化流程](../getting-started/agent-workflow.md) | 区分fork与同仓库新增应用，定位配置、环境准备工具和独立开发入口 |
| 准备独立应用发布 | [生产准备](../getting-started/production.md) | 对齐资源、秘密与CI输入，交付源码版本、固定候选并验证实际域名 |
| 测试与检查 | [测试与检查](testing.md) | 按变更选择必要检查，使用现有开发工具 |
| 组件观察与云端设计反馈 | [Inspection 接入](../../tools/inspection/README.md) | 开发插件、私有配置、页面批准、反馈认证与适配边界 |
| 用截图判断 UI 设计 | [UI 读图与设计评审](visual-review.md) | 先过 A11Y 门槛，再按场景与设计原则选图，记录结构、样式、文本和 UX 的判断 |
| 问题反复、长期未收敛或设计关系矛盾 | [从系统与契约排查](systematic-troubleshooting.md) | 用领域模型、图形与公式审视设计，再按证据选择修复或重设计 |
| 组件与布局归属 | [组件结构](../engineering-governance/component-structure.md) | 通用组件、页面组件、布局命名与局部样式 |
| 改动SaaS基座或应用契约 | [契约迁移](contract-driven-migration.md) | 从领域规则与原生声明到组合、生成、真实消费者及受影响应用的验证 |
