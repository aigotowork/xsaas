# 基线能力时间线

为 changelog 页面提供模板基线能力的服务器展示组件。

父页面传入 locale；组件读取 PublicSite.Changelog 消息与固定能力链接，展示身份、工作区、开发者和内容入口。

| 路径 | 职责 |
| --- | --- |
| [update-timeline.tsx](<update-timeline.tsx>) | 基线说明、能力分组与资源链接 |

订阅和页面装配见[changelog 页面](<../README.md>)；站点整体定位见[公共站点设计](<../../../../../../../../../docs/public-site/README.md>)。

[基线场景](update-timeline.stories.tsx)使用真实消息和链接展示无日期基线，覆盖默认与西班牙语暗色；保留未接实时发布记录或运行状态的边界。
