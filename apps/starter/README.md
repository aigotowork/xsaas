# Starter 应用

这是原 SaaS 产品的延续。产品配置、商业目录、文章、数据库历史和部署身份在这里；通用服务、React 功能及框架适配来自共享 workspace 包。修改入口见 [AGENTS](AGENTS.md)，整体职责见 [项目结构](../../docs/development/structure.md)。

从仓库根目录显式启动应用：

```sh
pnpm app --app starter dev
pnpm app --app starter dev:client
pnpm app --app starter dev:admin
```

先启动 host/API，再按需启动产品或管理前端。端口由 [应用 manifest](package.json) 声明；host/client/admin 分别使用 4310/4311/4312。独立前端通过同源代理访问真实 host，生产宿主直接挂载同一份 React 入口。Next/Vinext 负责公开页面、原生协议和入口准入，工作区通过生成的 cookie HTTP client 读写业务数据。

| 目录 | 修改内容 |
| --- | --- |
| config/、messages/ | 产品身份、功能选择、语言和消息资源 |
| host/ | Vinext、Worker、Wrangler、公开页面和 SPA 挂载 |
| client/、[admin/](admin/README.md) | 产品与管理应用组合、双启动入口 |
| [server/](server/README.md) | 内部 service 消费与产品服务端输入 |
| db/ | 最终 schema 和完整迁移历史 |
| catalog/、catalog-bindings/、catalog-content/ | 商业定义、供应商身份和本地化说明 |
| [content/](content/README.md)、public/ | 可发布内容与静态资源 |
| generated/、clients/ | 本应用的派生契约、消息、SDK 与 CLI |
| tests/ | 真实产品旅程和应用专属场景 |


统一 [application context](../../packages/tooling/src/application/context.mjs) 解析路径与别名，输出位于 `.build/{host,client,admin}`，缓存位于 `.cache/`。私有环境文件属于 host，生成器从本应用的输入派生产物；共享包不硬编码 starter 的物理路径。

生成与验证按根 [AGENTS](../../AGENTS.md#check-scope-and-ownership) 选择；运行和发布流程遵守根 [AGENTS](../../AGENTS.md) 与 [部署说明](../../docs/getting-started/production.md)。
