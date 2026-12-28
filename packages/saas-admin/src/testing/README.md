# Admin 测试上下文

本目录为同包路由、screen 和面板测试提供显式输入与真实 React provider，避免依赖框架请求全局状态。fixture 使用 [composition 契约](../composition/contracts.ts)，测试断言仍放在各自功能或 runtime 目录。

| 文件 | 职责与调用约定 |
| --- | --- |
| [screen-input.fixture.ts](screen-input.fixture.ts) | `adminScreenInput` 提供默认语言、params/query、actor 和取消信号；用例按场景覆盖这些输入 |
| [route-context.fixture.ts](route-context.fixture.ts) | `adminRouteContext` 创建独立查询/身份/能力上下文；`adminLoaderArgs` 补齐真实 loader 的 URL、匹配 pattern 和参数；调用者在用例结束时清理 client |
| [render-admin.fixture.tsx](render-admin.fixture.tsx) | `renderAdmin` 加载真实 catalog，在 QueryClient、MemoryRouter、共享导航、AntD、validation 与 nuqs provider 下生成静态 HTML |

读取会挂起的面板应先填入用例所需查询状态，再调用静态 renderer；真实阻塞导航、交互及网络授权使用各自的 Storybook、E2E 或 HTTP 测试。fixture 不提供服务实现或模拟服务端准入。相关用例见 [composition](../composition/README.md)、[runtime](../runtime/README.md) 和 [features](../features/README.md)，返回 [源码入口](../README.md)。
