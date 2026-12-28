# 选定模块公开边界规则

由父级插件注册，根或专项配置对已选模块启用，约束公开入口、协议声明和外部消费方式；不将此结构机械套到整个应用层。

| 文件 | 职责 |
| --- | --- |
| [index-exports-only.js](index-exports-only.js) | index 仅做具名 import/export 聚合 |
| [contracts-declarations-only.js](contracts-declarations-only.js) | contracts 仅含类型和纯协议常量 |
| [public-entry-imports.js](public-entry-imports.js) | 外部经 index 消费，内部避免反引 index |
| [modules.test.ts](modules.test.ts) | 声明、导出、路径与合法/非法消费回归 |
| [server-boundary.test.ts](server-boundary.test.ts) | 公开入口被浏览器消费时的 server-only 构建边界 |
| [oxlint.config.json](oxlint.config.json) | 模块专项配置与选择范围 |

模块角色及渐进采用依据见[模块设计](../../../../../docs/engineering-governance/module-design.md)，已启用规则的支持范围见[架构治理](../../../../../docs/engineering-governance/architecture.md)。
