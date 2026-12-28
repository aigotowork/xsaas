# 隔离 wrapper 源生成

为父级 fixture 生命周期生成本地 Worker wrapper，避免 Node 配置加载阶段导入 Worker-only 执行能力。

| 文件 | 职责 |
| --- | --- |
| [source.ts](source.ts) | authority 声明与校验，以及转发到原 Worker 的 wrapper 文本 |

[生命周期](../integration/README.md)将源码写入隔离项目，运行时再由父级 `overlay.ts` 验证和派发签名命令。生产 `worker-entrypoint` 不直接导入此生成器。

修改 wrapper 接入从[续费入口](../README.md)恢复上下文；执行边界见[Sandbox 指南](../../../../../../../docs/promotion/verification/stripe-sandbox.md)。
