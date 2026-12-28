# CMS 导航图标

提供导航图标搜索、图标集读取和 SVG 安全处理。由[应用 AI / 图标装配](../../../composition/cms/authoring/ai.ts)注入 Iconify HTTP 与有 TTL 的缓存能力；导航写入和前端图标展示复用这里的规则。

| 文件 | 职责 |
| --- | --- |
| [index.ts](index.ts)、[contracts.ts](contracts.ts) | 图标服务工厂及提供 / 所需能力 |
| [cms-icons.ts](cms-icons.ts) | 图标集加载、缓存与搜索 |
| [cms-icon-rules.ts](cms-icon-rules.ts) | SVG 净化、图标键解析、自定义图标和导航图标投影 |
| [svg-markup.ts](svg-markup.ts) | 私有 SVG 安全扫描、格式压缩与文档内部 ID 隔离；由 `cms-icon-rules.ts` 组合 |
| [UI 的 icon-id-namespace.ts](../../../../../ui/src/lib/icon-id-namespace.ts) | 共享纯 SVG ID 与引用命名空间工具，供服务端净化和客户端视觉渲染共同使用 |
| [服务测试](cms-icons.test.ts)、[安全规则测试](cms-icon-rules.test.ts)、[ID 测试](icon-id-namespace.test.ts) | 图标请求、恶意 SVG 和引用重写用例 |

调整导航写入关系看 [navigation](../navigation/README.md)，浏览器可共享的图标值见 [model](../model/README.md)。
