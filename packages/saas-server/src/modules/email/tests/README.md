# 邮件服务测试

覆盖邮件规则、调用实例隔离和收发边界。通过显式依赖构造本地服务，保持每个测试的时钟、身份和传输独立。

| 路径 | 职责 |
| --- | --- |
| [dependencies.ts](dependencies.ts) | 可覆盖的 D1、对象存储、身份、传输和时钟替身 |
| [rules.test.ts](rules.test.ts) | 地址、回复 token 和未知结果处理规则 |
| [service.test.ts](service.test.ts) | 服务实例独立、原始键读取失败时的接纳边界 |
| [inbound/](inbound/README.md) | Routing 接收、原始字节与 MIME 回归 |
| [outbound/](outbound/README.md) | 传输、模板、安全头部和旧消息接纳回归 |

被测公共能力见 [Email](../README.md)；需要真实 D1 / R2 交互时进入根[测试指南](../../../../../../docs/development/testing.md)所述集成层。
