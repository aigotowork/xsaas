# 文件内容 MDX 边界

承接构建期 MDX 产物与运行时读取，提供共享标题锚点、Markdown 能力判断和内置组件。构建工具使用纯入口，应用通过生成的有限导入表加载正文与文本。

| 路径 | 职责 |
| --- | --- |
| [index.ts](index.ts) | 导出纯标题和路由能力工具 |
| [headings.ts](headings.ts) | MDX 与 CMS 共享的确定性标题 ID |
| [route-capabilities.ts](route-capabilities.ts) | 从构建能力清单判定文件分区的 Markdown 支持 |
| [load.ts](load.ts) | 按 token 加载编译正文，按语言加载机器文本 |
| [components.tsx](components.tsx) | 文件正文可使用的内置 `Callout` 组件集 |
| [virtual-modules.d.ts](virtual-modules.d.ts) | 清单、正文、文本、诊断与路由能力虚拟模块声明 |
| [runtime/](runtime/README.md) | 面向应用的服务端正文 / 文本加载入口 |

文章来源与 frontmatter 看[内容指南](../../../../../../apps/starter/content/README.md)和[文件编写指南](../../../../../../docs/seo/file-authoring.md)，实际构建产物由[内容构建插件](../../../../../tooling/src/build/content/plugin.ts)拥有。
