# 分析装配测试

验证应用装配的依赖取得时机，以及原始请求和 Action 归因的身份来源。

测试父级 index、commerce 和 request-attribution 的组合边界；通过注入和模块替身观察调用，不代表远端 GA 已接收。

| 路径 | 职责 |
| --- | --- |
| [composition.test.ts](<composition.test.ts>) | 原生/Action 身份传递、cookie 边界和无需 D1 的目录策略读取 |
| [request-attribution.test.ts](<request-attribution.test.ts>) | 独立读取器、匿名身份、bearer 排除及归因失败隔离 |

装配入口见[父目录](../README.md)，归因能力声明见[contracts.ts](../contracts.ts)。
