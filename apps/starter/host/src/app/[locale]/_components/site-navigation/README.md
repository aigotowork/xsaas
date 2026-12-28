# 公共站点导航

为 marketing、auth 和 legal 路由组组合公共站点导航与可选页脚。

`SiteShell` 使用 locale 的 `SiteLayout`，在局部 Suspense 中读取 CMS 链接可用性；交互导航读取会话状态，品牌图案与主题原语由设计系统提供。

| 路径 | 职责 |
| --- | --- |
| [site-shell.tsx](site-shell.tsx) | 组合公共导航、局部 fallback 与可选页脚 |
| [navigation-with-cms-links.tsx](navigation-with-cms-links.tsx) | 把 CMS 公开链接可用性传给导航 |
| [navigation-with-cms-links-fallback.tsx](navigation-with-cms-links-fallback.tsx) | CMS 导航边界的即时占位 |
| [navigation.tsx](navigation.tsx) | 桌面/移动链接、登录状态入口和语言切换 |
| [navigation-shell.tsx](navigation-shell.tsx) | 导航容器及链接、操作占位 |
| [footer.tsx](footer.tsx) | 产品、公司、法律链接与偏好控件 |
| [github-stars-badge.tsx](github-stars-badge.tsx) | 服务端 GitHub stars 展示与占位 |
| [logo.tsx](logo.tsx) | 组合产品标记和站点名称 |
| [locale-switcher.tsx](locale-switcher.tsx) | 按启用语言提供本地化切换 |
| [theme-switch.tsx](theme-switch.tsx) | 选择 light、dark 或 system 主题 |

继续阅读：[站点布局](../../_layouts/README.md)；[渲染与导航](../../../../../../../../docs/runtime/rendering-and-navigation.md)。

[导航场景](navigation.stories.tsx)覆盖匿名、会话加载、集合关闭、Suspense 占位、共享壳的唯一 main/可选 footer、启用语言菜单和品牌统计。导航链接可用性取部署内容配置，不读取 CMS 数据。场景恢复 Zustand 快照，不选择另一语言、不写 locale cookie；生成 preferences Actions 仅在 Storybook 中替换。[主题场景](theme-switch.stories.tsx)复用真实运行时 ThemeProvider 及其 next-themes 客户端脚本策略，恢复独立存储项与文档主题；真实跨语言导航仍由应用测试负责。移动导航提供本地化 SheetTitle。

页脚各导航分组为顶层 h2，保持视觉字号并避免在页面 h1 后跳到 h3。着色 stars 徽章中的小号统计标签使用 `foreground` 文本角色。主题选择场景继续断言文档与存储值，并等待原生菜单实际卸载和触发器焦点恢复；不会移除 focus guard 或修改共享原语来避开 a11y 扫描。原始 next-themes 在仅客户端挂载时输出初始化 script 警告，生产包装器已有该边界的脚本类型策略；此场景现在使用同一包装器，不屏蔽日志。源修复待共享窗口复验。

启用语言场景等待真实菜单及每个启用语言项可见后结束；portal 挂载不代表进入动画已完成。保留打开状态接受原生 a11y 扫描，不选择语言或写 cookie。
