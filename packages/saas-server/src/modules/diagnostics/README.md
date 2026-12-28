# 数据库诊断能力

提供有界工具输入、可观测预算和原生 Repo 查询发现。后台 [Database Inspector](../administration/database-inspector/README.md) 负责准入后的场景分派和结果解释；本目录不提供任意 SQL 写入接口。

| 子目录 | 职责 |
| --- | --- |
| [policy](policy/README.md) | 查询观测、计划节点和界面图大小预算 |
| [schemas](schemas/README.md) | Explorer、Studio 和自动发现查询场景的有界输入 |
| [repository](repository/README.md) | 延迟取得 D1、发现原生查询并诊断同次执行计划 |

[Storage runtime](../../runtime/storage/README.md) 拥有查询声明、codec 与执行观测，[应用装配](../../composition/admin/database-inspector.ts) 注入当前数据库和领域读取。元数据不获取 D1；字段、参数及图覆盖来自原生查询而非手写第二份业务规则。设计见 [数据检查](../../../../../docs/data/inspection.md)。
