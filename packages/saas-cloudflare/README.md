# Cloudflare 平台适配器

为宿主与共享服务提供 D1、KV、边缘缓存、Cloudflare HTTP 和追踪适配。资源配置由所选应用提供，原生构造器通过显式依赖供独立消费者组装。

| 路径 | 职责 |
| --- | --- |
| [src/](<src/README.md>) | 平台能力、运行时和部署装配导航 |
| [AGENTS.md](<AGENTS.md>) | 平台边界、请求生命周期和维护规则 |
| [package.json](<package.json>) | 包依赖与源码导出 |
| [tsconfig.json](<tsconfig.json>) | 平台 TypeScript 工程范围 |

应用侧组装边界见[应用架构](<../../docs/development/application-composition/architecture.md>)；框架请求 API 从[saas-vinext](<../saas-vinext/README.md>)进入。
