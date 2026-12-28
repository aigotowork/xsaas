# CMS 配置导航路由

按 CMS 配置中的导航键组织导航树管理页面。

CMS 首页和后台侧栏使用导航配置生成链接；旧 docs 导航入口也重定向到本子树。

| 路径 | 职责 |
| --- | --- |
| [[siteKey]/](<[siteKey]/README.md>) | 加载配置与最新树数据，启动对应导航编辑工作台。 |

导航配置来源见 [CMS 配置](<../../../../../../apps/starter/config/cms-collections.ts>)；领域实现见 [CMS 服务](<../../../../../saas-server/src/modules/cms/README.md>)。
