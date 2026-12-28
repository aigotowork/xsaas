# 产品语言与消息供给

这里声明 starter 的语言身份和实际 React Provider 需要的消息范围；语言解析、ICU 格式化与缓存属于[共享 i18n](../../../../packages/i18n/README.md)，请求读取和宿主导航属于 [Vinext 适配](../../../../packages/saas-vinext/src/i18n/README.md)。

| 文件 | 职责 |
| --- | --- |
| [config.ts](config.ts) | 完整/启用语言、默认语言、显示描述符与 cookie/header/timezone 常量；由纯声明工具派生 served set 和 guard |
| [client-scopes.ts](client-scopes.ts) | 各真实 Provider 的入口与 namespace 供给；路径相对应用根，宿主根拥有动态挂载占位，产品/Admin SPA 各自拥有完整子树 |
| [config.test.ts](config.test.ts) | 语言描述符、默认语言省略、启用集合及 cookie/路由契约 |

手写文案在 [messages](../../messages/README.md)，描述符和资源 loader 由 [tooling](../../../../packages/tooling/src/i18n/README.md)写入本应用的 generated/i18n。新增 screen 使用已有 Provider 时，在唯一 scope 声明中加入实际使用的 namespace；已有父 namespace 会供给其子树。

[供给测试](../../../../packages/i18n/src/client-namespaces.test.tsx)沿原生静态/lazy import 检查缺失、闲置和未归属调用，并在其他已声明 Provider 入口停止遍历。根 Provider 的加载提示不会扩大成整个 SPA 的消息供给。共享使用方式和边界见[配置入口](../README.md)与 [AGENTS](../AGENTS.md)。
