# API Key 浏览器组件验证

保留公共密钥交互和管理员撤销客户密钥的浏览器组件场景。

Vitest Browser 使用 Playwright 在桌面与移动 Chromium 中运行；测试挂载真实组件并替换生成 HTTP 操作、导航等边界，覆盖范围与服务端集成测试不同。

| 路径 | 职责 |
| --- | --- |
| [workflows.browser.tsx](workflows.browser.tsx) | 创建、明文交付、失败草稿保留、白名单安全元数据回调、权限替换、取消与容量状态 |
| [admin-revocation.browser.tsx](admin-revocation.browser.tsx) | 用户、团队与工作台入口撤销时保留理由及目标 |
| [vitest.browser.config.mts](vitest.browser.config.mts) | 浏览器项目、viewport、运行时别名与 fixture 配置 |
| [运行时场景](../../../../runtime/runtime.browser.tsx) | HTTP 生命周期、并发请求、重置与卸载 |
| [产品场景](../../../../runtime/product-screens.browser.tsx) | 必需会话启动、邀请失败、密钥确认后刷新恢复/拒绝清理/身份隔离、历史重置和账单返回深链 |

原生失败截图保留在所选应用 `.cache/browser/screenshots`，避免执行证据写入产品源码；截图捕获保持启用。

类型输入由选定应用的 TypeScript 项目发现；共享测试目录不维护旧主机文件清单。迁移期间生成与执行均由控制器安排。

继续阅读：[被测组件](../README.md)；[密钥验证场景](../../../../../../../docs/api/key-scenarios.md)。
