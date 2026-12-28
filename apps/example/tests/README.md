# Example 消费验证

验证应用自己的工作区资料与公开发布用例：真实 Team/Content/identity → 自有 D1 repo → 原生契约 → Product 与真正 staff Admin。声明见[contracts](../contracts/README.md)，实现与装配见[server](../server/README.md)。匿名预览继续独立验收，不能替代私有业务闭环。

| 路径 | 职责 |
| --- | --- |
| [unit/](unit/README.md) | 领域规则、授权先于 repo、真实 Content、来源失败与 CAS 拒绝 |
| [integration/](integration/README.md) | 原生 D1 唯一性/FK/CAS，以及真实 cookie、成员撤销、staff 降权和丢失已提交回包 |
| [e2e/](e2e/README.md) | 公开兼容路径、成员持久化与不确定恢复、实际 staff 编辑/删除 |
| [fixtures/](fixtures/README.md) | 真实原生密码账户、staff 与个人工作区的隔离预置源码，由 canonical 生产/独立生命周期调用 |

[Consumer unit 配置](../../../vitest.application.config.ts)另发现共享目标/输出隔离及实际浏览器闭包/双入口；[consumer integration 配置](../../../vitest.application-integration.config.ts)另发现真实 D1/KV 资源场景。两者拒绝空发现。完整 Starter 特性套件仍由 Starter 默认门控执行，不要求 Example 伪造未选功能和目录。

显式用 `application/run.mjs --app example` 进入[统一监督入口](../../../scripts/checks/README.md)，E2E 使用[canonical 生命周期](../../../tests/e2e/README.md)。生成物、资源与输出只由应用上下文确定；源码及场景存在不代表已通过运行门控。改场景遵守根 [tests/AGENTS.md](../../../tests/AGENTS.md)。

原生生成/strict/能力图、正式library增量与fresh/upgrade、D1/HTTP及生产成员/staff流程已有有限运行证据；独立Vite完整流程、四包build/pack和专用仓库外consumer也已通过；完整native/产物及最终矩阵继续接收。当前范围、初次失败与结果由[中央验证](../../../.controller/application-composition/xsaasr-1/central-verification.md#selected-application-receiving-2026-11-10)拥有，[同一应用结果任务](../../../.controller/application-composition/xsaasr-1/tasks/structural-application.md)拥有下一步。局部通过不完成Delivery。
