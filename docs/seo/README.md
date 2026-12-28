---
schema: document
description: SEO、内容来源、发布和检查的领域入口
links: [./design.md, ./core.md, ./content.md, ./cms.md, ./admin.md, ./checks.md, ./integration.md, ./file-authoring.md]
---

# SEO 与内容发布

SEO 连接代码页面、CMS、MDX 和配置，统一页面事实、索引政策及公开产物。内容域拥有正文和来源，CMS 拥有写入与发布结果，SEO 核心拥有规则与输出，检查域记录某次实际 HTTP/XML 观察。

| 需要了解 | 文档 |
| --- | --- |
| 跨域模型与完整设计 | [SEO 设计](design.md) |
| 页面、metadata、URL 与索引决策 | [核心](core.md) |
| CMS/MDX 来源、Blog、Docs 与机器文本 | [内容来源](content.md)、[文件内容写作](file-authoring.md) |
| CMS 发布、缓存失效与恢复边界 | [CMS](cms.md) |
| 管理工作台 | [后台](admin.md) |
| 规则、HTTP、CLI/CI 检查 | [检查工具](checks.md) |
| 跨域调用与迁移 | [整合](integration.md) |

精确接口由原生声明拥有。当前集成、真实绑定和浏览器接受状态见[实施整合任务](../../.controller/seo/implementation/integration.md)，设计或源码存在不代表线上搜索引擎已收录。
