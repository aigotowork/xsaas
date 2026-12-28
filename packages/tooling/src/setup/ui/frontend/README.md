# 初始化 React 工作区

由[本地宿主](../README.md)在启动时构建并提供；用户在独立工作区填写目标、准备环境、检查计划、执行和复查，不依赖 SaaS 应用已启动。

| 路径 | 职责 |
| --- | --- |
| [index.html](index.html)、[main.tsx](main.tsx) | 浏览器启动、Ant Design locale、主题与 Motion 宿主 |
| [app.tsx](app.tsx) | WizardApp 的任务/教程/设置披露状态、副作用、焦点恢复与页面组装 |
| [state.ts](state.ts) | wizard 上下文、任务轮询与带会话的请求 |
| [guide.tsx](guide.tsx) | Markdown AST 教程、图片和可执行准备命令 |
| [components/](components/README.md) | 导航、目标表单、结果/交接，以及管理员、准备动作与本地设置面板 |
| [layouts/](layouts/README.md) | 工作区几何骨架 |
| [messages/](messages/README.md) | 工作区与准备动作的三语言文案 |
| [styles.scss](styles.scss)、`layout.tokens.scss`、`wizard.tokens.css` | 界面样式、布局变量与局部视觉 tokens |

数据契约在上层 UI 宿主，provider 逻辑在 setup 主模块。修改交互前读[向导设计](../../../../../../docs/getting-started/wizard-design.md)。

共享断点来自 [UI Sass tokens](../../../../../ui/src/tokens/_breakpoints.tokens.scss)，主题来自 [UI 默认主题](../../../../../ui/src/themes/default.theme.css)；样式通过宿主 Vite 的 `@xsaas/ui` 别名消费，布局和向导专用 tokens 保留在本目录。

系统的减少动态效果偏好分别由 Motion 的 `reducedMotion="user"` 和 Ant Design 的 `theme.token.motion` 承接。不要用 CSS 把组件库的过渡时长归零，这会破坏弹层关闭回调及焦点恢复。真实 Vite 界面的键盘、弹层与 axe 检查由[浏览器套件](../../../../../../apps/starter/tests/setup-ui/README.md)维护；设计读图遵循[评审方法](../../../../../../docs/development/visual-review.md)。
