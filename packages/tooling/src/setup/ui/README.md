# 初始化本地工作台宿主

`setup:ui` 从 `index.ts` 启动 loopback 宿主，构建并提供独立 React 前端，通过既有 setup CLI 完成检查、计划与执行。

| 路径 | 职责 |
| --- | --- |
| [index.ts](index.ts) | 启动与输出本地访问地址 |
| [server.ts](server.ts) | loopback 请求准入、会话、单次限时计划与任务装配 |
| [cli-runner.ts](cli-runner.ts) | 有界 CLI 子进程、fd3 报告、私密输出过滤与进程组取消 |
| [assets.ts](assets.ts) | 临时前端构建、静态资源与教程 AST/图片服务 |
| [build-inputs.mjs](build-inputs.mjs)、[assets.test.mjs](assets.test.mjs) | builder 与分析共用的快照 HTML 计划，以及构建端口/失败清理控制 |
| [http.ts](http.ts) | 有界对象 JSON 请求与 JSON 响应；准入仍由 server 负责 |
| [contracts.ts](contracts.ts) | 浏览器与宿主共用的安全任务/上下文 DTO |
| [preparation.ts](preparation.ts)、[preparation-contracts.ts](preparation-contracts.ts) | 固定准备命令、取消与安全输出契约 |
| [settings.ts](settings.ts)、[settings-contracts.ts](settings-contracts.ts) | 本地环境配置、代理和逐项密钥操作 |
| [frontend/](frontend/README.md) | Vite + React 初始化工作区 |

provider 规则由[setup 主模块](../README.md)拥有；协议、计划绑定与披露边界见[向导设计](../../../../../docs/getting-started/wizard-design.md)。

宿主向 CLI adapter 与教程服务传入项目根路径。构建失败由 assets 清理临时目录；成功构建由 server 关闭服务后回收。预构建 assetsDirectory 仍由调用者管理。

只有真实 selected `setup:ui` 调用启用前端构建输入。计划以本快照模块位置返回 Vite root 与 HTML；HTML 的 `/main.tsx` 相对该 root 解析，分析读取模块路径而不构建、启动 server 或执行插件。HTML/模块字节进入依赖身份；未调用计划、P 和同目录私有文件不提供使用信用。
