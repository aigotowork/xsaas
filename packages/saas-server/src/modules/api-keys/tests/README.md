# API Key 测试

验证原生 API Key 服务与维护能力的权限、存活规则和失败处理。

Vitest 直接构造注入式服务；删除测试检查 D1 语句和缓存清理边界，真实存储接入另由集成测试负责。

| 路径 | 职责 |
| --- | --- |
| [service.test.ts](service.test.ts) | 身份优先、秘密只返回一次、父凭据约束与审计时钟 |
| [feature.test.ts](feature.test.ts) | 实时功能意图及存储失败映射 |
| [format.test.ts](format.test.ts) | 安全随机生成、checksum、前缀识别与秘密提示格式 |
| [liveness.test.ts](liveness.test.ts) | 容量谓词和共享存活/死亡判定一致性 |
| [delete-api-keys.test.ts](delete-api-keys.test.ts) | 分批删除、存活条件、部分失败和已删 Key 缓存清理 |

更改策略从 [API Key 服务入口](../README.md)与 [端口](../ports.ts)进入；测试分层见 [测试说明](../../../../../../docs/development/testing.md)。
