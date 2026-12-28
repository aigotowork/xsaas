# 分析事件目录与纯投影

拥有事件白名单、验证、资格和商业金额映射，以及后台分析场景/查询配方。

浏览器选择器和服务端 producer 共用事件声明；后台分析页面消费场景及覆盖投影，部署是否可收集由配置和同意共同决定。

| 路径 | 职责 |
| --- | --- |
| [events.ts](<events.ts>) | 唯一事件注册、能力/接线元数据和验证 |
| [eligibility.ts](<eligibility.ts>) | 同意、时效、来源及会话资格选择 |
| [commerce.ts](<commerce.ts>) | 购买/退款事件、稳定交易身份和金额映射 |
| [scenarios.ts](<scenarios.ts>) | 分析问题、报告配方及事件覆盖投影 |
| [fixtures.ts](<fixtures.ts>) | 纯规则测试的合成策略与商业事实 |
| [events.test.ts](<events.test.ts>)、[eligibility.test.ts](<eligibility.test.ts>)、[commerce.test.ts](<commerce.test.ts>)、[scenarios.test.ts](<scenarios.test.ts>) | 事件、资格、金额与场景覆盖验证 |

事件类型见[领域 contracts](../contracts.ts)，实际接线与使用限制见[分析指南](../../../../../../docs/analytics/README.md)。
