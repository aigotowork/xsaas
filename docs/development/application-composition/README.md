---
schema: document
description: 多应用 SaaS 组合方案的阅读入口、文件职责和现状依据
---

# 多应用 SaaS 组合方案

> [开发与验证](../README.md) · [当前目录职责](../structure.md)

这里保存多应用 SaaS 的架构、边界及迁移依据。迁移已在声明的本地范围接收，覆盖完整 server、内部 service 调用、应用自己的 UI、共享 UI、可组合 Admin、每应用配置与交付；真实部署与外部服务验证仍按各应用发布状态判断，不能从本地接收外推上线完成。当前职责与常见任务见[项目结构](../structure.md)与[任务配方](../task-recipes.md)。

用户已明确产品端和 Admin 要能独立 Vite 开发，线上挂载 Next/Vinext，业务数据通过 HTTP API。推荐同一份纯 React 源码使用开发/生产两个入口，生产由宿主编译。

当前边界与设计依据见[结构性解决方案](structural-solution.md)：应用装配、请求到界面完成的生命周期、代表性第二应用及生成/验证/交付使用同一模型。精确合同以原生声明为准，实际验证和限制由对应Delivery与中央证据拥有。

原始代码已保存为本地 Git 基线 `a7815ec`，用于追踪迁移差异；实际运行支持以执行记录中的证据为准。

| 文件 | 何时阅读 |
| --- | --- |
| [整体架构与最终目录](architecture.md) | 理解目标应用结构、包边界、组合关系和方案取舍 |
| [结构性解决方案](structural-solution.md) | 从已发现问题推导统一目标、责任/生命周期和完整结果单元，作为后续委派的共同依据 |
| [服务端、契约与数据](server-and-data.md) | 设计 server 挂载、service 使用、SDK/Actions 生成、权限、配置与迁移历史 |
| [客户端与 Admin](client-and-admin.md) | 设计独立 Vite、宿主挂载、路由/API/状态和管理功能组合 |
| [旧目录到新目录的映射](migration-map.md) | 定位现有根目录、源码模块、配置和工具应迁往何处 |
| [迁移阶段与验收](migration-plan.md) | 确定先后依赖、完整结果切片、真实验证与回退边界 |
| [新产品初始化](../../getting-started/agent-workflow.md) | 区分fork和新增应用，按实际入口选择配置、准备环境与开发 |
| [基座契约演进](../contract-driven-migration.md) | 从领域/native声明到组合、生成和真实消费者，不另建操作清单 |
| [独立应用发布](../../getting-started/production.md) | 应用专属资源、CI输入与秘密、源码版本、固定候选及发布后验证 |

现状依据来自当前源码与[渲染模型](../../runtime/rendering-and-navigation.md)、[CMS 工作区](../../admin-console/client-workspace.md)、[契约迁移机制](../contract-driven-migration.md)。精确接口仍由原生声明拥有；本方案没有创建第二份可编辑操作注册表。

分析范围、基线保存及历史检查证据保留在 `.controller/application-composition/`。当前职责见[项目结构](../structure.md)，常见任务见[任务配方](../task-recipes.md)。
