# 基础 token 与草稿画布

为 shell、检查器和各模块提供 canonical token catalog，展示真实颜色、尺度、排版与引用关系。生产值在构建期读取，草稿覆盖只作用于工作台画布。

| 路径 | 职责 |
| --- | --- |
| [index.ts](index.ts) | 基础画布与共享视觉样本导出 |
| [source.mts](source.mts)、[source-contract.ts](source-contract.ts) | 读取有限生产 CSS 来源并定义可序列化构建数据 |
| [catalog.ts](catalog.ts) | token/风格/模式、值校验、引用图及草稿导入导出 |
| [foundations.tsx](foundations.tsx) | 按视觉用途比较、选择与编辑入口 |
| [visuals/](visuals/README.md) | 画布与检查器共用的被动视觉样本 |
| [foundations.scss](foundations.scss)、[foundations.tokens.scss](foundations.tokens.scss) | 画布样式及局部变量 |
| [verification/](verification/README.md) | 专项 harness、服务与浏览器视觉检查 |

Vite 注入关系见[浏览器入口](../../README.md)，草稿版本和生产采用边界从[工作台入口](../../../README.md)进入。
