# 独立浏览器启动

由 Vite 的 [index.html](../index.html) 加载，为 Starter 产品 SPA 提供独立开发挂载。生产主机直接消费相同应用源码。

| 路径 | 职责 |
| --- | --- |
| [main.tsx](main.tsx) | 从 URL 解析语言，在 root 元素挂载 StarterClientApp，并提供独立环境的主题与单个 Toaster |

业务路由与数据行为从 [src](../src/README.md) 进入；样式取自共享 UI 和应用 theme 入口。端口、同源 HTTP 代理与原生文档导航由 [Vite 配置](../vite.config.ts) 拥有，运行约束见 [客户端入口](../README.md)。
