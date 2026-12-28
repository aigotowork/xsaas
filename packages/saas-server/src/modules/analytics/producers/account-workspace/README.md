# 账户与工作区分析生产者

只从已提交的认证、账户和协作事实选择事件，排除会话 hydration、自动引导及重放。

Auth 和 Teams 经[分析装配](../../../../composition/analytics/README.md)调用 recordFact；生产者使用注入的 events、contexts、时钟与 ID。

| 路径 | 职责 |
| --- | --- |
| [index.ts](<index.ts>) | 工厂、输入事实与能力类型导出 |
| [contracts.ts](<contracts.ts>) | 生产者和必需依赖声明 |
| [facts.ts](<facts.ts>) | 可信事实、稳定来源和事件选择 |
| [producer.ts](<producer.ts>) | 上下文关联、事件入库及后提交失败隔离 |
| [facts.test.ts](<facts.test.ts>)、[producer.test.ts](<producer.test.ts>) | 事实筛选、原始身份/时间与失败边界验证 |

共用事件声明见[catalog](../../catalog/README.md)，交付能力见[server](../../server/README.md)。
