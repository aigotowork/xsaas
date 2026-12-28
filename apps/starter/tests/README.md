# Starter 产品测试

保留完整产品的浏览器旅程和初始化向导；共享基座的跨域场景与实现夹具由根 [tests](../../../tests/README.md)拥有。选择 Starter 的默认配置继续覆盖全部共享与产品场景。

| 路径 | 职责 |
| --- | --- |
| [e2e/](e2e/README.md) | 构建后真实 Worker 的身份、工作区、后台、内容、计费及公开站点旅程 |
| [setup-ui/](setup-ui/README.md) | 独立初始化向导、隔离操作和浏览器可访问性 |
| [fixtures/](fixtures/README.md) | 现有 selected-app 夹具导入的薄重导出入口 |

应用目标与隔离输出由[原生上下文](../../../packages/tooling/src/application/context.mjs)给出；执行限制与预算见[检查入口](../../../scripts/checks/README.md)。
