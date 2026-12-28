# 共享错误类型用例

为 ActionError 的生成消息键和 ICU 参数关系提供编译期正反例。

TypeScript 项目检查消费该文件；它不注册运行时测试，也不执行领域服务。

| 路径 | 职责 |
| --- | --- |
| [action-error.types.ts](<action-error.types.ts>) | 合法消息、必需参数和 @ts-expect-error 反例 |

原生类型见[action-error.ts](../contracts/action-error.ts)，消息声明由[i18n](../../../i18n/src/README.md)生成。
