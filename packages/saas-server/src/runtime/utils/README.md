# 共享运行时工具

为领域、传输与宿主提供有界并发、请求能力、格式化和技术工具。按叶子导入，避免混合浏览器、Worker 和框架加载环境；业务规则回到所属 [领域](../../modules/README.md)。

| 文件或子目录 | 职责 |
| --- | --- |
| [async](async/README.md) | 有界批处理、分块和后台/限频写入 |
| [formatting](formatting/README.md) | 日期、金额、设备、姓名和 wire 时间表达 |
| [http](http/README.md) | 请求体边界、可信 IP/协议及调用级请求/响应能力 |
| [hash.ts](hash.ts)、[password-hasher.ts](password-hasher.ts)、[random-token.ts](random-token.ts) | 哈希、密码校验和令牌生成 |
| [lazy-value.ts](lazy-value.ts)、[memo-for-ms.ts](memo-for-ms.ts) | 惰性值与有期限的技术记忆 |
| [parse-user-agent.ts](parse-user-agent.ts)、[passkey-authenticator-ids.ts](passkey-authenticator-ids.ts) | 原生设备解析与认证器目录 |
| [user-activity.ts](user-activity.ts) | 注入写入能力的限频活跃状态记录 |
| [build-id.ts](build-id.ts)、[stats.ts](stats.ts) | 构建隔离标识和带缓存/超时的 GitHub stars 读取 |
| [csv.ts](csv.ts)、[text.ts](text.ts)、[slugify.ts](slugify.ts)、[escape-html.ts](escape-html.ts)、[escape-regexp.ts](escape-regexp.ts) | 导出、文本、slug 和转义 |
| [is-local.ts](is-local.ts)、[is-number.ts](is-number.ts)、[is-test-mode.ts](is-test-mode.ts)、[get-valid-page-number.ts](get-valid-page-number.ts) | 环境、数值与分页选择 |
| [user-activity.test.ts](user-activity.test.ts) 及同目录叶子测试 | 与对应工具并置的行为覆盖 |

会话模型见 [Identity](../../modules/identity/sessions/README.md)，原生框架请求回退见 [Vinext adapter](../../../../saas-vinext/src/utils/request-transport.ts)，平台缓存/追踪见 [Cloudflare composition](../../../../saas-cloudflare/src/composition/README.md)。本目录不再拥有旧的宿主 auth、KV、Cloudflare context 或 metadata 文件。请求与缓存约定从 [运行时文档](../../../../../docs/runtime/README.md) 进入。

`lazyValue`/`lazyValueByKey` 仅共享可跨调用保存的惰性结果，缓存的跟随 Promise 由 `Promise.withResolvers()` 创建，避免 workerd 优化分配遗漏请求标签；并发去重和拒绝后驱逐保持。Request、stream、身份、D1 session 和 span 仍由 invocation 拥有，不因 Promise 可共享而变成全局资源。创建方取消后的保活是入口的独立责任，不由标签机制保证。原生优化后归属回归见 [tooling](../../../../tooling/src/build/promise-context.test.mjs)。
