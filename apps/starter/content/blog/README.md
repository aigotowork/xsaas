# 文件博客集合

为文件内容编译器提供博客文章及作者、标签注册表；是否被站点读取由[来源配置](../../config/content-sources.ts)选择。

| 路径 | 职责 |
| --- | --- |
| [authors.json](authors.json) | 文章引用的公开作者资料，身份独立于登录用户 |
| [tags.json](tags.json) | 文章标签的 ID、slug 与展示信息 |
| [en/](en/README.md) | 英文博客文章源 |

编译器校验 frontmatter 中的作者与标签引用，再生成统一内容产物。发布、翻译与正文组件约束见[文件写作指南](../../../../docs/seo/file-authoring.md)，来源边界见[内容入口](../README.md)。

规划选题、论证、图表和交互实验时进入[博客创作指引](../../../../.agent-guides/local/domains/technical-blog/README.md)；中文内容主线与文章 brief 由[公共站点编辑策略](../../../../docs/public-site/blog-strategy.md)维护。
