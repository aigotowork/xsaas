# 数据库检查关系图

将已注册查询角色、输出来源和真实结果投影成有界图数据。

父级数据库检查器使用 query graph 描述查询，再用返回结果构建 result graph；此处不自行读取数据库。查询图由 [Repo 原生查询](../../../../runtime/storage/README.md) 从实际 Select 提取；计算投影的列与部分来源由父级 [computed-queries.ts](../computed-queries.ts) 声明。

| 路径 | 职责 |
| --- | --- |
| [result-graph.ts](<result-graph.ts>) | 从返回行和来源构建记录/结果节点 |
| [result-graph.test.ts](<result-graph.test.ts>) | 实体身份、部分来源和图截断验证 |

图协议见[explorer-contracts](../explorer-contracts.ts)，读取与执行归属见[父目录](../README.md)。
