# 商业目录测试

验证版本目录的引用、发布历史、整数定价、权益合并和管理草稿。

测试调用 Catalog 的纯注册表与选择器；构建校验测试还运行目录检查工具，fixture 同时供领域测试复用。

| 路径 | 职责 |
| --- | --- |
| [fixtures.ts](fixtures.ts) | 构造固定引用、目录源、registry 和 meter 的纯测试数据 |
| [amounts.test.ts](amounts.test.ts) | 共享 grant 数量合并算法 |
| [catalog.test.ts](catalog.test.ts) | 目录引用校验与不可变发布历史 |
| [pricing.test.ts](pricing.test.ts) | 整数计价和 meter debit |
| [resolve.test.ts](resolve.test.ts) | 套餐合并及旧订阅目录兼容 |
| [drafts.test.ts](drafts.test.ts) | 管理草稿创建、克隆、校验和导出 |
| [build.test.ts](build.test.ts) | 目录构建检查入口 |

精确条款和发布方式见 [Catalog](../README.md)；测试源码不替代实际运行结果。
