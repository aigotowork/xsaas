# 渲染、导航与 Worker 运行时

> [文档地图](../README.md)

首次运行从 [本地启动](../getting-started/local-development.md)进入。国际化导航见 [i18n](../i18n/README.md)，后台复杂工作区见 [后台设计](../admin-console/README.md)。运行时规则应用于各领域，不替代它们的业务契约。

| 何时需要 | 文档 | 负责内容 |
| --- | --- | --- |
| 页面与请求性能 | [性能设计与验收](performance.md) | 请求寿命、浏览器复用、查询预算与Tracing审查 |
| 场景资源诊断 | [场景运行与资源诊断](scenario-observability.md) | 点击/流程、浏览器请求、原生span与人/Agent共用报告 |
| 渲染与导航 | [渲染与导航](rendering-and-navigation.md) | RSC、URL 状态、客户端工作区边界 |
| 边缘缓存 | [边缘缓存](edge-caching.md) | KV 数据缓存、HTTP 头与失效 |
| 浏览器资产缓存 | [浏览器资产缓存](browser-asset-cache.md) | 部署版本与静态资源策略 |
| Worker 热路径 | [Worker 热路径](worker-hot-path-and-bundle-size.md) | 导入边界、启动性能与 bundle |
| 追踪 | [追踪](tracing.md) | span、属性、结果与可观察性 |
| Cursor Cloud | [Cursor Cloud](cursor-cloud-environment.md) | 该环境的 Node 和 Cloudflare 授权注意事项 |
