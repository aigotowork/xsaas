# SEO 纯身份入口

为内容配置、schema、检查和客户端比较暴露候选 / 页面身份及路由归属规则，避免加载目录读取服务。

| 文件 | 职责 |
| --- | --- |
| [index.ts](index.ts) | 导出 `candidateRefKey`、`pageKeyKey`、路径校验和归属判定 |

实际实现由 [pages/identity.ts](../pages/identity.ts)拥有，原生类型见 [pages/contracts.ts](../pages/contracts.ts)；完整目录语义从 [pages](../pages/README.md)进入。
