# 营销共享 SQL

Claims 和 Checkout 的预览与条件 INSERT 共用同一计数人口，覆盖 package claims 和 discount admissions。

| 路径 | 职责 |
| --- | --- |
| [usage.ts](usage.ts) | 使用量、预算、周期和已准入身份的权威 SQL |

稳定周期身份由 [领域值](../../queries/usage.ts) 拥有；公开入口见 [Promotion Repo](../index.ts)。
