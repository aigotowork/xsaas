# CMS 共享模型

## 模块说明

唯一拥有 CMS 条目、版本、标签、媒体和导航实体，以及跨 Service、Repo 和界面共享的读取投影、状态与翻译字段。领域行为见[CMS 入口](../README.md)和[后台文档](../../../../../../docs/admin-console/README.md)。

## 依赖关系

由 CMS 服务、[Repo](../repository/README.md)、schemas、契约和界面使用；模型不依赖数据库、页面或服务器请求上下文。历史实体保留 Date、nullable 字段、JSON 和可空 revision counter，不从 Drizzle 行或输入校验反向推导。写入参数继续复用已有输入 schema；读取投影从实体选择字段，表示差异保留在各自边界。

## 目录与文件

| 文件 | 职责 |
| --- | --- |
| [index.ts](index.ts) | 聚合公开模型 |
| [entry.ts](entry.ts) | 条目、版本及 snapshot，集合 / 管理读取投影，状态与翻译字段 |
| [tag.ts](tag.ts) | 标签、计数和关联条目投影 |
| [media.ts](media.ts) | 媒体实体、picker / 引用投影和纯公共图片 URL |
| [navigation.ts](navigation.ts) | 导航实体、重定向、标题选择与图标表示 |
| [author.ts](author.ts) | 页面作者字段与列选择的唯一来源 |
| [cache.ts](cache.ts) | 失效对象引用、博客列表计数及持久队列共用的失效范围/变更词汇；不依赖应用导航装配 |
| [search.ts](search.ts) | 索引文档、搜索参数及结果投影 |
| [content.ts](content.ts) | 内容清单的轻量读取投影 |
