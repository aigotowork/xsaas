# 浏览器分析采集

观察已提交导航、声明的 CTA 和商品交互，按配置及同意状态协调 Google tag 与服务端归因上下文。

由父级 `Analytics` 挂载采集器；依赖分析领域的安全页面/事件选择器、consent store、公开配置和会话 store，以及生成的 analytics-context Actions。

| 路径 | 职责 |
| --- | --- |
| [collector.tsx](collector.tsx) | 把 React 导航和 store 订阅接到采集运行时，并管理清理 |
| [collector-runtime.ts](collector-runtime.ts) | 协调访问状态、同意周期、交互与上下文同步 |
| [google-tag.ts](google-tag.ts) | 加载官方标签、发送安全页面参数并清理标签与 cookie |
| [collector-runtime.test.ts](collector-runtime.test.ts) | 核对采集时序、配置/身份切换和撤回行为 |
| [google-tag.preview.ts](google-tag.preview.ts) | Storybook 专用原生签名 spy；不加载标签、发送事件或修改 cookie，默认未就绪 |

继续阅读：[分析浏览器规则](../../../../../../../../../../packages/saas-server/src/modules/analytics/browser/README.md)；[分析架构](../../../../../../../../../../docs/analytics/architecture.md)。
