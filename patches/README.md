# 依赖补丁

由根 [pnpm-workspace.yaml](../pnpm-workspace.yaml) 注册，pnpm 在安装锁定版本时应用；应用和浏览器验证消费同一份安装结果。

| 补丁 | 范围 |
| --- | --- |
| [@base-ui/react 1.9.0](@base-ui__react@1.9.0.patch) | 将 FocusGuard 的实际重定向回调交给原生 focus 事件，保持门户与导航菜单的捕获顺序、Toast 重入和原生关闭事件 |
| [vite-plugin-storybook-nextjs 10.6.5](vite-plugin-storybook-nextjs@10.6.5.patch) | 关闭原生 SWC 的旧式 JSON `assert` 输出，保留现代导入属性供 Vite 原生分析 |
| [vinext 1.3.0](vinext@1.3.0.patch) | 保留 browser-only SSR 图裁剪；回移上游共享加载 Promise 的原生请求标签修正 |

Base UI 的 React 委托焦点回调不会出现在 DOM `onfocus` 属性中；axe 4.14 因而无法识别实际重定向的隐藏哨兵。补丁保留真实回调与生命周期，不增加空处理器或修改扫描规则。原生处理器仍可能得到 axe `incomplete`，不能代替键盘行为验证。

升级或移除 Base UI 补丁时，运行 `pnpm test:storybook:regressions`，再验证原有 Select、菜单、Dialog 和导航场景。回归覆盖 ref 清理、重渲染、门户进入/离开、关闭原因和真正保留隐藏焦点的反例；源码在 [.storybook/focus-guard.browser.test.tsx](../tools/storybook/focus-guard.browser.test.tsx)。验证范围与限制见 [Storybook 宿主](../tools/storybook/README.md)。

Storybook Next.js 补丁只将其 SWC 默认选项 `emitAssertForImportAttributes` 设为 `false`，保留 `keepImportAttributes: true`。该插件没有公开覆盖此开关的选项；原生转换会把应用所需的 `with { type: "json" }` 写成 Chromium 已淘汰的 `assert`，而静态打包成功不能证明开发模块可被浏览器解析。补丁让现代属性进入 Vite 的原生导入分析，应用源码、RSC 和场景供应关系保持原有契约。

升级或移除 Storybook Next.js 补丁时，先同步原生依赖安装，通过原有 [Dialog 表单场景](../packages/saas-client/src/features/settings/settings-dialog.stories.tsx) 核对所选应用 JSON 模块的实际响应和浏览器导入，再执行完整 Storybook 浏览器及静态构建验收。迁移期间由集成主控统一执行这些检查。

Vinext 的共享加载修正回移自上游 [#4567](https://github.com/cloudflare/vinext/pull/4567)（`e0c38642763f39f8e4d4e21ad8c187b89e920f15`）。workerd 的优化 Promise 分配可能缺失请求标签，导致其他等待请求恢复到错误上下文（[workerd#8228](https://github.com/cloudflare/workerd/issues/8228)）。补丁以 `Promise.withResolvers()` 创建带标签的跟随 Promise，保留创建方 `waitUntil` 和 React server-reference Promise 身份；未安装的新版 streamed-client-reference 模块不在本补丁范围内。开发模式 Vite module runner 的内部 Promise 也不由该修正覆盖。

升级或移除此修正时，运行 [真实运行时回归](../packages/tooling/src/build/promise-context.test.mjs)：强制 TurboFan 优化实际 route/server-reference/应用 keyed-lazy 创建函数，再让两个请求共同等待并分别读取原生 POST body、调用 service binding。普通冷启动通过不能代替这项覆盖。原 [SSR 动态边界](../packages/tooling/src/build/vinext-dynamic-boundary.test.mjs) 及真实生产用户流程仍须保留。
