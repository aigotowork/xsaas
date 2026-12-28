# 身份标记素材

保留登录提供方、组织、Agent 客户端与语言所代表的身份，并封装为语义 SVG。

站点 GitHub 链接、Google 登录、Agent 连接指南和 locale 标记组件消费这些入口；semanticVector 负责绑定解析。

| 路径 | 职责 |
| --- | --- |
| [index.ts](index.ts) | 注册组织/客户端标记，按单图标入口引用 Simple Icons |
| [agent-marks.tsx](agent-marks.tsx) | 既有 OpenAI、Grok 和 opencode SVG 源 |
| [google.tsx](google.tsx) | Google 多色登录图形源 |
| [locales.tsx](locales.tsx) | en、es、zh 语言标记及其语义绑定 |

来源、许可和主题选择以 [素材契约](../../README.md) 与源码定义为准；产品 Logo 在 [素材族入口](../README.md)。
