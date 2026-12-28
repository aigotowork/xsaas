# 框架宿主适配源码

由所选应用的 Worker、页面、布局和生成 Actions 消费。应用输入通过显式 `@xsaas/app` 投影取得；业务服务与浏览器功能分别由对应共享包拥有。

| 路径 | 职责 |
| --- | --- |
| [worker.ts](<worker.ts>) | 请求分流、边缘响应及异步 Worker 事件；按需加载服务装配 |
| [utils/](<utils/README.md>) | 新鲜会话、cookie/headers、页面读取和 metadata 适配 |
| [components/](<components/README.md>) | 纯功能的框架导航端口与应用挂载占位 |
| [browser/](<browser/README.md>) | 宿主消费的 Google tag 浏览器传输 |
| [actions/](<actions/README.md>) | 规范操作的 Action 投影与提交后完成回调 |
| [i18n/](<i18n/README.md>) | 请求 locale、框架导航和服务器翻译边界 |

Worker 热路径约束见[运行时导入设计](<../../../docs/runtime/worker-hot-path-and-bundle-size.md>)；平台资源进入[saas-cloudflare](<../../saas-cloudflare/src/README.md>)。
