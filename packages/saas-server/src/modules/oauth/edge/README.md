# OAuth Worker 边缘适配

为 Worker 的 OAuth 入口提供签发限流、匿名拒绝、外部 API Key 识别及注册响应镜像。

[Worker 入口](../../../../../../apps/starter/host/worker-entrypoint.ts) 组装并延迟加载这些适配；实际 API Key principal 查询与 DCR 镜像由注入回调完成。

| 路径 | 职责 |
| --- | --- |
| [index.ts](index.ts) | 边缘能力与共同协议选项出口 |
| [issuance-throttle.ts](issuance-throttle.ts) | 签发路径和摘要身份到限流计划 |
| [throttle-gates.ts](throttle-gates.ts) | 执行限流门禁并保留标准响应头 |
| [external-token.ts](external-token.ts) | 调用注入的 API Key 查询并映射临时不可用错误 |
| [dcr-mirror.ts](dcr-mirror.ts) | 克隆注册响应，通过 waitUntil 执行不影响注册成功的镜像 |
| [issuance-throttle.test.ts](issuance-throttle.test.ts) | 签发入口范围、限流身份与不参与限流路径的策略测试 |

协议身份与 provider 配置见 [protocol](../protocol/README.md)，授权业务和应用镜像见 [OAuth](../README.md)。
