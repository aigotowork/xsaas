# CMS 应用装配

组合 CMS 编辑、读取、发布、搜索、缓存和媒体能力，将真实平台依赖交给领域服务。

后台 Actions、管理 API、公开内容与调度任务消费这些工厂；D1、KV、Images、AI、页面刷新和 Queue 在本层选择。

持久化由 [CMS Repo](../../modules/cms/repository/README.md)提供，实体与投影由纯 [model](../../modules/cms/model/README.md)拥有。本层向 Repo 注入 lazy DB supplier：新鲜读取、写入与发布使用 primary；可缓存读取使用 replica，并保留 React 请求内复用及 KV tag / TTL。构造不读取 DB；本层不构建 SQL，也不声明存储行。

| 路径 | 职责 |
| --- | --- |
| [index.ts](<index.ts>) | 完整 CmsService，必需注入 revalidatePath；HTTP 工厂明确选择非框架 completion |
| [administration.ts](<administration.ts>) | 管理 API 的 CMS 能力组装 |
| [authors.ts](<authors.ts>) | 作者服务及缓存效果 |
| [content.ts](<content.ts>) | 公开内容读取网关 |
| [cache.ts](<cache.ts>) | 失效、页面清理、路径读取及预热效果 |
| [search.ts](<search.ts>) | 搜索索引和查询能力 |
| [authoring/README.md](<authoring/README.md>) | 发布、版本与 AI 编辑能力装配 |
| [media/README.md](<media/README.md>) | 图片读取、上传和媒体库装配 |
| [reads/README.md](<reads/README.md>) | 请求/KV 缓存读取与渲染产物 |
| [tests/README.md](<tests/README.md>) | 读取产物、缓存与预热验证 |

原生规则见[CMS](../../modules/cms/README.md)，内容来源选择见[内容装配](../content/README.md)。

## 提交后的完成边界

[index.ts](index.ts) 保留原生领域缓存失效，不根据环境 scope 猜测效果。HTTP 的 `createApplicationHttpCmsService` 显式选择空框架 callback；[Vinext Actions 装配](../../../../saas-vinext/src/actions/application-cms.ts)传入 native revalidatePath，并隔离提交后的刷新失败。完整框架服务由这个显式装配入口构造，不由核心 utils 反向获取应用组合。canonical CMS provider 的 `serverActionFactory` 只覆盖 Actions 投影，HTTP/RPC 不取得框架工厂。navigation writer 继续去重旧/新路径并刷新每个 served locale；Action onSuccess、KV/CDN purge 和 SPA completion 各保留原责任。scheduler 从发布与缓存窄能力执行，不构造完整 CMS。

[原生集成 fixture](../../../../../tests/integration/README.md)也显式选择 HTTP 工厂的无框架路径效果，因为它们验证 workerd service/D1/Queue，没有 Action 请求；不能把缺少 effects 参数改成主工厂默认值。这里的空 callback 不关闭数据缓存 API、KV/CDN purge、搜索、版本或调度。框架调用者仍选择 Actions 工厂并验证真实路径刷新；两类 fixture 不互相代替。
