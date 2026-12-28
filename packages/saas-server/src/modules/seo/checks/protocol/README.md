# SEO 检查纯协议入口

向共享输入 schema 暴露检查边界与协议类型，避免校验加载读取服务或传输执行器。当前[检查 schema](../../schemas/seo-check.schema.ts)通过此入口消费限额常量。

| 文件 | 职责 |
| --- | --- |
| [index.ts](index.ts) | 导出输入大小 / 页面限额与输入、报告、HTTP 传输协议类型 |

精确定义由父级 [contracts.ts](../contracts.ts)拥有；运行时能力与报告执行从 [checks](../README.md)进入。
