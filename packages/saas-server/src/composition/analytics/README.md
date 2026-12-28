# 分析能力装配

按请求或任务构造分析服务、成功事实生产者及可信 Web 归因读取器。

身份、Teams、Billing 和调度入口消费这里的能力；具体选择 D1、Queue、Measurement Protocol 与部署配置，领域策略留在 lib/analytics。

| 路径 | 职责 |
| --- | --- |
| [index.ts](<index.ts>) | 在 service 上添加框架 cookie 与 Action session 归因读取 |
| [service.ts](service.ts) | 不依赖浏览器身份的惰性存储、发送器和账户/工作区生产者，供原生认证复用 |
| [contracts.ts](<contracts.ts>) | 应用级请求归因与组合能力声明 |
| [request-attribution.ts](<request-attribution.ts>) | 共享显式 header 读取及框架 cookie/session 归因，原生调用不推断会话 |
| [commerce.ts](<commerce.ts>) | 为共享默认消费者读取选定 Billing，再委托商业装配 |
| [commerce-service.ts](commerce-service.ts) | 显式接收目录、供应商及 scope，组合商业事实、Stripe 投影和恢复；不推断请求身份 |
| [tests/README.md](<tests/README.md>) | 无构造 I/O、身份来源与归因隔离验证 |

事件语义从[分析领域](../../modules/analytics/README.md)进入；可信事实输入见[生产者](../../modules/analytics/producers/README.md)。
