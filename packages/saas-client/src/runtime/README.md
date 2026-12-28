# 浏览器运行时

产品与管理 SPA 共用 HTTP、导航和刷新机制。生产主机只决定准入与挂载，页面数据由原生 HTTP 契约提供。

浏览器命令键、草稿尝试与临时条目标识复用共享 `runtime/utils/random-token.ts#createRandomId` 的144位Web Crypto随机值。反馈提交与联系合同要求UUID v4，使用同一模块的 `createRandomUuid` 保留格式与版本/variant位。局域网HTTP仍提供 `getRandomValues`，但不提供安全上下文专属的 `randomUUID`；不得因生成标识使页面或提交失败，也不使用时间戳或Math.random替代。已有命令键保持原样，重试/恢复沿原命令身份。

| 原生入口 | 责任与状态约束 |
| --- | --- |
| [navigation.tsx](navigation.tsx) | `RouterNavigationProvider({ownsPath?})` 适配所属路由；`ClientNavigationProvider` 注入框架导航。跨语言或离开工作区时使用文档导航，内部链接带 `data-client-workspace-link` 标记。 |
| [router-query-adapter.tsx](router-query-adapter.tsx) | 通过所属 React Router 导航 query，保留 state/hash/scroll 选项及原生 history/blocker，不再改写全局 history。 |
| [completion.ts](completion.ts) | `invalidateClientReads` 发布刷新版本；`subscribeClientReads` 让管理路由重新验证 loader。 |
| [action.ts](action.ts) | 保留 `execute/executeAsync/result/status/reset` 及 Action 回调；并发以最新调用为准，重置和卸载后抑制迟到反馈。 |
| [use-http-read.ts](use-http-read.ts) | 接收实际 workspaceId 与 read({signal})，按共享 session authority boundary、locale、workspace/query 和完成修订隔离并取消；普通未变更会话检查不重读；首帧屏蔽旧数据，保留本地化错误和原生 errorCode。 |
| [browser-http-client.ts](browser-http-client.ts) | 原生 Client/ClientRest 完整 tuple/options 到 Action 信封的适配；保留必需 context、可选输入、signal、undefined 成功及任意取消 reason。 |
| [browser-diagnostics.ts](browser-diagnostics.ts) | RPC/HTTP fault 与被路由吞掉的 render/loader 失败，保留关联编号/阶段及允许的 chunk/Vite代码位置，排除输入、页面URL及任意 error data。 |
| [product-session.tsx](product-session.tsx) | 私有 gate 等待必需的 workspace 会话读取；根壳较早写入的匿名状态不能提前触发跳转。已确认退出按共享会话状态卸载私有内容并保留文档导航所有权。另拥有焦点/可见性刷新和到期清理。 |
| [session-boundary.ts](session-boundary.ts) | Product 读取和 Admin router/query 共用的身份、角色、验证、成员权限和工作区边界；sessionRevision 仍用于会话获取竞态，不能将每次未变更会话检查当作业务失效。 |
| [session-fetch-policy.ts](session-fetch-policy.ts) | 会话读取原因、节流与被动错误保留的唯一策略源。 |
| [state](state/README.md) | 会话、公开配置和导航的浏览器快照。 |
| [public-config.fixture.ts](public-config.fixture.ts) | CAPTCHA、公开配置状态及主机分析场景共用的完整关闭态配置；场景仅覆盖其明确启用的字段。 |
| [feature-validation-provider.tsx](feature-validation-provider.tsx) | 将当前应用的验证目录绑定到 UI 表单插槽。 |

`workspace` 读取不依赖可选的 session-present hint 或上一次可选初读。共享 hook 先合并当前有效读取，再处理可选抑制；已通过 HTTP 取得的会话即使没有 hint，仍检查被动撤销。公共匿名访问继续避免无用初读，hint 从不承担准入。服务端操作仍负责真实授权，客户端不伪造 hydration 或复制登录 cookie。

[ProductApp](../product-app.tsx) 默认保留 Declarative Mode；应用明确选择 `routerMode="data"` 时创建/销毁 data router 并使用 router query adapter。Example 用这一入口处理资料草稿的内部导航和历史阻断；其生产/独立浏览器回归仍待中央接收。

HTTP 刷新仍立即隔离旧数据；账户密钥的已提交安全元数据由[设置调用方](../features/settings/README.md)按登录身份局部持有，不是共享读取的 stale 模式。`errorCode` 只供调用方区分可恢复传输故障、原生拒绝和历史筛选恢复，不能把失败当作空结果。

problem 的服务端 requestId/phase 经原生错误、Action信封到 useHttpRead 状态；网络失败使用 NETWORK_ERROR，取消保留原signal/reason，命令不自动重试。transport已记录的fault不在Admin route重复记录；预期拒绝不进fault日志。完整机制与尚需真实运行的边界见[tracing](../../../../docs/runtime/tracing.md)。

HTTP 的 wire schema 只验证错误结构和字符串长度；Action 信封中的 `reason` 必须是所选应用 catalog 的字符串叶子。adapter 仅在带候选 `reason` 的失败中，通过既有 namespace loader 读取默认语言的对应资源并检查自有路径；namespace、原始数组、继承属性和未知键都不会成为分支标识。资源加载失败仍保留服务端已本地化的错误文案和字段反馈，仅省略可选的 `reason`。该读取不格式化消息，不改变 ActionError 的字面量与 ICU 参数约束；成功和无 reason 的结果不加载额外资源。

[navigation.test.ts](navigation.test.ts)、[runtime.browser.tsx](runtime.browser.tsx)、[product-screens.browser.tsx](product-screens.browser.tsx) 和会话既有测试保留边界及状态回归。浏览器场景由 [共享配置](../features/api-access/api-keys/tests/vitest.browser.config.mts) 发现；迁移期间仅控制器执行验证。
