# 消息契约验证

聚焦生成消息契约及跨语言文案格式。运行时路由、资源加载和 provider 范围的测试仍与各自模块相邻。

| 路径 | 职责 |
| --- | --- |
| [billing-copy.test.ts](billing-copy.test.ts) | 使用全部 LOCALES 检查计数复数、数字格式及账单价格的富文本/纯文本一致性 |
| [messages.types.ts](messages.types.ts) | 由 TypeScript 检查有效属性/ICU 调用，并以 @ts-expect-error 固定应拒绝的参数和键名 |

测试通过 [显式 locale 翻译入口](../translator.ts)消费 [生成描述符](../../../../apps/starter/generated/i18n/messages.ts)；消息来源见 [资源目录](../../../../apps/starter/messages/README.md)，文案审阅见 [翻译审阅](../../../../docs/i18n/translation-review.md)。
