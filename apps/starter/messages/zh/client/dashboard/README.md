# 简体中文工作区消息

提供 `Client.Dashboard.*` 文案，由 dashboard 页面和账单组件读取；工作区切换器及共享团队界面也复用这些消息。商品价格与权益事实仍由 [商业目录](../../../../catalog/README.md)和 Billing 解析。

| 路径 | 职责 |
| --- | --- |
| [billing.json](billing.json) | 个人及团队账单、价格周期、套餐和附加项提示 |
| [teams.json](teams.json) | 团队列表、成员、邀请和团队生命周期操作 |
| [workspace.json](workspace.json) | 个人/共享工作区描述和切换器 |

消息入口与 provider 范围见 [i18n 运行时](../../../../../../packages/i18n/src/README.md)；改键名、ICU 参数或翻译前读 [翻译审阅](../../../../../../docs/i18n/translation-review.md)。
