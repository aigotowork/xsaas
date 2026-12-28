# 更新与订阅页

在 `/changelog` 展示模板基线能力和博客 RSS 订阅入口。

页面用 contentConfig 决定订阅是否可用，UpdateTimeline 读取本地化基线说明；时间线与博客 feed 各自拥有内容。

| 路径 | 职责 |
| --- | --- |
| [page.tsx](<page.tsx>) | 页面元数据、订阅开关与 feed 链接 |
| [_components/](<_components/README.md>) | 基线能力时间线展示 |

订阅输出见[feed.xml](<../../../feed.xml/README.md>)；来源选择见[内容配置](<../../../../../../config/content-sources.ts>)。
