# 商业分析恢复测试

验证商业分析恢复只读取受控原始来源，并保持归因、供应商账户和游标语义。

围绕父级 recovery 注入来源、cursor 和 provider，模拟局部失败和配置关闭。

| 路径 | 职责 |
| --- | --- |
| [recovery.test.ts](<recovery.test.ts>) | 关闭时零 I/O、有界分页、TTL、原始归因及单来源失败隔离 |

实现见[recovery.ts](../recovery.ts)，依赖声明见[contracts.ts](../contracts.ts)。
