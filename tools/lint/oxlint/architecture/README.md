# 架构依赖规则

由项目插件及专项配置共同注册，检查核心/应用、设计系统/领域、声明/运行时、client/server 之间的直接依赖方向。

| 路径 | 职责 |
| --- | --- |
| [index.js](index.js) | 架构及模块边界规则注册 |
| [import-boundaries.js](import-boundaries.js) | 从物理 workspace 路径派生角色，统一 import/re-export visitor 与能力识别 |
| [workspace-boundaries.js](workspace-boundaries.js)、[workspace-policy.mjs](workspace-policy.mjs) | 共享包依赖方向、selected-app 投影与浏览器执行能力分类 |
| [workspace-boundaries.test.mjs](workspace-boundaries.test.mjs) | 原生 lint 的 workspace 正反例和显式目标解析 |
| [no-app-imports-in-core.js](no-app-imports-in-core.js) | 核心实现不依赖应用装配和 App Router |
| [no-domain-imports-in-design-system.js](no-domain-imports-in-design-system.js) | 展示基础不依赖领域和服务端 I/O |
| [no-runtime-imports-in-contracts.js](no-runtime-imports-in-contracts.js) | operation 声明不引入执行能力 |
| [no-server-capabilities-in-client.js](no-server-capabilities-in-client.js) | 显式 client 入口的直接服务端能力 |
| [repository-boundaries.js](repository-boundaries.js)、[repository-boundaries.test.ts](repository-boundaries.test.ts) | 已迁移领域 Service、Repo 契约、存储实现与装配角色及公共入口边界 |
| [modules/](modules/README.md) | 已选模块的 index、contracts 与公开消费边界 |
| [architecture.test.ts](architecture.test.ts)、[oxlint.config.json](oxlint.config.json) | 规则样例与隔离配置 |

检查语义、限制及实际配置见[架构治理](../../../../docs/engineering-governance/architecture.md)；此 AST 检查不替代完整传递依赖和运行时验收。

角色解析先寻找真实源码候选，再从包拥有权映射逻辑层；同名 sibling 文件优先于目录 index。迁移后的领域 schema、存储声明、Repo 查询模块与服务保持各自角色，公开模块规则复用这一投影，不能按物理父目录把存储声明变成服务私有实现。Tooling 的目标上下文属于工程机制，UI 的纯 helper 属于展示能力；真实应用组装、领域类型和直接服务端能力仍由原有拒绝条件保护。原生 workspace 正反例与历史合成 fixtures 共存于 [repository-boundaries.test.ts](repository-boundaries.test.ts)。

`@xsaas/app/*` 是 tooling 绑定的所选应用输入端口。共享 source 禁止具体 `apps/*` 实现依赖；浏览器允许纯 config/generated browser/i18n 以及原生纯 schema/policy/value，拒绝 host、Actions、服务端组合、请求上下文和绑定。UI 仍不能消费产品配置或 feature client。模块名本身不代表执行能力；规则与[实际双入口浏览器闭包](../../../../tests/unit/README.md)共用同一个角色谓词，传递边仍须由实际闭包和运行门控验证。
