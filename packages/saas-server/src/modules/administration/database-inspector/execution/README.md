# 数据库执行观测

保存一次真实目标查询的结果与 D1 元数据，再单独收集诊断计划并汇总覆盖情况。

数据库检查器的场景执行消费这些函数；数据库会话、观测容器和时钟由父级 ports 明确传入。

| 路径 | 职责 |
| --- | --- |
| [Repo execution](../../../../runtime/storage/execution.ts) | 执行单次查询、具名解码与诊断语句观测 |
| [plan.ts](<plan.ts>) | 对已捕获的 SQLite 查询计划保守关联声明别名 |
| [summary.ts](<summary.ts>) | 区分目标执行小计、诊断开销和缺失观测 |
| [observation.test.ts](<observation.test.ts>) | 结果、元数据、失败与缺失覆盖验证 |

协议与来源结构见[父目录](../README.md)，结构映射见[explorer-contracts](../explorer-contracts.ts)。
