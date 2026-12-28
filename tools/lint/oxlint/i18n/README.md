# 可见文案规则

由项目插件注册，对 JSX 与导入的 Sonner 展示位置检查可见字面量，引导文案进入 locale catalog。

| 文件 | 职责 |
| --- | --- |
| [no-hardcoded-ui-copy.js](no-hardcoded-ui-copy.js) | 展示 sink、字面量和有限本地来源的 AST 检查 |
| [no-hardcoded-ui-copy.test.ts](no-hardcoded-ui-copy.test.ts) | JSX、属性、Toast 与允许边界样例 |

导航和客户端 namespace 规则在[父级插件](../README.md)，运行时消息入口由 [i18n](../../../../packages/i18n/src/README.md)拥有。覆盖、例外和修复原则见[工程治理](../../../../docs/engineering-governance/README.md)。
