# Starter 夹具入口

这些文件为已有 Starter 测试保留 selected-app 导入入口，全部命名重导出到[共享夹具](../../../../tests/fixtures/README.md)。依赖注入、数据和运行时替身的唯一实现位于根 `tests/fixtures/`；修复行为时修改该实现，不复制到产品目录。

Starter 的默认 unit/integration 门控仍消费这些完整场景。其他应用只选择自己的真实服务与测试，不能通过复制 Starter 的计费、营销或目录夹具伪造已选择能力。
