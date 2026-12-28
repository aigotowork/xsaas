# 法律页面组

为隐私政策与服务条款提供统一的本地化法律文本外壳。

App Router 选择子页面；布局配置 legal 消息作用域、SiteShell 和窄版正文容器，具体正文由子页面读取目录消息。

| 路径 | 职责 |
| --- | --- |
| [layout.tsx](<layout.tsx>) | 法律页消息边界与正文排版 |
| [privacy/](<privacy/README.md>) | 隐私政策、联系渠道和修订日期 |
| [terms/](<terms/README.md>) | 服务条款、政策互链和修订日期 |

文案维护入口见[国际化目录](<../../../../../../../packages/i18n/src/README.md>)；公开页政策见[公共站点设计](<../../../../../../../docs/public-site/README.md>)。
