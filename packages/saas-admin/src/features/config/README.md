# 配置诊断与运行时开关

按开关、集成、基础设施和初始化分区展示安全诊断，并维护已有运行时覆盖。

[screen.tsx](<screen.tsx>) 先鉴权，再读 config 诊断与平台资源；仅在 switches 分区读取运行时开关和历史。浏览器通过 [生成 Action](<../../../../../apps/starter/generated/actions/administration.ts>) 提交覆盖。

| 路径 | 职责 |
| --- | --- |
| [screen.tsx](<screen.tsx>) | 分区选择、安全诊断与初始数据 |
| [layout.tsx](<../../app.tsx>) | 配置页客户端消息范围 |
| [sections.ts](<sections.ts>) | 分区列表和配置变量的分类 |
| [page.test.ts](<page.test.ts>) | 诊断读取前授权、DTO 和旧 debug 重定向回归 |
| [actions.test.ts](<actions.test.ts>) | 覆盖写入的浏览器身份、实时授权和输入回归 |
| [sections.test.ts](<sections.test.ts>) | 配置项分区归属回归 |
| [_components/](<_components/README.md>) | 诊断展示、开关、覆盖表单与历史 |
| [_layouts/](<_layouts/README.md>) | 配置工作区的内容容器 |

配置来源与生效范围见 [配置指南](<../../../../../docs/configuration.md>)；变量和 feature 合同以 [config 实现](<../../../../../apps/starter/config/README.md>) 为准。
