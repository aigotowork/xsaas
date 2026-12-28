# VSCode 项目配置

由 VSCode 及推荐扩展读取的仓库级编辑体验配置，与应用运行时配置分开维护。

| 文件 | 职责 |
| --- | --- |
| [settings.json](settings.json) | Wrangler 文件关联、Vitest 根配置及 TypeScript SDK 路径 |
| [extensions.json](extensions.json) | 格式、Tailwind、Oxc、TypeScript 与测试扩展推荐 |

TypeScript native-preview 扩展通过 [tsrs 桥接器](../tools/tsrs-tsdk/README.md)启动项目编译器。测试配置的实际执行方式见[测试说明](../docs/development/testing.md)。
