# OAuth 服务与协议测试

验证显式依赖的 OAuth 服务、同意界面投影、授权上限及凭据协议边界。

Vitest 使用注入式 provider、镜像存储、访问者和时钟；KV 前缀测试另核对已安装 provider 实际使用的 key 空间。

| 路径 | 职责 |
| --- | --- |
| [fixtures.ts](fixtures.ts) | 独立 service graph 的 provider、store、身份和时钟 fixture |
| [service.test.ts](service.test.ts) | 准入顺序、原始授权上下文、先签发后清理和不确定结果 |
| [consent.test.ts](consent.test.ts) | 同意请求解析、客户端显示及验证提示 |
| [grant-cap.test.ts](grant-cap.test.ts) | 保留授权数量与最早连接授权的清理选择 |
| [bearer-props.test.ts](bearer-props.test.ts) | 每次 API Key 重验、有效 OAuth scope 和权威错误传播 |
| [token-rate-limit.test.ts](token-rate-limit.test.ts) | 秘密摘要身份、grant/client 区分及格式回退 |
| [kv-prefixes.test.ts](kv-prefixes.test.ts) | 应用 key 空间与 provider 保留前缀的隔离 |

业务入口见 [OAuth](../README.md)，Worker 限流测试见 [edge](../edge/README.md)，协议源见 [protocol](../protocol/README.md)。
