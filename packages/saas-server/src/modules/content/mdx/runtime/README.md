# MDX 运行时加载入口

为应用装配提供编译正文和机器文本的按需加载能力，复用父目录的有限导入表，不在运行时编译 MDX。

| 文件 | 职责 |
| --- | --- |
| [index.ts](index.ts) | 导出 `loadFileContentBody` 与 `loadFileContentText` |

加载实现见 [load.ts](../load.ts)，应用的文本读取注入见[内容装配](../../../../composition/content/index.ts)；构建与运行时分工见 [MDX](../README.md)。
