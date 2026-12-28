# 产品声明

保存 starter 的套餐、工作区模式、连接客户端与展示资源声明。应用的页面、共享业务功能和构建工具通过选定应用投影消费这些输入；通用协议和资源限制由 [shared policy](../../../../packages/saas-server/src/contracts/policy.ts)拥有，产品身份在相邻的 [constants.ts](../constants.ts)。

| 文件或目录 | 职责 |
| --- | --- |
| [plans.json](plans.json)、[plans.ts](plans.ts) | 套餐源数据、年付选择与金额派生，供订阅和套餐展示共用 |
| [addons.json](addons.json)、[addons.ts](addons.ts) | 加购定义、数量界限与存储投影；复用同一套餐周期规则 |
| [workspaces.ts](workspaces.ts) | 本产品选择的工作区模式；身份类型重导出自[共享工作区模型](../../../../packages/saas-server/src/modules/workspaces/model/contracts.ts) |
| [agent-clients.ts](agent-clients.ts) | 设置页、API key 创建结果和公共文档使用的 MCP 连接示例及认证方式 |
| [logo.ts](logo.ts)、[logo-url.ts](logo-url.ts)、[logo-version.ts](logo-version.ts) | 品牌几何、邮件/站点图片地址及生成版本；生成器读取几何后更新资源与版本 |
| [images.ts](images.ts)、[og-image.ts](og-image.ts) | CMS 响应式图片规格和 OpenGraph 卡片的尺寸、文案界限与缓存声明 |
| [seo.ts](seo.ts) | 本产品的索引目录预算、来源读取界限和 sitemap 上限 |
| [public-site/](public-site/README.md) | 公开页面、文档路由与 FAQ 声明 |
| 相邻测试 | 套餐/加购派生、客户端连接示例与公开路由一致性 |

Stripe 环境价格映射由服务端订阅配置读取；不可变商品与权益版本由本应用的 [catalog](../../catalog/README.md)拥有。这里不保存凭据，也不执行配置生成或 provider I/O。配置来源与运行时准入见[上一级配置入口](../README.md)。
