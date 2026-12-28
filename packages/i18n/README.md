# 共享国际化

同一个翻译运行时供宿主页面、独立 React SPA、Worker 服务和邮件使用。产品通过显式的 `@xsaas/app/*` 投影提供语言、文案和生成描述符；共享包不选择 starter，也不读当前请求。

[运行时与入口](src/README.md)说明使用方式，[Agent 入口](AGENTS.md)说明边界，[Vinext 适配](../saas-vinext/src/i18n/README.md)负责框架请求与导航。应用选择由 [tooling application context](../tooling/src/application/context.mjs) 统一解析。
