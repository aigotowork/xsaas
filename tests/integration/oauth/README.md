# OAuth 原生集成场景

在本地 workerd、D1 和 KV 中验证 OAuth provider 协议与应用接线；入口、共享夹具与环境说明见[集成测试](../README.md)。

| 文件 | 职责 |
| --- | --- |
| [oauth-provider.test.ts](oauth-provider.test.ts) | Provider 生命周期、CIMD 镜像、续期、token hook 与 consent |
| [oauth-registration-policy.test.ts](oauth-registration-policy.test.ts) | DCR 注册策略与功能开关 |
| [oauth-storage-invariants.test.ts](oauth-storage-invariants.test.ts) | Grant/token 存储、到期与撤销约束 |
| [oauth-dcr-throttling.test.ts](oauth-dcr-throttling.test.ts) | 动态客户端注册的限流与拒绝响应 |
| [oauth-token-throttling.test.ts](oauth-token-throttling.test.ts) | Token 请求的限流身份与拒绝响应 |

[原生配置](../../../vitest.integration.config.ts)递归发现这些文件，共用根级 [D1 migration setup](../apply-d1-migrations.ts)。从项目根运行 `pnpm run test:integration tests/integration/oauth`，或传入本目录内的完整文件路径；过滤运行使用单 Vitest 进程，保留配置的 worker 上限和逐测试装配。场景继续根据应用常量、配置与 feature flags 判断行为和条件跳过。
