# 根文档运行支持

由 `RootShell` 组装全站文档外壳、Provider 和浏览器运行组件；路由组按自身范围加载客户端消息。

locale 根 layout 调用根壳；受保护的域布局另外注入服务端会话。浏览器配置与会话由各自 store 持有，主题和视觉原语来自既有基础组件。

| 路径 | 职责 |
| --- | --- |
| [root-shell.tsx](root-shell.tsx) | 组合 html/body、根消息、主题、提示、导航反馈与运行组件 |
| [client-messages-provider.tsx](client-messages-provider.tsx) | 为路由组加载指定消息作用域 |
| [theme.provider.tsx](theme.provider.tsx) | 适配 next-themes 及主题脚本 hydration |
| [public-config-hydrator.tsx](public-config-hydrator.tsx) | 导航后刷新浏览器可见配置 |
| [browser-asset-cache.tsx](browser-asset-cache.tsx) | 生产安全上下文中延后注册静态资源 Service Worker |
| [navigation-top-loader.tsx](navigation-top-loader.tsx) | 客户端延后挂载具备本地化名称的 progressbar；原生选择器使用 class，保留 start/done 生命周期 |
| [navigation-top-loader.stories.tsx](navigation-top-loader.stories.tsx) | 用原生 start/done 驱动真实加载条的明暗场景，不执行路由导航 |
| [navigation-progress.tsx](navigation-progress.tsx) | 使路由跳转和 refresh 驱动加载反馈 |
| [streamed-metadata-hoister.tsx](streamed-metadata-hoister.tsx) | 把流式 metadata 节点移入 head |
| [analytics/](analytics/README.md) | 分析采集与同意偏好界面 |
| [session/](session/README.md) | 会话注入、浏览器同步与验证提醒 |
| [public-config.fixture.ts](public-config.fixture.ts) | 复用共享客户端的完整关闭配置；单个场景明确启用受控外部适配器 |

继续阅读：[渲染与导航](../../../../../../../../docs/runtime/rendering-and-navigation.md)；[消息作用域](../../../../../../../../packages/i18n/src/README.md)。
