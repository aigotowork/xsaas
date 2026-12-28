# 操作追踪公共规则

为 HTTP、Server Actions 和页面操作共用 span 属性、结果分类与异常记录。

[HTTP trace](../../../saas-server/src/runtime/http/runtime/operation-trace.ts)、[safe-action](../../../saas-vinext/src/actions/safe-action.ts)和[页面操作适配](../../../saas-vinext/src/utils/page-action-result.ts)调用此处，底层 span 来自 utils/trace。

| 路径 | 职责 |
| --- | --- |
| [operation.ts](<operation.ts>) | 操作 span、稳定属性、错误分类与重定向信号识别 |
| [invocation.ts](invocation.ts) | 单次调用的标量关联、责任阶段/有限耗时、一次净化故障日志与 API 响应诊断头；不持有原生请求资源 |
| [navigation.ts](navigation.ts) | Worker 与 operation 共用的纯导航信号判别，不加载身份/限流/契约图 |

新增属性或结果前读[追踪约定](../../../../docs/runtime/tracing.md)；底层实现见[trace.ts](../runtime/trace.ts)。

关联编号不进入 span 属性；成功请求不记录阶段日志，API 的 Server-Timing 仅表示当前调用的阶段等待，不证明 ESM 冷求值或 native 资源归属。原始代码栈帧在所属错误出口净化一次；输出验证先去除结果/cause。真实 Worker、生成 freshness 与原用户任务仍需中央接收。
