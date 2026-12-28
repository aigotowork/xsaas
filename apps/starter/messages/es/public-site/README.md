# 西班牙语公共站点页面消息

保存 `PublicSite.*` 页面正文、导航与元数据。公共页服务端以 `[locale]` 显式读取；[Client.PublicSite](../client/public-site/README.md)另供定价切换和错误恢复交互。

| 路径 | 职责 |
| --- | --- |
| [navigation.json](navigation.json) | 公共站点导航分组与链接标签 |
| [about.json](about.json) | 项目能力、改造步骤与相关资源 |
| [changelog.json](changelog.json) | 版本时间线和订阅更新入口 |
| [contact.json](contact.json) | 反馈渠道、问题描述提示与联系方式 |
| [integrations.json](integrations.json) | REST、MCP、Skills 接入和客户端说明 |
| [pricing.json](pricing.json) | 套餐、附加项、积分商品、试用及不可购买时的说明 |
| [security.json](security.json) | 安全能力、问题报告与适用范围 |
| [skills.json](skills.json) | Skills 下载、安装步骤、权限与预览 |
| [status.json](status.json) | 外部状态入口、探测范围和未配置时说明 |
| [swagger.json](swagger.json) | OpenAPI 下载、API 参考与请求工具说明 |

页面职责见 [公共站点指南](../../../../../docs/public-site/README.md)；价格和权益事实由 [商业目录](../../../catalog/README.md)提供。翻译与消息生成见 [翻译审阅](../../../../../docs/i18n/translation-review.md)。
