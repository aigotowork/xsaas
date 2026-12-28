# 翻译消息资源

保存 UI、公共页面、邮件和可展示错误的手写 JSON 文案。[生成器](../../../packages/tooling/src/i18n/generate.mjs)从源语言推导消息类型、namespace 描述符与资源加载入口；[运行时加载器](../../../packages/i18n/src/message-catalogs.ts)按 locale 和 namespace 装载对应资源。

| 路径 | 职责 |
| --- | --- |
| [en/](en/README.md) | 英语源文案，定义生成的键与 ICU 参数契约 |
| [es/](es/README.md) | 西班牙语资源，保持同一消息结构 |
| [zh/](zh/README.md) | 简体中文资源，保持同一消息结构 |
| [review-state.json](review-state.json) | 当前应用的翻译审阅 ledger；工具只扫描语言目录，不把它装载为消息 |

JSON 保留 `Client.*`、`Emails.*`、`PublicSite.*` 等逻辑 namespace 外壳；目录拆分不改变消息键。业务使用 [i18n 公开入口](../../../packages/i18n/src/README.md)和生成描述符，资源不会将英语文案混入其他语言。

服务语言由 [locale 配置](../config/i18n/config.ts)选择；消息源审阅和生成约束见 [翻译审阅](../../../docs/i18n/translation-review.md)。商品规则的逐版本说明属于 [catalog-content](../catalog-content/README.md)。
