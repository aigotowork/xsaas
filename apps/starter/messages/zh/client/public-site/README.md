# 简体中文公共页交互消息

提供 `Client.PublicSite.*` 的公共错误恢复和定价周期交互文案，由根界面或公共页面 provider 供给。静态页面正文与元数据位于 [PublicSite 资源](../../public-site/README.md)。

| 路径 | 职责 |
| --- | --- |
| [discovery.json](discovery.json) | 根未找到页、公共错误页及恢复操作 |
| [pricing.json](pricing.json) | 公共价格页的月付/年付切换标签 |

消息入口与 provider 范围见 [i18n 运行时](../../../../../../packages/i18n/src/README.md)；改键名、ICU 参数或翻译前读 [翻译审阅](../../../../../../docs/i18n/translation-review.md)。
