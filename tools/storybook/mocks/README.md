# Storybook 依赖替身

由[宿主 aliases](../aliases.ts)在 Vite 遍历依赖前替换精确模块，真实组件、表单和 Action hooks 继续执行。原生签名仅以 `import type` 引用，不执行生产 provider；入口不使用全局 auth 替换。

| 文件 | 职责 |
| --- | --- |
| [actions.ts](actions.ts) | 工作区、团队、通知、身份、API key 与 analytics-context 的原生签名 spies |
| [preferences.ts](preferences.ts) | 语言/偏好操作的 canonical spy，应用 preview 仅命名重导出 |
| [commerce-analytics.ts](commerce-analytics.ts) | 原生 commerce collector 的类型化隔离 |
| [google-tag.ts](google-tag.ts) | canonical 浏览器 tag transport，默认未就绪，不加载外部脚本 |
| [stats.ts](stats.ts) | Github stars 的固定预览读取 |
| [auth-client.ts](auth-client.ts) | OAuth/passkey 查询和写入，未配置异步行为拒绝 |
| [i18n-server.ts](i18n-server.ts) | 当前 locale 的真实 catalog/translator，不读取请求 cookies/headers |
| [turnstile.tsx](turnstile.tsx) | 显式完成/过期/失败和原生 ref，不自动通过 |
| [studio-bff.ts](studio-bff.ts) | 保留真实 Studio/SQLite adapter，隔离 BFF 查询/事务 |
| [reset.ts](reset.ts) | 清调用、响应队列和实现，再恢复明确拒绝 |

CMS、SEO、计费、营销和管理操作由所属 feature 的 colocated preview 提供；精确接入身份只在 `aliases.ts` 维护。用户 credentials/authentication/identity/ban、team sections、billing card 与 fulfillment/external-resource reads 现在从生成的 `@xsaas/app/generated/browser/client.ts` 进入 typed preview，按实际 importer 精确替换。旧服务端 reader/guard 不再作为这些组件的 effect seam；其他消费者仍正常解析原服务。

对应[原生 Node 正反例](../aliases.test.mjs)同时覆盖包 specifier、Vite 绝对路径、query 后缀、无 importer 和无关子路径。Google tag 相对路径仅在目标确为 canonical transport 或应用薄 facade 时替换。不要给无关 auth 或整个 provider 目录增加替换。

```tsx
import { mocked, expect } from "storybook/test";
import { sendVerificationAction } from "@xsaas/app/generated/browser/identity.ts";
// Scene beforeEach runs after the host reset.
mocked(sendVerificationAction).mockResolvedValue({ data: { success: true } });
await expect(sendVerificationAction).toHaveBeenCalledTimes(1);
```

每个场景显式配置所需成功/失败。未配置 Action 返回 `SCENARIO_REFUSAL`，Studio 返回 unavailable tuple；复合 read spy 同样恢复拒绝，不能以 `mockClear()` 替代响应队列重置。Studio 的空 schema/拒绝不证明有数据的泛型查询编辑；需要该场景时提供保持原泛型关系的 typed fixture。

`actions.ts` 也提供团队 API-key 场景实际导入的 `getTeamApiKeysAction`，其签名来自生成的 browser/workspaces 模块。它沿用宿主的 workspace namespace 重置与拒绝默认值，不添加生产 alias 或默认成功数据。

这些替身只隔离副作用，不证明真实 admission、D1、验证码、邮件或支付正确。浏览器交互与 a11y error 门控保留，生产路径由[真实集成](../../../tests/integration/README.md)和产品 E2E 验证。
