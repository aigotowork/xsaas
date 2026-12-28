# 分享图路径纯入口

向[语言前缀解析](../../../../../../i18n/src/locale-prefix.ts)暴露分享图路径判断，避免语言路由加载图片渲染依赖。

| 文件 | 职责 |
| --- | --- |
| [index.ts](index.ts) | 导出 `isOgImagePathname` |

规则实现见 [og-paths.ts](../og-paths.ts)，回归见 [og-paths.test.ts](../og-paths.test.ts)；图片内容生成从 [OG](../README.md)进入。
