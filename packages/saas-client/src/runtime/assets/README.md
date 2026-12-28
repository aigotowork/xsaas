# 浏览器静态资源缓存

定义不可变同源资源的缓存策略，并实现按构建版本隔离的 Service Worker。

[构建插件](../../../../tooling/src/build/browser-asset-cache.ts)打包 worker；[根运行时组件](../../../../../apps/starter/host/src/app/[locale]/_components/runtime/browser-asset-cache.tsx)注册生成地址。

| 路径 | 职责 |
| --- | --- |
| [policy.ts](<policy.ts>) | 资源请求/响应资格、缓存前缀和数量界限 |
| [worker.js](<worker.js>) | CacheStorage 读取、串行保留、旧版本清理与截断 |
| [policy.test.ts](<policy.test.ts>) | 版本资源、请求模式和响应缓存许可验证 |

注册与页面运行时边界见[根运行时](../../../../../apps/starter/host/src/app/[locale]/_components/runtime/README.md)，部署缓存约束见[缓存指南](../../../../../docs/runtime/edge-caching.md)。
