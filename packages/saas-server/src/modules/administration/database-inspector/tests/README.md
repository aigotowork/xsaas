# 数据库检查器场景测试

验证注入数据库场景的结果、计划、观测和领域读取保持各自语义。

测试父级 service/scenario 路径，使用合成运行时 fixture，区分目标查询、计划开销与缺失指标。

| 路径 | 职责 |
| --- | --- |
| [scenarios.test.ts](<scenarios.test.ts>) | 单次读取、计划失败保留结果、编解码、参数校验和可信运行身份 |

实现导航见[父目录](../README.md)，观测细节见[execution](../execution/README.md)。
