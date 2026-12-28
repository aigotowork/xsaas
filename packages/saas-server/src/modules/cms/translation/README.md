# CMS AI 翻译与描述

为条目内容、字段和标签提供 AI 翻译，并生成 SEO 描述；用内容哈希判定译文是否过期。由[应用 AI 装配](../../../composition/cms/authoring/ai.ts)注入惰性 AI 文本能力，条目和标签写入服务消费。

| 文件 | 职责 |
| --- | --- |
| [index.ts](index.ts) | 导出翻译与描述生成工厂 |
| [translate-entry.ts](translate-entry.ts) | 收集可翻译文本、协调 AI 响应并重建正文 / 字段 |
| [generate-seo-description.ts](generate-seo-description.ts)、[seo-description.ts](seo-description.ts) | 生成描述与长度裁剪 |
| [translation-staleness.ts](translation-staleness.ts) | 可翻译字段哈希和过期字段选择 |
| [translate-entry.test.ts](translate-entry.test.ts)、[translation-staleness.test.ts](translation-staleness.test.ts) | 翻译回退、响应校正和过期判定回归 |

精确 AI / 翻译能力见 [CMS contracts](../contracts.ts)；编辑与翻译流程见 [CMS 指南](../../../../../../docs/admin-console/cms.md)。
