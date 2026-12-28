# 分析传输适配测试

验证 Measurement Protocol 适配器保留原始负载、超时信号与安全错误边界。

通过注入 fetch 观察父级适配器，不调用真实 GA 接口。

| 路径 | 职责 |
| --- | --- |
| [measurement-protocol.test.ts](<measurement-protocol.test.ts>) | 手动重定向、abort signal 和含凭据供应商异常处理 |

实现见[measurement-protocol.ts](../measurement-protocol.ts)，传输协议见[server ports](../../server/ports.ts)。
