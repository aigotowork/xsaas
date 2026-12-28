# 内容分区纯入口

向[内容构建路径工具](../../../../../tooling/src/build/content/paths.ts)暴露路径是否属于指定来源的判断；具体路径规则由父模块 [configuration.ts](../configuration.ts)拥有。

| 文件 | 职责 |
| --- | --- |
| [index.ts](index.ts) | 导出 `isContentPathAllowed` 以及来源 / 集合类型 |

修改判断看原生实现与 [sources 配置测试](../sources/configuration.test.ts)；来源声明入口见 [content-sources.ts](../../../../../../apps/starter/config/content-sources.ts)，整体关系见 [Content](../README.md)。
